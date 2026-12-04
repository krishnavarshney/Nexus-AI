import { type Message, Role, ApiKeys, ModelId, ModelConfig } from '../types';
import { generateContent } from './llmService';
import { getMessageText } from './contextWindow';

// Upper bound on transcript text sent to helper summarization calls.
const MAX_SUMMARY_INPUT_CHARS = 120_000;

const transcriptOf = (messages: Message[]): string => {
    const text = messages
        .map(m => ({ role: m.role === Role.User ? 'User' : 'Assistant', text: getMessageText(m).trim() }))
        .filter(m => m.text)
        .map(m => `${m.role}: ${m.text}`)
        .join('\n\n');
    // Keep the most recent part if it is too long.
    return text.length > MAX_SUMMARY_INPUT_CHARS ? text.slice(-MAX_SUMMARY_INPUT_CHARS) : text;
};

const FAST_GEMINI_HELPER_MODEL: ModelId = 'gemini-3.1-flash-lite';

const selectModelForTask = (_apiKeys: ApiKeys): ModelId | null => {
    // Use ultra-low-latency Gemini Flash Lite for background structured helper tasks
    return FAST_GEMINI_HELPER_MODEL;
};

const selectFastHelperModel = (modelId?: ModelId): ModelId => {
    if (!modelId || modelId.startsWith('gemini')) {
        return FAST_GEMINI_HELPER_MODEL;
    }
    return modelId;
};

// Helper for robust JSON parsing
function robustJsonParse(jsonString: string) {
    let cleanedJson = jsonString.trim();
    // Match markdown code block and extract JSON content
    const jsonMatch = cleanedJson.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (jsonMatch && jsonMatch[1]) {
        cleanedJson = jsonMatch[1];
    } else {
        // If no markdown block, try to find the first '{' or '['
        const firstBracket = cleanedJson.indexOf('{');
        const firstSquare = cleanedJson.indexOf('[');
        
        let start = -1;
        if (firstBracket === -1) {
            start = firstSquare;
        } else if (firstSquare === -1) {
            start = firstBracket;
        } else {
            start = Math.min(firstBracket, firstSquare);
        }

        if (start > -1) {
            const lastBracket = cleanedJson.lastIndexOf('}');
            const lastSquare = cleanedJson.lastIndexOf(']');
            const end = Math.max(lastBracket, lastSquare);

            if (end > start) {
                cleanedJson = cleanedJson.substring(start, end + 1);
            }
        }
    }
    return JSON.parse(cleanedJson);
}

