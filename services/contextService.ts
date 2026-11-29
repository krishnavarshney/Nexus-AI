
import { type PromptContext } from '../types';
import { encode } from 'gpt-tokenizer';

// Use gpt-tokenizer for accurate token counts, with a fallback for robustness.
const estimateTokens = (text: string): number => {
    try {
        return encode(text || '').length;
    } catch (e) {
        console.warn('gpt-tokenizer failed, falling back to estimation', e);
        return Math.ceil((text || '').length / 4);
    }
};

export interface TokenEstimate {
    name: string;
    tokens: number;
}

export const estimateTokensForContext = (context: PromptContext): Record<string, number> & { Total: number } => {
    const estimates: Record<string, number> = {};
    estimates['System Instructions'] = estimateTokens(context.systemInstruction);
    if (context.longTermSummary) {
        estimates['Long-Term Memory'] = estimateTokens(context.longTermSummary);
    }
    if (context.pinnedMemories && context.pinnedMemories.length > 0) {
        estimates['Pinned Memories'] = estimateTokens(context.pinnedMemories.join('\n'));
    }
    if (context.retrievedDocuments && context.retrievedDocuments.length > 0) {
        estimates['Retrieved Documents'] = estimateTokens(context.retrievedDocuments.map(d => d.content).join('\n'));
    }
    if (context.usedTools && context.usedTools.length > 0) {
        estimates['Tool Definitions'] = estimateTokens(context.usedTools.map(t => `${t.name}: ${t.description}`).join('\n'));
    }
    if (context.shortTermHistory && context.shortTermHistory.length > 0) {
        estimates['Short-Term Memory'] = estimateTokens(context.shortTermHistory.map(m => m.content.join('\n')).join('\n'));
    }
    estimates['Current Prompt'] = estimateTokens(context.finalUserPrompt);

    const total = Object.values(estimates).reduce((sum, val) => sum + val, 0);
    
    return { ...estimates, Total: total };
};