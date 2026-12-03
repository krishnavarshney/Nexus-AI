import dns from 'dns/promises';
import net from 'net';
import type { FunctionDeclaration, Schema, Type } from '@google/genai';

export type ServerMcpTransport = 'mcp-http' | 'registry' | 'builtin';

export interface ServerMcpToolDescriptor {
  id: string;
  command: string;
  description: string;
  serverId?: string;
  serverName: string;
  serverUrl: string;
  inputSchema?: Record<string, unknown>;
  transport?: ServerMcpTransport;
  authHeader?: string;
  oauthGrantId?: string;
}

export class McpAuthRequiredError extends Error {
  status = 401;
  wwwAuthenticate?: string;

  constructor(message: string, wwwAuthenticate?: string) {
    super(message);
    this.name = 'McpAuthRequiredError';
    this.wwwAuthenticate = wwwAuthenticate;
  }
}

export interface McpConnectResult {
  name: string;
  transport: ServerMcpTransport;
  protocolVersion?: string;
  tools: Array<{
    name: string;
    description: string;
    inputSchema?: Record<string, unknown>;
  }>;
}

export interface McpCallResult {
  isError: boolean;
  text: string;
  raw?: unknown;
}

export const BUILTIN_MCP_URL = 'builtin://nexus-mcp';
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2MB cap

// --- SSRF-Safe URL Validation ---

function isPrivateOrReservedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrReservedIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // fc00::/7 ULA
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // fe80::/10 link-local
  }
  if (normalized.startsWith('::ffff:')) {
    const mappedV4 = normalized.slice('::ffff:'.length);
    if (net.isIPv4(mappedV4)) return isPrivateOrReservedIPv4(mappedV4);
  }
  return false;
}

function isBlockedIp(address: string): boolean {
  if (net.isIPv4(address)) return isPrivateOrReservedIPv4(address);
  if (net.isIPv6(address)) return isPrivateOrReservedIPv6(address);
  return true;
}

export async function validateRemoteHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format. Please provide a valid http:// or https:// URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// URLs are permitted.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials in URLs are not permitted. Use the Authorization field instead.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Access to local or internal network addresses is not permitted.');
  }

  if (net.isIP(host)) {
    if (isBlockedIp(host)) {
      throw new Error('Access to private, loopback, or link-local IP addresses is not permitted.');
    }
    return parsed;
  }

  try {
    const resolved = await dns.lookup(host, { all: true });
    if (!resolved.length) {
      throw new Error(`Could not resolve hostname: ${host}`);
    }
    for (const record of resolved) {
      if (isBlockedIp(record.address)) {
        throw new Error('The target host resolves to a private or restricted IP address.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('restricted IP')) {
      throw err;
    }
    throw new Error(`Unable to resolve server host "${host}".`);
  }

  return parsed;
}

async function readCappedText(response: globalThis.Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let total = 0;
  let result = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_RESPONSE_BYTES) {
      reader.cancel().catch(() => {});
      throw new Error('Remote server response exceeded the 2 MB safety limit.');
    }
    result += decoder.decode(value, { stream: true });
  }
  result += decoder.decode();
  return result;
}

// --- Safe Recursive-Descent Math Evaluator (No eval / Function) ---

