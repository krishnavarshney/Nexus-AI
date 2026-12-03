import { type Message, type ModelId, Role } from '../types';

/**
 * Context-window management.
 *
 * Every provider call goes through `fitHistoryToContext`, which keeps the newest messages
 * that fit in a per-model token budget and drops the oldest. Dropped messages are covered
 * by the conversation's rolling summary (see `useConversations`), which is injected into
 * the system prompt.
 *
 * Token counts are estimated (≈3.5 chars/token, deliberately conservative) rather than
 * tokenized: exact counts differ per provider anyway, and tokenizing a long history on
 * every send would block the UI thread.
 */

const CHARS_PER_TOKEN = 3.5;
const PER_MESSAGE_OVERHEAD_TOKENS = 6;

/** Hard ceiling on history sent per turn, even for 1M-context models: past this, cost and latency climb with little benefit. */
export const MAX_HISTORY_TOKENS = 120_000;
/** Share of the model's window history may use; the rest is for system prompt, documents and the reply. */
const HISTORY_SHARE_OF_WINDOW = 0.6;

export const estimateTokens = (text: string): number => Math.ceil((text || '').length / CHARS_PER_TOKEN);

/** Text of a message as the given model would see it. Model replies live in `modelOutputs`, not `content`. */
export const getMessageText = (message: Message, modelId?: ModelId): string => {
    if (message.role !== Role.Model) return message.content.join('\n');
    if (!message.modelOutputs) return message.content.join('\n');
    const pick = (modelId && message.modelOutputs[modelId])
        || Object.values(message.modelOutputs).find(o => o && o.responses[o.activeResponseIndex]);
    const response = pick?.responses[pick.activeResponseIndex];
    return response?.content.join('\n') || '';
};

export const estimateMessageTokens = (message: Message, modelId?: ModelId): number =>
    estimateTokens(getMessageText(message, modelId)) + PER_MESSAGE_OVERHEAD_TOKENS;

// Filled by useModelCatalog from the static + live-discovered model list, so this module
// stays free of React/registry imports.
const knownContextLengths = new Map<string, number>();

export const registerModelContextLengths = (models: Array<{ id: string; contextLength?: number }>): void => {
    for (const m of models) {
        if (typeof m.contextLength === 'number' && m.contextLength > 0) knownContextLengths.set(m.id, m.contextLength);
    }
};

/** Best-known context window for a model id, falling back to conservative per-provider defaults. */
export const getModelContextLength = (modelId: ModelId): number => {
    const known = knownContextLengths.get(modelId);
    if (known && known > 0) return known;
    if (modelId.startsWith('gemini')) return 1_000_000;
    if (modelId.startsWith('anthropic/')) return 200_000;
    if (modelId.startsWith('openai/')) return 128_000;
    // Ollama truncates silently at its num_ctx (often 4–8K), so stay small.
    if (modelId.startsWith('ollama/')) return 8_192;
    // Unknown OpenRouter models: assume a modest window rather than risk a hard error.
    return 32_000;
};

export const getHistoryTokenBudget = (modelId: ModelId, systemInstruction = ''): number => {
    const windowBudget = Math.floor(getModelContextLength(modelId) * HISTORY_SHARE_OF_WINDOW);
    const budget = Math.min(MAX_HISTORY_TOKENS, windowBudget) - estimateTokens(systemInstruction);
    // Never go below a floor that still holds the current turn plus a little context.
    return Math.max(budget, 2_000);
};

export interface FittedHistory {
    messages: Message[];
    /** How many of the oldest messages were left out. */
    droppedCount: number;
    estimatedTokens: number;
}

/**
 * Keep the newest messages that fit in the model's budget. The last message (the current
 * prompt) is always kept. The result always starts with a user turn, since Anthropic
 * rejects histories that open with an assistant message and Gemini expects user-first.
 */
export const fitHistoryToContext = (
    messages: Message[],
    modelId: ModelId,
    systemInstruction = '',
): FittedHistory => {
    if (messages.length === 0) return { messages, droppedCount: 0, estimatedTokens: 0 };

    const budget = getHistoryTokenBudget(modelId, systemInstruction);
    let used = estimateMessageTokens(messages[messages.length - 1], modelId);
    let start = messages.length - 1;

    for (let i = messages.length - 2; i >= 0; i--) {
        const cost = estimateMessageTokens(messages[i], modelId);
        if (used + cost > budget) break;
        used += cost;
        start = i;
    }

    while (start < messages.length - 1 && messages[start].role !== Role.User) {
        used -= estimateMessageTokens(messages[start], modelId);
        start++;
    }

    return { messages: messages.slice(start), droppedCount: start, estimatedTokens: used };
};

export const buildTruncationNotice = (droppedCount: number, hasSummary: boolean): string =>
    `\n\n**Context note:** The ${droppedCount} earliest message${droppedCount === 1 ? ' of this conversation is' : 's of this conversation are'} not included because of context-window limits.` +
    (hasSummary
        ? ' The conversation summary above covers them; rely on it for earlier details.'
        : ' If the user refers to something you cannot see, say so and ask them to restate it.');
