import { type ModelId, type ApiKeys, type ReasoningMode, type ModelConfig, type Message, Role, OpenRouterModelFromApi, type AgentStep } from "../types";
import { type ActiveMcpToolPayload, callMCPTool } from "./mcpService";
import { encode } from 'gpt-tokenizer';
import { fitHistoryToContext, buildTruncationNotice } from './contextWindow';

// Helper function to get the correct content for a model message from its various outputs
const getModelMessageContent = (message: Message, modelId: ModelId): string => {
    if (message.role !== Role.Model || !message.modelOutputs) {
        return '';
    }
    // Prioritize the output from the specific model being called for history consistency
    const primaryModelOutput = message.modelOutputs[modelId];
    if (primaryModelOutput) {
        const activeResponse = primaryModelOutput.responses[primaryModelOutput.activeResponseIndex];
        return activeResponse?.content.join('\n') || '';
    }
    // Fallback: If this model has no response for a turn, use the first available
    // response from another model to maintain a coherent conversation flow.
    const firstAvailableOutput = Object.values(message.modelOutputs).find(o => o && o.responses[o.activeResponseIndex]);
    if (firstAvailableOutput) {
        const activeResponse = firstAvailableOutput.responses[firstAvailableOutput.activeResponseIndex];
        return activeResponse?.content.join('\n') || '';
    }
    return '';
};

const buildGeminiHistory = (messages: Message[], modelId: ModelId, config: ModelConfig) => {
    const history = (config.fewShotExamples || []).flatMap(ex => ([
        { role: 'user', parts: [{ text: ex.user }] },
        { role: 'model', parts: [{ text: ex.model }] }
    ]));

    messages.forEach(m => {
        const content = m.role === Role.User ? m.content.join('\n') : getModelMessageContent(m, modelId);
        if (content.trim()) {
            history.push({
                role: m.role, // 'user' or 'model'
                parts: [{ text: content }]
            });
        }
    });

    return history;
};


// Trim history to the model's context budget. Applied at every provider entry point so no
// caller (chat, regenerate, edit, Tune, helpers) can send an unbounded conversation.
const applyContextWindow = (messages: Message[], model: ModelId, config: ModelConfig): { messages: Message[]; config: ModelConfig } => {
    const fitted = fitHistoryToContext(messages, model, config.systemInstruction || '');
    if (fitted.droppedCount === 0) return { messages, config };
    const hasSummary = (config.systemInstruction || '').includes('**Conversation Summary');
    return {
        messages: fitted.messages,
        config: { ...config, systemInstruction: `${config.systemInstruction || ''}${buildTruncationNotice(fitted.droppedCount, hasSummary)}` },
    };
};

export const generateContent = async (
  messages: Message[],
  model: ModelId,
  apiKeys: ApiKeys,
  config: ModelConfig,
  jsonSchema?: any
): Promise<string> => {
    ({ messages, config } = applyContextWindow(messages, model, config));
    // Gemini (server-side proxy)
    if (model.startsWith('gemini')) {
        const contents = buildGeminiHistory(messages, model, config);
        const geminiConfig: Record<string, unknown> = {
            systemInstruction: config.systemInstruction,
            temperature: config.temperature,
            topP: config.topP,
            topK: config.topK,
        };
        if (jsonSchema) {
            geminiConfig.responseMimeType = "application/json";
            geminiConfig.responseSchema = jsonSchema;
        }
        const response = await fetch('/api/gemini/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model, contents, config: geminiConfig }),
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: `Gemini API request failed (${response.status})` }));
            throw new Error(errorData.error || `Gemini API request failed (${response.status})`);
        }
        const data = await response.json();
        return data.text || '';
    }

    const apiMessages: {role: 'system' | 'user' | 'assistant', content: string}[] = [];
    if (config.systemInstruction) {
        apiMessages.push({ role: 'system', content: config.systemInstruction });
    }
    messages.forEach(m => {
        const content = m.role === Role.User ? m.content.join('\n') : getModelMessageContent(m, model);
        if (content.trim()) {
            apiMessages.push({ role: m.role === Role.User ? 'user' : 'assistant', content });
        }
    });

    // OpenRouter
    if (model.startsWith('openrouter/')) {
        if (!apiKeys.openRouter) throw new Error("OpenRouter API key is not set.");
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKeys.openRouter}`,
                'X-Title': 'Nexus AI'
            },
            body: JSON.stringify({
                model: model.substring('openrouter/'.length),
                messages: apiMessages, stream: false, temperature: config.temperature, top_p: config.topP,
            }),
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: { message: 'Failed to parse error from OpenRouter' }}));
            throw new Error(errorData.error.message || `OpenRouter API request failed`);
        }
        const data = await response.json();
        return data.choices[0].message.content;
    }
    
    // OpenAI
    if (model.startsWith('openai/')) {
        if (!apiKeys.openAI) throw new Error("OpenAI API key is not set.");
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKeys.openAI}` },
            body: JSON.stringify({
                model: model.split('/')[1], messages: apiMessages, stream: false, temperature: config.temperature, top_p: config.topP,
            }),
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: { message: 'Failed to parse error from OpenAI' }}));
            throw new Error(errorData.error.message || `OpenAI API request failed`);
        }
        const data = await response.json();
        return data.choices[0].message.content;
    }
    
    // Anthropic
    if (model.startsWith('anthropic/')) {
        if (!apiKeys.anthropic) throw new Error("Anthropic API key is not set.");
        const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-api-key': apiKeys.anthropic, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
            body: JSON.stringify({
                model: model.split('/')[1],
                messages: apiMessages.filter(m => m.role !== 'system'),
                system: config.systemInstruction,
                stream: false, max_tokens: 4096, temperature: config.temperature, top_p: config.topP, top_k: config.topK,
            }),
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: { message: 'Failed to parse error from Anthropic' }}));
            throw new Error(errorData.error.message || `Anthropic API request failed`);
        }
        const data = await response.json();
        return data.content[0].text;
    }

    throw new Error(`Unsupported model for non-streaming generation: ${model}`);
};

