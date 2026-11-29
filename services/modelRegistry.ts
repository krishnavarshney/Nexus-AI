import React from 'react';
import { type DiscoveredModelPayload, type ModelDefinition } from '../types';
import {
  GeminiIcon,
  OpenAIIcon,
  AnthropicIcon,
  BotIcon,
  MetaIcon,
  MistralIcon,
  OllamaIcon,
  QwenIcon,
  DeepseekIcon,
  KimiIcon,
  OpenRouterIcon,
  NvidiaIcon,
} from '../components/Icons';

const STATIC_MODELS: ModelDefinition[] = [
  {
    id: 'gemini-4-hydrogen',
    provider: 'Google',
    name: 'Gemini 4 Flash',
    description: 'Google\'s fast, versatile flagship model with built-in reasoning and multimodal capabilities.',
    icon: React.createElement(GeminiIcon, { className: 'w-5 h-5' }),
    tags: ['Flagship', 'Fast', 'Multimodal'],
    contextLength: 1_048_576,
    isNew: true,
    source: 'builtin',
  },
  {
    id: 'gemini-3.1-flash-lite',
    provider: 'Google',
    name: 'Gemini 3.1 Flash Lite',
    description: 'Ultra-lightweight and responsive Gemini model optimized for low-latency everyday tasks.',
    icon: React.createElement(GeminiIcon, { className: 'w-5 h-5' }),
    tags: ['Compact', 'Low Latency'],
    contextLength: 1_048_576,
    source: 'builtin',
  },
  {
    id: 'anthropic/claude-sonnet-4-6',
    provider: 'Anthropic',
    name: 'Claude Sonnet 4.6',
    description: 'Anthropic\'s latest balanced flagship excelling at agentic coding, reasoning, and speed.',
    icon: React.createElement(AnthropicIcon, { className: 'w-5 h-5' }),
    tags: ['Coding', 'Balanced', 'Vision'],
    contextLength: 200_000,
    isNew: true,
    source: 'builtin',
  },
  {
    id: 'anthropic/claude-opus-4-6',
    provider: 'Anthropic',
    name: 'Claude Opus 4.6',
    description: 'Anthropic\'s most capable frontier model for deep multi-step reasoning and complex architecture.',
    icon: React.createElement(AnthropicIcon, { className: 'w-5 h-5' }),
    tags: ['Flagship', 'Deep Reasoning'],
    contextLength: 200_000,
    isNew: true,
    source: 'builtin',
  },
  {
    id: 'anthropic/claude-haiku-4-5',
    provider: 'Anthropic',
    name: 'Claude Haiku 4.5',
    description: 'Near-instant, cost-efficient Claude 4.5 model built for rapid workflows and sub-agents.',
    icon: React.createElement(AnthropicIcon, { className: 'w-5 h-5' }),
    tags: ['Fast', 'Compact'],
    contextLength: 200_000,
    source: 'builtin',
  },
  {
    id: 'openai/gpt-5',
    provider: 'OpenAI',
    name: 'GPT-5',
    description: 'OpenAI\'s frontier multimodal flagship unifying deep reasoning, coding, and writing.',
    icon: React.createElement(OpenAIIcon, { className: 'w-5 h-5' }),
    tags: ['Flagship', 'Multimodal', 'Reasoning'],
    contextLength: 400_000,
    isNew: true,
    source: 'builtin',
  },
  {
    id: 'openai/gpt-5-mini',
    provider: 'OpenAI',
    name: 'GPT-5 Mini',
    description: 'Fast, lightweight GPT-5 variant engineered for high-throughput everyday intelligence.',
    icon: React.createElement(OpenAIIcon, { className: 'w-5 h-5' }),
    tags: ['Fast', 'Compact'],
    contextLength: 400_000,
    isNew: true,
    source: 'builtin',
  },
  {
    id: 'openai/o4-mini',
    provider: 'OpenAI',
    name: 'o4-mini',
    description: 'Compact reasoning specialist optimized for math, code generation, and visual logic.',
    icon: React.createElement(OpenAIIcon, { className: 'w-5 h-5' }),
    tags: ['Reasoning', 'Fast'],
    contextLength: 200_000,
    isNew: true,
    source: 'builtin',
  },
  {
    id: 'openai/gpt-4.1',
    provider: 'OpenAI',
    name: 'GPT-4.1',
    description: 'Long-context OpenAI model tuned for precision instruction following and large codebases.',
    icon: React.createElement(OpenAIIcon, { className: 'w-5 h-5' }),
    tags: ['Coding', '1M Context'],
    contextLength: 1_047_576,
    source: 'builtin',
  },
];