export const generateSummaryAndEntities = async (
    messages: Message[],
    apiKeys: ApiKeys
): Promise<{ summary: string; entities: string[] }> => {
    const model = selectModelForTask(apiKeys);
    if (!model) throw new Error("No suitable API key found for memory generation.");

    // Previously used m.content, which is empty for AI replies (they live in modelOutputs),
    // so summaries only ever saw the user's side of the conversation.
    const conversationText = transcriptOf(messages);

    const prompt = `Based on the following conversation, provide a concise one-paragraph summary and a list of up to 7 key entities (people, places, topics).

Conversation:
---
${conversationText}
---

Your response MUST be a single, valid JSON object with two keys: "summary" (string) and "entities" (an array of strings). Do not include any preamble, explanation, or markdown formatting.`;

    const schema = {
        type: 'OBJECT',
        properties: {
            summary: { type: 'STRING' },
            entities: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['summary', 'entities'],
    };

    const config: ModelConfig = {
        temperature: 0.2,
        topP: 1,
        topK: 32,
        systemInstruction: 'You are an expert at summarizing conversations and extracting key information. You always respond with only a valid JSON object.',
    };

    let responseJson = '';
    try {
        responseJson = await generateContent(
            [{ id: 'summary-prompt', role: Role.User, content: [prompt] }],
            model,
            apiKeys,
            config,
            schema
        );

        const parsed = robustJsonParse(responseJson);
        return {
            summary: parsed.summary || '',
            entities: parsed.entities || [],
        };
    } catch (e) {
        console.error("Failed to parse summary/entities JSON:", e);
        console.error("Raw response from LLM:", responseJson);
        throw new Error("Failed to generate structured memory from the conversation.");
    }
};

export const summarizeForMemory = async (
    content: string,
    apiKeys: ApiKeys,
    customPrompt?: string,
): Promise<string> => {
    const model = selectModelForTask(apiKeys);
    if (!model) throw new Error("No suitable API key found for memory generation.");

    const prompt = `${customPrompt || 'Summarize the following text into a concise, single sentence suitable for use as a "memory" for an AI. Focus on the core fact or instruction.'}

Text to summarize:
---
${content}
---

Return only the summarized text.`;
    
    const config: ModelConfig = {
        temperature: 0.3,
        topP: 1,
        topK: 32,
        systemInstruction: 'You are an expert at concisely summarizing text.',
    };
    
    const summary = await generateContent(
        [{ id: 'summarize-prompt', role: Role.User, content: [prompt] }],
        model,
        apiKeys,
        config
    );

    return summary.trim();
};

export const extractEntitiesFromText = async (
    text: string,
    apiKeys: ApiKeys
): Promise<string[]> => {
    const model = selectModelForTask(apiKeys);
    if (!model) return []; // Fail silently if no key

    const prompt = `Extract the key entities (people, places, organizations, topics) from the following text. List up to 5 of the most important entities.

Text:
---
${text.substring(0, 20000)}
---

Your response MUST be a single, valid JSON array of strings. Do not include any preamble, explanation, or markdown formatting. For example: ["React", "TypeScript", "Tailwind CSS"]`;

    const schema = {
        type: 'ARRAY',
        items: { type: 'STRING' },
    };
    
    const config: ModelConfig = {
        temperature: 0.1,
        topP: 1,
        topK: 32,
        systemInstruction: 'You are an expert at named-entity recognition. You always respond with only a valid JSON array.',
    };
    
    let responseJson = '';
    try {
        responseJson = await generateContent(
            [{ id: 'extract-prompt', role: Role.User, content: [prompt] }],
            model,
            apiKeys,
            config,
            schema
        );
        const parsed = robustJsonParse(responseJson);
        if (Array.isArray(parsed)) {
            return parsed.map(String);
        }
        return [];
    } catch (e) {
        console.error("Failed to parse entities JSON:", e);
        console.error("Raw response from LLM:", responseJson);
        return []; // Fail silently
    }
};

export const generateConversationTitle = async (
    userPrompt: string,
    modelResponse: string,
    apiKeys: ApiKeys,
    modelId?: ModelId
): Promise<string> => {
    const model = selectFastHelperModel(modelId);
    if (!model) return "New Chat"; // Fallback

    const prompt = `Generate a short, descriptive title (5 words or less) for a conversation that starts with this exchange:

User: "${userPrompt.substring(0, 200)}"
AI: "${modelResponse.substring(0, 300)}"

The title should capture the main topic of the conversation. Return only the title text.`;
    
    const config: ModelConfig = {
        temperature: 0.5,
        topP: 1,
        topK: 40,
        systemInstruction: 'You are an expert at creating concise, descriptive titles.',
    };

    try {
        const title = await generateContent(
            [{ id: 'title-prompt', role: Role.User, content: [prompt] }],
            model,
            apiKeys,
            config
        );
        // Clean up title, remove quotes
        return title.trim().replace(/^"|"$/g, '').replace(/\.$/, '');
    } catch (e) {
        console.error("Failed to generate title:", e);
        return "New Chat"; // Fallback
    }
};

export const generateFollowUpSuggestions = async (
    userPrompt: string,
    modelResponse: string,
    apiKeys: ApiKeys,
    modelId?: ModelId
): Promise<string[]> => {
    const model = selectFastHelperModel(modelId);
    if (!model) return [];

    const prompt = `Based on the following user query and AI response, generate exactly 3 concise and insightful follow-up questions the user might ask next. The questions should be distinct and encourage deeper exploration of the topic.

User Query: "${userPrompt.substring(0, 300)}"
AI Response: "${modelResponse.substring(0, 500)}"

Return the response as a valid JSON array of strings. Each string should be a question. For example: ["What is the first step?", "How does that compare to X?", "Can you explain that in simpler terms?"]`;

    const schema = {
        type: 'ARRAY',
        items: { type: 'STRING' },
    };

    const config: ModelConfig = {
        temperature: 0.8,
        topP: 1,
        topK: 40,
        systemInstruction: 'You are an expert at anticipating user needs and suggesting relevant next steps in a conversation. You always respond with only a valid JSON array of strings.',
    };

    let responseJson = '';
    try {
        const schemaForModel = model.startsWith('gemini') ? schema : undefined;
        responseJson = await generateContent(
            [{ id: 'follow-up-prompt', role: Role.User, content: [prompt] }],
            model,
            apiKeys,
            config,
            schemaForModel
        );
        const parsed = robustJsonParse(responseJson);
        if (Array.isArray(parsed)) {
            return parsed.map(String).slice(0, 4); // Limit to max 4 suggestions
        }
        return [];
    } catch (e) {
        console.error("Failed to parse follow-up suggestions JSON:", e);
        console.error("Raw response for follow-ups:", responseJson);
        return []; // Fail silently
    }
};
/**
 * Fold messages that no longer fit in the context window into the running summary.
 * Returns the updated summary as plain text.
 */
export const rollConversationSummary = async (
    previousSummary: string | undefined,
    droppedMessages: Message[],
    apiKeys: ApiKeys
): Promise<string> => {
    // Fold the backlog in chunks, oldest first, so nothing is cut off by the input cap.
    let summary = previousSummary;
    for (const chunk of chunkByChars(droppedMessages, MAX_SUMMARY_INPUT_CHARS)) {
        summary = await foldIntoSummary(summary, chunk, apiKeys);
    }
    return (summary || '').trim();
};

const chunkByChars = (messages: Message[], maxChars: number): Message[][] => {
    const chunks: Message[][] = [];
    let current: Message[] = [];
    let size = 0;
    for (const m of messages) {
        const len = getMessageText(m).length + 16;
        if (current.length > 0 && size + len > maxChars) {
            chunks.push(current);
            current = [];
            size = 0;
        }
        current.push(m);
        size += len;
    }
    if (current.length > 0) chunks.push(current);
    return chunks;
};

const foldIntoSummary = async (
    previousSummary: string | undefined,
    droppedMessages: Message[],
    apiKeys: ApiKeys
): Promise<string> => {
    const model = selectModelForTask(apiKeys);
    if (!model) throw new Error('No model available for summarization.');

    const prompt = `You maintain the running memory of a long conversation between a user and an AI assistant. Older messages are being removed from the assistant's context window, so this summary is the only record of them.

${previousSummary?.trim() ? `Current summary:\n---\n${previousSummary.trim()}\n---\n\n` : ''}Messages being removed:
---
${transcriptOf(droppedMessages)}
---

Write the updated summary. Keep every decision, requirement, fact, name, number, code identifier and open question the assistant may need later. Drop greetings and filler. Use concise bullet points grouped by topic, at most about 400 words. Output only the summary.`;

    const config: ModelConfig = {
        temperature: 0.2,
        topP: 1,
        topK: 32,
        systemInstruction: 'You write dense, accurate conversation summaries. You never invent details.',
    };

    const summary = await generateContent(
        [{ id: 'roll-summary', role: Role.User, content: [prompt], activeVersionIndex: 0, timestamp: Date.now() } as Message],
        model,
        apiKeys,
        config
    );
    if (!summary.trim()) throw new Error('Empty summary returned.');
    return summary.trim();
};