function evaluateSafeMath(expr: string): number {
  const tokens: string[] = [];
  const tokenRegex = /\s*(\d+(?:\.\d+)?|[a-zA-Z_][a-zA-Z0-9_]*|[+\-*/%^(),])\s*/g;
  let match: RegExpExecArray | null;
  let consumed = 0;
  while ((match = tokenRegex.exec(expr)) !== null) {
    if (match.index !== consumed) {
      throw new Error(`Unexpected token near "${expr.slice(consumed, match.index)}"`);
    }
    tokens.push(match[1]);
    consumed = tokenRegex.lastIndex;
  }
  if (consumed !== expr.length) {
    throw new Error(`Unexpected character near "${expr.slice(consumed)}"`);
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const CONSTANTS: Record<string, number> = {
    pi: Math.PI,
    e: Math.E,
    tau: Math.PI * 2,
  };

  const FUNCTIONS: Record<string, (...args: number[]) => number> = {
    sqrt: Math.sqrt,
    abs: Math.abs,
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    log: Math.log10,
    ln: Math.log,
    exp: Math.exp,
    round: Math.round,
    floor: Math.floor,
    ceil: Math.ceil,
    min: Math.min,
    max: Math.max,
    pow: Math.pow,
  };

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if ((op === '/' || op === '%') && right === 0) {
        throw new Error('Division by zero');
      }
      left = op === '*' ? left * right : op === '/' ? left / right : left % right;
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      const exponent = parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok === '(') {
      consume();
      const val = parseExpression();
      if (consume() !== ')') throw new Error('Missing closing parenthesis');
      return val;
    }

    if (/^\d/.test(tok)) {
      consume();
      return Number(tok);
    }

    if (/^[a-zA-Z_]/.test(tok)) {
      const ident = consume().toLowerCase();
      if (peek() === '(') {
        consume();
        const fn = FUNCTIONS[ident];
        if (!fn) throw new Error(`Unknown function: ${ident}`);
        const args: number[] = [];
        if (peek() !== ')') {
          args.push(parseExpression());
          while (peek() === ',') {
            consume();
            args.push(parseExpression());
          }
        }
        if (consume() !== ')') throw new Error(`Missing closing parenthesis for ${ident}`);
        return fn(...args);
      }
      if (ident in CONSTANTS) return CONSTANTS[ident];
      throw new Error(`Unknown identifier: ${ident}`);
    }

    throw new Error(`Unexpected token: ${tok}`);
  }

  const value = parseExpression();
  if (pos !== tokens.length) {
    throw new Error(`Unexpected trailing token: ${tokens[pos]}`);
  }
  if (!Number.isFinite(value)) {
    throw new Error('Calculation produced a non-finite result');
  }
  return value;
}

// --- Built-in Nexus Utility MCP Server ---

