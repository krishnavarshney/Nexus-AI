import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  buildGeminiToolRegistry,
  callMcpServerTool,
  connectAndDiscoverMcpServer,
  McpAuthRequiredError,
  type ServerMcpTransport,
} from './server/mcp.ts';
import {
  completeMcpOAuthCallback,
  escapeHtml,
  pollMcpOAuthFlow,
  probeMcpOAuthChallenge,
  resolveOAuthAuthorizationHeader,
  resolveSafeAppOrigin,
  revokeMcpOAuthGrant,
  safeJsonForInlineScript,
  startMcpOAuthFlow,
} from './server/mcp-oauth.ts';
import {
  importSkillFromDirectUrl,
  importSkillsFromGitHub,
  searchSkillsSh,
} from './server/skills.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME_PATTERN = /^gemini-[a-zA-Z0-9._-]+$/;
const LEGACY_MODEL_MAP: Record<string, string> = {
  'gemini-2.5-flash': 'gemini-4-hydrogen',
  'gemini-2.5-pro': 'gemini-4-hydrogen',
};

function resolveGeminiModel(model: string): string {
  return LEGACY_MODEL_MAP[model] || model;
}

function isGemini4Model(model: string): boolean {
  return model.startsWith('gemini-4-');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'PLACEHOLDER_API_KEY') {
    const err = new Error('Gemini API key is not configured on the server.');
    (err as Error & { status?: number }).status = 500;
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const FALLBACK_FAST_MODEL = 'gemini-3.1-flash-lite';
const STREAM_CHUNK_IDLE_TIMEOUT_MS = 35_000;

function sanitizeErrorMessage(error: unknown): { status: number; message: string } {
  const err = error as { status?: number; code?: number; message?: string } | null;
  const rawStatus = typeof err?.status === 'number' ? err.status : typeof err?.code === 'number' ? err.code : 500;
  let status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
  let rawMessage = typeof err?.message === 'string' && err.message.trim()
    ? err.message.trim()
    : 'Gemini API request failed.';

  // Unwrap JSON error payloads returned by the SDK (even when prefixed like "got status: UNAVAILABLE. {...}")
  for (let i = 0; i < 3; i++) {
    const jsonStart = rawMessage.indexOf('{');
    const jsonEnd = rawMessage.lastIndexOf('}');
    if (jsonStart === -1 || jsonEnd <= jsonStart) break;
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart, jsonEnd + 1));
      if (typeof parsed?.error?.code === 'number' && parsed.error.code >= 400 && parsed.error.code < 600) {
        status = parsed.error.code;
      } else if (typeof parsed?.code === 'number' && parsed.code >= 400 && parsed.code < 600) {
        status = parsed.code;
      }
      if (typeof parsed?.error?.message === 'string' && parsed.error.message.trim()) {
        rawMessage = parsed.error.message.trim();
      } else if (typeof parsed?.message === 'string' && parsed.message.trim()) {
        rawMessage = parsed.message.trim();
      } else {
        break;
      }
    } catch {
      break;
    }
  }

  if (status === 500 && /\b503\b|UNAVAILABLE|high demand/i.test(rawMessage)) {
    status = 503;
  } else if (status === 500 && /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(rawMessage)) {
    status = 429;
  } else if (status === 500 && /\b504\b|DEADLINE_EXCEEDED|timed out/i.test(rawMessage)) {
    status = 504;
  }

  // Avoid leaking internal secrets or overly verbose stack info
  const message = rawMessage.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED]');
  return { status, message };
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 503 || status === 504;
}

function isHighDemandFallbackStatus(status: number): boolean {
  return status === 429 || status === 503 || status === 504;
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (error) {
      const { status } = sanitizeErrorMessage(error);
      if (attempt < maxRetries && isRetryableStatus(status)) {
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, 450 * Math.pow(2, attempt - 1)));
        continue;
      }
      throw error;
    }
  }
}

async function nextStreamChunkWithTimeout<T>(
  iterator: AsyncIterator<T>,
  timeoutMs: number
): Promise<IteratorResult<T>> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      iterator.next(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const timeoutError = new Error('Model response timed out while waiting for the next token.');
          (timeoutError as Error & { status?: number }).status = 504;
          reject(timeoutError);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

interface IncomingPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

interface IncomingContent {
  role?: string;
  parts?: IncomingPart[];
}

function validateAndSanitizeContents(contents: unknown): string | IncomingContent[] | null {
  if (typeof contents === 'string' && contents.trim().length > 0) {
    return contents;
  }
  if (!Array.isArray(contents) || contents.length === 0) {
    return null;
  }

  const sanitized: IncomingContent[] = [];
  for (const item of contents) {
    if (!item || typeof item !== 'object') return null;
    const content = item as IncomingContent;
    if (!Array.isArray(content.parts) || content.parts.length === 0) return null;

    const validParts: IncomingPart[] = [];
    for (const part of content.parts) {
      if (!part || typeof part !== 'object') continue;
      if (typeof part.text === 'string') {
        validParts.push({ text: part.text });
      } else if (
        part.inlineData &&
        typeof part.inlineData === 'object' &&
        typeof part.inlineData.mimeType === 'string' &&
        typeof part.inlineData.data === 'string'
      ) {
        validParts.push({
          inlineData: {
            mimeType: part.inlineData.mimeType,
            data: part.inlineData.data,
          },
        });
      }
    }

    if (validParts.length === 0) continue;
    const role = content.role === 'model' ? 'model' : 'user';
    sanitized.push({ role, parts: validParts });
  }

  return sanitized.length > 0 ? sanitized : null;
}

interface IncomingConfig {
  systemInstruction?: unknown;
  temperature?: unknown;
  topP?: unknown;
  topK?: unknown;
  responseMimeType?: unknown;
  responseSchema?: unknown;
  useWebSearch?: unknown;
  reasoningMode?: unknown;
}

function buildSanitizedConfig(model: string, rawConfig: unknown): Record<string, unknown> {
  const cfg = (rawConfig && typeof rawConfig === 'object' ? rawConfig : {}) as IncomingConfig;
  const geminiConfig: Record<string, unknown> = {};

  let systemInstruction = typeof cfg.systemInstruction === 'string' ? cfg.systemInstruction : '';
  const useWebSearch = cfg.useWebSearch === true;
  if (useWebSearch) {
    const toolPrefix = 'You have access to these tools:\n- **Google Search**: Accesses real-time web information.\n\n---\n\n';
    if (!systemInstruction.includes('**Google Search**')) {
      systemInstruction = `${toolPrefix}${systemInstruction}`;
    }
    geminiConfig.tools = [{ googleSearch: {} }];
  }

  if (systemInstruction) {
    geminiConfig.systemInstruction = systemInstruction;
  }

  // Gemini 4 models do not accept deprecated sampling parameters (temperature, topP, topK)
  if (!isGemini4Model(model)) {
    if (typeof cfg.temperature === 'number' && Number.isFinite(cfg.temperature)) {
      geminiConfig.temperature = Math.min(2, Math.max(0, cfg.temperature));
    }
    if (typeof cfg.topP === 'number' && Number.isFinite(cfg.topP)) {
      geminiConfig.topP = Math.min(1, Math.max(0, cfg.topP));
    }
    if (typeof cfg.topK === 'number' && Number.isFinite(cfg.topK)) {
      geminiConfig.topK = Math.max(1, Math.round(cfg.topK));
    }
  }
  if (typeof cfg.responseMimeType === 'string' && cfg.responseMimeType.trim()) {
    geminiConfig.responseMimeType = cfg.responseMimeType.trim();
  }
  if (cfg.responseSchema && typeof cfg.responseSchema === 'object' && !Array.isArray(cfg.responseSchema)) {
    geminiConfig.responseSchema = cfg.responseSchema;
  }
  if (isGemini4Model(model)) {
    // Gemini 4 defaults to ThinkingLevel.HIGH when omitted; explicitly tune per mode for fast latency
    if (cfg.reasoningMode === 'agentic') {
      geminiConfig.thinkingConfig = { includeThoughts: true, thinkingLevel: ThinkingLevel.HIGH };
    } else if (cfg.reasoningMode === 'analyst') {
      geminiConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.MEDIUM };
    } else {
      geminiConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }
  } else if (cfg.reasoningMode === 'agentic') {
    geminiConfig.thinkingConfig = { includeThoughts: true };
  }

  return geminiConfig;
}