interface BuiltMcpRegistry {
    openAiTools: Array<{
        type: 'function';
        function: {
            name: string;
            description: string;
            parameters: Record<string, unknown>;
        };
    }>;
    anthropicTools: Array<{
        name: string;
        description: string;
        input_schema: Record<string, unknown>;
    }>;
    toolMap: Map<string, ActiveMcpToolPayload>;
    systemPromptAddon: string;
    fallbackPromptAddon: string;
}

const sanitizeToolParameters = (rawSchema: unknown): Record<string, unknown> => {
    if (!rawSchema || typeof rawSchema !== 'object' || Array.isArray(rawSchema)) {
        return { type: 'object', properties: {} };
    }
    const schema = rawSchema as Record<string, unknown>;
    const properties =
        schema.properties && typeof schema.properties === 'object' && !Array.isArray(schema.properties)
            ? schema.properties
            : {};
    const result: Record<string, unknown> = {
        type: 'object',
        properties,
    };
    if (Array.isArray(schema.required) && schema.required.length > 0) {
        result.required = schema.required.filter((r): r is string => typeof r === 'string');
    }
    return result;
};

const buildMcpToolRegistry = (mcpTools?: ActiveMcpToolPayload[]): BuiltMcpRegistry => {
    const openAiTools: BuiltMcpRegistry['openAiTools'] = [];
    const anthropicTools: BuiltMcpRegistry['anthropicTools'] = [];
    const toolMap = new Map<string, ActiveMcpToolPayload>();

    if (!mcpTools || mcpTools.length === 0) {
        return { openAiTools, anthropicTools, toolMap, systemPromptAddon: '', fallbackPromptAddon: '' };
    }

    const usedNames = new Set<string>();
    const groupedByServer = new Map<string, string[]>();

    for (const tool of mcpTools) {
        const baseName = tool.command.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^[^a-zA-Z_]/, 't_').slice(0, 60) || 'mcp_tool';
        let safeName = baseName;
        let suffix = 2;
        while (usedNames.has(safeName)) {
            safeName = `${baseName.slice(0, 56)}_${suffix++}`;
        }
        usedNames.add(safeName);

        toolMap.set(safeName, tool);
        toolMap.set(safeName.toLowerCase(), tool);
        toolMap.set(tool.command.toLowerCase(), tool);

        const params = sanitizeToolParameters(tool.inputSchema);
        const fullDesc = `[MCP Server: ${tool.serverName}] ${tool.description || tool.command}`.slice(0, 1024);

        openAiTools.push({
            type: 'function',
            function: {
                name: safeName,
                description: fullDesc,
                parameters: params,
            },
        });

        anthropicTools.push({
            name: safeName,
            description: fullDesc,
            input_schema: params,
        });

        const serverList = groupedByServer.get(tool.serverName) || [];
        serverList.push(`${safeName}${tool.description ? ` — ${tool.description.slice(0, 160)}` : ''}`);
        groupedByServer.set(tool.serverName, serverList);
    }

    const serverSummary = Array.from(groupedByServer.entries())
        .map(([serverName, items]) => `- MCP Server "${serverName}":\n  - ${items.join('\n  - ')}`)
        .join('\n');

    const systemPromptAddon =
        `\n\nYou have access to live Model Context Protocol (MCP) tools connected to this workspace:\n${serverSummary}\n\n` +
        `IMPORTANT: Whenever the user asks about a library, component, service, product, or data that matches any connected MCP server or tool above, ALWAYS invoke the relevant MCP tool(s) first before answering. ` +
        `Never say you are unfamiliar with a library or service when a connected MCP server can provide the live answer.`;

    const fallbackPromptAddon =
        `${systemPromptAddon}\n\n` +
        `To call a tool when native tool calling is unavailable, output ONLY a single tag in this exact format and wait for the result:\n` +
        `<mcp_call>{"tool":"exact_tool_name","args":{}}</mcp_call>`;

    return { openAiTools, anthropicTools, toolMap, systemPromptAddon, fallbackPromptAddon };
};

