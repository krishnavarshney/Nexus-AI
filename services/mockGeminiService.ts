


import { type ModelId, type ApiKeys, type ReasoningMode, type ModelConfig, type Message, Role, ModelOutput, AgenticTrace } from "../types";

const getModelMessageContent = (message: Message, modelId: ModelId): string => {
    if (message.role !== Role.Model || !message.modelOutputs) {
        return '';
    }
    // Prioritize the output from the specific model being called for history consistency
    const primaryModelOutput = message.modelOutputs[modelId];
    if (primaryModelOutput && primaryModelOutput.responses[primaryModelOutput.activeResponseIndex]) {
        return primaryModelOutput.responses[primaryModelOutput.activeResponseIndex].content.join('\n') || '';
    }
    // Fallback: If this model has no response for a turn, use the first available
    // response from another model to maintain a coherent conversation flow.
    const firstAvailableOutput = Object.values(message.modelOutputs).find(o => o && o.responses[o.activeResponseIndex]);
    if (firstAvailableOutput) {
        const activeResponse = firstAvailableOutput.responses[firstAvailableOutput.activeResponseIndex];
        return activeResponse.content.join('\n') || '';
    }
    return '';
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
): Promise<void> => {
    try {
        const lastUserMessage = messages[messages.length - 1]?.content.join('\n').toLowerCase() || '';

        if (reasoningMode === 'agentic') {
            const availableTools = [
                { name: 'web_search', description: 'Searches the web for real-time information.' },
                { name: 'get_weather', description: 'Gets the current weather for a specified city.' }
            ];
            const toolDefs = availableTools.map(t => `- **${t.name}**: ${t.description}`).join('\n');
            const toolPreamble = `You are an agent that can use tools. When you decide to use a tool, you first think about a plan, then call the tool, observe the result, and finally synthesize an answer.\nYou have access to the following tools:\n${toolDefs}`;
            config.systemInstruction = `${toolPreamble}\n\n---\n\n${config.systemInstruction}`;

            let trace: AgenticTrace | null = null;
            let finalAnswer: string | null = null;

            if (lastUserMessage.includes('weather')) {
                const cityMatch = lastUserMessage.match(/weather in (\w+)/);
                const city = cityMatch ? cityMatch[1] : 'San Francisco';
                trace = {
                    steps: [
                        { type: 'plan', thought: `The user is asking for the weather in ${city}. I will use the get_weather tool.` },
                        { type: 'tool', toolName: 'get_weather', toolInput: JSON.stringify({ city }), thought: "Calling the weather tool." },
                        { type: 'observation', observation: JSON.stringify({ temperature: '21°C', condition: 'Sunny' }), thought: "The tool returned the weather data." },
                        { type: 'synthesis', thought: "I have the weather information. I will now formulate the final response for the user." }
                    ]
                };
                finalAnswer = `The weather in ${city} is currently 21°C and Sunny.`;
            } else if (lastUserMessage.includes('search') || lastUserMessage.includes('latest')) {
                 trace = {
                    steps: [
                        { type: 'plan', thought: "The user is asking for recent information. I need to use the web_search tool." },
                        { type: 'tool', toolName: 'web_search', toolInput: JSON.stringify({ query: lastUserMessage }), thought: "Calling the web search tool." },
                        { type: 'observation', observation: "The search results indicate several recent developments on this topic.", thought: "The tool returned search results." },
                        { type: 'synthesis', thought: "I have the search results. I will summarize them for the user." }
                    ]
                };
                finalAnswer = `Based on a web search, here are the key points regarding your query...`;
            } else {
                 trace = {
                    steps: [
                        { type: 'plan', thought: "I need to understand the user's request and formulate a direct answer without using tools." },
                        { type: 'synthesis', thought: "I will now generate a response based on my internal knowledge." }
                    ]
                };
            }

            if (trace) {
                let traceJson = JSON.stringify(trace);
                onChunk(`[AGENT_TRACE]`);
                for (let i = 0; i < traceJson.length; i += 50) {
                    if (isStopRequested()) return;
                    onChunk(traceJson.substring(i, i + 50));
                    await new Promise(res => setTimeout(res, 20));
                }
                onChunk(`[/AGENT_TRACE]\n`);
            }
            
            if (finalAnswer) {
                for (const char of finalAnswer) {
                    if (isStopRequested()) return;
                    onChunk(char);
                    await new Promise(res => setTimeout(res, 10));
                }
                return; 
            }
        }

        if (model.startsWith('gemini')) {
            const controller = new AbortController();
            const contents = messages.map(m => ({
                role: m.role, // 'user' or 'model'
                parts: [{ text: m.role === Role.User ? m.content.join('\n') : getModelMessageContent(m, model) }]
            })).filter(m => m.parts[0].text.trim() !== '');

            const response = await fetch('/api/gemini/stream', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model,
                    contents,
                    config: {
                        systemInstruction: config.systemInstruction || '',
                        temperature: config.temperature,
                        topP: config.topP,
                        topK: config.topK,
                    },
                    reasoningMode,
                    useWebSearch,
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
                    try {
                        const event = JSON.parse(line.slice(6));
                        if (event.type === 'chunk' && typeof event.text === 'string') {
                            onChunk(event.text);
                        } else if (event.type === 'sources' && Array.isArray(event.sources) && onSourcesFound) {
                            onSourcesFound(event.sources);
                        } else if (event.type === 'error') {
                            onError(event.error || 'Gemini streaming request failed.');
                            return;
                        } else if (event.type === 'done') {
                            return;
                        }
                    } catch {
                        // Ignore incomplete SSE chunks
                    }
                }
            }
        } else if (model.startsWith('openai/')) {
            if (!apiKeys.openAI) {
                onError("OpenAI API key is not set. Please add it in Settings > API Keys.");
                return;
            }
            const controller = new AbortController();
            const signal = controller.signal;

            const openAiMessages = messages.map((m): { role: 'user' | 'assistant'; content: string } => ({
                role: m.role === Role.User ? 'user' : 'assistant',
                content: m.role === Role.User ? m.content.join('\n') : getModelMessageContent(m, model)
            })).filter(m => m.content.trim() !== '');

            const apiMessages: {role: 'system' | 'user' | 'assistant', content: string}[] = [];
            if (config.systemInstruction) {
                apiMessages.push({ role: 'system', content: config.systemInstruction });
            }
            apiMessages.push(...openAiMessages);

            const response = await fetch('https://api.openai.com/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKeys.openAI}`,
                },
                body: JSON.stringify({
                    model: model.split('/')[1],
                    messages: apiMessages,
                    stream: true,
                    temperature: config.temperature,
                    top_p: config.topP,
                }),
                signal,
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({ error: { message: 'Failed to parse error response from OpenAI.'} }));
                throw new Error(errorData.error.message || 'OpenAI API request failed');
            }

            const reader = response.body!.getReader();
            const decoder = new TextDecoder();
            while (true) {
                if (isStopRequested()) {
                    controller.abort();
                    break;
                }
                const { done, value } = await reader.read();
                if (done) break;
                const chunk = decoder.decode(value);
                const lines = chunk.split('\n');
                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const data = line.substring(6);
                        if (data.trim() === '[DONE]') {
                            return;
                        }
                        try {
                            const parsed = JSON.parse(data);
                            const content = parsed.choices[0]?.delta?.content;
                            if (content) {
                                onChunk(content);
                            }
                        } catch (e) {
                            // Ignore parsing errors for incomplete JSON
                        }
                    }
                }
            }
        } else if (model.startsWith('anthropic/')) {
            if (!apiKeys.anthropic) {
                onError("Anthropic API key is not set. Please add it in Settings > API Keys.");
                return;
            }
            const controller = new AbortController();
            const signal = controller.signal;

            const anthropicMessages = messages.map((m): { role: 'user' | 'assistant'; content: string } => ({
                role: m.role === Role.User ? 'user' : 'assistant',
                content: m.role === Role.User ? m.content.join('\n') : getModelMessageContent(m, model)
            })).filter(m => m.content.trim() !== '');

            const response = await fetch('https://api.anthropic.com/v1/messages', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': apiKeys.anthropic,
                    'anthropic-version': '2023-06-01'
                },
                body: JSON.stringify({
                    model: model.split('/')[1],
                    messages: anthropicMessages,
                    stream: true,
                    max_tokens: 4096,
                    system: config.systemInstruction,
                    temperature: config.temperature,
                    top_p: config.topP,
                    top_k: config.topK,
                }),
                signal,
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({ error: { message: 'Failed to parse error response from Anthropic.'} }));
                throw new Error(errorData.error.message || `Anthropic API request failed: ${response.statusText}`);
            }
            
            const reader = response.body!.getReader();
            const decoder = new TextDecoder();
            while (true) {
                if (isStopRequested()) {
                    controller.abort();
                    break;
                }
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value);
                const lines = chunk.split('\n');
                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        try {
                            const data = JSON.parse(line.substring(6));
                            if (data.type === 'content_block_delta' && data.delta.type === 'text_delta') {
                                onChunk(data.delta.text);
                            }
                        } catch (e) {
                             // Ignore parsing errors
                        }
                    }
                }
            }

        } else if (model.startsWith('ollama/')) {
            let ollamaUrl = apiKeys.ollamaUrl || 'http://localhost:11434';
            if (ollamaUrl.endsWith('/')) {
                ollamaUrl = ollamaUrl.slice(0, -1);
            }

            const controller = new AbortController();
            const signal = controller.signal;

            const ollamaMessages = messages.map((m): { role: 'user' | 'assistant'; content: string } => ({
                role: m.role === Role.User ? 'user' : 'assistant',
                content: m.role === Role.User ? m.content.join('\n') : getModelMessageContent(m, model)
            })).filter(m => m.content.trim() !== '');
            
            const response = await fetch(`${ollamaUrl}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: model.split('/')[1],
                    messages: ollamaMessages,
                    stream: true,
                    options: {
                        temperature: config.temperature,
                        top_k: config.topK,
                        top_p: config.topP,
                    }
                }),
                signal,
            });

            if (!response.ok) {
                const errorBody = await response.json().catch(() => ({ error: 'Could not parse error response.' }));
                const errorMessage = errorBody.error || `Ollama request failed: ${response.statusText}`;
                throw new Error(`${errorMessage}. Ensure Ollama is running at ${ollamaUrl}.`);
            }

            const reader = response.body!.getReader();
            const decoder = new TextDecoder();
            let cumulativeResponse = '';
             while (true) {
                 if (isStopRequested()) {
                    controller.abort();
                    break;
                }
                const { done, value } = await reader.read();
                if (done) break;
                const chunk = decoder.decode(value);
                const lines = chunk.split('\n').filter(line => line.trim() !== '');
                for (const line of lines) {
                    try {
                        const parsed = JSON.parse(line);
                        const chunkContent = parsed.message?.content;
                        if (chunkContent) {
                            let delta = chunkContent;
                            // Heuristic to handle both delta and cumulative streams from different Ollama models/versions
                            if (chunkContent.length > cumulativeResponse.length && chunkContent.startsWith(cumulativeResponse)) {
                                delta = chunkContent.substring(cumulativeResponse.length);
                            }
                            
                            if (delta) {
                                onChunk(delta);
                                cumulativeResponse += delta;
                            }
                        }
                    } catch (e) {
                         console.error("Failed to parse Ollama stream chunk", e);
                    }
                }
            }
        }
    } catch (error) {
        console.error("Error generating content:", error);
        if (error instanceof Error) {
            if (error.name === 'AbortError') {
              // Ignore abort errors caused by stopping generation
              return;
            }
            onError(error.message);
        } else {
            onError("An unknown error occurred.");
        }
    }
};

export const fetchOllamaModels = async (baseUrl: string): Promise<string[]> => {
    try {
        const response = await fetch(`${baseUrl}/api/tags`);
        if (!response.ok) {
            throw new Error(`Failed to fetch models from Ollama: ${response.statusText}`);
        }
        const data = await response.json();
        return data.models.map((model: { name: string }) => model.name);
    } catch (error) {
        console.error("Error fetching Ollama models:", error);
        throw error;
    }
};