const BUILTIN_TOOLS: Array<{
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<McpCallResult>;
}> = [
  {
    name: 'get_current_time',
    description: 'Returns the exact current date and time in UTC and an optional IANA timezone (e.g. America/New_York, Asia/Tokyo, Europe/London).',
    inputSchema: {
      type: 'object',
      properties: {
        timezone: {
          type: 'string',
          description: 'Optional IANA timezone name such as "UTC", "America/New_York", "Europe/London", or "Asia/Kolkata".',
        },
      },
    },
    execute: async (args) => {
      const now = new Date();
      const tz = typeof args.timezone === 'string' && args.timezone.trim() ? args.timezone.trim() : 'UTC';
      try {
        const formatted = new Intl.DateTimeFormat('en-US', {
          timeZone: tz,
          dateStyle: 'full',
          timeStyle: 'long',
        }).format(now);
        return {
          isError: false,
          text: JSON.stringify({
            timezone: tz,
            formatted,
            isoUtc: now.toISOString(),
            unixSeconds: Math.floor(now.getTime() / 1000),
          }, null, 2),
        };
      } catch {
        return {
          isError: true,
          text: `Invalid IANA timezone "${tz}". Example valid timezones: UTC, America/New_York, Europe/London, Asia/Tokyo.`,
        };
      }
    },
  },
  {
    name: 'calculate_expression',
    description: 'Evaluates mathematical expressions accurately, supporting arithmetic (+, -, *, /, %, ^), parentheses, and functions like sqrt, abs, sin, cos, tan, log, ln, round, min, max, pi, e.',
    inputSchema: {
      type: 'object',
      properties: {
        expression: {
          type: 'string',
          description: 'Mathematical expression to evaluate, e.g. "(1250 * 1.08) + sqrt(144)".',
        },
      },
      required: ['expression'],
    },
    execute: async (args) => {
      const expr = typeof args.expression === 'string' ? args.expression.trim() : '';
      if (!expr || expr.length > 300) {
        return { isError: true, text: 'Please provide a valid mathematical expression (1-300 characters).' };
      }
      try {
        const result = evaluateSafeMath(expr);
        return {
          isError: false,
          text: JSON.stringify({ expression: expr, result }, null, 2),
        };
      } catch (err) {
        return { isError: true, text: err instanceof Error ? err.message : 'Failed to evaluate expression.' };
      }
    },
  },
  {
    name: 'convert_units',
    description: 'Converts values between common length (m, km, mi, ft, in, cm), mass (kg, g, lb, oz), temperature (C, F, K), and digital storage (B, KB, MB, GB, TB) units.',
    inputSchema: {
      type: 'object',
      properties: {
        value: { type: 'number', description: 'Numeric value to convert.' },
        from: { type: 'string', description: 'Source unit (e.g. km, mi, kg, lb, C, F, GB, MB).' },
        to: { type: 'string', description: 'Target unit (e.g. mi, km, lb, kg, F, C, MB, GB).' },
      },
      required: ['value', 'from', 'to'],
    },
    execute: async (args) => {
      const value = typeof args.value === 'number' ? args.value : Number(args.value);
      const from = String(args.from || '').trim().toLowerCase();
      const to = String(args.to || '').trim().toLowerCase();
      if (!Number.isFinite(value)) {
        return { isError: true, text: 'Value must be a finite number.' };
      }

      // Temperature
      const tempUnits = new Set(['c', 'celsius', 'f', 'fahrenheit', 'k', 'kelvin']);
      if (tempUnits.has(from) && tempUnits.has(to)) {
        let celsius = value;
        if (from.startsWith('f')) celsius = ((value - 32) * 5) / 9;
        else if (from.startsWith('k')) celsius = value - 273.15;

        let out = celsius;
        if (to.startsWith('f')) out = (celsius * 9) / 5 + 32;
        else if (to.startsWith('k')) out = celsius + 273.15;

        return {
          isError: false,
          text: JSON.stringify({ input: `${value} ${args.from}`, output: `${Number(out.toFixed(4))} ${args.to}`, numericResult: Number(out.toFixed(6)) }, null, 2),
        };
      }

      const tables: Array<Record<string, number>> = [
        { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 },
        { mg: 0.000001, g: 0.001, kg: 1, oz: 0.0283495231, lb: 0.45359237, lbs: 0.45359237 },
        { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4 },
      ];

      for (const table of tables) {
        if (from in table && to in table) {
          const converted = (value * table[from]) / table[to];
          return {
            isError: false,
            text: JSON.stringify({ input: `${value} ${args.from}`, output: `${Number(converted.toFixed(6))} ${args.to}`, numericResult: Number(converted.toFixed(6)) }, null, 2),
          };
        }
      }

      return { isError: true, text: `Unsupported unit conversion from "${args.from}" to "${args.to}".` };
    },
  },
  {
    name: 'inspect_webpage',
    description: 'Fetches a public webpage URL and returns its HTTP status, page title, meta description, and a clean text excerpt.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Public http:// or https:// webpage URL to inspect.' },
      },
      required: ['url'],
    },
    execute: async (args) => {
      const rawUrl = typeof args.url === 'string' ? args.url.trim() : '';
      if (!rawUrl) return { isError: true, text: 'A URL is required.' };
      try {
        const safeUrl = await validateRemoteHttpUrl(rawUrl);
        const resp = await fetch(safeUrl.toString(), {
          method: 'GET',
          headers: { 'User-Agent': 'NexusAI-MCP/1.0', Accept: 'text/html, text/plain, application/json;q=0.9' },
          redirect: 'manual',
          signal: AbortSignal.timeout(8000),
        });
        const body = await readCappedText(resp);
        const titleMatch = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const descMatch = body.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
        const plainText = body
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 1800);

        return {
          isError: !resp.ok,
          text: JSON.stringify({
            url: safeUrl.toString(),
            status: resp.status,
            title: titleMatch ? titleMatch[1].trim() : null,
            description: descMatch ? descMatch[1].trim() : null,
            excerpt: plainText,
          }, null, 2),
        };
      } catch (err) {
        return { isError: true, text: err instanceof Error ? err.message : 'Failed to inspect webpage.' };
      }
    },
  },
  {
    name: 'json_extract',
    description: 'Parses a JSON string and extracts a value at a dot-separated path (e.g. "user.profile.name" or "items.0.title").',
    inputSchema: {
      type: 'object',
      properties: {
        json: { type: 'string', description: 'Valid JSON string.' },
        path: { type: 'string', description: 'Dot-separated path to extract (empty returns formatted JSON).' },
      },
      required: ['json'],
    },
    execute: async (args) => {
      try {
        const parsed = JSON.parse(String(args.json || ''));
        const pathStr = typeof args.path === 'string' ? args.path.trim() : '';
        if (!pathStr) {
          return { isError: false, text: JSON.stringify(parsed, null, 2) };
        }
        const segments = pathStr.split('.').filter(Boolean);
        let cursor: any = parsed;
        for (const seg of segments) {
          if (cursor == null || typeof cursor !== 'object') {
            return { isError: true, text: `Path "${pathStr}" not found at "${seg}".` };
          }
          if (seg === '__proto__' || seg === 'constructor' || seg === 'prototype') {
            return { isError: true, text: 'Invalid path segment.' };
          }
          cursor = cursor[seg];
        }
        return { isError: false, text: JSON.stringify({ path: pathStr, value: cursor }, null, 2) };
      } catch (err) {
        return { isError: true, text: err instanceof Error ? err.message : 'Invalid JSON input.' };
      }
    },
  },
];