const executeMcpToolWithTrace = async (
    matchedTool: ActiveMcpToolPayload,
    parsedArgs: Record<string, unknown>,
    onTraceStep?: (step: AgentStep) => void,
    onStatusChange?: (status: string) => void,
): Promise<{ text: string; isError: boolean }> => {
    const displayToolName = `${matchedTool.serverName} / ${matchedTool.command}`;
    onStatusChange?.(`Running tool: ${matchedTool.command}...`);
    onTraceStep?.({
        type: 'tool',
        thought: `Executing MCP tool "${matchedTool.command}" on ${matchedTool.serverName}.`,
        toolName: displayToolName,
        toolInput: JSON.stringify(parsedArgs, null, 2),
    });

    const callResult = await callMCPTool(
        { url: matchedTool.serverUrl, transport: matchedTool.transport, authHeader: matchedTool.authHeader },
        matchedTool.command,
        parsedArgs,
    );

    onTraceStep?.({
        type: 'observation',
        thought: callResult.isError
            ? `MCP tool "${matchedTool.command}" returned an error.`
            : `Received result from "${matchedTool.command}".`,
        toolName: displayToolName,
        observation: callResult.text.slice(0, 4000),
    });

    // Keep tool payloads bounded so follow-up model turns stay fast and within context limits
    const boundedText =
        callResult.text.length > 24000
            ? `${callResult.text.slice(0, 24000)}\n\n[Output truncated at 24,000 characters]`
            : callResult.text;

    return { text: boundedText, isError: callResult.isError };
};

const isUnsupportedToolsError = (status: number, message: string): boolean => {
    if (status !== 400 && status !== 404 && status !== 422) return false;
    return /tool|function|endpoint|unsupported|not support/i.test(message);
};

