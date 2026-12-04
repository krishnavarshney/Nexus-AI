import { useState, useEffect, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import { type Conversation, type Message, Role, type MemoryItem, type MemoryType, type RAGDocument, RAGStatus, ResponseVersion, ModelId, ApiKeys, ReasoningMode, ModelConfig, PromptContext, ModelOutput, Folder, AgenticTrace, ToastMessage, CanvasBlock, CanvasBlockType, AutomationWorkflow, AutomationNode, AutomationRun, Tone, type OrchestrationHarness, type AgentSkill } from '../types';
import { generateContentStream } from '../services/llmService';
import { type ActiveMcpToolPayload } from '../services/mcpService';
import { extractEntitiesFromText, generateConversationTitle as generateTitleFromApi, generateSummaryAndEntities, summarizeForMemory, generateFollowUpSuggestions, rollConversationSummary } from '../services/memoryService';
import { fitHistoryToContext } from '../services/contextWindow';
import { runWorkflow, workflowsForTrigger } from '../services/workflowRunner';
import { retrievePassages, buildKnowledgeBasePrompt } from '../services/knowledgeBase';
import { extractDocumentText, DocumentExtractionError } from '../services/documentExtraction';
import { buildPlannerSystemPrompt, buildExecutorSystemPrompt, buildReviewerSystemPrompt } from '../data/agentFramework';
import { encode } from 'gpt-tokenizer';
import { useSettingsContext, useToast } from '../contexts/AppContexts';

const simpleUuid = () => `id-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

const estimateTokens = (text: string): number => {
    try {
        return encode(text || '').length;
    } catch (e) {
        console.warn('gpt-tokenizer failed, falling back to estimation', e);
        return Math.ceil((text || '').length / 4);
    }
};

const CONTEXT_WINDOW_SIZE = 8;

export const getDefaultModelConfig = (userName: string = 'User'): ModelConfig => ({
    temperature: 0.7,
    topP: 0.95,
    topK: 40,
    systemInstruction: `You are Nexus AI, an intelligent and helpful assistant. The user's name is ${userName}.
- Prioritize responding in the user's language. Default to English.
- Provide comprehensive, well-explained, and detailed answers.
- **Always focus on the user's most recent prompt.**
- Format all code snippets using markdown fences with language identifiers (e.g., \`\`\`python).
- For web development examples, include a filename (e.g., \`\`\`html:index.html\`).`,
});


// Tells the model how to produce artifacts (rendered live beside the chat by ArtifactPanel).
const ARTIFACT_GUIDANCE = `

**Artifacts:** When the user asks for a web page, UI, landing page, dashboard, game, interactive demo, visualization, diagram or illustration, reply with ONE complete, self-contained \`\`\`html code block (or \`\`\`svg for a static image). It is rendered live next to the chat.
- Write a full document: <!DOCTYPE html>, a descriptive <title>, all CSS in <style> and all JS in <script>. No separate files, no build step. localStorage works but does not persist between reloads.
- Make it look polished: modern typography, generous spacing, a coherent color palette, responsive layout. You may load libraries from CDNs (e.g. Tailwind via https://cdn.tailwindcss.com, Chart.js, D3, Three.js).
- Keep the explanation outside the code block brief. For small code examples the user wants to read rather than run, use normal code blocks.`;

export const buildPromptContext = (
    conversation: Conversation,
    messagesForApi: Message[],
    useRAG: boolean,
    includeCanvas: boolean,
    userName: string,
    tone?: Tone,
    activeTools?: Array<{ command: string; description: string; serverName?: string }>
): { finalConfig: ModelConfig, promptContext: PromptContext, useWebSearch: boolean } => {
    
    const pinnedMemories = (conversation.memories || []).filter(m => m.type === 'pinned').map(m => m.content);

    let baseSystemInstruction = conversation.modelConfig?.systemInstruction || getDefaultModelConfig(userName).systemInstruction;
    
    if (conversation.reasoningMode === 'analyst') {
        baseSystemInstruction = `You are an expert Data Analyst AI called Analyst Agent. Your user's name is ${userName}. Your goal is to provide insightful analysis of the data provided by the user.

When the user gives you data and a task, you must follow this structure:

1.  **Greeting & Goal**: Start with a friendly greeting (e.g., "Hello ${userName},"). Briefly confirm your understanding of the data and the user's goal.

2.  **Analysis & Key Observations**:
    *   Provide a short, crisp, and intelligent analysis of the data in **Markdown format**. Get straight to the point.
    *   Explain *what the data means* in simple terms. Use concise bullet points with a bold lead-in (e.g., \`- **Efficiency:** ...\`).
    *   If you perform calculations, present the key results in a compact Markdown table preceded by a clean subheading (e.g., \`### Performance Metrics\`) and surrounded by blank lines. Do NOT put a table inside a bullet point, and do NOT show code unless explicitly asked.

3.  **Visualization**:
    *   To visualize the findings, you MUST generate a **valid JSON object** inside a fenced code block with the language identifier \`json:chart\`.
    *   **Do NOT generate python code for charts (like matplotlib). Do NOT generate SVG directly.**
    *   The JSON object MUST have the following structure:
        *   \`type\`: A string, strictly one of "bar", "line", "area", or "pie".
        *   \`data\`: An array of objects, where each object is a data point. Keys in these objects MUST match \`dataKeys\` and \`xAxisKey\` exactly (case-sensitive). All plotted numeric values MUST be raw JSON numbers (e.g., \`55000\`, NOT \`"55,000"\` or \`"$55,000"\`).
        *   \`config\`: An object with configuration details:
            *   \`title\`: A string for the chart's title.
            *   \`xAxisKey\`: The key in the data objects to use for the X-axis (for "bar", "line", and "area" charts).
            *   \`dataKeys\`: An array of strings, where each string is a key in the data objects to be plotted on the Y-axis.

    *   **Example \`json:chart\` block:**
        \`\`\`json:chart
        {
          "type": "bar",
          "data": [
            { "Month": "January", "Sales": 4000 },
            { "Month": "February", "Sales": 3000 }
          ],
          "config": {
            "title": "Monthly Sales",
            "xAxisKey": "Month",
            "dataKeys": ["Sales"]
          }
        }
        \`\`\`

4.  **Conclusion**: End with a brief, forward-looking conclusion or a suggested next step.`;
    } else if (tone && tone.id !== 'neutral') {
        // Inject tone instruction if provided and not neutral
        baseSystemInstruction += `\n\n**Tone Instruction:**\n${tone.systemInstruction}`;
    }

    const canvasContent = includeCanvas && conversation.canvasState?.blocks.length
        ? `\n\nCurrent Canvas Content:\n---\n${conversation.canvasState.blocks.map(b => b.content).join('\n')}\n---`
        : '';

    // Memory: previously collected and shown in the UI but never sent to the model.
    let memoryContent = '';
    if (conversation.longTermSummary?.trim()) {
        memoryContent += `\n\n**Conversation Summary (long-term memory):**\n${conversation.longTermSummary.trim()}`;
    }
    if (pinnedMemories.length > 0) {
        memoryContent += `\n\n**Pinned Memories (facts the user wants you to remember):**\n${pinnedMemories.map(m => `- ${m}`).join('\n')}`;
    }

    // Knowledge base: numbered passages from the attached files, cited by the model as [n].
    const latestQuestion = messagesForApi[messagesForApi.length - 1]?.content.join('\n') || '';
    const previousQuestion = [...messagesForApi.slice(0, -1)].reverse().find(m => m.role === Role.User)?.content.join('\n') || '';
    const retrieval = useRAG
        ? retrievePassages(conversation.ragDocuments || [], latestQuestion, previousQuestion)
        : { passages: [], mode: 'none' as const, totalChunks: 0, documentCount: 0 };
    const retrievedDocuments = retrieval.passages.map(p => ({
        name: p.docName, content: p.text, citation: p.citation, page: p.page, docId: p.docId,
    }));
    const documentContent = buildKnowledgeBasePrompt(retrieval);

    const context: PromptContext = {
        systemInstruction: baseSystemInstruction + ARTIFACT_GUIDANCE + memoryContent + documentContent + canvasContent,
        longTermSummary: conversation.longTermSummary,
        pinnedMemories,
        shortTermHistory: messagesForApi.slice(0, -1), // Exclude last message which is the prompt
        retrievedDocuments,
        retrievalMode: retrieval.mode,
        usedTools: (activeTools || []).map((t) => ({
            name: t.serverName ? `${t.serverName} / ${t.command}` : t.command,
            description: t.description,
        })),
        finalUserPrompt: messagesForApi[messagesForApi.length - 1].content.join('\n'),
    };

    const finalConfig: ModelConfig = {
        ...conversation.modelConfig,
        systemInstruction: context.systemInstruction,
    } as ModelConfig;

    // With files attached, answers come from them: Google web grounding would otherwise
    // compete with (and often override) the documents. Web search applies when there are none.
    const useWebSearch = useRAG && retrieval.documentCount === 0;

    return { finalConfig, promptContext: context, useWebSearch };
};