export const formatContextLength = (contextLength?: number): string | null => {
  if (!contextLength || contextLength <= 0) return null;
  if (contextLength >= 1_000_000) {
    const m = contextLength / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M ctx`;
  }
  if (contextLength >= 1_000) {
    return `${Math.round(contextLength / 1_000)}K ctx`;
  }
  return `${contextLength} ctx`;
};

export const createModelIcon = (
  provider: string,
  modelId = '',
  className = 'w-5 h-5'
): React.ReactElement<{ className?: string }> => {
  const lowerProvider = provider.toLowerCase();
  const lowerId = modelId.toLowerCase();

  if (lowerProvider === 'google' || lowerId.startsWith('google/') || lowerId.startsWith('gemini')) {
    return React.createElement(GeminiIcon, { className });
  }
  if (lowerProvider === 'anthropic' || lowerId.includes('anthropic/') || lowerId.includes('claude')) {
    return React.createElement(AnthropicIcon, { className });
  }
  if (lowerProvider === 'openai' || lowerId.includes('openai/') || lowerId.includes('gpt-')) {
    return React.createElement(OpenAIIcon, { className });
  }
  if (lowerProvider === 'meta' || lowerId.includes('meta-llama') || lowerId.includes('llama')) {
    return React.createElement(MetaIcon, { className });
  }
  if (lowerProvider === 'mistral' || lowerId.includes('mistral') || lowerId.includes('mixtral')) {
    return React.createElement(MistralIcon, { className });
  }
  if (lowerProvider === 'qwen' || lowerId.includes('qwen')) {
    return React.createElement(QwenIcon, { className });
  }
  if (lowerProvider === 'deepseek' || lowerId.includes('deepseek')) {
    return React.createElement(DeepseekIcon, { className });
  }
  if (lowerProvider === 'moonshot ai' || lowerId.includes('moonshot') || lowerId.includes('kimi')) {
    return React.createElement(KimiIcon, { className });
  }
  if (lowerProvider === 'nvidia' || lowerId.includes('nvidia/') || lowerId.includes('nemotron')) {
    return React.createElement(NvidiaIcon, { className });
  }
  if (lowerProvider === 'ollama') {
    return React.createElement(OllamaIcon, { className });
  }
  if (lowerProvider === 'openrouter' || lowerId.startsWith('openrouter/')) {
    return React.createElement(OpenRouterIcon, { className });
  }
  return React.createElement(BotIcon, { className });
};

export const parseIntelligentModelName = (modelId: string): string => {
  let name = modelId.split('/').pop() || modelId;
  name = name.split(':')[0];

  let size = '';
  const sizeMatch = name.match(/(\d+(\.\d+)?)(b|m)/i);
  if (sizeMatch) {
    size = `(${sizeMatch[1]}${sizeMatch[3].toUpperCase()})`;
    name = name.replace(sizeMatch[0], '');
  }

  name = name.replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  const ignoredKeywords = ['instruct', 'chat', 'it', 'gguf', 'ggml', 'q4', 'q5', 'q8', 'km', 'ks', 'free'];
  const parts = name.split(' ').filter((p) => p && !ignoredKeywords.includes(p.toLowerCase()));

  const formattedName = parts
    .map((part) => {
      const knownNames: Record<string, string> = {
        gpt: 'GPT',
        qwen: 'Qwen',
        llama: 'Llama',
        mistral: 'Mistral',
        mixtral: 'Mixtral',
        gemma: 'Gemma',
        claude: 'Claude',
        kimi: 'Kimi',
        deepseek: 'DeepSeek',
        vl: 'VL',
        oss: 'OSS',
        maverick: 'Maverick',
        glm: 'GLM',
        grok: 'Grok',
      };
      const lowerPart = part.toLowerCase();
      if (knownNames[lowerPart]) return knownNames[lowerPart];
      if (part.match(/^[a-zA-Z]+(\d+)$/)) {
        return part.replace(/([a-zA-Z]+)(\d+)/, (_, p1, p2) => `${p1.charAt(0).toUpperCase() + p1.slice(1)} ${p2}`);
      }
      if (part.length <= 3 && part.match(/[a-zA-Z]/)) {
        return part.toUpperCase();
      }
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join(' ');

  return `${formattedName} ${size}`.trim();
};

export const getStaticModels = (): ModelDefinition[] => {
  return STATIC_MODELS;
};

export const hydrateDiscoveredModels = (payloads: DiscoveredModelPayload[]): ModelDefinition[] => {
  return payloads.map((item) => ({
    id: item.id,
    name: item.name,
    provider: item.provider,
    description: item.description,
    icon: createModelIcon(item.originalProvider || item.provider, item.id, 'w-5 h-5'),
    tags: item.tags || [],
    contextLength: item.contextLength,
    createdAt: item.createdAt,
    isNew: item.isNew,
    source: item.source,
  }));
};

export const getOllamaModelsAsDefinitions = (ollamaModelNames: string[]): ModelDefinition[] => {
  return ollamaModelNames.map((modelName) => {
    let provider = 'Ollama';
    const lowerModelName = modelName.toLowerCase();

    if (lowerModelName.includes('llama')) provider = 'Meta';
    else if (lowerModelName.includes('mistral') || lowerModelName.includes('mixtral')) provider = 'Mistral';
    else if (lowerModelName.includes('qwen')) provider = 'Qwen';
    else if (lowerModelName.includes('deepseek')) provider = 'DeepSeek';
    else if (lowerModelName.includes('kimi') || lowerModelName.includes('moonshot')) provider = 'Moonshot AI';

    const displayName = parseIntelligentModelName(modelName);

    return {
      id: `ollama/${modelName}`,
      name: displayName,
      provider,
      description: `Local ${displayName} model running via Ollama.`,
      icon: createModelIcon(provider, modelName, 'w-5 h-5'),
      tags: ['Local'],
      source: 'local',
    };
  });
};

export const getOpenRouterModelsAsDefinitions = (openRouterModelIds: string): ModelDefinition[] => {
  if (!openRouterModelIds.trim()) return [];

  return openRouterModelIds
    .split(',')
    .map((id) => id.trim().replace(/^openrouter\//i, ''))
    .filter(Boolean)
    .map((modelId) => {
      const vendor = modelId.split('/')[0] || 'openrouter';
      const displayName = parseIntelligentModelName(modelId);
      let originalProvider = vendor.charAt(0).toUpperCase() + vendor.slice(1);
      const lowerVendor = vendor.toLowerCase();

      if (lowerVendor.includes('meta') || lowerVendor.includes('llama')) originalProvider = 'Meta';
      else if (lowerVendor.includes('mistral')) originalProvider = 'Mistral';
      else if (lowerVendor.includes('google')) originalProvider = 'Google';
      else if (lowerVendor.includes('anthropic')) originalProvider = 'Anthropic';
      else if (lowerVendor.includes('openai')) originalProvider = 'OpenAI';
      else if (lowerVendor.includes('moonshot')) originalProvider = 'Moonshot AI';
      else if (lowerVendor.includes('deepseek')) originalProvider = 'DeepSeek';
      else if (lowerVendor.includes('qwen') || lowerVendor.includes('alibaba')) originalProvider = 'Qwen';
      else if (lowerVendor.includes('z-ai') || lowerVendor.includes('glm')) originalProvider = 'Zhipu AI';
      else if (lowerVendor.includes('nvidia')) originalProvider = 'Nvidia';

      const fullId = `openrouter/${modelId}`;

      return {
        id: fullId,
        name: displayName,
        provider: 'OpenRouter',
        description: `${originalProvider} model routed through OpenRouter.`,
        icon: createModelIcon(originalProvider, fullId, 'w-5 h-5'),
        tags: [originalProvider, ...(modelId.endsWith(':free') ? ['Free'] : [])],
        source: 'custom',
      };
    });
};

export const mergeDiscoveredModels = (
  discoveredPayloads: DiscoveredModelPayload[],
  ollamaModelNames: string[],
  openRouterModelsStr: string
): ModelDefinition[] => {
  const byId = new Map<string, ModelDefinition>();
  const discoveredOpenRouterById = new Map<string, ModelDefinition>();

  // 1. Seed static baselines first
  for (const model of STATIC_MODELS) {
    byId.set(model.id, model);
  }

  // 2. Overlay live-discovered models for first-party providers;
  //    index live OpenRouter metadata so user-configured Settings models stay 1:1 with the Modal
  const hydratedLive = hydrateDiscoveredModels(discoveredPayloads);
  for (const liveModel of hydratedLive) {
    if (liveModel.provider === 'OpenRouter' || liveModel.id.startsWith('openrouter/')) {
      discoveredOpenRouterById.set(liveModel.id.toLowerCase(), liveModel);
      continue;
    }
    const existing = byId.get(liveModel.id);
    if (existing) {
      byId.set(liveModel.id, {
        ...existing,
        ...liveModel,
        // Keep curated name for primary built-in defaults
        name: existing.id === 'gemini-4-hydrogen' || existing.id === 'gemini-3.1-flash-lite' ? existing.name : liveModel.name,
      });
    } else {
      byId.set(liveModel.id, liveModel);
    }
  }

  // 3. Add user-configured OpenRouter models from Settings (enriched with live metadata when available)
  for (const orModel of getOpenRouterModelsAsDefinitions(openRouterModelsStr)) {
    const liveMatch = discoveredOpenRouterById.get(orModel.id.toLowerCase());
    if (liveMatch) {
      byId.set(orModel.id, {
        ...orModel,
        name: liveMatch.name || orModel.name,
        description: liveMatch.description || orModel.description,
        contextLength: liveMatch.contextLength ?? orModel.contextLength,
        createdAt: liveMatch.createdAt ?? orModel.createdAt,
        isNew: liveMatch.isNew ?? orModel.isNew,
        tags: liveMatch.tags && liveMatch.tags.length > 0 ? liveMatch.tags : orModel.tags,
      });
    } else if (!byId.has(orModel.id)) {
      byId.set(orModel.id, orModel);
    }
  }

  // 4. Add local Ollama models
  for (const ollamaModel of getOllamaModelsAsDefinitions(ollamaModelNames)) {
    byId.set(ollamaModel.id, ollamaModel);
  }

  return Array.from(byId.values());
};

export const getAllModels = (
  ollamaModelNames: string[],
  openRouterModelsStr: string,
  discoveredPayloads: DiscoveredModelPayload[] = []
): ModelDefinition[] => {
  if (discoveredPayloads.length > 0) {
    return mergeDiscoveredModels(discoveredPayloads, ollamaModelNames, openRouterModelsStr);
  }
  const staticModels = getStaticModels();
  const ollamaModels = getOllamaModelsAsDefinitions(ollamaModelNames);
  const openRouterModels = getOpenRouterModelsAsDefinitions(openRouterModelsStr);
  const byId = new Map<string, ModelDefinition>();
  for (const m of [...staticModels, ...openRouterModels, ...ollamaModels]) {
    if (!byId.has(m.id)) byId.set(m.id, m);
  }
  return Array.from(byId.values());
};

export const groupModelsByProvider = (
  models: ModelDefinition[]
): { provider: string; icon: React.ReactNode; models: ModelDefinition[] }[] => {
  const providerOrder = [
    'Google',
    'Anthropic',
    'OpenAI',
    'OpenRouter',
    'Ollama',
    'Meta',
    'DeepSeek',
    'Qwen',
    'Mistral',
    'Moonshot AI',
    'Zhipu AI',
  ];
  const grouped: Record<string, { icon: React.ReactNode; models: ModelDefinition[] }> = {};

  models.forEach((model) => {
    if (!grouped[model.provider]) {
      grouped[model.provider] = {
        icon: createModelIcon(model.provider, model.id, 'w-5 h-5'),
        models: [],
      };
    }
    grouped[model.provider].models.push(model);
  });

  return Object.entries(grouped)
    .map(([provider, { icon, models: providerModels }]) => ({
      provider,
      icon,
      models: [...providerModels].sort((a, b) => {
        if (a.id === 'gemini-4-hydrogen') return -1;
        if (b.id === 'gemini-4-hydrogen') return 1;
        if (a.isNew && !b.isNew) return -1;
        if (!a.isNew && b.isNew) return 1;
        return (b.createdAt || 0) - (a.createdAt || 0);
      }),
    }))
    .sort((a, b) => {
      const indexA = providerOrder.indexOf(a.provider);
      const indexB = providerOrder.indexOf(b.provider);
      if (indexA === -1 && indexB === -1) return a.provider.localeCompare(b.provider);
      if (indexA === -1) return 1;
      if (indexB === -1) return -1;
      return indexA - indexB;
    });
};