const safeParseToolArgs = (rawArgs: string): Record<string, unknown> => {
    const trimmed = (rawArgs || '').trim();
    if (!trimmed) return {};
    try {
        const parsed = JSON.parse(trimmed);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
};

const streamOpenAICompatibleWithTools = async (params: {
    endpoint: string;
    headers: Record<string, string>;
    modelName: string;
    messages: Message[];
    modelId: ModelId;
    config: ModelConfig;
    reasoningMode: ReasoningMode;
    isOpenRouter: boolean;
    mcpTools?: ActiveMcpToolPayload[];
    onChunk: (chunk: string) => void;
    isStopRequested: () => boolean;
    onTraceStep?: (step: AgentStep) => void;
    onStatusChange?: (status: string) => void;
}): Promise<void> => {
    const {
        endpoint,
        headers,
        modelName,
        messages,
        modelId,
        config,
        reasoningMode,
        isOpenRouter,
        mcpTools,
        onChunk,
        isStopRequested,
        onTraceStep,
        onStatusChange,
    } = params;

    const registry = buildMcpToolRegistry(mcpTools);
    const hasTools = registry.openAiTools.length > 0;
    const baseSystem = (config.systemInstruction || '').trim();

    const buildInitialMessages = (useFallbackPrompt: boolean): any[] => {
        const list: any[] = [];
        const sysAddon = hasTools ? (useFallbackPrompt ? registry.fallbackPromptAddon : registry.systemPromptAddon) : '';
        const combinedSystem = `${baseSystem}${sysAddon}`.trim();
        if (combinedSystem) {
            list.push({ role: 'system', content: combinedSystem });
        }
        for (const m of messages) {
            const content = m.role === Role.User ? m.content.join('\n') : getModelMessageContent(m, modelId);
            if (content.trim()) {
                list.push({ role: m.role === Role.User ? 'user' : 'assistant', content });
            }
        }
        return list;
    };

    let useNativeTools = hasTools;
    let conversationMessages = buildInitialMessages(false);
    const MAX_TOOL_ROUNDS = 5;

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        if (isStopRequested()) return;

        const controller = new AbortController();
        const payload: Record<string, unknown> = {
            model: modelName,
            messages: conversationMessages,
            stream: true,
            temperature: config.temperature,
            top_p: config.topP,
        };
        if (isOpenRouter && reasoningMode === 'agentic') {
            payload.include_reasoning = true;
        }
        if (useNativeTools && registry.openAiTools.length > 0) {
            payload.tools = registry.openAiTools;
            payload.tool_choice = 'auto';
        }

        const response = await fetch(endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
            signal: controller.signal,
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: { message: `API request failed (${response.status}).` } }));
            const errorMsg = errorData?.error?.message || errorData?.message || `API request failed (${response.status})`;
            // If this OpenRouter/OpenAI model endpoint does not support native tools, seamlessly fall back to prompt-based MCP tool calling
            if (useNativeTools && round === 0 && isUnsupportedToolsError(response.status, errorMsg)) {
                useNativeTools = false;
                conversationMessages = buildInitialMessages(true);
                round--; // Retry round 0 without native tools
                continue;
            }
            throw new Error(errorMsg);
        }

        const reader = response.body?.getReader();
        if (!reader) throw new Error('Failed to open response stream.');

        const decoder = new TextDecoder();
        let sseBuffer = '';
        let inThoughtBlock = false;
        let roundText = '';
        let bufferedFallbackText = '';
        const pendingToolCalls = new Map<number, { id: string; name: string; arguments: string }>();

        const processSseLine = (rawLine: string): boolean => {
            const line = rawLine.trim();
            if (!line.startsWith('data: ')) return false;
            const data = line.slice(6).trim();
            if (!data || data === '[DONE]') return true;

            try {
                const parsed = JSON.parse(data);
                const delta = parsed?.choices?.[0]?.delta;
                if (!delta) return false;

                const reasoningDelta = delta.reasoning ?? delta.reasoning_content;
                if (typeof reasoningDelta === 'string' && reasoningDelta.length > 0) {
                    if (!inThoughtBlock) {
                        onChunk('[OLLAMA_THINKING]');
                        inThoughtBlock = true;
                    }
                    onChunk(reasoningDelta);
                }

                if (Array.isArray(delta.tool_calls)) {
                    for (const tc of delta.tool_calls) {
                        const idx = typeof tc.index === 'number' ? tc.index : 0;
                        const existing = pendingToolCalls.get(idx) || {
                            id: tc.id || `call_${round}_${idx}`,
                            name: '',
                            arguments: '',
                        };
                        if (typeof tc.id === 'string' && tc.id) existing.id = tc.id;
                        if (typeof tc.function?.name === 'string' && tc.function.name) existing.name += tc.function.name;
                        if (typeof tc.function?.arguments === 'string' && tc.function.arguments) existing.arguments += tc.function.arguments;
                        pendingToolCalls.set(idx, existing);
                    }
                }

                const contentDelta = delta.content;
                if (typeof contentDelta === 'string' && contentDelta.length > 0) {
                    if (inThoughtBlock) {
                        onChunk('[/OLLAMA_THINKING]');
                        inThoughtBlock = false;
                    }
                    roundText += contentDelta;
                    // In prompt-fallback mode (when native tools were rejected), buffer briefly if output starts with <mcp_call> so raw tags aren't flashed to the user
                    if (!useNativeTools && hasTools && round < MAX_TOOL_ROUNDS - 1) {
                        bufferedFallbackText += contentDelta;
                        const trimmedBuf = bufferedFallbackText.trimStart();
                        if (!trimmedBuf.startsWith('<') && bufferedFallbackText.length > 0) {
                            onChunk(bufferedFallbackText);
                            bufferedFallbackText = '';
                        } else if (trimmedBuf.length > 12 && !trimmedBuf.startsWith('<mcp_call')) {
                            onChunk(bufferedFallbackText);
                            bufferedFallbackText = '';
                        }
                    } else {
                        onChunk(contentDelta);
                    }
                }
            } catch {
                // Ignore partial/malformed SSE frames
            }
            return false;
        };

        let hitDone = false;
        while (!hitDone) {
            if (isStopRequested()) {
                controller.abort();
                if (inThoughtBlock) onChunk('[/OLLAMA_THINKING]');
                return;
            }
            const { done, value } = await reader.read();
            if (done) break;
            sseBuffer += decoder.decode(value, { stream: true });
            const lines = sseBuffer.split('\n');
            sseBuffer = lines.pop() ?? '';
            for (const line of lines) {
                if (processSseLine(line)) {
                    hitDone = true;
                    break;
                }
            }
        }
        if (!hitDone && sseBuffer.trim()) {
            processSseLine(sseBuffer);
        }
        if (inThoughtBlock) {
            onChunk('[/OLLAMA_THINKING]');
            inThoughtBlock = false;
        }

        // 1. Handle native OpenAI/OpenRouter tool_calls
        if (pendingToolCalls.size > 0 && hasTools) {
            const orderedCalls = Array.from(pendingToolCalls.entries())
                .sort((a, b) => a[0] - b[0])
                .map(([, call]) => call);

            conversationMessages.push({
                role: 'assistant',
                content: roundText || null,
                tool_calls: orderedCalls.map((tc) => ({
                    id: tc.id,
                    type: 'function',
                    function: {
                        name: tc.name,
                        arguments: tc.arguments || '{}',
                    },
                })),
            });

            for (const tc of orderedCalls) {
                if (isStopRequested()) return;
                const matchedTool = registry.toolMap.get(tc.name) || registry.toolMap.get(tc.name.toLowerCase());
                if (!matchedTool) {
                    conversationMessages.push({
                        role: 'tool',
                        tool_call_id: tc.id,
                        content: `Error: Unknown tool "${tc.name}".`,
                    });
                    continue;
                }
                const parsedArgs = safeParseToolArgs(tc.arguments);
                const result = await executeMcpToolWithTrace(matchedTool, parsedArgs, onTraceStep, onStatusChange);
                conversationMessages.push({
                    role: 'tool',
                    tool_call_id: tc.id,
                    content: result.text,
                });
            }

            onStatusChange?.('Synthesizing answer from tool results...');
            continue;
        }

        // 2. Handle prompt-fallback <mcp_call>{...}</mcp_call> if model emitted one
        if (!useNativeTools && hasTools && round < MAX_TOOL_ROUNDS - 1) {
            const callMatch = roundText.match(/<mcp_call>\s*([\s\S]*?)\s*<\/mcp_call>/i);
            if (callMatch) {
                try {
                    const parsedCall = JSON.parse(callMatch[1]);
                    const toolName = String(parsedCall?.tool || parsedCall?.name || '').trim();
                    const matchedTool = registry.toolMap.get(toolName) || registry.toolMap.get(toolName.toLowerCase());
                    if (matchedTool) {
                        const toolArgs = parsedCall?.args && typeof parsedCall.args === 'object' ? parsedCall.args : {};
                        const result = await executeMcpToolWithTrace(matchedTool, toolArgs, onTraceStep, onStatusChange);
                        conversationMessages.push({ role: 'assistant', content: roundText });
                        conversationMessages.push({
                            role: 'user',
                            content: `[MCP Tool Result from ${matchedTool.serverName} / ${matchedTool.command}]:\n${result.text}\n\nNow answer the user's question clearly using this live tool result.`,
                        });
                        onStatusChange?.('Synthesizing answer from tool results...');
                        continue;
                    }
                } catch {
                    // Fall through and flush any buffered text
                }
            }
            if (bufferedFallbackText) {
                onChunk(bufferedFallbackText);
                bufferedFallbackText = '';
            }
        }

        return;
    }
};