interface DiscoveredModel {
  id: string;
  name: string;
  provider: string;
  originalProvider?: string;
  description: string;
  tags: string[];
  contextLength?: number;
  createdAt?: number;
  isNew?: boolean;
  source: 'live' | 'builtin';
}

interface DiscoveryCachePayload {
  updatedAt: number;
  sources: {
    google: 'live' | 'fallback';
    openrouter: 'live' | 'fallback';
  };
  models: DiscoveredModel[];
}

const DISCOVERY_CACHE_TTL_MS = 15 * 60 * 1000;
let discoveryCache: DiscoveryCachePayload | null = null;

const EXCLUDED_GEMINI_PATTERNS = [
  'embedding',
  'imagen',
  'veo',
  'aqa',
  'tts',
  'native-audio',
  'live',
  'robotics',
  'computer-use',
  'bisheng',
  'gemma',
  'gemini-1.0',
  'gemini-1.5',
  'gemini-2.0',
  'gemini-2.5',
  'gemini-pro-vision',
  'learnlm',
];

function formatGeminiDisplayName(modelId: string, apiDisplayName?: string): string {
  if (modelId === 'gemini-4-hydrogen') return 'Gemini 4 Flash';
  if (modelId === 'gemini-3.1-flash-lite') return 'Gemini 3.1 Flash Lite';
  if (apiDisplayName && apiDisplayName.trim() && !apiDisplayName.includes('/')) {
    return apiDisplayName.trim();
  }
  return modelId
    .split('-')
    .map((part) => {
      if (/^\d/.test(part)) return part;
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function inferGeminiTags(modelId: string, contextLength?: number): string[] {
  const tags: string[] = [];
  const lower = modelId.toLowerCase();
  if (lower.includes('lite')) tags.push('Compact', 'Low Latency');
  else if (lower.includes('flash') || lower.includes('hydrogen')) tags.push('Fast', 'Multimodal');
  else if (lower.includes('pro') || lower.includes('ultra') || lower.includes('neon') || lower.includes('carbon')) tags.push('Reasoning', 'Multimodal');
  else tags.push('Multimodal');

  if (contextLength && contextLength >= 1_000_000) tags.push('1M Context');
  return tags;
}

async function discoverGoogleModels(): Promise<{ status: 'live' | 'fallback'; models: DiscoveredModel[] }> {
  const baseline: DiscoveredModel[] = [
    {
      id: 'gemini-4-hydrogen',
      name: 'Gemini 4 Flash',
      provider: 'Google',
      description: 'Fast, versatile flagship Gemini model with built-in reasoning and multimodal capabilities.',
      tags: ['Flagship', 'Fast', 'Multimodal'],
      contextLength: 1_048_576,
      isNew: true,
      source: 'builtin',
    },
    {
      id: 'gemini-3.1-flash-lite',
      name: 'Gemini 3.1 Flash Lite',
      provider: 'Google',
      description: 'Ultra-lightweight Gemini model tuned for low-latency everyday assistance.',
      tags: ['Compact', 'Low Latency'],
      contextLength: 1_048_576,
      source: 'builtin',
    },
  ];

  try {
    const ai = getGeminiClient();
    const pager = await ai.models.list({ config: { pageSize: 100 } });
    const discovered = new Map<string, DiscoveredModel>();

    for await (const rawModel of pager) {
      const rawName = typeof rawModel?.name === 'string' ? rawModel.name : '';
      const id = rawName.replace(/^models\//, '').trim();
      if (!id || !MODEL_NAME_PATTERN.test(id)) continue;

      const lowerId = id.toLowerCase();
      if (EXCLUDED_GEMINI_PATTERNS.some((p) => lowerId.includes(p))) continue;

      const actions = Array.isArray(rawModel?.supportedActions) ? rawModel.supportedActions : [];
      if (actions.length > 0 && !actions.includes('generateContent')) continue;

      // Skip dated snapshot duplicates if a canonical alias is likely present
      if (/-\d{3}$/.test(lowerId) || /-\d{2}-\d{2,4}$/.test(lowerId)) continue;

      const contextLength = typeof rawModel?.inputTokenLimit === 'number' ? rawModel.inputTokenLimit : undefined;
      discovered.set(id, {
        id,
        name: formatGeminiDisplayName(id, rawModel?.displayName),
        provider: 'Google',
        description:
          typeof rawModel?.description === 'string' && rawModel.description.trim()
            ? rawModel.description.trim()
            : `Live-discovered Google Gemini model (${id}).`,
        tags: inferGeminiTags(id, contextLength),
        contextLength,
        isNew: lowerId.includes('gemini-4') || lowerId.includes('gemini-3') || lowerId.includes('exp') || lowerId.includes('preview'),
        source: 'live',
      });
    }

    // Ensure guaranteed baseline models are always at the top
    for (const base of baseline) {
      if (discovered.has(base.id)) {
        const live = discovered.get(base.id)!;
        discovered.set(base.id, { ...base, ...live, name: base.name, source: 'live' });
      } else {
        discovered.set(base.id, base);
      }
    }

    const sorted = Array.from(discovered.values()).sort((a, b) => {
      if (a.id === 'gemini-4-hydrogen') return -1;
      if (b.id === 'gemini-4-hydrogen') return 1;
      if (a.id === 'gemini-3.1-flash-lite') return -1;
      if (b.id === 'gemini-3.1-flash-lite') return 1;
      return b.id.localeCompare(a.id);
    });

    return { status: 'live', models: sorted.slice(0, 12) };
  } catch (err) {
    console.warn('[api/models/discover] Google live discovery fell back to baseline:', err instanceof Error ? err.message : err);
    return { status: 'fallback', models: baseline };
  }
}

interface RawOpenRouterModel {
  id?: string;
  name?: string;
  description?: string;
  created?: number;
  context_length?: number;
  pricing?: { prompt?: string; completion?: string };
}

function cleanOpenRouterName(name: string, id: string): string {
  const withoutPrefix = name.includes(':') ? name.split(':').slice(1).join(':').trim() : name.trim();
  return withoutPrefix || id.split('/').pop() || id;
}

function inferVendorName(vendorSlug: string): string {
  const slug = vendorSlug.toLowerCase();
  if (slug.includes('anthropic')) return 'Anthropic';
  if (slug.includes('openai')) return 'OpenAI';
  if (slug.includes('google')) return 'Google';
  if (slug.includes('meta')) return 'Meta';
  if (slug.includes('deepseek')) return 'DeepSeek';
  if (slug.includes('qwen')) return 'Qwen';
  if (slug.includes('mistral')) return 'Mistral';
  if (slug.includes('x-ai') || slug.includes('xai')) return 'xAI';
  if (slug.includes('moonshot')) return 'Moonshot AI';
  if (slug.includes('z-ai') || slug.includes('zhipu')) return 'Zhipu AI';
  return vendorSlug.charAt(0).toUpperCase() + vendorSlug.slice(1);
}

async function discoverOpenRouterCatalog(): Promise<{ status: 'live' | 'fallback'; models: DiscoveredModel[] }> {
  try {
    const response = await fetch('https://openrouter.ai/api/v1/models', {
      headers: { Accept: 'application/json', 'User-Agent': 'aistudio-build' },
      signal: AbortSignal.timeout(5500),
    });

    if (!response.ok) {
      throw new Error(`OpenRouter catalog HTTP ${response.status}`);
    }

    const payload = (await response.json()) as { data?: RawOpenRouterModel[] };
    const rawList = Array.isArray(payload?.data) ? payload.data : [];
    const nowSec = Math.floor(Date.now() / 1000);
    const recentCutoffSec = nowSec - 120 * 24 * 60 * 60; // ~4 months

    const validModels = rawList
      .filter((m): m is RawOpenRouterModel & { id: string; name: string } => Boolean(m?.id && m?.name))
      .filter((m) => {
        const lower = m.id.toLowerCase();
        return (
          !lower.includes(':extended') &&
          !lower.includes(':nitro') &&
          !lower.includes(':floor') &&
          !lower.includes(':beta') &&
          !lower.includes('moderation') &&
          !lower.includes('embed') &&
          !lower.includes('whisper') &&
          !lower.includes('tts') &&
          !lower.includes('dall-e') &&
          !lower.includes('guard') &&
          !lower.includes('safeguard')
        );
      })
      .sort((a, b) => (b.created || 0) - (a.created || 0));

    const discovered: DiscoveredModel[] = [];
    const seenIds = new Set<string>();

    // 1. Extract newest direct Anthropic & OpenAI models for their native provider sections
    const anthropicCandidates = validModels
      .filter((m) => m.id.startsWith('anthropic/claude-') && !m.id.includes(':free'))
      .slice(0, 6);

    for (const m of anthropicCandidates) {
      if (seenIds.has(m.id)) continue;
      seenIds.add(m.id);
      const isNew = (m.created || 0) >= recentCutoffSec;
      const tags: string[] = [];
      if (m.id.includes('opus')) tags.push('Flagship', 'Deep Reasoning');
      else if (m.id.includes('sonnet')) tags.push('Coding', 'Balanced');
      else if (m.id.includes('haiku')) tags.push('Fast', 'Compact');
      if (m.context_length && m.context_length >= 200_000) tags.push(`${Math.round(m.context_length / 1000)}K Context`);

      discovered.push({
        id: m.id,
        name: cleanOpenRouterName(m.name, m.id),
        provider: 'Anthropic',
        description: (m.description || 'Latest Claude model from Anthropic.').slice(0, 180),
        tags,
        contextLength: m.context_length,
        createdAt: m.created ? m.created * 1000 : undefined,
        isNew,
        source: 'live',
      });
    }

    const openaiCandidates = validModels
      .filter(
        (m) =>
          m.id.startsWith('openai/') &&
          !m.id.includes(':free') &&
          !m.id.includes('audio') &&
          !m.id.includes('search-preview') &&
          !m.id.includes('codex-mini') &&
          /^openai\/(gpt-5|gpt-4\.1|gpt-4o|o3|o4|o1)/.test(m.id)
      )
      .slice(0, 7);

    for (const m of openaiCandidates) {
      if (seenIds.has(m.id)) continue;
      seenIds.add(m.id);
      const isNew = (m.created || 0) >= recentCutoffSec;
      const tags: string[] = [];
      if (/\/o[134]/.test(m.id)) tags.push('Reasoning');
      else if (m.id.includes('mini') || m.id.includes('nano')) tags.push('Fast', 'Compact');
      else tags.push('Flagship', 'Multimodal');

      discovered.push({
        id: m.id,
        name: cleanOpenRouterName(m.name, m.id),
        provider: 'OpenAI',
        description: (m.description || 'Latest OpenAI flagship model.').slice(0, 180),
        tags,
        contextLength: m.context_length,
        createdAt: m.created ? m.created * 1000 : undefined,
        isNew,
        source: 'live',
      });
    }

    // 2. Extract newest flagship & free models across OpenRouter (DeepSeek, Meta, Qwen, xAI, Mistral, Moonshot, Zhipu)
    const featuredVendors = ['deepseek/', 'meta-llama/', 'qwen/', 'x-ai/', 'mistralai/', 'moonshotai/', 'z-ai/'];
    const openRouterFeatured: RawOpenRouterModel[] = [];

    for (const vendor of featuredVendors) {
      const topForVendor = validModels
        .filter((m) => m.id.startsWith(vendor))
        .slice(0, 2);
      openRouterFeatured.push(...topForVendor);
    }

    const topFree = validModels
      .filter((m) => m.id.endsWith(':free') || (m.pricing?.prompt === '0' && m.pricing?.completion === '0'))
      .slice(0, 6);

    for (const m of [...openRouterFeatured, ...topFree]) {
      const orId = `openrouter/${m.id}`;
      if (seenIds.has(orId)) continue;
      seenIds.add(orId);
      const vendorSlug = m.id.split('/')[0] || 'openrouter';
      const originalProvider = inferVendorName(vendorSlug);
      const isFree = m.id.endsWith(':free') || (m.pricing?.prompt === '0' && m.pricing?.completion === '0');
      const isNew = (m.created || 0) >= recentCutoffSec;
      const tags = [originalProvider];
      if (isFree) tags.push('Free');

      discovered.push({
        id: orId,
        name: cleanOpenRouterName(m.name, m.id),
        provider: 'OpenRouter',
        originalProvider,
        description: (m.description || `Latest ${originalProvider} model via OpenRouter.`).slice(0, 180),
        tags,
        contextLength: m.context_length,
        createdAt: m.created ? m.created * 1000 : undefined,
        isNew,
        source: 'live',
      });
    }

    return { status: 'live', models: discovered };
  } catch (err) {
    console.warn('[api/models/discover] OpenRouter live discovery failed:', err instanceof Error ? err.message : err);
    return { status: 'fallback', models: [] };
  }
}

// Fixed-window, per-IP rate limiter. In-memory, so it is per-process: put a shared
// store (Redis) or an edge limiter in front if you run more than one instance.
function createRateLimiter(options: { windowMs: number; max: number }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, options.windowMs);
  sweep.unref();

  return (req: Request, res: Response, next: () => void) => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + options.windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    res.setHeader('RateLimit-Limit', String(options.max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, options.max - entry.count)));
    if (entry.count > options.max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
      return;
    }
    next();
  };
}

function readPositiveIntEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // Behind a reverse proxy / load balancer, set TRUST_PROXY (e.g. "1") so req.ip
  // is the real client address and rate limiting is not applied to the proxy IP.
  if (process.env.TRUST_PROXY) {
    const raw = process.env.TRUST_PROXY;
    app.set('trust proxy', /^\d+$/.test(raw) ? Number(raw) : raw === 'true' ? true : raw);
  }

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=()');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true, uptime: Math.round(process.uptime()) });
  });

  // Model calls spend the server's Gemini key, so they get a tighter budget than the rest of the API.
  const windowMs = readPositiveIntEnv('RATE_LIMIT_WINDOW_MS', 60_000);
  app.use('/api/gemini', createRateLimiter({ windowMs, max: readPositiveIntEnv('RATE_LIMIT_GEMINI_MAX', 20) }));
  app.use('/api', createRateLimiter({ windowMs, max: readPositiveIntEnv('RATE_LIMIT_API_MAX', 120) }));

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/models/discover', async (req: Request, res: Response) => {
    try {
      const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
      if (!forceRefresh && discoveryCache && Date.now() - discoveryCache.updatedAt < DISCOVERY_CACHE_TTL_MS) {
        res.json(discoveryCache);
        return;
      }

      const [googleResult, openRouterResult] = await Promise.all([
        discoverGoogleModels(),
        discoverOpenRouterCatalog(),
      ]);

      const payload: DiscoveryCachePayload = {
        updatedAt: Date.now(),
        sources: {
          google: googleResult.status,
          openrouter: openRouterResult.status,
        },
        models: [...googleResult.models, ...openRouterResult.models],
      };

      discoveryCache = payload;
      res.json(payload);
    } catch (error) {
      const { status, message } = sanitizeErrorMessage(error);
      console.error('[api/models/discover] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  // Full searchable OpenRouter model catalog (cached 10 minutes)
  type OpenRouterCatalogItem = {
    id: string;
    name: string;
    provider: string;
    description: string;
    contextLength?: number;
    isFree: boolean;
    promptPricePerMillion?: number;
    completionPricePerMillion?: number;
    createdAt?: number;
  };
  let openRouterSearchCache: { updatedAt: number; models: OpenRouterCatalogItem[] } | null = null;
  const OPENROUTER_SEARCH_CACHE_TTL_MS = 10 * 60 * 1000;

  app.get('/api/openrouter/models', async (req: Request, res: Response) => {
    try {
      const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
      const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120).toLowerCase() : '';
      const filterMode = req.query.filter === 'free' ? 'free' : 'all';

      let catalog: OpenRouterCatalogItem[];
      if (
        !forceRefresh &&
        openRouterSearchCache &&
        Date.now() - openRouterSearchCache.updatedAt < OPENROUTER_SEARCH_CACHE_TTL_MS
      ) {
        catalog = openRouterSearchCache.models;
      } else {
        const upstream = await fetch('https://openrouter.ai/api/v1/models', {
          headers: { Accept: 'application/json', 'User-Agent': 'aistudio-build' },
          signal: AbortSignal.timeout(7000),
        });
        if (!upstream.ok) {
          throw new Error(`OpenRouter models catalog returned HTTP ${upstream.status}`);
        }
        const payload = (await upstream.json()) as { data?: RawOpenRouterModel[] };
        const rawList = Array.isArray(payload?.data) ? payload.data : [];

        catalog = rawList
          .filter((m): m is RawOpenRouterModel & { id: string; name: string } => Boolean(m?.id && m?.name))
          .map((m) => {
            const vendorSlug = m.id.split('/')[0] || 'openrouter';
            const promptNum = m.pricing?.prompt !== undefined ? Number(m.pricing.prompt) : NaN;
            const completionNum = m.pricing?.completion !== undefined ? Number(m.pricing.completion) : NaN;
            const isFree =
              m.id.endsWith(':free') ||
              (Number.isFinite(promptNum) && promptNum === 0 && Number.isFinite(completionNum) && completionNum === 0);

            return {
              id: m.id,
              name: cleanOpenRouterName(m.name, m.id),
              provider: inferVendorName(vendorSlug),
              description: (m.description || '').slice(0, 200),
              contextLength: typeof m.context_length === 'number' ? m.context_length : undefined,
              isFree,
              promptPricePerMillion: Number.isFinite(promptNum) && promptNum > 0 ? Number((promptNum * 1_000_000).toFixed(2)) : 0,
              completionPricePerMillion: Number.isFinite(completionNum) && completionNum > 0 ? Number((completionNum * 1_000_000).toFixed(2)) : 0,
              createdAt: m.created ? m.created * 1000 : undefined,
            };
          })
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        openRouterSearchCache = { updatedAt: Date.now(), models: catalog };
      }

      let filtered = catalog;
      if (filterMode === 'free') {
        filtered = filtered.filter((m) => m.isFree);
      }
      if (rawQuery) {
        const terms = rawQuery.split(/\s+/).filter(Boolean);
        filtered = filtered.filter((m) => {
          const hay = `${m.name} ${m.id} ${m.provider} ${m.description}`.toLowerCase();
          return terms.every((t) => hay.includes(t));
        });
      }

      res.json({
        updatedAt: openRouterSearchCache?.updatedAt || Date.now(),
        total: catalog.length,
        matched: filtered.length,
        models: filtered.slice(0, 80),
      });
    } catch (error) {
      const { status, message } = sanitizeErrorMessage(error);
      console.error('[api/openrouter/models] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/mcp/connect', async (req: Request, res: Response) => {
    try {
      const { url, authHeader, oauthGrantId } = req.body ?? {};
      if (typeof url !== 'string' || !url.trim()) {
        res.status(400).json({ error: 'MCP server URL is required.' });
        return;
      }

      const cleanUrl = url.trim();
      const explicitAuth = typeof authHeader === 'string' && authHeader.trim() ? authHeader.trim() : undefined;
      const resolvedOAuth =
        !explicitAuth && typeof oauthGrantId === 'string' && oauthGrantId.trim()
          ? await resolveOAuthAuthorizationHeader(oauthGrantId.trim(), cleanUrl)
          : undefined;

      const result = await connectAndDiscoverMcpServer(cleanUrl, explicitAuth || resolvedOAuth);
      res.json(result);
    } catch (error) {
      if (error instanceof McpAuthRequiredError) {
        const cleanUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
        const oauthChallenge = cleanUrl
          ? await probeMcpOAuthChallenge(cleanUrl, error.wwwAuthenticate, error.message)
          : { required: true as const, message: error.message };
        res.status(401).json({
          error: error.message,
          requiresAuth: true,
          oauth: oauthChallenge,
        });
        return;
      }
      const message = error instanceof Error ? error.message : 'Failed to connect to MCP server.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/mcp/oauth/start', async (req: Request, res: Response) => {
    try {
      const { serverId, serverUrl, clientOrigin, clientId } = req.body ?? {};
      if (typeof serverId !== 'string' || !serverId.trim()) {
        res.status(400).json({ error: 'MCP server ID is required.' });
        return;
      }
      if (typeof serverUrl !== 'string' || !serverUrl.trim()) {
        res.status(400).json({ error: 'MCP server URL is required.' });
        return;
      }

      const appOrigin = resolveSafeAppOrigin(
        req.get('origin') || undefined,
        typeof clientOrigin === 'string' ? clientOrigin : undefined,
        req.get('x-forwarded-host') || req.get('host') || undefined,
      );

      const started = await startMcpOAuthFlow({
        serverId: serverId.trim(),
        serverUrl: serverUrl.trim(),
        appOrigin,
        clientId: typeof clientId === 'string' ? clientId : undefined,
      });

      res.json(started);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to initiate MCP OAuth sign-in.';
      res.status(400).json({ error: message });
    }
  });

  app.get(['/api/mcp/oauth/callback', '/api/mcp/oauth/callback/'], async (req: Request, res: Response) => {
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const code = typeof req.query.code === 'string' ? req.query.code : undefined;
    const error = typeof req.query.error === 'string' ? req.query.error : undefined;
    const errorDescription =
      typeof req.query.error_description === 'string' ? req.query.error_description : undefined;

    const result = await completeMcpOAuthCallback({ state, code, error, errorDescription });
    const targetOrigin = typeof result.clientOrigin === 'string' && /^https?:\/\/[^/\s]+$/i.test(result.clientOrigin)
      ? result.clientOrigin
      : null;
    const messagePayload = {
      type: 'MCP_OAUTH_RESULT',
      ok: result.ok,
      state: result.state,
      serverId: result.serverId,
      grantId: result.grantId,
      expiresAt: result.expiresAt,
      resourceName: result.resourceName,
      error: result.error,
    };

    const heading = result.ok
      ? `Signed in to ${result.resourceName || 'MCP Server'}`
      : 'MCP Sign-In Could Not Complete';
    const subtext = result.ok
      ? 'Connection authorized! Returning you to Nexus AI — you may close this window if it does not close automatically.'
      : result.error || 'Authorization was declined or expired. You can close this window and try again.';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(heading)}</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #0b0b0d; color: #f4f4f5; padding: 20px; }
      .card { max-width: 420px; width: 100%; background: #141418; border: 1px solid #27272a; border-radius: 16px; padding: 24px; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,0.45); }
      .badge { width: 44px; height: 44px; border-radius: 12px; margin: 0 auto 14px; display: flex; align-items: center; justify-content: center; font-size: 20px; background: ${result.ok ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.16)'}; color: ${result.ok ? '#34d399' : '#f87171'}; }
      h1 { font-size: 17px; margin: 0 0 8px; font-weight: 600; }
      p { font-size: 13px; line-height: 1.5; color: #a1a1aa; margin: 0 0 18px; }
      button { appearance: none; border: 1px solid #3f3f46; background: #f4f4f5; color: #09090b; font-size: 13px; font-weight: 600; padding: 10px 18px; border-radius: 10px; cursor: pointer; }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="badge">${result.ok ? '&#10003;' : '&#10005;'}</div>
      <h1>${escapeHtml(heading)}</h1>
      <p>${escapeHtml(subtext)}</p>
      <button type="button" onclick="window.close()">Close Window</button>
    </div>
    <script>
      (function() {
        var payload = ${safeJsonForInlineScript(messagePayload)};
        var targetOrigin = ${safeJsonForInlineScript(targetOrigin)};
        try {
          if (targetOrigin && window.opener && !window.opener.closed) {
            window.opener.postMessage(payload, targetOrigin);
            setTimeout(function() { window.close(); }, 350);
          }
        } catch (err) {}
      })();
    </script>
  </body>
</html>`);
  });

  app.post('/api/mcp/oauth/poll', (req: Request, res: Response) => {
    const { state, pollToken } = req.body ?? {};
    if (typeof state !== 'string' || !state.trim() || typeof pollToken !== 'string' || !pollToken.trim()) {
      res.status(400).json({ status: 'expired', error: 'Invalid poll parameters.' });
      return;
    }
    const result = pollMcpOAuthFlow(state.trim(), pollToken.trim());
    res.json(result);
  });

  app.post('/api/mcp/oauth/disconnect', async (req: Request, res: Response) => {
    const { grantId } = req.body ?? {};
    if (typeof grantId === 'string' && grantId.trim()) {
      await revokeMcpOAuthGrant(grantId.trim());
    }
    res.json({ ok: true });
  });

  app.post('/api/mcp/call', async (req: Request, res: Response) => {
    try {
      const { url, toolName, arguments: toolArgs, transport, authHeader, oauthGrantId } = req.body ?? {};
      if (typeof url !== 'string' || !url.trim()) {
        res.status(400).json({ error: 'MCP server URL is required.' });
        return;
      }
      if (typeof toolName !== 'string' || !toolName.trim()) {
        res.status(400).json({ error: 'Tool name is required.' });
        return;
      }

      const safeArgs =
        toolArgs && typeof toolArgs === 'object' && !Array.isArray(toolArgs)
          ? (toolArgs as Record<string, unknown>)
          : {};
      const validTransport: ServerMcpTransport | undefined =
        transport === 'mcp-http' || transport === 'registry' || transport === 'builtin'
          ? transport
          : undefined;

      const cleanUrl = url.trim();
      const explicitAuth = typeof authHeader === 'string' && authHeader.trim() ? authHeader.trim() : undefined;
      const resolvedOAuth =
        !explicitAuth && typeof oauthGrantId === 'string' && oauthGrantId.trim()
          ? await resolveOAuthAuthorizationHeader(oauthGrantId.trim(), cleanUrl)
          : undefined;

      const result = await callMcpServerTool(cleanUrl, toolName.trim(), safeArgs, {
        transport: validTransport,
        authHeader: explicitAuth || resolvedOAuth,
      });
      res.json(result);
    } catch (error) {
      if (error instanceof McpAuthRequiredError) {
        res.status(401).json({
          error: error.message,
          requiresAuth: true,
        });
        return;
      }
      const message = error instanceof Error ? error.message : 'MCP tool execution failed.';
      res.status(400).json({ error: message });
    }
  });

  app.get('/api/skills/search', async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : 'agent';
      const limit = Number(req.query.limit || 18);
      const result = await searchSkillsSh(q, Number.isFinite(limit) ? limit : 18);
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to search skills.sh registry.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/skills/import/github', async (req: Request, res: Response) => {
    try {
      const { url, skillId } = req.body ?? {};
      if (typeof url !== 'string' || !url.trim()) {
        res.status(400).json({ error: 'GitHub repository URL, owner/repo, or CLI command is required.' });
        return;
      }
      const skills = await importSkillsFromGitHub(
        url.trim(),
        typeof skillId === 'string' && skillId.trim() ? skillId.trim() : undefined
      );
      res.json({ count: skills.length, skills });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to import skills from GitHub.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/skills/import/url', async (req: Request, res: Response) => {
    try {
      const { url } = req.body ?? {};
      if (typeof url !== 'string' || !url.trim()) {
        res.status(400).json({ error: 'HTTPS skill URL is required.' });
        return;
      }
      const skill = await importSkillFromDirectUrl(url.trim());
      res.json({ skill, skills: [skill] });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to fetch skill from URL.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/gemini/generate', async (req: Request, res: Response) => {
    try {
      const { model, contents, config } = req.body ?? {};

      if (typeof model !== 'string' || !MODEL_NAME_PATTERN.test(model)) {
        res.status(400).json({ error: 'Invalid or unsupported Gemini model name.' });
        return;
      }

      const sanitizedContents = validateAndSanitizeContents(contents);
      if (!sanitizedContents) {
        res.status(400).json({ error: 'Request contents must be a non-empty prompt or message history.' });
        return;
      }

      const resolvedModel = resolveGeminiModel(model);
      const geminiConfig = buildSanitizedConfig(resolvedModel, config);
      const ai = getGeminiClient();

      let response;
      try {
        response = await withRetry(() =>
          ai.models.generateContent({
            model: resolvedModel,
            contents: sanitizedContents,
            config: geminiConfig,
          }),
          1
        );
      } catch (primaryError) {
        const { status } = sanitizeErrorMessage(primaryError);
        if (isHighDemandFallbackStatus(status) && resolvedModel !== FALLBACK_FAST_MODEL) {
          console.warn(`[api/gemini/generate] ${resolvedModel} returned ${status}; falling back to ${FALLBACK_FAST_MODEL}`);
          const fallbackConfig = buildSanitizedConfig(FALLBACK_FAST_MODEL, config);
          response = await ai.models.generateContent({
            model: FALLBACK_FAST_MODEL,
            contents: sanitizedContents,
            config: fallbackConfig,
          });
        } else {
          throw primaryError;
        }
      }

      res.json({ text: response.text || '' });
    } catch (error) {
      const { status, message } = sanitizeErrorMessage(error);
      console.error('[api/gemini/generate] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/gemini/stream', async (req: Request, res: Response) => {
    const { model, contents, config, reasoningMode, useWebSearch, mcpTools } = req.body ?? {};

    if (typeof model !== 'string' || !MODEL_NAME_PATTERN.test(model)) {
      res.status(400).json({ error: 'Invalid or unsupported Gemini model name.' });
      return;
    }

    const sanitizedContents = validateAndSanitizeContents(contents);
    if (!sanitizedContents) {
      res.status(400).json({ error: 'Request contents must be a non-empty prompt or message history.' });
      return;
    }

    const resolvedModel = resolveGeminiModel(model);
    const mergedConfig = {
      ...(config && typeof config === 'object' ? config : {}),
      reasoningMode,
      useWebSearch,
    };

    // Attach active MCP tools as Gemini FunctionDeclarations
    const { declarations: mcpDeclarations, toolMap: mcpToolMap } = buildGeminiToolRegistry(mcpTools);
    const buildStreamConfigForModel = (targetModel: string): Record<string, unknown> => {
      const cfg = buildSanitizedConfig(targetModel, mergedConfig);
      if (mcpDeclarations.length > 0) {
        const existingTools = Array.isArray(cfg.tools) ? (cfg.tools as Record<string, unknown>[]) : [];
        cfg.tools = [...existingTools, { functionDeclarations: mcpDeclarations }];

        // Per Gemini 3/4 hybrid tool spec: enable includeServerSideToolInvocations when combining built-in tools with custom functions
        if (existingTools.length > 0) {
          cfg.toolConfig = {
            ...(cfg.toolConfig && typeof cfg.toolConfig === 'object' ? (cfg.toolConfig as Record<string, unknown>) : {}),
            includeServerSideToolInvocations: true,
          };
        }

        const groupedByServer = new Map<string, string[]>();
        for (const t of mcpToolMap.values()) {
          const list = groupedByServer.get(t.serverName) || [];
          list.push(`${t.command}${t.description ? ` (${t.description.slice(0, 140)})` : ''}`);
          groupedByServer.set(t.serverName, list);
        }
        const serverSummary = Array.from(groupedByServer.entries())
          .map(([srv, tools]) => `- MCP Server "${srv}": ${tools.join('; ')}`)
          .join('\n');

        const mcpInstruction =
          `\n\nYou have access to live Model Context Protocol (MCP) tools:\n${serverSummary}\n` +
          `IMPORTANT: Whenever the user asks about a library, component, service, or topic matching any connected MCP server or tool above, ALWAYS invoke the relevant MCP tool(s) first before answering. ` +
          `Never say you are unfamiliar with a library/service if a connected MCP server provides tools for it. ` +
          `If the user starts a message with /<tool_name>, invoke that MCP tool directly with the relevant arguments.`;
        cfg.systemInstruction = `${typeof cfg.systemInstruction === 'string' ? cfg.systemInstruction : ''}${mcpInstruction}`;
      }
      return cfg;
    };

    let activeModel = resolvedModel;
    let activeGeminiConfig = buildStreamConfigForModel(activeModel);

    let clientDisconnected = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
      }
    });

    let emittedAnyOutput = false;

    try {
      const ai = getGeminiClient();

      // Normalize contents to an array so we can append functionCall / functionResponse turns cleanly
      const conversationContents: Array<{ role: string; parts: any[] }> =
        typeof sanitizedContents === 'string'
          ? [{ role: 'user', parts: [{ text: sanitizedContents }] }]
          : sanitizedContents.map((c) => ({ role: c.role || 'user', parts: [...(c.parts || [])] }));

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();

      const sendEvent = (payload: Record<string, unknown>) => {
        if (!clientDisconnected && !res.writableEnded) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        }
      };

      const MAX_TOOL_ROUNDS = mcpDeclarations.length > 0 ? 5 : 1;
      let planEmitted = false;
      let totalToolCalls = 0;
      let previousRoundObsIds: string[] = [];
      let latestThoughtText = '';
      let latestAnswerText = '';

      const emitStatus = (message: string) => {
        sendEvent({ type: 'status', message });
      };

      const initialModelLabel = formatGeminiDisplayName(activeModel);
      if (useWebSearch === true) {
        emitStatus('Searching the web for relevant information...');
      } else if (reasoningMode === 'agentic') {
        emitStatus(`Planning multi-step reasoning with ${initialModelLabel}...`);
      } else if (reasoningMode === 'analyst') {
        emitStatus(`Analyzing data with ${initialModelLabel}...`);
      } else {
        emitStatus(`Connecting to ${initialModelLabel}...`);
      }

      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        if (clientDisconnected) break;

        let roundModelParts: any[] = [];
        let roundFunctionCalls: Array<{ id?: string; name: string; args: Record<string, unknown> }> = [];
        let roundThoughtText = '';
        let roundAnswerText = '';
        let announcedStreaming = false;
        let announcedThinking = false;

        const consumeRoundStream = async (targetModel: string, targetConfig: Record<string, unknown>) => {
          const stream = await withRetry(
            () =>
              ai.models.generateContentStream({
                model: targetModel,
                contents: conversationContents as any,
                config: targetConfig,
              }),
            1
          );

          let inThoughtBlock = false;
          const iterator = stream[Symbol.asyncIterator]();

          try {
            while (!clientDisconnected) {
              const { value: chunk, done } = await nextStreamChunkWithTimeout(iterator, STREAM_CHUNK_IDLE_TIMEOUT_MS);
              if (done) break;

              const parts = chunk.candidates?.[0]?.content?.parts;
              if (parts && parts.length > 0) {
                for (const part of parts) {
                  roundModelParts.push(part);
                  const typedPart = part as {
                    thought?: boolean;
                    text?: string;
                    functionCall?: { id?: string; name?: string; args?: Record<string, unknown> };
                  };
                  const isThought = Boolean(typedPart.thought);

                  if (typedPart.functionCall && typedPart.functionCall.name) {
                    if (inThoughtBlock) {
                      sendEvent({ type: 'chunk', text: '[/OLLAMA_THINKING]' });
                      inThoughtBlock = false;
                    }
                    roundFunctionCalls.push({
                      id: typedPart.functionCall.id,
                      name: typedPart.functionCall.name,
                      args:
                        typedPart.functionCall.args && typeof typedPart.functionCall.args === 'object'
                          ? typedPart.functionCall.args
                          : {},
                    });
                    continue;
                  }

                  if (isThought && !inThoughtBlock) {
                    if (!announcedThinking) {
                      announcedThinking = true;
                      emitStatus('Reasoning through the problem...');
                    }
                    sendEvent({ type: 'chunk', text: '[OLLAMA_THINKING]' });
                    inThoughtBlock = true;
                  } else if (!isThought && inThoughtBlock) {
                    sendEvent({ type: 'chunk', text: '[/OLLAMA_THINKING]' });
                    inThoughtBlock = false;
                  }

                  if (typedPart.text) {
                    emittedAnyOutput = true;
                    if (isThought) {
                      roundThoughtText += typedPart.text;
                    } else {
                      if (!announcedStreaming) {
                        announcedStreaming = true;
                        emitStatus('Writing response...');
                      }
                      roundAnswerText += typedPart.text;
                    }
                    sendEvent({ type: 'chunk', text: typedPart.text });
                  }
                }
              } else if (chunk.text) {
                if (inThoughtBlock) {
                  sendEvent({ type: 'chunk', text: '[/OLLAMA_THINKING]' });
                  inThoughtBlock = false;
                }
                if (!announcedStreaming) {
                  announcedStreaming = true;
                  emitStatus('Writing response...');
                }
                emittedAnyOutput = true;
                roundAnswerText += chunk.text;
                roundModelParts.push({ text: chunk.text });
                sendEvent({ type: 'chunk', text: chunk.text });
              }

              const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
              if (groundingChunks && groundingChunks.length > 0) {
                emitStatus(`Reviewing ${groundingChunks.length} web source${groundingChunks.length === 1 ? '' : 's'}...`);
                sendEvent({ type: 'sources', sources: groundingChunks });
              }
            }
          } finally {
            if (inThoughtBlock) {
              sendEvent({ type: 'chunk', text: '[/OLLAMA_THINKING]' });
            }
          }
        };

        try {
          await consumeRoundStream(activeModel, activeGeminiConfig);
        } catch (roundErr) {
          const { status } = sanitizeErrorMessage(roundErr);
          const canFallback =
            !emittedAnyOutput &&
            roundFunctionCalls.length === 0 &&
            isHighDemandFallbackStatus(status) &&
            activeModel !== FALLBACK_FAST_MODEL;

          if (canFallback) {
            console.warn(`[api/gemini/stream] ${activeModel} returned ${status} before output; switching to ${FALLBACK_FAST_MODEL}`);
            emitStatus(`${formatGeminiDisplayName(activeModel)} is busy — switching to ${formatGeminiDisplayName(FALLBACK_FAST_MODEL)}...`);
            activeModel = FALLBACK_FAST_MODEL;
            activeGeminiConfig = buildStreamConfigForModel(activeModel);
            roundModelParts = [];
            roundFunctionCalls = [];
            roundThoughtText = '';
            roundAnswerText = '';
            announcedStreaming = false;
            announcedThinking = false;
            await consumeRoundStream(activeModel, activeGeminiConfig);
          } else {
            throw roundErr;
          }
        }

        if (roundThoughtText) {
          latestThoughtText = roundThoughtText;
        }
        if (roundAnswerText) {
          latestAnswerText = roundAnswerText;
        }

        // If no MCP function calls were invoked this round, emit final trace step (if multi-step) and finish
        if (roundFunctionCalls.length === 0 || clientDisconnected) {
          if (!clientDisconnected) {
            if (totalToolCalls > 0) {
              sendEvent({
                type: 'trace_step',
                step: {
                  id: 'step-final',
                  type: 'final',
                  dependsOn: previousRoundObsIds,
                  status: 'completed',
                  timestamp: Date.now(),
                  thought: `Synthesized final response using ${totalToolCalls} tool observation${totalToolCalls === 1 ? '' : 's'}.`,
                  finalAnswer: latestAnswerText.slice(0, 4000),
                  output: latestAnswerText.slice(0, 4000),
                },
              });
            } else if (reasoningMode === 'agentic' && latestThoughtText.trim()) {
              const thoughtStepId = 'step-plan-1';
              sendEvent({
                type: 'trace_step',
                step: {
                  id: thoughtStepId,
                  type: 'plan',
                  dependsOn: [],
                  status: 'completed',
                  timestamp: Date.now(),
                  thought: latestThoughtText.trim().slice(0, 3000),
                  output: latestThoughtText.trim().slice(0, 3000),
                },
              });
              sendEvent({
                type: 'trace_step',
                step: {
                  id: 'step-final',
                  type: 'final',
                  dependsOn: [thoughtStepId],
                  status: 'completed',
                  timestamp: Date.now(),
                  thought: 'Produced final answer from reasoning plan.',
                  finalAnswer: latestAnswerText.slice(0, 4000),
                  output: latestAnswerText.slice(0, 4000),
                },
              });
            }
          }
          break;
        }

        // Emit an explicit planning step on the first tool round so the trace graph has a clear root
        if (!planEmitted) {
          planEmitted = true;
          const plannedToolNames = roundFunctionCalls.map((fc) => {
            const desc = mcpToolMap.get(fc.name);
            return desc ? `${desc.serverName} / ${desc.command}` : fc.name;
          });
          sendEvent({
            type: 'trace_step',
            step: {
              id: 'step-plan',
              type: 'plan',
              dependsOn: [],
              status: 'completed',
              timestamp: Date.now(),
              thought:
                roundThoughtText.trim().slice(0, 1200) ||
                `Planned ${roundFunctionCalls.length} MCP tool invocation${roundFunctionCalls.length === 1 ? '' : 's'} to gather verified data.`,
              output: `Scheduled tools: ${plannedToolNames.join(', ')}`,
            },
          });
        }

        // Preserve exact model turn (including functionCall and any thoughtSignature parts)
        conversationContents.push({ role: 'model', parts: roundModelParts });

        const functionResponseParts: any[] = [];
        const currentRoundObsIds: string[] = [];
        const toolParentIds = previousRoundObsIds.length > 0 ? [...previousRoundObsIds] : ['step-plan'];

        for (let idx = 0; idx < roundFunctionCalls.length; idx++) {
          if (clientDisconnected) break;
          const fc = roundFunctionCalls[idx];
          const descriptor = mcpToolMap.get(fc.name);
          const displayToolName = descriptor ? `${descriptor.serverName} / ${descriptor.command}` : fc.name;
          const serializedArgs = JSON.stringify(fc.args, null, 2);
          const toolStepId = `step-r${round + 1}-tool-${idx + 1}`;
          const obsStepId = `step-r${round + 1}-obs-${idx + 1}`;
          totalToolCalls += 1;

          emitStatus(`Running tool: ${descriptor?.command || fc.name}...`);

          sendEvent({
            type: 'trace_step',
            step: {
              id: toolStepId,
              type: 'tool',
              dependsOn: toolParentIds,
              status: 'completed',
              timestamp: Date.now(),
              thought: `Calling MCP tool "${descriptor?.command || fc.name}" on ${descriptor?.serverName || 'MCP Server'}.`,
              toolName: displayToolName,
              toolInput: serializedArgs,
              output: `Dispatched ${displayToolName} with ${Object.keys(fc.args).length} argument${Object.keys(fc.args).length === 1 ? '' : 's'}.`,
            },
          });

          const toolStartMs = Date.now();
          let toolResultText: string;
          let isToolError = false;

          if (!descriptor) {
            isToolError = true;
            toolResultText = `MCP tool "${fc.name}" is not available or disabled.`;
          } else {
            try {
              const resolvedOAuth =
                !descriptor.authHeader && descriptor.oauthGrantId
                  ? await resolveOAuthAuthorizationHeader(descriptor.oauthGrantId, descriptor.serverUrl)
                  : undefined;
              const callResult = await callMcpServerTool(descriptor.serverUrl, descriptor.command, fc.args, {
                transport: descriptor.transport,
                authHeader: descriptor.authHeader || resolvedOAuth,
              });
              isToolError = callResult.isError;
              toolResultText = callResult.text;
            } catch (toolErr) {
              isToolError = true;
              toolResultText = toolErr instanceof Error ? toolErr.message : 'MCP tool call failed.';
            }
          }

          const durationMs = Math.max(1, Date.now() - toolStartMs);
          currentRoundObsIds.push(obsStepId);

          sendEvent({
            type: 'trace_step',
            step: {
              id: obsStepId,
              type: 'observation',
              dependsOn: [toolStepId],
              status: isToolError ? 'error' : 'completed',
              durationMs,
              timestamp: Date.now(),
              thought: isToolError
                ? `MCP tool "${descriptor?.command || fc.name}" returned an error.`
                : `Received result from "${descriptor?.command || fc.name}" in ${durationMs}ms.`,
              toolName: displayToolName,
              observation: toolResultText.slice(0, 4000),
              output: toolResultText.slice(0, 4000),
            },
          });

          const fnResponsePayload: Record<string, unknown> = {
            name: fc.name,
            response: isToolError ? { error: toolResultText } : { result: toolResultText },
          };
          if (fc.id) {
            fnResponsePayload.id = fc.id;
          }
          functionResponseParts.push({ functionResponse: fnResponsePayload });
        }

        emitStatus(
          `Synthesizing results from ${roundFunctionCalls.map((fc) => mcpToolMap.get(fc.name)?.command || fc.name).join(', ')}...`
        );
        previousRoundObsIds = currentRoundObsIds;
        conversationContents.push({ role: 'user', parts: functionResponseParts });
      }

      sendEvent({ type: 'done' });
      if (!res.writableEnded) {
        res.end();
      }
    } catch (error) {
      const { status, message } = sanitizeErrorMessage(error);
      const userFriendlyMessage =
        emittedAnyOutput && isHighDemandFallbackStatus(status)
          ? 'The model experienced temporary high demand mid-response. Your partial answer was kept — click Regenerate to continue.'
          : message;
      console.error('[api/gemini/stream] Error:', message);
      if (!res.headersSent) {
        res.status(status).json({ error: userFriendlyMessage });
      } else if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ type: 'error', error: userFriendlyMessage })}\n\n`);
        res.end();
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      // SPA fallback for client routes only. Missing static files (anything with an extension,
      // or under /assets and /pyodide) must 404: serving index.html there makes the browser try
      // to execute HTML as JS/WASM and fail with a confusing error.
      const isStaticPath = /\.[a-z0-9]+$/i.test(req.path) || req.path.startsWith('/assets/') || req.path.startsWith('/pyodide/');
      if (req.method === 'GET' && !req.path.startsWith('/api/') && !isStaticPath) {
        res.sendFile(path.join(distPath, 'index.html'));
        return;
      }
      next();
    });
  }

  // JSON error handler: malformed or oversized bodies get a clean 4xx instead of an HTML stack trace.
  app.use((err: unknown, _req: Request, res: Response, next: (err?: unknown) => void) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const e = err as { status?: number; type?: string; message?: string };
    const status = typeof e?.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 500;
    if (status >= 500) console.error('[server] Unhandled error:', e?.message || err);
    res.status(status).json({
      error: e?.type === 'entity.too.large'
        ? 'Request body is too large.'
        : status < 500 && e?.message ? e.message : 'Internal server error.',
    });
  });

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT} (${process.env.NODE_ENV === 'production' ? 'production' : 'development'})`);
  });

  // Let in-flight requests and streams finish on deploys instead of being cut off mid-response.
  const shutdown = (signal: string) => {
    console.log(`[server] ${signal} received, shutting down...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
