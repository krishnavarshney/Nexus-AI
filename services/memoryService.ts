import { type Message, Role, ApiKeys, ModelId, ModelConfig } from '../types';
import { generateContent } from './llmService';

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

    const conversationText = messages
        .map(m => `${m.role}: ${m.content.join('\n')}`)
        .join('\n\n');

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
${text.substring(0, 4000)}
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