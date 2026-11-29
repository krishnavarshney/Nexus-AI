import { type ApiKeys, type DiscoveredModelPayload, type ModelDiscoveryResponse } from '../types';

const CACHE_KEY = 'nexus_discovered_models_v1';
const CACHE_TTL_MS = 15 * 60 * 1000;

export const readCachedDiscovery = (): ModelDiscoveryResponse | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ModelDiscoveryResponse;
    if (!parsed || !Array.isArray(parsed.models)) return null;
    return parsed;
  } catch {
    return null;
  }
};

export const isCacheFresh = (cached: ModelDiscoveryResponse | null): boolean => {
  if (!cached || !cached.updatedAt) return false;
  return Date.now() - cached.updatedAt < CACHE_TTL_MS;
};

const writeCachedDiscovery = (payload: ModelDiscoveryResponse) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
};

const fetchDirectOpenAIModels = async (apiKey: string): Promise<DiscoveredModelPayload[]> => {
  try {
    const response = await fetch('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) return [];
    const data = await response.json();
    const list = Array.isArray(data?.data) ? data.data : [];
    const nowSec = Math.floor(Date.now() / 1000);
    const recentCutoff = nowSec - 120 * 24 * 60 * 60;

    return list
      .filter((m: any) => typeof m?.id === 'string' && /^(gpt-5|gpt-4\.1|gpt-4o|o3|o4|o1)/.test(m.id))
      .filter((m: any) => !/(realtime|audio|transcribe|tts|search|preview-\d{4}|-\d{4}-\d{2}-\d{2}$)/.test(m.id))
      .sort((a: any, b: any) => (b.created || 0) - (a.created || 0))
      .slice(0, 8)
      .map((m: any): DiscoveredModelPayload => ({
        id: `openai/${m.id}`,
        name: m.id.toUpperCase().replace(/^GPT-/, 'GPT-').replace(/^O/, 'o'),
        provider: 'OpenAI',
        description: `Live-discovered from your OpenAI account (${m.id}).`,
        tags: m.id.startsWith('o') ? ['Reasoning'] : ['Direct API'],
        createdAt: m.created ? m.created * 1000 : undefined,
        isNew: (m.created || 0) >= recentCutoff,
        source: 'live',
      }));
  } catch {
    return [];
  }
};

const fetchDirectAnthropicModels = async (apiKey: string): Promise<DiscoveredModelPayload[]> => {
  try {
    const response = await fetch('https://api.anthropic.com/v1/models', {
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) return [];
    const data = await response.json();
    const list = Array.isArray(data?.data) ? data.data : [];
    const recentCutoff = Date.now() - 120 * 24 * 60 * 60 * 1000;

    return list
      .filter((m: any) => typeof m?.id === 'string' && m.id.startsWith('claude-'))
      .slice(0, 8)
      .map((m: any): DiscoveredModelPayload => {
        const createdMs = m.created_at ? Date.parse(m.created_at) : undefined;
        return {
          id: `anthropic/${m.id}`,
          name: m.display_name || m.id,
          provider: 'Anthropic',
          description: `Live-discovered from your Anthropic account (${m.id}).`,
          tags: ['Direct API'],
          createdAt: Number.isFinite(createdMs) ? createdMs : undefined,
          isNew: Number.isFinite(createdMs) ? (createdMs as number) >= recentCutoff : false,
          source: 'live',
        };
      });
  } catch {
    return [];
  }
};

export const discoverLatestModels = async (
  apiKeys: ApiKeys,
  forceRefresh = false
): Promise<ModelDiscoveryResponse> => {
  const url = forceRefresh ? '/api/models/discover?refresh=true' : '/api/models/discover';
  const serverResponse = await fetch(url);
  if (!serverResponse.ok) {
    throw new Error(`Model discovery failed (${serverResponse.status})`);
  }
  const serverData = (await serverResponse.json()) as ModelDiscoveryResponse;

  const [directOpenAI, directAnthropic] = await Promise.all([
    apiKeys.openAI ? fetchDirectOpenAIModels(apiKeys.openAI) : Promise.resolve([]),
    apiKeys.anthropic ? fetchDirectAnthropicModels(apiKeys.anthropic) : Promise.resolve([]),
  ]);

  // Merge direct account models with server-discovered models (direct models take precedence if same id)
  const mergedMap = new Map<string, DiscoveredModelPayload>();
  for (const m of serverData.models || []) {
    mergedMap.set(m.id, m);
  }
  for (const m of [...directOpenAI, ...directAnthropic]) {
    const existing = mergedMap.get(m.id);
    mergedMap.set(m.id, existing ? { ...existing, ...m, description: existing.description || m.description } : m);
  }

  const combined: ModelDiscoveryResponse = {
    updatedAt: Date.now(),
    sources: {
      google: serverData.sources?.google || 'fallback',
      openrouter: serverData.sources?.openrouter || 'fallback',
      openai: directOpenAI.length > 0 ? 'live' : 'skipped',
      anthropic: directAnthropic.length > 0 ? 'live' : 'skipped',
    },
    models: Array.from(mergedMap.values()),
  };

  writeCachedDiscovery(combined);
  return combined;
};