// --- MCP Streamable HTTP (JSON-RPC 2.0) Helpers ---

function buildAuthHeaders(authHeader?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (typeof authHeader === 'string' && authHeader.trim()) {
    const trimmed = authHeader.trim();
    headers['Authorization'] = /^(Bearer|Basic|Token)\s+/i.test(trimmed) ? trimmed : `Bearer ${trimmed}`;
  }
  return headers;
}

function parseJsonOrSsePayload(contentType: string, rawText: string, expectedId?: number): any {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  if (contentType.includes('text/event-stream') || trimmed.startsWith('event:') || trimmed.startsWith('data:')) {
    const messages: any[] = [];
    for (const line of trimmed.split('\n')) {
      const cleanLine = line.trim();
      if (!cleanLine.startsWith('data:')) continue;
      const payload = cleanLine.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        messages.push(JSON.parse(payload));
      } catch {
        // Ignore non-JSON SSE lines
      }
    }
    if (expectedId !== undefined) {
      const matched = messages.find((m) => m?.id === expectedId);
      if (matched) return matched;
    }
    return messages[messages.length - 1] ?? null;
  }

  return JSON.parse(trimmed);
}

async function sendMcpJsonRpc(
  endpointUrl: string,
  method: string,
  params: Record<string, unknown> | undefined,
  options: { id?: number; sessionId?: string; authHeader?: string; timeoutMs?: number } = {},
): Promise<{ data: any; sessionId?: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    'User-Agent': 'NexusAI-MCP/1.0',
    ...buildAuthHeaders(options.authHeader),
  };
  if (options.sessionId) {
    headers['Mcp-Session-Id'] = options.sessionId;
  }

  const body: Record<string, unknown> = {
    jsonrpc: '2.0',
    method,
  };
  if (options.id !== undefined) {
    body.id = options.id;
  }
  if (params !== undefined) {
    body.params = params;
  }

  const response = await fetch(endpointUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    redirect: 'manual',
    signal: AbortSignal.timeout(options.timeoutMs ?? 12000),
  });

  if (response.status >= 300 && response.status < 400) {
    throw new Error(`MCP server returned redirect (${response.status}). Please provide the final direct endpoint URL.`);
  }

  const newSessionId = response.headers.get('mcp-session-id') || options.sessionId;
  const contentType = response.headers.get('content-type') || '';
  const text = await readCappedText(response);

  if (!response.ok) {
    let errDetail = `HTTP ${response.status} ${response.statusText}`;
    try {
      const parsedErr = parseJsonOrSsePayload(contentType, text, options.id);
      if (parsedErr?.error?.message) errDetail = parsedErr.error.message;
      else if (parsedErr?.message) errDetail = parsedErr.message;
    } catch {
      if (text && text.length < 240) errDetail = `${errDetail}: ${text}`;
    }
    if (response.status === 401) {
      throw new McpAuthRequiredError(
        errDetail,
        response.headers.get('www-authenticate') || undefined,
      );
    }
    throw new Error(errDetail);
  }

  if (options.id === undefined || response.status === 202 || !text.trim()) {
    return { data: null, sessionId: newSessionId };
  }

  const parsed = parseJsonOrSsePayload(contentType, text, options.id);
  if (parsed?.error) {
    throw new Error(parsed.error.message || `MCP JSON-RPC error (${parsed.error.code ?? 'unknown'})`);
  }
  return { data: parsed, sessionId: newSessionId };
}