export const generateContentStream = async (
  messages: Message[],
  model: ModelId,
  apiKeys: ApiKeys,
  onChunk: (chunk: string) => void,
  onError: (error: string) => void,
  isStopRequested: () => boolean,
  reasoningMode: ReasoningMode,
  config: ModelConfig,
  useWebSearch?: boolean,
  onSourcesFound?: (sources: any[]) => void,
  mcpTools?: ActiveMcpToolPayload[],
  onTraceStep?: (step: AgentStep) => void,
  onStatusChange?: (status: string) => void,
): Promise<void> => {
    try {
        ({ messages, config } = applyContextWindow(messages, model, config));
        // For non-Gemini models, still support explicit slash-command MCP tool invocation (e.g. /list_components)
        let effectiveMessages = messages;
        let handledExplicitSlashCommand = false;
        if (!model.startsWith('gemini') && mcpTools && mcpTools.length > 0 && messages.length > 0) {
            const lastMsg = messages[messages.length - 1];
            const lastText = lastMsg.role === Role.User ? lastMsg.content.join('\n').trim() : '';
            const slashMatch = lastText.match(/^\/([a-zA-Z0-9_.:-]+)(?:\s+([\s\S]*))?$/);
            if (slashMatch) {
                const requestedCmd = slashMatch[1];
                const rawArgText = (slashMatch[2] || '').trim();
                const matchedTool = mcpTools.find((t) => t.command.toLowerCase() === requestedCmd.toLowerCase());
                if (matchedTool) {
                    let parsedArgs: Record<string, unknown> = {};
                    if (rawArgText) {
                        try {
                            const maybeJson = JSON.parse(rawArgText);
                            if (maybeJson && typeof maybeJson === 'object' && !Array.isArray(maybeJson)) {
                                parsedArgs = maybeJson;
                            }
                        } catch {
                            const firstProp = Object.keys((matchedTool.inputSchema as any)?.properties || {})[0];
                            if (firstProp) parsedArgs[firstProp] = rawArgText;
                        }
                    }

                    const displayToolName = `${matchedTool.serverName} / ${matchedTool.command}`;
                    const callResult = await executeMcpToolWithTrace(matchedTool, parsedArgs, onTraceStep, onStatusChange);
                    onStatusChange?.(`Synthesizing result from ${matchedTool.command}...`);

                    const augmentedPrompt = `${lastText}\n\n[MCP Tool Result from ${displayToolName}]:\n${callResult.text}\n\nUse this live tool result to answer the user clearly.`;
                    effectiveMessages = [
                        ...messages.slice(0, -1),
                        { ...lastMsg, content: [augmentedPrompt] },
                    ];
                    handledExplicitSlashCommand = true;
                }
            }
        }

        if (model.startsWith('gemini')) {
            const controller = new AbortController();
            const contents = buildGeminiHistory(effectiveMessages, model, config);
            const geminiConfig: Record<string, unknown> = {
                systemInstruction: config.systemInstruction || '',
                temperature: config.temperature,
                topP: config.topP,
                topK: config.topK,
            };

            const response = await fetch('/api/gemini/stream', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model,
                    contents,
                    config: geminiConfig,
                    reasoningMode,
                    useWebSearch,
                    mcpTools: mcpTools && mcpTools.length > 0 ? mcpTools : undefined,
                }),
                signal: controller.signal,
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({ error: `Gemini API request failed (${response.status})` }));
                throw new Error(errorData.error || `Gemini API request failed (${response.status})`);
            }

            const reader = response.body?.getReader();
            if (!reader) {
                throw new Error('Failed to open response stream from server.');
            }

            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                if (isStopRequested()) {
                    controller.abort();
                    break;
                }
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() ?? '';

                for (const rawLine of lines) {
                    const line = rawLine.trim();
                    if (!line.startsWith('data: ')) continue;
                    const payloadStr = line.slice(6);
                    if (!payloadStr) continue;
                    try {
                        const event = JSON.parse(payloadStr);
                        if (event.type === 'chunk' && typeof event.text === 'string') {
                            onChunk(event.text);
                        } else if (event.type === 'status' && typeof event.message === 'string') {
                            onStatusChange?.(event.message);
                        } else if (event.type === 'sources' && Array.isArray(event.sources)) {
                            if (onSourcesFound && event.sources.length > 0) {
                                onSourcesFound(event.sources);
                            }
                        } else if (event.type === 'trace_step' && event.step) {
                            onTraceStep?.(event.step as AgentStep);
                        } else if (event.type === 'error') {
                            onError(event.error || 'Gemini streaming request failed.');
                            return;
                        } else if (event.type === 'done') {
                            return;
                        }
                    } catch {
                        // Ignore incomplete or malformed SSE JSON lines
                    }
                }
            }

        } else if (model.startsWith('openrouter/')) {
            if (!apiKeys.openRouter) {
                onError("OpenRouter API key is not set.");
                return;
            }
            await streamOpenAICompatibleWithTools({
                endpoint: 'https://openrouter.ai/api/v1/chat/completions',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKeys.openRouter}`,
                    'X-Title': 'Nexus AI',
                },
                modelName: model.substring('openrouter/'.length),
                messages: effectiveMessages,
                modelId: model,
                config,
                reasoningMode,
                isOpenRouter: true,
                mcpTools: handledExplicitSlashCommand ? undefined : mcpTools,
                onChunk,
                isStopRequested,
                onTraceStep,
                onStatusChange,
            });
        } else if (model.startsWith('openai/')) {
            if (!apiKeys.openAI) {
                onError("OpenAI API key is not set.");
                return;
            }
            await streamOpenAICompatibleWithTools({
                endpoint: 'https://api.openai.com/v1/chat/completions',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKeys.openAI}`,
                },
                modelName: model.split('/')[1],
                messages: effectiveMessages,
                modelId: model,
                config,
                reasoningMode,
                isOpenRouter: false,
                mcpTools: handledExplicitSlashCommand ? undefined : mcpTools,
                onChunk,
                isStopRequested,
                onTraceStep,
                onStatusChange,
            });
        } else if (model.startsWith('anthropic/')) {
            if (!apiKeys.anthropic) {
                onError("Anthropic API key is not set. Please add it in Settings > API Keys.");
                return;
            }
            const registry = buildMcpToolRegistry(handledExplicitSlashCommand ? undefined : mcpTools);
            const hasTools = registry.anthropicTools.length > 0;
            const systemText = `${(config.systemInstruction || '').trim()}${registry.systemPromptAddon}`.trim();

            const anthropicMessages: any[] = effectiveMessages
                .map((m) => ({
                    role: m.role === Role.User ? 'user' : 'assistant',
                    content: m.role === Role.User ? m.content.join('\n') : getModelMessageContent(m, model),
                }))
                .filter((m) => m.content.trim() !== '');

            const MAX_TOOL_ROUNDS = 5;
            for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
                if (isStopRequested()) return;
                const controller = new AbortController();
                const payload: Record<string, unknown> = {
                    model: model.split('/')[1],
                    messages: anthropicMessages,
                    stream: true,
                    max_tokens: 4096,
                    system: systemText || undefined,
                    temperature: config.temperature,
                    top_p: config.topP,
                    top_k: config.topK,
                };
                if (hasTools) {
                    payload.tools = registry.anthropicTools;
                }

                const response = await fetch('https://api.anthropic.com/v1/messages', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-api-key': apiKeys.anthropic, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
                    body: JSON.stringify(payload),
                    signal: controller.signal,
                });
                if (!response.ok) {
                    const errorData = await response.json().catch(() => ({ error: { message: 'Failed to parse error from Anthropic.' } }));
                    throw new Error(errorData.error?.message || `Anthropic API request failed: ${response.statusText}`);
                }

                const reader = response.body!.getReader();
                const decoder = new TextDecoder();
                let sseBuffer = '';
                let roundText = '';
                const toolUseBlocks: Array<{ id: string; name: string; inputJson: string }> = [];
                const activeBlocks = new Map<number, { type: string; toolIndex?: number }>();

                const handleAnthropicLine = (rawLine: string) => {
                    const line = rawLine.trim();
                    if (!line.startsWith('data: ')) return;
                    try {
                        const data = JSON.parse(line.slice(6));
                        if (data.type === 'content_block_start') {
                            if (data.content_block?.type === 'tool_use') {
                                const toolIndex = toolUseBlocks.length;
                                toolUseBlocks.push({
                                    id: data.content_block.id || `tool_${round}_${toolIndex}`,
                                    name: data.content_block.name || '',
                                    inputJson: '',
                                });
                                activeBlocks.set(data.index, { type: 'tool_use', toolIndex });
                            } else {
                                activeBlocks.set(data.index, { type: data.content_block?.type || 'text' });
                            }
                        } else if (data.type === 'content_block_delta') {
                            if (data.delta?.type === 'text_delta' && typeof data.delta.text === 'string') {
                                roundText += data.delta.text;
                                onChunk(data.delta.text);
                            } else if (data.delta?.type === 'input_json_delta' && typeof data.delta.partial_json === 'string') {
                                const meta = activeBlocks.get(data.index);
                                if (meta?.type === 'tool_use' && typeof meta.toolIndex === 'number') {
                                    toolUseBlocks[meta.toolIndex].inputJson += data.delta.partial_json;
                                }
                            }
                        }
                    } catch {
                        // Ignore malformed SSE lines
                    }
                };

                while (true) {
                    if (isStopRequested()) { controller.abort(); return; }
                    const { done, value } = await reader.read();
                    if (done) break;
                    sseBuffer += decoder.decode(value, { stream: true });
                    const lines = sseBuffer.split('\n');
                    sseBuffer = lines.pop() ?? '';
                    for (const line of lines) handleAnthropicLine(line);
                }
                if (sseBuffer.trim()) handleAnthropicLine(sseBuffer);

                if (toolUseBlocks.length > 0 && hasTools) {
                    const assistantContent: any[] = [];
                    if (roundText) assistantContent.push({ type: 'text', text: roundText });
                    for (const tb of toolUseBlocks) {
                        assistantContent.push({
                            type: 'tool_use',
                            id: tb.id,
                            name: tb.name,
                            input: safeParseToolArgs(tb.inputJson),
                        });
                    }
                    anthropicMessages.push({ role: 'assistant', content: assistantContent });

                    const toolResults: any[] = [];
                    for (const tb of toolUseBlocks) {
                        if (isStopRequested()) return;
                        const matchedTool = registry.toolMap.get(tb.name) || registry.toolMap.get(tb.name.toLowerCase());
                        if (!matchedTool) {
                            toolResults.push({ type: 'tool_result', tool_use_id: tb.id, content: `Error: Unknown tool "${tb.name}".`, is_error: true });
                            continue;
                        }
                        const result = await executeMcpToolWithTrace(matchedTool, safeParseToolArgs(tb.inputJson), onTraceStep, onStatusChange);
                        toolResults.push({
                            type: 'tool_result',
                            tool_use_id: tb.id,
                            content: result.text,
                            is_error: result.isError,
                        });
                    }
                    anthropicMessages.push({ role: 'user', content: toolResults });
                    onStatusChange?.('Synthesizing answer from tool results...');
                    continue;
                }
                return;
            }
        } else if (model.startsWith('ollama/')) {
            let ollamaUrl = apiKeys.ollamaUrl || 'http://localhost:11434';
            if (ollamaUrl.endsWith('/')) ollamaUrl = ollamaUrl.slice(0, -1);
            const controller = new AbortController();
            
            // Standard fetch call to Ollama
            try {
                const response = await fetch(`${ollamaUrl}/api/chat`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        model: model.split('/')[1],
                        messages: effectiveMessages.map((m): { role: 'user' | 'assistant'; content: string } => ({
                            role: m.role === Role.User ? 'user' : 'assistant',
                            content: m.role === Role.User ? m.content.join('\n') : getModelMessageContent(m, model)
                        })).filter(m => m.content.trim() !== ''),
                        stream: true,
                        think: reasoningMode === 'agentic',
                        options: { temperature: config.temperature, top_k: config.topK, top_p: config.topP }
                    }),
                    signal: controller.signal,
                });

                if (!response.ok) {
                    const errorBody = await response.json().catch(() => ({ error: 'Could not parse error response.' }));
                    throw new Error(errorBody.error || `Ollama request failed: ${response.statusText}. Ensure Ollama is running at ${ollamaUrl}.`);
                }

                const reader = response.body!.getReader();
                const decoder = new TextDecoder();
                let cumulativeResponse = '';
                let cumulativeThinking = '';
                let inThoughtBlock = false;
                while (true) {
                    if (isStopRequested()) { controller.abort(); break; }
                    const { done, value } = await reader.read();
                    if (done) {
                        if (inThoughtBlock) onChunk("[/OLLAMA_THINKING]");
                        break;
                    }
                    const chunk = decoder.decode(value);
                    for (const line of chunk.split('\n').filter(l => l.trim() !== '')) {
                        try {
                            const parsed = JSON.parse(line);
                            
                            if (parsed.thinking && parsed.thinking.length > cumulativeThinking.length) {
                                if (!inThoughtBlock) {
                                    onChunk("[OLLAMA_THINKING]");
                                    inThoughtBlock = true;
                                }
                                const thinkingDelta = parsed.thinking.substring(cumulativeThinking.length);
                                onChunk(thinkingDelta);
                                cumulativeThinking = parsed.thinking;
                            }

                            const chunkContent = parsed.message?.content;
                            if (chunkContent) {
                                if (inThoughtBlock) {
                                    onChunk("[/OLLAMA_THINKING]");
                                    inThoughtBlock = false;
                                }
                                let delta = (chunkContent.length > cumulativeResponse.length && chunkContent.startsWith(cumulativeResponse)) ? chunkContent.substring(cumulativeResponse.length) : chunkContent;
                                if (delta) { onChunk(delta); cumulativeResponse += delta; }
                            }

                            if(parsed.done && inThoughtBlock) {
                                onChunk("[/OLLAMA_THINKING]");
                                inThoughtBlock = false;
                            }

                        } catch (e) { console.error("Failed to parse Ollama stream chunk", e); }
                    }
                }
            } catch (error) {
                // Handle fetch errors (e.g., network error, CORS)
                if (error instanceof TypeError && error.message === 'Failed to fetch') {
                    throw new Error(`Could not connect to Ollama at ${ollamaUrl}. Ensure it is running and you have set OLLAMA_ORIGINS="*" in your environment variables.`);
                }
                throw error;
            }
        }
    } catch (error) {
        console.error("Error generating content:", error);
        if (error instanceof Error) {
            if (error.name !== 'AbortError') onError(error.message);
        } else {
            onError("An unknown error occurred.");
        }
    }
};