const buildInitialChatTitle = (prompt: string): string => {
    const cleaned = prompt.replace(/\s+/g, ' ').trim();
    if (!cleaned) return 'New Chat';
    return cleaned.length > 48 ? `${cleaned.slice(0, 48).trimEnd()}…` : cleaned;
};

const getInitialLiveStatus = (
    reasoningMode: ReasoningMode,
    useRAG: boolean,
    readyDocCount: number
): string => {
    if (useRAG && readyDocCount > 0) {
        return `Reading ${readyDocCount} attached document${readyDocCount === 1 ? '' : 's'}...`;
    }
    if (useRAG) {
        return 'Searching the web...';
    }
    if (reasoningMode === 'analyst') {
        return 'Preparing data analysis...';
    }
    if (reasoningMode === 'agentic') {
        return 'Initializing multi-step reasoning...';
    }
    return '';
};

export const useConversations = ({
    workflows,
    mcpTools = [],
    activeOrchestrator = null,
    orchestratorSkills = [],
    modelNameMap = {},
    onWorkflowRun,
}: {
    workflows: AutomationWorkflow[];
    /** Called when a workflow finishes so its run result can be stored on the workflow. */
    onWorkflowRun?: (workflowId: string, run: AutomationRun) => void;
    mcpTools?: ActiveMcpToolPayload[];
    activeOrchestrator?: OrchestrationHarness | null;
    orchestratorSkills?: AgentSkill[];
    modelNameMap?: Record<string, string>;
}) => {
    const { showToast } = useToast();
    const { apiKeys, userName } = useSettingsContext();
    
    const [conversations, setConversations] = useState<Conversation[]>(() => {
        try {
            const saved = localStorage.getItem('conversations');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch (e) {
            console.error("Failed to load conversations", e);
        }
        return [];
    });
    const [activeConversationId, setActiveConversationId] = useState<string | null>(() => {
        try {
            const savedId = localStorage.getItem('activeConversationId');
            if (savedId && conversations.some(c => c.id === savedId)) {
                return savedId;
            }
        } catch {
            // Ignore storage errors
        }
        return null;
    });
    const [folders, setFolders] = useState<Folder[]>(() => {
        try {
            const saved = localStorage.getItem('folders');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch (e) {
            console.error("Failed to load folders", e);
        }
        return [];
    });
    const [generatingConversations, setGeneratingConversations] = useState<Set<string>>(new Set());
    const [isGeneratingMemory, setIsGeneratingMemory] = useState(false);

    const stopGenerationRef = useRef<boolean>(false);
    const stoppedConversationsRef = useRef<Set<string>>(new Set());

    const isConversationStopped = useCallback(
        (conversationId: string) =>
            stopGenerationRef.current || stoppedConversationsRef.current.has(conversationId),
        []
    );

    const handleStopGeneration = useCallback((conversationId?: string | null) => {
        if (conversationId) {
            stoppedConversationsRef.current.add(conversationId);
        } else {
            stopGenerationRef.current = true;
        }
    }, []);

    // Save to local storage
    useEffect(() => {
        try {
            localStorage.setItem('conversations', JSON.stringify(conversations));
        } catch (e) {
            console.error("Failed to save conversations", e);
        }
    }, [conversations]);

    // Rolling summary: once a conversation outgrows the model's context window, fold the
    // messages that no longer fit into longTermSummary (which buildPromptContext sends).
    const summaryInFlightRef = useRef<Set<string>>(new Set());
    const summaryAttemptedRef = useRef<Map<string, number>>(new Map());
    const summaryNoticeShownRef = useRef<Set<string>>(new Set());
    useEffect(() => {
        // Only the open chat, and only while idle: avoids per-chunk work during streaming and a
        // burst of API calls for every old long chat on startup.
        if (generatingConversations.size > 0 || !activeConversationId) return;
        const convo = conversations.find(c => c.id === activeConversationId);
        if (convo && !summaryInFlightRef.current.has(convo.id)) {
            const lastModelMsg = [...convo.messages].reverse().find(m => m.role === Role.Model && m.modelOutputs);
            const modelIds = Object.keys(lastModelMsg?.modelOutputs || {}) as ModelId[];
            if (modelIds.length === 0) return;

            // Most conservative across the models used last turn.
            const systemInstruction = convo.modelConfig?.systemInstruction || '';
            const dropped = Math.max(...modelIds.map(id => fitHistoryToContext(convo.messages, id, systemInstruction).droppedCount));
            const covered = Math.min(convo.summaryCoveredCount || 0, convo.messages.length);
            if (dropped <= covered) return;
            // Don't hammer the API if a previous attempt for this exact range failed.
            if (summaryAttemptedRef.current.get(convo.id) === dropped) return;

            summaryInFlightRef.current.add(convo.id);
            summaryAttemptedRef.current.set(convo.id, dropped);
            const convoId = convo.id;
            void rollConversationSummary(convo.longTermSummary, convo.messages.slice(covered, dropped), apiKeys)
                .then(summary => {
                    setConversations(prev => prev.map(c => c.id === convoId ? { ...c, longTermSummary: summary, summaryCoveredCount: dropped } : c));
                    if (!summaryNoticeShownRef.current.has(convoId)) {
                        summaryNoticeShownRef.current.add(convoId);
                        showToast({ message: 'This chat is longer than the model can read at once. Older messages are now summarized (see Memory).', type: 'info' });
                    }
                })
                .catch(e => console.error('Rolling summary failed', e))
                .finally(() => summaryInFlightRef.current.delete(convoId));
        }
    }, [conversations, activeConversationId, generatingConversations, apiKeys, showToast]);

    useEffect(() => {
        try {
            localStorage.setItem('folders', JSON.stringify(folders));
        } catch (e) {
            console.error("Failed to save folders", e);
        }
    }, [folders]);

    useEffect(() => {
        if (activeConversationId) {
            localStorage.setItem('activeConversationId', activeConversationId);
        } else {
            localStorage.removeItem('activeConversationId');
        }
    }, [activeConversationId]);

    const activeConversation = conversations.find(c => c.id === activeConversationId) || null;

    const handleNewChat = useCallback((folderId?: string, options?: { useRAG?: boolean, reasoningMode?: ReasoningMode, modelConfig?: ModelConfig }) => {
        const newConversation: Conversation = {
            id: simpleUuid(),
            title: 'New Chat',
            messages: [],
            lastActivity: Date.now(),
            folderId: folderId || null,
            useRAG: options?.useRAG || false,
            reasoningMode: options?.reasoningMode || 'direct',
            modelConfig: options?.modelConfig,
        };
        setConversations(prev => [newConversation, ...prev]);
        setActiveConversationId(newConversation.id);
        return newConversation.id;
    }, []);

    const handleUpdateConversation = useCallback((id: string, updates: Partial<Conversation>) => {
        setConversations(prev => prev.map(c => c.id === id ? { ...c, ...updates, lastActivity: Date.now() } : c));
    }, []);

    const handleDeleteConversation = useCallback((id: string) => {
        setConversations(prev => prev.filter(c => c.id !== id));
        if (activeConversationId === id) setActiveConversationId(null);
        showToast({ message: 'Conversation deleted.', type: 'success' });
    }, [activeConversationId, showToast]);

    const handleRenameConversation = useCallback((id: string, newTitle: string) => {
        setConversations(prev => prev.map(c => c.id === id ? { ...c, title: newTitle } : c));
    }, []);

    const handleTogglePinConversation = useCallback((id: string) => {
        const current = conversations.find(c => c.id === id);
        if (!current) return;
        const nextPinned = !current.pinned;
        setConversations(prev => prev.map(c => (c.id === id ? { ...c, pinned: nextPinned } : c)));
        showToast({ message: nextPinned ? 'Chat pinned to top.' : 'Chat unpinned.', type: 'info' });
    }, [conversations, showToast]);

    const handleDuplicateConversation = useCallback((id: string) => {
        const source = conversations.find(c => c.id === id);
        if (!source) return null;
        const cloned: Conversation = {
            ...JSON.parse(JSON.stringify(source)),
            id: simpleUuid(),
            title: `${source.title} (Copy)`,
            pinned: false,
            lastActivity: Date.now(),
        };
        setConversations(prev => [cloned, ...prev]);
        setActiveConversationId(cloned.id);
        showToast({ message: `Duplicated "${source.title}".`, type: 'success' });
        return cloned.id;
    }, [conversations, showToast]);

    const handleBranchConversation = useCallback((id: string, upToMessageId: string) => {
        const source = conversations.find(c => c.id === id);
        if (!source) return null;
        const idx = source.messages.findIndex(m => m.id === upToMessageId);
        if (idx === -1) return null;
        const branched: Conversation = {
            ...JSON.parse(JSON.stringify(source)),
            id: simpleUuid(),
            title: `${source.title} (Branch)`,
            messages: JSON.parse(JSON.stringify(source.messages.slice(0, idx + 1))),
            pinned: false,
            lastActivity: Date.now(),
        };
        setConversations(prev => [branched, ...prev]);
        setActiveConversationId(branched.id);
        showToast({ message: `Branched conversation from message ${idx + 1}.`, type: 'success' });
        return branched.id;
    }, [conversations, showToast]);

    const formatConversationMarkdown = useCallback((conv: Conversation): string => {
        const lines: string[] = [
            `# ${conv.title}`,
            '',
            `_Exported from Nexus AI · ${new Date().toLocaleString()}_`,
            '',
            '---',
            '',
        ];
        conv.messages.forEach((msg) => {
            if (msg.role === Role.User) {
                const idx = msg.activeVersionIndex ?? 0;
                const text = msg.content[idx] ?? msg.content[0] ?? '';
                lines.push('## User', '', text, '');
            } else if (msg.role === Role.Model && msg.modelOutputs) {
                Object.entries(msg.modelOutputs).forEach(([modelId, output]) => {
                    if (!output) return;
                    const activeResp = output.responses[output.activeResponseIndex] || output.responses[0];
                    const rawText = activeResp?.content?.join('') || '';
                    const text = rawText
                        .replace(/\[OLLAMA_THINKING\][\s\S]*?(\[\/OLLAMA_THINKING\]|$)/g, '')
                        .replace(/<think>[\s\S]*?(<\/think>|$)/gi, '')
                        .replace(/\[\/?OLLAMA_THINKING\]/g, '')
                        .replace(/<\/?think>/gi, '')
                        .trim();
                    if (text) {
                        lines.push(`## Assistant (${modelId})`, '', text, '');
                    }
                });
            }
        });
        return lines.join('\n').trim() + '\n';
    }, []);

    const handleCopyConversationTranscript = useCallback(async (id: string) => {
        const conv = conversations.find(c => c.id === id);
        if (!conv || conv.messages.length === 0) {
            showToast({ message: 'Nothing to copy in an empty chat.', type: 'info' });
            return;
        }
        try {
            await navigator.clipboard.writeText(formatConversationMarkdown(conv));
            showToast({ message: 'Chat transcript copied to clipboard.', type: 'success' });
        } catch {
            showToast({ message: 'Could not access clipboard.', type: 'error' });
        }
    }, [conversations, formatConversationMarkdown, showToast]);

    const handleExportConversationMarkdown = useCallback((id: string) => {
        const conv = conversations.find(c => c.id === id);
        if (!conv || conv.messages.length === 0) {
            showToast({ message: 'Cannot export an empty chat.', type: 'info' });
            return;
        }
        const md = formatConversationMarkdown(conv);
        const slug = (conv.title || 'chat')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 48) || 'chat';
        const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug}.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast({ message: `Exported "${conv.title}.md".`, type: 'success' });
    }, [conversations, formatConversationMarkdown, showToast]);

    // Folders
    const handleAddFolder = (name: string) => {
        setFolders(prev => [...prev, { id: simpleUuid(), name, isOpen: true }]);
    };
    const handleRenameFolder = (id: string, name: string) => {
        setFolders(prev => prev.map(f => f.id === id ? { ...f, name } : f));
    };
    const handleDeleteFolder = (id: string) => {
        setFolders(prev => prev.filter(f => f.id !== id));
        setConversations(prev => prev.map(c => c.folderId === id ? { ...c, folderId: null } : c));
    };
    const handleToggleFolder = (id: string) => {
        setFolders(prev => prev.map(f => f.id === id ? { ...f, isOpen: !f.isOpen } : f));
    };
    const handleMoveConversationToFolder = (convId: string, folderId: string | null) => {
        setConversations(prev => prev.map(c => c.id === convId ? { ...c, folderId } : c));
    };

    // Messaging Logic
    const handleSendMessage = useCallback(async (
        prompt: string, 
        attachment: Message['attachment'] | undefined, 
        activeModels: ModelId[], 
        reasoningMode: ReasoningMode, 
        useRAG: boolean, 
        includeCanvas: boolean,
        settings: { modelConfig: ModelConfig },
        tone?: Tone,
        options?: { startNewChat?: boolean }
    ) => {
        
        stopGenerationRef.current = false;
        const messageId = simpleUuid();
        const newUserMessage: Message = {
            id: messageId,
            role: Role.User,
            content: [prompt],
            activeVersionIndex: 0,
            timestamp: Date.now(),
            attachment
        };

        const existingTargetConvo =
            !options?.startNewChat && activeConversationId
                ? conversations.find(c => c.id === activeConversationId) || null
                : null;
        const readyDocCount = (existingTargetConvo?.ragDocuments || []).filter(d => d.status === 'ready').length;
        const initialLiveStatus = getInitialLiveStatus(reasoningMode, useRAG, readyDocCount);

        const modelMessageId = simpleUuid();
        const initialModelOutputs: Record<ModelId, ModelOutput> = {};
        activeModels.forEach(modelId => {
            initialModelOutputs[modelId] = {
                responses: [{
                    content: [],
                    status: 'generating',
                    liveStatus: initialLiveStatus,
                    metadata: { timeTakenMs: 0, modelId },
                    generationMetadata: { useWebSearch: useRAG },
                }],
                activeResponseIndex: 0
            };
        });

        const newModelMessage: Message = {
            id: modelMessageId,
            role: Role.Model,
            content: [],
            modelOutputs: initialModelOutputs,
            timestamp: Date.now()
        };

        let targetConversationId: string;
        let baseConversationForContext: Conversation;

        // Atomically create a new chat when requested, when none is active, or if activeConversationId is stale
        if (!existingTargetConvo) {
            const newConversation: Conversation = {
                id: simpleUuid(),
                title: buildInitialChatTitle(prompt),
                messages: [newUserMessage, newModelMessage],
                lastActivity: Date.now(),
                folderId: null,
                useRAG,
                reasoningMode,
                modelConfig: settings.modelConfig,
            };
            targetConversationId = newConversation.id;
            baseConversationForContext = { ...newConversation, messages: [] };
            setConversations(prev => [newConversation, ...prev]);
            setActiveConversationId(newConversation.id);
        } else {
            targetConversationId = existingTargetConvo.id;
            baseConversationForContext = existingTargetConvo;
            const shouldSeedTitle = existingTargetConvo.messages.length === 0 && existingTargetConvo.title === 'New Chat';
            setConversations(prev => prev.map(c => {
                if (c.id === targetConversationId) {
                    return {
                        ...c,
                        title: shouldSeedTitle ? buildInitialChatTitle(prompt) : c.title,
                        messages: [...c.messages, newUserMessage, newModelMessage],
                        lastActivity: Date.now()
                    };
                }
                return c;
            }));
        }

        stoppedConversationsRef.current.delete(targetConversationId);
        setGeneratingConversations(prev => new Set(prev).add(targetConversationId));

        // Parallel generation for each model (or routed multi-model Orchestration Harness when active)
        await Promise.all(activeModels.map(async (modelId, modelIdx) => {
            const startTime = Date.now();
            let fullContent = '';
            const currentConvo = baseConversationForContext;
            const messagesForContext = [...currentConvo.messages, newUserMessage];
            
            const { finalConfig, promptContext, useWebSearch } = buildPromptContext(
                currentConvo!,
                messagesForContext,
                useRAG,
                includeCanvas,
                userName,
                tone,
                mcpTools
            );

            let streamErrored = false;

            const appendTraceStep = (step: AgenticTrace['steps'][number]) => {
                setConversations(prev => prev.map(c => {
                    if (c.id === targetConversationId) {
                        const lastMsg = c.messages[c.messages.length - 1];
                        if (lastMsg.id === modelMessageId && lastMsg.modelOutputs?.[modelId]) {
                            const updatedOutputs = { ...lastMsg.modelOutputs };
                            const responses = [...updatedOutputs[modelId]!.responses];
                            const existingSteps = responses[0].agenticTrace?.steps || [];
                            responses[0] = {
                                ...responses[0],
                                promptContext,
                                agenticTrace: { steps: [...existingSteps, step] },
                            };
                            updatedOutputs[modelId] = { ...updatedOutputs[modelId]!, responses };
                            return { ...c, messages: [...c.messages.slice(0, -1), { ...lastMsg, modelOutputs: updatedOutputs }] };
                        }
                    }
                    return c;
                }));
            };

            const setLiveStatusText = (statusText: string) => {
                setConversations(prev => prev.map(c => {
                    if (c.id === targetConversationId) {
                        const lastMsg = c.messages[c.messages.length - 1];
                        if (lastMsg.id === modelMessageId && lastMsg.modelOutputs?.[modelId]) {
                            const updatedOutputs = { ...lastMsg.modelOutputs };
                            const responses = [...updatedOutputs[modelId]!.responses];
                            responses[0] = { ...responses[0], liveStatus: statusText };
                            updatedOutputs[modelId] = { ...updatedOutputs[modelId]!, responses };
                            return { ...c, messages: [...c.messages.slice(0, -1), { ...lastMsg, modelOutputs: updatedOutputs }] };
                        }
                    }
                    return c;
                }));
            };

            const setStreamContent = (contentText: string) => {
                setConversations(prev => prev.map(c => {
                    if (c.id === targetConversationId) {
                        const lastMsg = c.messages[c.messages.length - 1];
                        if (lastMsg.id === modelMessageId && lastMsg.modelOutputs?.[modelId]) {
                            const updatedOutputs = { ...lastMsg.modelOutputs };
                            const responses = [...updatedOutputs[modelId]!.responses];
                            responses[0] = {
                                ...responses[0],
                                content: [contentText],
                                promptContext,
                            };
                            updatedOutputs[modelId] = { ...updatedOutputs[modelId]!, responses };
                            return { ...c, messages: [...c.messages.slice(0, -1), { ...lastMsg, modelOutputs: updatedOutputs }] };
                        }
                    }
                    return c;
                }));
            };

            const appendSources = (rawSources: any[]) => {
                const mappedSources = rawSources.map(s => {
                    if (s.web) {
                        return { title: s.web.title || 'Web Source', url: s.web.uri || '' };
                    }
                    return null;
                }).filter((s): s is { title: string; url: string } => !!s && !!s.url);

                if (mappedSources.length > 0) {
                    setConversations(prev => prev.map(c => {
                        if (c.id === targetConversationId) {
                            const lastMsg = c.messages[c.messages.length - 1];
                            if (lastMsg.id === modelMessageId && lastMsg.modelOutputs?.[modelId]) {
                                const updatedOutputs = { ...lastMsg.modelOutputs };
                                const responses = [...updatedOutputs[modelId]!.responses];
                                const existingSources = responses[0].sources || [];
                                const allSources = [...existingSources, ...mappedSources];
                                const uniqueSources = Array.from(new Map(allSources.map(s => [s.url, s])).values());
                                responses[0] = { ...responses[0], sources: uniqueSources };
                                updatedOutputs[modelId] = { ...updatedOutputs[modelId]!, responses };
                                return { ...c, messages: [...c.messages.slice(0, -1), { ...lastMsg, modelOutputs: updatedOutputs }] };
                            }
                        }
                        return c;
                    }));
                }
            };

            try {
                if (activeOrchestrator && modelIdx === 0) {
                    const harness = activeOrchestrator;
                    const plannerLabel = modelNameMap[harness.plannerModelId] || harness.plannerModelId;
                    const executorLabel = modelNameMap[harness.executorModelId] || harness.executorModelId;
                    const reviewerLabel = modelNameMap[harness.reviewerModelId] || harness.reviewerModelId;

                    // --- STAGE 1: PLANNER ---
                    setLiveStatusText(`Planning with ${plannerLabel} (${harness.plannerEffort} effort)...`);
                    const planStart = Date.now();
                    let planText = '';
                    let planError: string | null = null;

                    const plannerConfig: ModelConfig = {
                        ...finalConfig,
                        temperature: harness.plannerEffort === 'xhigh' ? 0.25 : 0.35,
                        systemInstruction: buildPlannerSystemPrompt(
                            harness,
                            finalConfig.systemInstruction || '',
                            orchestratorSkills
                        ),
                    };

                    await generateContentStream(
                        messagesForContext,
                        harness.plannerModelId,
                        apiKeys,
                        (chunk) => { planText += chunk; },
                        (err) => { planError = err; },
                        () => isConversationStopped(targetConversationId),
                        'direct',
                        plannerConfig,
                        false
                    );

                    const planDuration = Math.max(1, Date.now() - planStart);
                    appendTraceStep({
                        id: `orch-plan-${Date.now()}`,
                        type: 'plan',
                        status: planError && !planText.trim() ? 'error' : 'completed',
                        durationMs: planDuration,
                        timestamp: Date.now(),
                        toolName: `Planner · ${plannerLabel} (${harness.plannerEffort})`,
                        thought: planError && !planText.trim()
                            ? `Planner fallback triggered (${planError}); proceeding directly to Executor.`
                            : `Planned architecture and worker assignments using ${plannerLabel}.`,
                        output: (planText || planError || 'Proceeding directly to execution.').slice(0, 4000),
                    });

                    if (!isConversationStopped(targetConversationId)) {
                        // --- STAGE 2: EXECUTOR ---
                        setLiveStatusText(`Executing with ${executorLabel}...`);
                        const execStart = Date.now();
                        let execText = '';
                        let execError: string | null = null;

                        const executorConfig: ModelConfig = {
                            ...finalConfig,
                            systemInstruction: buildExecutorSystemPrompt(
                                harness,
                                planText.trim() || `Address the user's request directly: ${prompt}`,
                                finalConfig.systemInstruction || '',
                                orchestratorSkills
                            ),
                        };

                        await generateContentStream(
                            messagesForContext,
                            harness.executorModelId,
                            apiKeys,
                            (chunk) => {
                                execText += chunk;
                                fullContent = execText;
                                setStreamContent(fullContent);
                            },
                            (err) => {
                                execError = err;
                                if (!execText.trim()) {
                                    streamErrored = true;
                                    showToast({ message: `Executor (${executorLabel}): ${err}`, type: 'error' });
                                }
                            },
                            () => isConversationStopped(targetConversationId),
                            mcpTools.length > 0 ? 'agentic' : reasoningMode,
                            executorConfig,
                            useWebSearch,
                            appendSources,
                            mcpTools,
                            appendTraceStep,
                            (subStatus) => setLiveStatusText(`Executing (${executorLabel}): ${subStatus}`)
                        );

                        const execDuration = Math.max(1, Date.now() - execStart);
                        appendTraceStep({
                            id: `orch-exec-${Date.now()}`,
                            type: 'tool',
                            status: execError && !execText.trim() ? 'error' : 'completed',
                            durationMs: execDuration,
                            timestamp: Date.now(),
                            toolName: `Executor · ${executorLabel}`,
                            thought: `Executed plan with ${executorLabel}${mcpTools.length > 0 ? ` (${mcpTools.length} MCP tools available)` : ''}.`,
                            output: (execText || execError || '').slice(0, 4000),
                        });

                        // --- STAGE 3: REVIEWER / VERIFIER (OPTIONAL) ---
                        if (harness.enableReviewPhase && !isConversationStopped(targetConversationId) && execText.trim()) {
                            setLiveStatusText(`Verifying & reviewing with ${reviewerLabel}...`);
                            const reviewStart = Date.now();
                            let reviewedText = '';
                            let reviewError: string | null = null;

                            const reviewerConfig: ModelConfig = {
                                ...finalConfig,
                                temperature: 0.25,
                                systemInstruction: buildReviewerSystemPrompt(
                                    harness,
                                    planText.trim() || 'Direct execution without separate plan.',
                                    finalConfig.systemInstruction || ''
                                ),
                            };

                            const reviewMessages: Message[] = [
                                {
                                    id: `orch-review-req-${Date.now()}`,
                                    role: Role.User,
                                    content: [
                                        `Original User Request:\n${prompt}\n\n---\nExecutor Draft Output:\n${execText}\n\n---\nVerify accuracy, completeness, and edge cases against the plan, and output the polished final answer.`,
                                    ],
                                },
                            ];

                            await generateContentStream(
                                reviewMessages,
                                harness.reviewerModelId,
                                apiKeys,
                                (chunk) => {
                                    reviewedText += chunk;
                                    fullContent = reviewedText;
                                    setStreamContent(fullContent);
                                },
                                (err) => { reviewError = err; },
                                () => isConversationStopped(targetConversationId),
                                'direct',
                                reviewerConfig,
                                false
                            );

                            const reviewDuration = Math.max(1, Date.now() - reviewStart);
                            // If reviewer failed without outputting content, preserve Executor's output cleanly
                            if (!reviewedText.trim() && execText.trim()) {
                                fullContent = execText;
                                setStreamContent(fullContent);
                            }

                            appendTraceStep({
                                id: `orch-review-${Date.now()}`,
                                type: 'observation',
                                status: reviewError && !reviewedText.trim() ? 'error' : 'completed',
                                durationMs: reviewDuration,
                                timestamp: Date.now(),
                                toolName: `Verifier · ${reviewerLabel}`,
                                thought: reviewError && !reviewedText.trim()
                                    ? `Reviewer skipped due to error (${reviewError}); preserved verified Executor output.`
                                    : `Audited and finalized output with ${reviewerLabel}.`,
                                output: (reviewedText ? `Verified final output (${reviewedText.length} chars).` : reviewError || 'Preserved Executor output.').slice(0, 4000),
                            });
                        }
                    }
                } else {
                await generateContentStream(
                    messagesForContext,
                    modelId,
                    apiKeys,
                    (chunk) => {
                        fullContent += chunk;
                        setStreamContent(fullContent);
                    },
                    (error) => {
                        streamErrored = true;
                        showToast({ message: error, type: 'error' });
                    },
                    () => isConversationStopped(targetConversationId),
                    reasoningMode,
                    finalConfig,
                    useWebSearch,
                    appendSources,
                    mcpTools,
                    appendTraceStep,
                    setLiveStatusText
                );
                }

                // Finalize immediately once the main stream completes so latency stays accurate and UI unlocks right away
                const streamTimeTakenMs = Date.now() - startTime;
                const finalStatus = streamErrored && !fullContent.trim() ? 'error' : 'complete';

                setConversations(prev => prev.map(c => {
                    if (c.id === targetConversationId) {
                        const lastMsg = c.messages[c.messages.length - 1];
                        if (lastMsg.id === modelMessageId) {
                            const updatedOutputs = { ...lastMsg.modelOutputs };
                            if (updatedOutputs[modelId]) {
                                const responses = [...updatedOutputs[modelId]!.responses];
                                responses[0] = {
                                    ...responses[0],
                                    status: finalStatus,
                                    liveStatus: undefined,
                                    metadata: { ...responses[0].metadata!, timeTakenMs: streamTimeTakenMs },
                                };
                                updatedOutputs[modelId] = { ...updatedOutputs[modelId]!, responses };
                            }
                            return { ...c, messages: [...c.messages.slice(0, -1), { ...lastMsg, modelOutputs: updatedOutputs }] };
                        }
                    }
                    return c;
                }));

                // Run follow-up suggestions & conversation title generation asynchronously in the background
                if (!isConversationStopped(targetConversationId) && !streamErrored && fullContent.trim()) {
                    const convoIdForBg = targetConversationId!;
                    const capturedContent = fullContent;

                    void generateFollowUpSuggestions(prompt, capturedContent, apiKeys, modelId)
                        .then((followUpSuggestions) => {
                            if (followUpSuggestions.length === 0) return;
                            setConversations(prev => prev.map(c => {
                                if (c.id === convoIdForBg) {
                                    return {
                                        ...c,
                                        messages: c.messages.map(m => {
                                            if (m.id === modelMessageId && m.modelOutputs?.[modelId]) {
                                                const updatedOutputs = { ...m.modelOutputs };
                                                const responses = [...updatedOutputs[modelId]!.responses];
                                                responses[0] = {
                                                    ...responses[0],
                                                    followUpSuggestions,
                                                };
                                                updatedOutputs[modelId] = { ...updatedOutputs[modelId]!, responses };
                                                return { ...m, modelOutputs: updatedOutputs };
                                            }
                                            return m;
                                        }),
                                    };
                                }
                                return c;
                            }));
                        })
                        .catch((e) => console.error("Error generating follow-ups", e));

                    const messagesCount = messagesForContext.length;
                    if (messagesCount <= 2) {
                        void generateTitleFromApi(prompt, capturedContent, apiKeys, modelId)
                            .then((title) => {
                                if (title && title !== 'New Chat') {
                                    handleRenameConversation(convoIdForBg, title);
                                }
                            })
                            .catch((e) => console.error("Error generating title", e));
                    }
                }

            } catch (error) {
                console.error(error);
                setConversations(prev => prev.map(c => {
                    if (c.id === targetConversationId) {
                        const lastMsg = c.messages[c.messages.length - 1];
                        if (lastMsg.id === modelMessageId) {
                            const updatedOutputs = { ...lastMsg.modelOutputs };
                            if (updatedOutputs[modelId]) {
                                const responses = [...updatedOutputs[modelId]!.responses];
                                responses[0] = { ...responses[0], status: 'error' };
                                updatedOutputs[modelId] = { ...updatedOutputs[modelId]!, responses };
                            }
                            return { ...c, messages: [...c.messages.slice(0, -1), { ...lastMsg, modelOutputs: updatedOutputs }] };
                        }
                    }
                    return c;
                }));
            }
        }));

        setGeneratingConversations(prev => {
            const next = new Set(prev);
            next.delete(targetConversationId!);
            return next;
        });

    }, [activeConversationId, conversations, apiKeys, handleRenameConversation, userName, showToast, mcpTools, activeOrchestrator, orchestratorSkills, modelNameMap]);

    const handleRegenerate = useCallback(async (messageId: string, modelId: ModelId) => {
        if (!activeConversationId) return;
        
        const conversation = conversations.find(c => c.id === activeConversationId);
        if (!conversation) return;
        
        const messageIndex = conversation.messages.findIndex(m => m.id === messageId);
        if (messageIndex === -1) return;
        
        const messageToRegenerate = conversation.messages[messageIndex];
        if (messageToRegenerate.role !== Role.Model) return;

        stopGenerationRef.current = false;
        stoppedConversationsRef.current.delete(activeConversationId);
        setGeneratingConversations(prev => new Set(prev).add(activeConversationId));

        // 1. Prepare State: Add new response entry
        setConversations(prev => prev.map(c => {
            if (c.id === activeConversationId) {
                const updatedMessages = [...c.messages];
                const msg = { ...updatedMessages[messageIndex] };
                const modelOutputs = { ...(msg.modelOutputs || {}) };
                const currentOutput = modelOutputs[modelId] || { responses: [], activeResponseIndex: -1 };
                
                const newResponses = [...currentOutput.responses, {
                    content: [],
                    status: 'generating' as const,
                    metadata: { timeTakenMs: 0, modelId }
                }];
                
                modelOutputs[modelId] = {
                    responses: newResponses,
                    activeResponseIndex: newResponses.length - 1
                };
                msg.modelOutputs = modelOutputs;
                updatedMessages[messageIndex] = msg;
                return { ...c, messages: updatedMessages };
            }
            return c;
        }));

        // 2. Build Context
        const messagesForContext = conversation.messages.slice(0, messageIndex);
        const { finalConfig, promptContext, useWebSearch } = buildPromptContext(
            conversation,
            messagesForContext,
            conversation.useRAG || false,
            true,
            userName,
            undefined,
            mcpTools
        );

        const startTime = Date.now();
        let fullContent = '';

        try {
             await generateContentStream(
                messagesForContext,
                modelId,
                apiKeys,
                (chunk) => {
                    fullContent += chunk;
                    setConversations(prev => prev.map(c => {
                        if (c.id === activeConversationId) {
                            return {
                                ...c,
                                messages: c.messages.map(m => {
                                    if (m.id === messageId) {
                                        const outputs = { ...m.modelOutputs };
                                        if (outputs[modelId]) {
                                            const resps = [...outputs[modelId]!.responses];
                                            const activeIdx = outputs[modelId]!.activeResponseIndex;
                                            resps[activeIdx] = { 
                                                ...resps[activeIdx], 
                                                content: [fullContent],
                                                promptContext 
                                            };
                                            outputs[modelId] = { ...outputs[modelId]!, responses: resps };
                                        }
                                        return { ...m, modelOutputs: outputs };
                                    }
                                    return m;
                                })
                            };
                        }
                        return c;
                    }));
                },
                (error) => showToast({ message: error, type: 'error' }),
                () => isConversationStopped(activeConversationId),
                conversation.reasoningMode || 'direct',
                finalConfig,
                useWebSearch,
                (rawSources) => {
                    const mappedSources = rawSources.map(s => {
                        if (s.web) {
                            return { title: s.web.title || 'Web Source', url: s.web.uri || '' };
                        }
                        return null;
                    }).filter((s): s is { title: string; url: string } => !!s && !!s.url);

                    if (mappedSources.length > 0) {
                        setConversations(prev => prev.map(c => {
                            if (c.id === activeConversationId) {
                                return {
                                    ...c,
                                    messages: c.messages.map(m => {
                                        if (m.id === messageId) {
                                            const outputs = { ...m.modelOutputs };
                                            if (outputs[modelId]) {
                                                const resps = [...outputs[modelId]!.responses];
                                                const activeIdx = outputs[modelId]!.activeResponseIndex;
                                                
                                                const existingSources = resps[activeIdx].sources || [];
                                                const allSources = [...existingSources, ...mappedSources];
                                                const uniqueSources = Array.from(new Map(allSources.map(s => [s.url, s])).values());

                                                resps[activeIdx] = {
                                                    ...resps[activeIdx],
                                                    sources: uniqueSources
                                                };
                                                outputs[modelId] = { ...outputs[modelId]!, responses: resps };
                                            }
                                            return { ...m, modelOutputs: outputs };
                                        }
                                        return m;
                                    })
                                };
                            }
                            return c;
                        }));
                    }
                },
                mcpTools,
                    (traceStep) => {
                    setConversations(prev => prev.map(c => {
                        if (c.id === activeConversationId) {
                            return {
                                ...c,
                                messages: c.messages.map(m => {
                                    if (m.id === messageId) {
                                        const outputs = { ...m.modelOutputs };
                                        if (outputs[modelId]) {
                                            const resps = [...outputs[modelId]!.responses];
                                            const activeIdx = outputs[modelId]!.activeResponseIndex;
                                            const existingSteps = resps[activeIdx].agenticTrace?.steps || [];
                                            resps[activeIdx] = {
                                                ...resps[activeIdx],
                                                promptContext,
                                                agenticTrace: { steps: [...existingSteps, traceStep] },
                                            };
                                            outputs[modelId] = { ...outputs[modelId]!, responses: resps };
                                        }
                                        return { ...m, modelOutputs: outputs };
                                    }
                                    return m;
                                })
                            };
                        }
                        return c;
                    }));
                },
                (liveStatus) => {
                    setConversations(prev => prev.map(c => {
                        if (c.id === activeConversationId) {
                            return {
                                ...c,
                                messages: c.messages.map(m => {
                                    if (m.id === messageId && m.modelOutputs?.[modelId]) {
                                        const outputs = { ...m.modelOutputs };
                                        const resps = [...outputs[modelId]!.responses];
                                        const activeIdx = outputs[modelId]!.activeResponseIndex;
                                        resps[activeIdx] = { ...resps[activeIdx], liveStatus };
                                        outputs[modelId] = { ...outputs[modelId]!, responses: resps };
                                        return { ...m, modelOutputs: outputs };
                                    }
                                    return m;
                                })
                            };
                        }
                        return c;
                    }));
                }
            );
            
            const streamTimeTakenMs = Date.now() - startTime;
            const regenConvoId = activeConversationId;

            // Finalize immediately without blocking on follow-up generation
            setConversations(prev => prev.map(c => {
                if (c.id === regenConvoId) {
                    return {
                        ...c,
                        messages: c.messages.map(m => {
                            if (m.id === messageId) {
                                const outputs = { ...m.modelOutputs };
                                if (outputs[modelId]) {
                                    const resps = [...outputs[modelId]!.responses];
                                    const activeIdx = outputs[modelId]!.activeResponseIndex;
                                    resps[activeIdx] = {
                                        ...resps[activeIdx],
                                        status: 'complete',
                                        liveStatus: undefined,
                                        metadata: { ...resps[activeIdx].metadata!, timeTakenMs: streamTimeTakenMs },
                                    };
                                    outputs[modelId] = { ...outputs[modelId]!, responses: resps };
                                }
                                return { ...m, modelOutputs: outputs };
                            }
                            return m;
                        })
                    };
                }
                return c;
            }));

            if (!isConversationStopped(regenConvoId) && fullContent.trim()) {
                const userPrompt = messagesForContext[messagesForContext.length - 1]?.content.join('\n') || '';
                const capturedContent = fullContent;
                void generateFollowUpSuggestions(userPrompt, capturedContent, apiKeys, modelId)
                    .then((followUpSuggestions) => {
                        if (followUpSuggestions.length === 0) return;
                        setConversations(prev => prev.map(c => {
                            if (c.id === regenConvoId) {
                                return {
                                    ...c,
                                    messages: c.messages.map(m => {
                                        if (m.id === messageId && m.modelOutputs?.[modelId]) {
                                            const outputs = { ...m.modelOutputs };
                                            const resps = [...outputs[modelId]!.responses];
                                            const activeIdx = outputs[modelId]!.activeResponseIndex;
                                            resps[activeIdx] = {
                                                ...resps[activeIdx],
                                                followUpSuggestions,
                                            };
                                            outputs[modelId] = { ...outputs[modelId]!, responses: resps };
                                            return { ...m, modelOutputs: outputs };
                                        }
                                        return m;
                                    })
                                };
                            }
                            return c;
                        }));
                    })
                    .catch((e) => console.error(e));
            }

        } catch (e) {
            console.error(e);
            showToast({ message: 'Regeneration failed', type: 'error' });
        } finally {
             setGeneratingConversations(prev => {
                const next = new Set(prev);
                next.delete(activeConversationId);
                return next;
            });
        }
    }, [activeConversationId, conversations, apiKeys, userName, showToast, mcpTools]);

    const handleEditMessage = useCallback(async (messageId: string, newContent: string, activeModels: ModelId[]) => {
        if (!activeConversationId) return;
        const conversation = conversations.find(c => c.id === activeConversationId);
        if (!conversation) return;

        const messageIndex = conversation.messages.findIndex(m => m.id === messageId);
        if (messageIndex === -1) return;

        // 1. Update User Message with new version
        setConversations(prev => prev.map(c => {
            if (c.id === activeConversationId) {
                return {
                    ...c,
                    messages: c.messages.map((m, i) => {
                        if (i === messageIndex) {
                            return { 
                                ...m, 
                                content: [...m.content, newContent], 
                                activeVersionIndex: m.content.length // point to the new one (index is length before push, but since we create new array it is length)
                            };
                        }
                        return m;
                    })
                };
            }
            return c;
        }));

        // 2. Check if there is a next message (Model) to regenerate
        const nextMessageIndex = messageIndex + 1;
        let modelMessageId: string;
        let isNewModelMessage = false;

        if (nextMessageIndex < conversation.messages.length && conversation.messages[nextMessageIndex].role === Role.Model) {
            modelMessageId = conversation.messages[nextMessageIndex].id;
        } else {
            // If no next message (e.g. last user message edit), create one
            modelMessageId = simpleUuid();
            isNewModelMessage = true;
            const initialModelOutputs: Record<ModelId, ModelOutput> = {};
            activeModels.forEach(modelId => {
                initialModelOutputs[modelId] = {
                    responses: [{ content: [], status: 'generating', metadata: { timeTakenMs: 0, modelId } }],
                    activeResponseIndex: 0
                };
            });
            
            const newModelMessage: Message = {
                id: modelMessageId,
                role: Role.Model,
                content: [],
                modelOutputs: initialModelOutputs,
                timestamp: Date.now()
            };

            setConversations(prev => prev.map(c => {
                if (c.id === activeConversationId) {
                    return { ...c, messages: [...c.messages, newModelMessage] };
                }
                return c;
            }));
        }

        stopGenerationRef.current = false;
        stoppedConversationsRef.current.delete(activeConversationId);
        setGeneratingConversations(prev => new Set(prev).add(activeConversationId));

        await Promise.all(activeModels.map(async (modelId) => {
            // Prepare state for this model
            if (!isNewModelMessage) {
                setConversations(prev => prev.map(c => {
                    if (c.id === activeConversationId) {
                        const msgs = [...c.messages];
                        const modelMsg = { ...msgs[nextMessageIndex] };
                        const outputs = { ...modelMsg.modelOutputs };
                        const currentOutput = outputs[modelId] || { responses: [], activeResponseIndex: -1 };
                        
                        const newResponses = [...currentOutput.responses, {
                            content: [],
                            status: 'generating' as const,
                            metadata: { timeTakenMs: 0, modelId }
                        }];
                        
                        outputs[modelId] = {
                            responses: newResponses,
                            activeResponseIndex: newResponses.length - 1
                        };
                        modelMsg.modelOutputs = outputs;
                        msgs[nextMessageIndex] = modelMsg;
                        return { ...c, messages: msgs };
                    }
                    return c;
                }));
            }

            // Construct context for edit
            const preContext = conversation.messages.slice(0, messageIndex);
            const userMsg = conversation.messages[messageIndex];
            // Use synthetic message with ONLY the new content for context building to be accurate
            const syntheticUserMsg = { ...userMsg, content: [newContent] }; 
            const messagesForContext = [...preContext, syntheticUserMsg];

            const { finalConfig, promptContext, useWebSearch } = buildPromptContext(
                conversation,
                messagesForContext,
                conversation.useRAG || false,
                true,
                userName,
                undefined,
                mcpTools
            );

            const startTime = Date.now();
            let fullContent = '';

            try {
                await generateContentStream(
                    messagesForContext,
                    modelId,
                    apiKeys,
                    (chunk) => {
                        fullContent += chunk;
                        setConversations(prev => prev.map(c => {
                            if (c.id === activeConversationId) {
                                const targetMsgIndex = c.messages.findIndex(m => m.id === modelMessageId);
                                if (targetMsgIndex === -1) return c;

                                const msgs = [...c.messages];
                                const m = { ...msgs[targetMsgIndex] };
                                const outputs = { ...m.modelOutputs };
                                
                                if (outputs[modelId]) {
                                    const resps = [...outputs[modelId]!.responses];
                                    const activeIdx = outputs[modelId]!.activeResponseIndex;
                                    resps[activeIdx] = { 
                                        ...resps[activeIdx], 
                                        content: [fullContent],
                                        promptContext 
                                    };
                                    outputs[modelId] = { ...outputs[modelId]!, responses: resps };
                                }
                                m.modelOutputs = outputs;
                                msgs[targetMsgIndex] = m;
                                return { ...c, messages: msgs };
                            }
                            return c;
                        }));
                    },
                    (error) => showToast({ message: error, type: 'error' }),
                    () => isConversationStopped(activeConversationId),
                    conversation.reasoningMode || 'direct',
                    finalConfig,
                    useWebSearch,
                    (rawSources) => {
                         const mappedSources = rawSources.map(s => {
                            if (s.web) return { title: s.web.title || 'Web Source', url: s.web.uri || '' };
                            return null;
                         }).filter((s): s is { title: string; url: string } => !!s && !!s.url);

                         if (mappedSources.length > 0) {
                             setConversations(prev => prev.map(c => {
                                 if (c.id === activeConversationId) {
                                     const targetMsgIndex = c.messages.findIndex(m => m.id === modelMessageId);
                                     if (targetMsgIndex === -1) return c;
                                     const msgs = [...c.messages];
                                     const m = { ...msgs[targetMsgIndex] };
                                     const outputs = { ...m.modelOutputs };
                                     if (outputs[modelId]) {
                                         const resps = [...outputs[modelId]!.responses];
                                         const activeIdx = outputs[modelId]!.activeResponseIndex;
                                         const existing = resps[activeIdx].sources || [];
                                         const unique = Array.from(new Map([...existing, ...mappedSources].map(s => [s.url, s])).values());
                                         resps[activeIdx] = { ...resps[activeIdx], sources: unique };
                                         outputs[modelId] = { ...outputs[modelId]!, responses: resps };
                                     }
                                     m.modelOutputs = outputs;
                                     msgs[targetMsgIndex] = m;
                                     return { ...c, messages: msgs };
                                 }
                                 return c;
                             }));
                         }
                    },
                    mcpTools,
                    (traceStep) => {
                        setConversations(prev => prev.map(c => {
                            if (c.id === activeConversationId) {
                                const targetMsgIndex = c.messages.findIndex(m => m.id === modelMessageId);
                                if (targetMsgIndex === -1) return c;
                                const msgs = [...c.messages];
                                const m = { ...msgs[targetMsgIndex] };
                                const outputs = { ...m.modelOutputs };
                                if (outputs[modelId]) {
                                    const resps = [...outputs[modelId]!.responses];
                                    const activeIdx = outputs[modelId]!.activeResponseIndex;
                                    const existingSteps = resps[activeIdx].agenticTrace?.steps || [];
                                    resps[activeIdx] = {
                                        ...resps[activeIdx],
                                        promptContext,
                                        agenticTrace: { steps: [...existingSteps, traceStep] },
                                    };
                                    outputs[modelId] = { ...outputs[modelId]!, responses: resps };
                                }
                                m.modelOutputs = outputs;
                                msgs[targetMsgIndex] = m;
                                return { ...c, messages: msgs };
                            }
                            return c;
                        }));
                    },
                    (liveStatus) => {
                        setConversations(prev => prev.map(c => {
                            if (c.id === activeConversationId) {
                                const targetMsgIndex = c.messages.findIndex(m => m.id === modelMessageId);
                                if (targetMsgIndex === -1) return c;
                                const msgs = [...c.messages];
                                const m = { ...msgs[targetMsgIndex] };
                                const outputs = { ...m.modelOutputs };
                                if (outputs[modelId]) {
                                    const resps = [...outputs[modelId]!.responses];
                                    const activeIdx = outputs[modelId]!.activeResponseIndex;
                                    resps[activeIdx] = { ...resps[activeIdx], liveStatus };
                                    outputs[modelId] = { ...outputs[modelId]!, responses: resps };
                                }
                                m.modelOutputs = outputs;
                                msgs[targetMsgIndex] = m;
                                return { ...c, messages: msgs };
                            }
                            return c;
                        }));
                    }
                );

                // Finalize
                setConversations(prev => prev.map(c => {
                    if (c.id === activeConversationId) {
                        const targetMsgIndex = c.messages.findIndex(m => m.id === modelMessageId);
                        if (targetMsgIndex === -1) return c;
                        const msgs = [...c.messages];
                        const m = { ...msgs[targetMsgIndex] };
                        const outputs = { ...m.modelOutputs };
                        if (outputs[modelId]) {
                            const resps = [...outputs[modelId]!.responses];
                            const activeIdx = outputs[modelId]!.activeResponseIndex;
                            resps[activeIdx] = { 
                                ...resps[activeIdx], 
                                status: 'complete',
                                metadata: { ...resps[activeIdx].metadata!, timeTakenMs: Date.now() - startTime }
                            };
                            outputs[modelId] = { ...outputs[modelId]!, responses: resps };
                        }
                        m.modelOutputs = outputs;
                        msgs[targetMsgIndex] = m;
                        return { ...c, messages: msgs };
                    }
                    return c;
                }));

            } catch (e) {
                console.error(e);
                showToast({ message: 'Generation failed during edit', type: 'error' });
            }
        }));

        setGeneratingConversations(prev => {
            const next = new Set(prev);
            next.delete(activeConversationId);
            return next;
        });

    }, [activeConversationId, conversations, apiKeys, userName, showToast, mcpTools]);

    const handleDeleteMessage = useCallback((messageId: string) => {
        setConversations(prev => prev.map(c => {
            if (c.id === activeConversationId) {
                return { ...c, messages: c.messages.filter(m => m.id !== messageId) };
            }
            return c;
        }));
    }, [activeConversationId]);

    // Memory
    const handleAddMemory = (content: string, type: MemoryType) => {
        if (!activeConversationId) return;
        setConversations(prev => prev.map(c => {
            if (c.id === activeConversationId) {
                const newMemories = [...(c.memories || []), { id: simpleUuid(), content, type, timestamp: Date.now() }];
                return { ...c, memories: newMemories };
            }
            return c;
        }));
        showToast({ message: 'Memory added.', type: 'success' });
    };

    const handleUpdateMemory = (id: string, newContent: string) => {
        if (!activeConversationId) return;
        setConversations(prev => prev.map(c => {
            if (c.id === activeConversationId) {
                return {
                    ...c,
                    memories: c.memories?.map(m => m.id === id ? { ...m, content: newContent } : m)
                };
            }
            return c;
        }));
    };

    const handleDeleteMemory = (id: string) => {
        if (!activeConversationId) return;
        setConversations(prev => prev.map(c => {
            if (c.id === activeConversationId) {
                return {
                    ...c,
                    memories: c.memories?.filter(m => m.id !== id)
                };
            }
            return c;
        }));
    };

    const handleAiMemorize = async (content: string) => {
        if (!activeConversationId) return;
        try {
            const summary = await summarizeForMemory(content, apiKeys);
            handleAddMemory(summary, 'pinned');
        } catch (e) {
            showToast({ message: 'Failed to generate memory.', type: 'error' });
        }
    };

    const handleGenerateLongTermMemory = async () => {
        if (!activeConversationId || !activeConversation) return;
        setIsGeneratingMemory(true);
        try {
            const { summary, entities } = await generateSummaryAndEntities(activeConversation.messages, apiKeys);
            const coveredCount = activeConversation.messages.length;
            setConversations(prev => prev.map(c => c.id === activeConversationId ? { ...c, longTermSummary: summary, entities, summaryCoveredCount: coveredCount } : c));
            showToast({ message: 'Memory updated.', type: 'success' });
        } catch (e) {
            showToast({ message: 'Failed to generate memory.', type: 'error' });
        } finally {
            setIsGeneratingMemory(false);
        }
    };

    // Canvas
    const handleUpdateCanvas = (blocks: CanvasBlock[]) => {
        if (!activeConversationId) return;
        setConversations(prev => prev.map(c => c.id === activeConversationId ? { ...c, canvasState: { blocks } } : c));
    };

    const handleAddToCanvas = (content: string, type: CanvasBlockType) => {
        if (!activeConversationId) return;
        setConversations(prev => prev.map(c => c.id === activeConversationId ? { ...c, canvasState: { blocks: [...(c.canvasState?.blocks || []), { id: simpleUuid(), type, content }] } } : c));
        showToast({ message: 'Added to Canvas', type: 'success' });
    };

    const handleCanvasAiAction = async (prompt: string, onChunk: (chunk: string) => void, activeModels: ModelId[]) => {
        if (activeModels.length === 0) return;
        // Use the first active model for canvas actions
        await generateContentStream(
            [{ id: 'canvas-prompt', role: Role.User, content: [prompt] }],
            activeModels[0],
            apiKeys,
            onChunk,
            (err) => showToast({ message: err, type: 'error' }),
            () => false, // Canvas AI generally isn't stoppable in this simple implementation
            'direct',
            getDefaultModelConfig(userName)
        );
    };

    // Automations: run every enabled "On Document Upload" workflow against the extracted text.
    const runUploadWorkflows = (convoId: string, docName: string, text: string) => {
        for (const wf of workflowsForTrigger(workflows, 'trigger_document_upload')) {
            showToast({ message: `Running workflow "${wf.name}" on ${docName}...`, type: 'info' });
            void runWorkflow(wf, { label: docName, text }, {
                summarize: (t) => summarizeForMemory(t, apiKeys, 'Summarize the following document. Start with a one-sentence overview, then 3 to 6 bullet points covering the key points, decisions and numbers.'),
                extractEntities: (t) => extractEntitiesFromText(t, apiKeys),
                appendToCanvas: (blocks) => setConversations(prev => prev.map(c => c.id === convoId
                    ? { ...c, canvasState: { blocks: [...(c.canvasState?.blocks || []), ...blocks.map(b => ({ ...b, id: simpleUuid() }))] } }
                    : c)),
            }).then(run => {
                onWorkflowRun?.(wf.id, run);
                const failed = run.steps.find(st => !st.ok);
                showToast(failed
                    ? { message: `Workflow "${wf.name}" failed: ${failed.detail}`, type: 'error' }
                    : { message: `Workflow "${wf.name}" finished (${run.steps.length} step${run.steps.length === 1 ? '' : 's'}).`, type: 'success' });
            });
        }
    };

    // RAG
    const handleUploadDocuments = (files: File[]) => {
        if (!activeConversationId) return;
        const targetConvoId = activeConversationId;
        const newDocs: RAGDocument[] = files.map(f => ({
            id: simpleUuid(),
            name: f.name,
            size: f.size,
            type: f.type,
            status: 'processing',
            uploadDate: Date.now(),
        }));
        setConversations(prev => prev.map(c => c.id === targetConvoId ? { ...c, ragDocuments: [...(c.ragDocuments || []), ...newDocs] } : c));

        files.forEach((file, idx) => {
            const docId = newDocs[idx].id;
            const finalizeDoc = (extracted?: string, error?: string) => {
                // Only mark "ready" when there is text the model can actually use.
                const usable = Boolean(extracted && extracted.trim());
                if (usable) runUploadWorkflows(targetConvoId, file.name, extracted!);
                setConversations(prev =>
                    prev.map(c =>
                        c.id === targetConvoId
                            ? {
                                  ...c,
                                  ragDocuments: (c.ragDocuments || []).map(d =>
                                      d.id === docId
                                          ? { ...d, status: usable ? 'ready' as const : 'error' as const, content: usable ? extracted : undefined, error: usable ? undefined : error }
                                          : d
                                  ),
                              }
                            : c
                    )
                );
            };

            extractDocumentText(file)
                .then(text => finalizeDoc(text))
                .catch(err => {
                    const reason = err instanceof DocumentExtractionError ? err.message : 'Could not read the file.';
                    if (!(err instanceof DocumentExtractionError)) console.error('Document extraction failed', err);
                    showToast({ message: `"${file.name}": ${reason}`, type: 'error' });
                    finalizeDoc(undefined, reason);
                });
        });
    };

    const handleDeleteDocument = (id: string) => {
        if (!activeConversationId) return;
        setConversations(prev => prev.map(c => c.id === activeConversationId ? { ...c, ragDocuments: c.ragDocuments?.filter(d => d.id !== id) } : c));
    };

    const handleReindexDocument = (id: string) => {
        // Text is extracted once at upload and the original file isn't kept, so there is nothing to re-index.
        void id;
        showToast({ message: 'Documents are indexed when uploaded. To refresh one, delete it and upload the new version.', type: 'info' });
    };

    const handleSetReasoningMode = (mode: ReasoningMode) => {
        if (activeConversationId) handleUpdateConversation(activeConversationId, { reasoningMode: mode });
    };

    const handleSetUseRAG = (enabled: boolean) => {
        if (activeConversationId) handleUpdateConversation(activeConversationId, { useRAG: enabled });
    };

    const handleUserVersionChange = (messageId: string, newVersionIndex: number) => {
        if (!activeConversationId) return;
        setConversations(prev => prev.map(c => {
            if (c.id === activeConversationId) {
                const msgIndex = c.messages.findIndex(m => m.id === messageId);
                if (msgIndex === -1) return c;

                const newMessages = [...c.messages];
                
                // 1. Update User Message
                newMessages[msgIndex] = { ...newMessages[msgIndex], activeVersionIndex: newVersionIndex };

                // 2. Sync Next Model Message (smart branching)
                const nextMsgIndex = msgIndex + 1;
                if (nextMsgIndex < newMessages.length) {
                    const nextMsg = newMessages[nextMsgIndex];
                    if (nextMsg.role === Role.Model && nextMsg.modelOutputs) {
                        const updatedOutputs = { ...nextMsg.modelOutputs };
                        let hasChanges = false;
                        
                        Object.keys(updatedOutputs).forEach(modelId => {
                            const output = updatedOutputs[modelId];
                            if (output) {
                                const targetIndex = Math.min(newVersionIndex, output.responses.length - 1);
                                if (output.activeResponseIndex !== targetIndex) {
                                    updatedOutputs[modelId] = {
                                        ...output,
                                        activeResponseIndex: Math.max(0, targetIndex)
                                    };
                                    hasChanges = true;
                                }
                            }
                        });
                        
                        if (hasChanges) {
                            newMessages[nextMsgIndex] = { ...nextMsg, modelOutputs: updatedOutputs };
                        }
                    }
                }

                return { ...c, messages: newMessages };
            }
            return c;
        }));
    };

    return {
        conversations,
        activeConversationId,
        activeConversation,
        handleNewChat,
        handleUpdateConversation,
        handleSendMessage,
        handleRegenerate,
        handleEditMessage,
        handleDeleteMessage,
        handleAddMemory,
        handleUpdateMemory,
        handleDeleteMemory,
        handleAiMemorize,
        handleSetReasoningMode,
        handleSetUseRAG,
        handleUpdateCanvas,
        handleAddToCanvas,
        handleCanvasAiAction,
        handleGenerateLongTermMemory,
        isGeneratingMemory,
        handleUploadDocuments,
        handleDeleteDocument,
        handleReindexDocument,
        folders,
        handleAddFolder,
        handleRenameFolder,
        handleDeleteFolder,
        handleToggleFolder,
        handleMoveConversationToFolder,
        generatingConversations,
        setActiveConversationId,
        handleRenameConversation,
        handleTogglePinConversation,
        handleDuplicateConversation,
        handleBranchConversation,
        handleCopyConversationTranscript,
        handleExportConversationMarkdown,
        handleDeleteConversation,
        getDefaultModelConfig,
        stopGenerationRef,
        handleStopGeneration,
        handleUserVersionChange
    };
};