export async function connectAndDiscoverMcpServer(rawUrl: string, authHeader?: string): Promise<McpConnectResult> {
  if (rawUrl.trim() === BUILTIN_MCP_URL) {
    return {
      name: 'Nexus Built-in MCP',
      transport: 'builtin',
      protocolVersion: '2025-03-26',
      tools: BUILTIN_TOOLS.map(({ name, description, inputSchema }) => ({
        name,
        description,
        inputSchema,
      })),
    };
  }

  const safeUrl = await validateRemoteHttpUrl(rawUrl);
  const endpoint = safeUrl.toString();

  // 1. Try real MCP Streamable HTTP JSON-RPC 2.0 handshake
  let mcpError: Error | null = null;
  try {
    const initResp = await sendMcpJsonRpc(
      endpoint,
      'initialize',
      {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'Nexus AI', version: '1.0.0' },
      },
      { id: 1, authHeader, timeoutMs: 10000 },
    );

    const sessionId = initResp.sessionId;
    const serverName =
      initResp.data?.result?.serverInfo?.name ||
      safeUrl.hostname.replace(/^www\./, '');
    const protocolVersion = initResp.data?.result?.protocolVersion;

    // Best-effort initialized notification
    await sendMcpJsonRpc(endpoint, 'notifications/initialized', {}, { sessionId, authHeader, timeoutMs: 4000 }).catch(() => {});

    const listResp = await sendMcpJsonRpc(endpoint, 'tools/list', {}, { id: 2, sessionId, authHeader, timeoutMs: 10000 });
    const rawTools = Array.isArray(listResp.data?.result?.tools) ? listResp.data.result.tools : [];

    return {
      name: String(serverName),
      transport: 'mcp-http',
      protocolVersion,
      tools: rawTools
        .filter((t: any) => t && typeof t.name === 'string')
        .map((t: any) => ({
          name: t.name,
          description: typeof t.description === 'string' && t.description.trim() ? t.description.trim() : `MCP tool "${t.name}"`,
          inputSchema: t.inputSchema && typeof t.inputSchema === 'object' ? t.inputSchema : undefined,
        })),
    };
  } catch (err) {
    if (err instanceof McpAuthRequiredError) {
      throw err;
    }
    mcpError = err instanceof Error ? err : new Error('MCP JSON-RPC connection failed');
  }

  // 2. Fallback: Legacy HTTP registry.json format
  try {
    const base = endpoint.endsWith('/') ? endpoint.slice(0, -1) : endpoint;
    const registryUrl = base.endsWith('/registry.json') ? base : `${base}/registry.json`;
    const resp = await fetch(registryUrl, {
      method: 'GET',
      headers: { Accept: 'application/json', 'User-Agent': 'NexusAI-MCP/1.0', ...buildAuthHeaders(authHeader) },
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });

    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }

    const text = await readCappedText(resp);
    const data = JSON.parse(text);
    if (data && typeof data === 'object' && data.commands && typeof data.commands === 'object') {
      const tools = Object.entries(data.commands).map(([name, details]: [string, any]) => ({
        name,
        description: typeof details?.description === 'string' ? details.description : `Tool ${name}`,
        inputSchema: details?.inputSchema && typeof details.inputSchema === 'object' ? details.inputSchema : undefined,
      }));
      return {
        name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : safeUrl.hostname,
        transport: 'registry',
        tools,
      };
    }
  } catch {
    // Fall through to primary MCP error
  }

  throw new Error(mcpError?.message || 'Failed to connect to MCP server.');
}