const estimateTokens = (text: string): number => {
    try { return encode(text || '').length; } 
    catch (e) { return Math.ceil((text || '').length / 4); }
};

export const generateTestResponse = async (
    prompt: string, model: ModelId, config: ModelConfig, apiKeys: ApiKeys
): Promise<{ response: string; stats: { latencyMs: number; promptTokens: number; completionTokens: number } }> => {
    const messages: Message[] = [{ id: 'test', role: Role.User, content: [prompt] }];
    const startTime = Date.now();
    const responseText = await generateContent(messages, model, apiKeys, config);
    const latencyMs = Date.now() - startTime;
    const promptForTokens = (config.systemInstruction || '') + messages.map(m => m.content.join('\n')).join('\n');
    const promptTokens = estimateTokens(promptForTokens);
    const completionTokens = estimateTokens(responseText);
    return { response: responseText, stats: { latencyMs, promptTokens, completionTokens }};
};

export const fetchOllamaModels = async (baseUrl: string): Promise<string[]> => {
    try {
        // Remove trailing slash if present to avoid double slashes
        const cleanUrl = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
        
        const response = await fetch(`${cleanUrl}/api/tags`);
        if (!response.ok) {
            throw new Error(`Failed to fetch models from Ollama: ${response.statusText}`);
        }
        const data = await response.json();
        return data.models.map((model: { name: string }) => model.name);
    } catch (error) {
        console.error("Error fetching Ollama models:", error);
        // Provide actionable advice for the common CORS error
        if (error instanceof TypeError && error.message === 'Failed to fetch') {
            throw new Error(`Could not connect to Ollama at ${baseUrl}. Ensure it is running and you have set OLLAMA_ORIGINS="*" in your environment variables to allow browser access.`);
        }
        throw error;
    }
};

export const fetchOpenRouterModelsFromApi = async (apiKey: string): Promise<OpenRouterModelFromApi[]> => {
    if (!apiKey) {
        throw new Error("OpenRouter API key is required.");
    }
    try {
        const response = await fetch('https://openrouter.ai/api/v1/models', {
            headers: {
                'Authorization': `Bearer ${apiKey}`,
            },
        });
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ message: `OpenRouter API request failed with status: ${response.status}` }));
            throw new Error(errorData.message || 'Failed to fetch models from OpenRouter.');
        }
        const data = await response.json();
        return data.data || [];
    } catch (error) {
        console.error("Error fetching OpenRouter models:", error);
        throw error;
    }
};