function extractMcpToolOutputText(result: any): string {
  if (!result) return '';
  if (typeof result === 'string') return result;

  if (Array.isArray(result.content)) {
    const parts = result.content.map((item: any) => {
      if (typeof item === 'string') return item;
      if (item?.type === 'text' && typeof item.text === 'string') return item.text;
      if (item?.type === 'resource' && item.resource?.text) return item.resource.text;
      return JSON.stringify(item);
    });
    return parts.join('\n').trim();
  }

  if (result.structuredContent !== undefined) {
    return JSON.stringify(result.structuredContent, null, 2);
  }

  return JSON.stringify(result, null, 2);
}

export async function callMcpServerTool(
  rawUrl: string,
  toolName: string,
  args: Record<string, unknown> = {},
  options: { transport?: ServerMcpTransport; authHeader?: string } = {},
): Promise<McpCallResult> {
  if (rawUrl.trim() === BUILTIN_MCP_URL || options.transport === 'builtin') {
    const tool = BUILTIN_TOOLS.find((t) => t.name === toolName);
    if (!tool) {
      return { isError: true, text: `Built-in MCP tool "${toolName}" was not found.` };
    }
    return tool.execute(args);
  }

  const safeUrl = await validateRemoteHttpUrl(rawUrl);
  const endpoint = safeUrl.toString();

  if (options.transport === 'registry') {
    const base = endpoint.replace(/\/registry\.json$/i, '').replace(/\/$/, '');
    const resp = await fetch(`${base}/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'NexusAI-MCP/1.0',
        ...buildAuthHeaders(options.authHeader),
      },
      body: JSON.stringify({ command: toolName, arguments: args }),
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
    });
    const text = await readCappedText(resp);
    if (!resp.ok) {
      return { isError: true, text: `Registry tool execution failed (HTTP ${resp.status}): ${text.slice(0, 300)}` };
    }
    return { isError: false, text: text || '(empty response)' };
  }

  // Standard MCP Streamable HTTP JSON-RPC 2.0 tool call
  let sessionId: string | undefined;
  try {
    const initResp = await sendMcpJsonRpc(
      endpoint,
      'initialize',
      {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'Nexus AI', version: '1.0.0' },
      },
      { id: 1, authHeader: options.authHeader, timeoutMs: 8000 },
    );
    sessionId = initResp.sessionId;
    await sendMcpJsonRpc(endpoint, 'notifications/initialized', {}, { sessionId, authHeader: options.authHeader, timeoutMs: 3000 }).catch(() => {});
  } catch {
    // Some stateless MCP HTTP servers allow direct tools/call without initialize
  }

  const callResp = await sendMcpJsonRpc(
    endpoint,
    'tools/call',
    { name: toolName, arguments: args },
    { id: 2, sessionId, authHeader: options.authHeader, timeoutMs: 25000 },
  );

  const result = callResp.data?.result;
  const outputText = extractMcpToolOutputText(result);
  return {
    isError: Boolean(result?.isError),
    text: outputText || '(Tool completed with no output)',
    raw: result,
  };
}

// --- Gemini FunctionDeclaration Sanitizer & Mapper ---

function sanitizeGeminiSchemaNode(node: unknown, depth = 0): Schema | undefined {
  if (!node || typeof node !== 'object' || depth > 6) return undefined;
  const raw = node as Record<string, unknown>;

  let rawType = typeof raw.type === 'string' ? raw.type.toUpperCase() : '';
  if (Array.isArray(raw.type)) {
    const firstNonNull = raw.type.find((t) => typeof t === 'string' && t.toLowerCase() !== 'null');
    rawType = typeof firstNonNull === 'string' ? firstNonNull.toUpperCase() : 'STRING';
  }
  if (!rawType && raw.properties) rawType = 'OBJECT';
  if (!rawType && raw.items) rawType = 'ARRAY';

  const allowedTypes = new Set(['STRING', 'NUMBER', 'INTEGER', 'BOOLEAN', 'ARRAY', 'OBJECT']);
  if (!allowedTypes.has(rawType)) {
    rawType = 'STRING';
  }

  const out: Schema = { type: rawType as Type };

  if (typeof raw.description === 'string' && raw.description.trim()) {
    out.description = raw.description.trim().slice(0, 500);
  }

  if (Array.isArray(raw.enum) && rawType === 'STRING') {
    const stringEnums = raw.enum.filter((v): v is string => typeof v === 'string');
    if (stringEnums.length > 0) {
      out.enum = stringEnums;
    }
  }

  if (rawType === 'ARRAY') {
    out.items = sanitizeGeminiSchemaNode(raw.items, depth + 1) || ({ type: 'STRING' as Type });
  }

  if (rawType === 'OBJECT') {
    const rawProps = raw.properties && typeof raw.properties === 'object' ? (raw.properties as Record<string, unknown>) : {};
    const cleanProps: Record<string, Schema> = {};
    for (const [k, v] of Object.entries(rawProps)) {
      const sanitizedChild = sanitizeGeminiSchemaNode(v, depth + 1);
      if (sanitizedChild) cleanProps[k] = sanitizedChild;
    }
    if (Object.keys(cleanProps).length > 0) {
      out.properties = cleanProps;
      if (Array.isArray(raw.required)) {
        const validRequired = raw.required.filter((r): r is string => typeof r === 'string' && r in cleanProps);
        if (validRequired.length > 0) {
          out.required = validRequired;
        }
      }
    } else if (depth === 0) {
      return undefined; // Gemini rejects empty OBJECT parameters schema
    }
  }

  return out;
}

function toValidGeminiFunctionName(raw: string, usedNames: Set<string>): string {
  let base = raw.replace(/[^a-zA-Z0-9_.-]/g, '_');
  if (!/^[a-zA-Z_]/.test(base)) {
    base = `mcp_${base}`;
  }
  base = base.slice(0, 56);
  let candidate = base;
  let counter = 2;
  while (usedNames.has(candidate)) {
    candidate = `${base}_${counter++}`.slice(0, 63);
  }
  usedNames.add(candidate);
  return candidate;
}

export function buildGeminiToolRegistry(rawTools: unknown): {
  declarations: FunctionDeclaration[];
  toolMap: Map<string, ServerMcpToolDescriptor>;
} {
  const declarations: FunctionDeclaration[] = [];
  const toolMap = new Map<string, ServerMcpToolDescriptor>();
  const usedNames = new Set<string>();

  if (!Array.isArray(rawTools)) return { declarations, toolMap };

  for (const item of rawTools.slice(0, 40)) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Partial<ServerMcpToolDescriptor>;
    if (typeof t.command !== 'string' || !t.command.trim()) continue;
    if (typeof t.serverUrl !== 'string' || !t.serverUrl.trim() || t.serverUrl === 'local') continue;

    const fnName = toValidGeminiFunctionName(t.command.trim(), usedNames);
    const parameters = t.inputSchema ? sanitizeGeminiSchemaNode(t.inputSchema, 0) : undefined;

    const declaration: FunctionDeclaration = {
      name: fnName,
      description:
        `${typeof t.description === 'string' && t.description.trim() ? t.description.trim() : `MCP tool ${t.command}`}` +
        (t.serverName ? ` (MCP Server: ${t.serverName})` : ''),
    };
    if (parameters) {
      declaration.parameters = parameters;
    }

    declarations.push(declaration);
    toolMap.set(fnName, {
      id: typeof t.id === 'string' ? t.id : `${t.serverUrl}:${t.command}`,
      command: t.command.trim(),
      description: declaration.description || t.command,
      serverId: typeof t.serverId === 'string' ? t.serverId : undefined,
      serverName: typeof t.serverName === 'string' ? t.serverName : 'MCP Server',
      serverUrl: t.serverUrl.trim(),
      inputSchema: t.inputSchema,
      transport: t.transport,
      authHeader: typeof t.authHeader === 'string' ? t.authHeader : undefined,
      oauthGrantId: typeof t.oauthGrantId === 'string' ? t.oauthGrantId : undefined,
    });
  }

  return { declarations, toolMap };
}
