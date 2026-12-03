import crypto from 'crypto';
import { validateRemoteHttpUrl } from './mcp.ts';

export interface McpOAuthMetadata {
  resource?: string;
  resourceName?: string;
  authorizationServer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  registrationEndpoint?: string;
  revocationEndpoint?: string;
  scopesSupported?: string[];
  tokenEndpointAuthMethodsSupported?: string[];
  recommendedScope?: string;
}

export interface McpOAuthChallenge {
  required: true;
  message: string;
  resourceMetadataUrl?: string;
  scope?: string;
  authorizationServer?: string;
  resourceName?: string;
  supportsDynamicRegistration?: boolean;
}

interface RegisteredClient {
  clientId: string;
  clientSecret?: string;
  tokenEndpointAuthMethod: 'none' | 'client_secret_post' | 'client_secret_basic';
  registeredAt: number;
}

interface PendingOAuthFlow {
  state: string;
  pollToken: string;
  serverId: string;
  serverUrl: string;
  clientOrigin: string;
  redirectUri: string;
  codeVerifier: string;
  clientId: string;
  clientSecret?: string;
  tokenEndpointAuthMethod: 'none' | 'client_secret_post' | 'client_secret_basic';
  tokenEndpoint: string;
  revocationEndpoint?: string;
  resource?: string;
  resourceName?: string;
  authorizationServer: string;
  createdAt: number;
  status: 'pending' | 'completed' | 'error';
  grantId?: string;
  expiresAt?: number;
  error?: string;
}

export interface StoredOAuthGrant {
  grantId: string;
  serverUrl: string;
  resource?: string;
  resourceName?: string;
  authorizationServer: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  tokenEndpoint: string;
  revocationEndpoint?: string;
  clientId: string;
  clientSecret?: string;
  tokenEndpointAuthMethod: 'none' | 'client_secret_post' | 'client_secret_basic';
  updatedAt: number;
}

const FLOW_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_FLOWS = 200;
const MAX_GRANTS = 500;
const TOKEN_REFRESH_BUFFER_MS = 60_000;

const registeredClientsCache = new Map<string, RegisteredClient>();
const pendingFlows = new Map<string, PendingOAuthFlow>();
const oauthGrants = new Map<string, StoredOAuthGrant>();

function pruneExpiredFlows(): void {
  const now = Date.now();
  for (const [key, flow] of pendingFlows.entries()) {
    if (now - flow.createdAt > FLOW_TTL_MS) {
      pendingFlows.delete(key);
    }
  }
  while (pendingFlows.size > MAX_PENDING_FLOWS) {
    const oldestKey = pendingFlows.keys().next().value;
    if (!oldestKey) break;
    pendingFlows.delete(oldestKey);
  }
}

function pruneGrants(): void {
  while (oauthGrants.size > MAX_GRANTS) {
    const oldestKey = oauthGrants.keys().next().value;
    if (!oldestKey) break;
    oauthGrants.delete(oldestKey);
  }
}

function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = base64Url(crypto.randomBytes(32));
  const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());
  return { codeVerifier, codeChallenge };
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function parseWwwAuthenticateHeader(headerValue?: string | null): {
  scheme?: string;
  resourceMetadataUrl?: string;
  scope?: string;
  error?: string;
  errorDescription?: string;
} {
  if (!headerValue || typeof headerValue !== 'string') return {};
  const trimmed = headerValue.trim();
  const spaceIdx = trimmed.indexOf(' ');
  const scheme = spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
  const rest = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1);

  const params: Record<string, string> = {};
  const paramRegex = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|([^,\s]+))/g;
  let match: RegExpExecArray | null;
  while ((match = paramRegex.exec(rest)) !== null) {
    params[match[1].toLowerCase()] = match[2] ?? match[3] ?? '';
  }

  return {
    scheme,
    resourceMetadataUrl: params['resource_metadata'],
    scope: params['scope'],
    error: params['error'],
    errorDescription: params['error_description'],
  };
}

async function fetchSafeJson(rawUrl: string, timeoutMs = 8000): Promise<any> {
  const safeUrl = await validateRemoteHttpUrl(rawUrl);
  const response = await fetch(safeUrl.toString(), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'NexusAI-MCP/1.0',
    },
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${safeUrl.hostname}`);
  }
  const text = await response.text();
  if (text.length > 512 * 1024) {
    throw new Error('OAuth metadata response exceeded safety size limit.');
  }
  return JSON.parse(text);
}

export async function discoverMcpOAuthMetadata(
  mcpServerUrl: string,
  wwwAuthenticateHeader?: string | null,
): Promise<McpOAuthMetadata> {
  const safeMcpUrl = await validateRemoteHttpUrl(mcpServerUrl);
  const parsedHeader = parseWwwAuthenticateHeader(wwwAuthenticateHeader);

  let protectedResource: any = null;
  const prmCandidates: string[] = [];
  if (parsedHeader.resourceMetadataUrl) {
    prmCandidates.push(parsedHeader.resourceMetadataUrl);
  }
  const cleanPath = safeMcpUrl.pathname.replace(/\/+$/, '');
  if (cleanPath && cleanPath !== '/') {
    prmCandidates.push(`${safeMcpUrl.origin}/.well-known/oauth-protected-resource${cleanPath}`);
  }
  prmCandidates.push(`${safeMcpUrl.origin}/.well-known/oauth-protected-resource`);

  for (const candidate of prmCandidates) {
    try {
      const data = await fetchSafeJson(candidate, 6000);
      if (data && typeof data === 'object' && Array.isArray(data.authorization_servers) && data.authorization_servers.length > 0) {
        protectedResource = data;
        break;
      }
    } catch {
      // Try next well-known location
    }
  }

  const authServerBaseRaw =
    typeof protectedResource?.authorization_servers?.[0] === 'string'
      ? protectedResource.authorization_servers[0]
      : safeMcpUrl.origin;

  const safeAuthServer = await validateRemoteHttpUrl(authServerBaseRaw);
  const authPath = safeAuthServer.pathname.replace(/\/+$/, '');
  const asCandidates: string[] = [];
  if (authPath && authPath !== '/') {
    asCandidates.push(`${safeAuthServer.origin}/.well-known/oauth-authorization-server${authPath}`);
    asCandidates.push(`${safeAuthServer.origin}/.well-known/openid-configuration${authPath}`);
    asCandidates.push(`${safeAuthServer.origin}${authPath}/.well-known/openid-configuration`);
  }
  asCandidates.push(`${safeAuthServer.origin}/.well-known/oauth-authorization-server`);
  asCandidates.push(`${safeAuthServer.origin}/.well-known/openid-configuration`);

  let authServerMeta: any = null;
  for (const candidate of asCandidates) {
    try {
      const data = await fetchSafeJson(candidate, 6000);
      if (
        data &&
        typeof data === 'object' &&
        typeof data.authorization_endpoint === 'string' &&
        typeof data.token_endpoint === 'string'
      ) {
        authServerMeta = data;
        break;
      }
    } catch {
      // Try next metadata location
    }
  }

  if (!authServerMeta) {
    throw new Error(
      `Could not discover OAuth authorization metadata for ${safeMcpUrl.hostname}. This server may require pasting a static API token instead.`,
    );
  }

  // Validate discovered endpoints to prevent SSRF / javascript: URLs
  const validatedAuthEndpoint = await validateRemoteHttpUrl(authServerMeta.authorization_endpoint);
  const validatedTokenEndpoint = await validateRemoteHttpUrl(authServerMeta.token_endpoint);
  const validatedRegEndpoint =
    typeof authServerMeta.registration_endpoint === 'string'
      ? (await validateRemoteHttpUrl(authServerMeta.registration_endpoint)).toString()
      : undefined;
  const validatedRevocationEndpoint =
    typeof authServerMeta.revocation_endpoint === 'string'
      ? (await validateRemoteHttpUrl(authServerMeta.revocation_endpoint)).toString()
      : undefined;

  const authServerScopes = Array.isArray(authServerMeta.scopes_supported)
    ? authServerMeta.scopes_supported.filter((s: unknown): s is string => typeof s === 'string')
    : [];
  const prmScopes = Array.isArray(protectedResource?.scopes_supported)
    ? protectedResource.scopes_supported.filter((s: unknown): s is string => typeof s === 'string')
    : [];

  const scopeParts = new Set<string>();
  const baseScopes = parsedHeader.scope
    ? parsedHeader.scope.split(/\s+/).filter(Boolean)
    : prmScopes.length > 0
      ? prmScopes
      : authServerScopes.filter((s) => ['openid', 'profile', 'email', 'mcp:tools', 'read', 'write'].includes(s));

  for (const sc of baseScopes) scopeParts.add(sc);
  if (authServerScopes.includes('offline_access')) {
    scopeParts.add('offline_access');
  }

  return {
    resource: typeof protectedResource?.resource === 'string' ? protectedResource.resource : undefined,
    resourceName: typeof protectedResource?.resource_name === 'string' ? protectedResource.resource_name : safeMcpUrl.hostname,
    authorizationServer: safeAuthServer.toString(),
    authorizationEndpoint: validatedAuthEndpoint.toString(),
    tokenEndpoint: validatedTokenEndpoint.toString(),
    registrationEndpoint: validatedRegEndpoint,
    revocationEndpoint: validatedRevocationEndpoint,
    scopesSupported: authServerScopes.length > 0 ? authServerScopes : prmScopes,
    tokenEndpointAuthMethodsSupported: Array.isArray(authServerMeta.token_endpoint_auth_methods_supported)
      ? authServerMeta.token_endpoint_auth_methods_supported.filter((m: unknown): m is string => typeof m === 'string')
      : ['none'],
    recommendedScope: scopeParts.size > 0 ? Array.from(scopeParts).join(' ') : undefined,
  };
}

export async function probeMcpOAuthChallenge(
  mcpServerUrl: string,
  wwwAuthenticateHeader?: string | null,
  fallbackMessage?: string,
): Promise<McpOAuthChallenge> {
  const parsed = parseWwwAuthenticateHeader(wwwAuthenticateHeader);
  try {
    const meta = await discoverMcpOAuthMetadata(mcpServerUrl, wwwAuthenticateHeader);
    return {
      required: true,
      message: fallbackMessage || 'Sign in required to connect to this MCP server.',
      resourceMetadataUrl: parsed.resourceMetadataUrl,
      scope: meta.recommendedScope || parsed.scope,
      authorizationServer: meta.authorizationServer,
      resourceName: meta.resourceName,
      supportsDynamicRegistration: Boolean(meta.registrationEndpoint),
    };
  } catch {
    return {
      required: true,
      message: fallbackMessage || 'Authentication required for this MCP server.',
      resourceMetadataUrl: parsed.resourceMetadataUrl,
      scope: parsed.scope,
      supportsDynamicRegistration: false,
    };
  }
}

async function ensureDynamicClient(
  meta: McpOAuthMetadata,
  redirectUri: string,
  customClientId?: string,
): Promise<RegisteredClient> {
  if (customClientId && customClientId.trim()) {
    return {
      clientId: customClientId.trim(),
      tokenEndpointAuthMethod: 'none',
      registeredAt: Date.now(),
    };
  }

  if (!meta.registrationEndpoint) {
    throw new Error(
      `The OAuth server (${new URL(meta.authorizationServer).hostname}) does not support automatic Dynamic Client Registration. Please paste a Bearer token or provide a Client ID.`,
    );
  }

  const cacheKey = `${meta.registrationEndpoint}|${redirectUri}`;
  const cached = registeredClientsCache.get(cacheKey);
  if (cached && Date.now() - cached.registeredAt < 6 * 60 * 60 * 1000) {
    return cached;
  }

  const supportedMethods = meta.tokenEndpointAuthMethodsSupported || ['none'];
  const preferredMethod: 'none' | 'client_secret_post' | 'client_secret_basic' = supportedMethods.includes('none')
    ? 'none'
    : supportedMethods.includes('client_secret_post')
      ? 'client_secret_post'
      : 'client_secret_basic';

  const safeRegUrl = await validateRemoteHttpUrl(meta.registrationEndpoint);
  const response = await fetch(safeRegUrl.toString(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'NexusAI-MCP/1.0',
    },
    body: JSON.stringify({
      client_name: 'Nexus AI MCP Client',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: preferredMethod,
    }),
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
  });

  const text = await response.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    // Non-JSON response
  }

  if (!response.ok || !data?.client_id) {
    const errMsg = data?.error_description || data?.error || `HTTP ${response.status}`;
    throw new Error(`Dynamic OAuth client registration failed: ${errMsg}`);
  }

  const registered: RegisteredClient = {
    clientId: String(data.client_id),
    clientSecret: typeof data.client_secret === 'string' && data.client_secret ? data.client_secret : undefined,
    tokenEndpointAuthMethod:
      data.token_endpoint_auth_method === 'client_secret_basic' || data.token_endpoint_auth_method === 'client_secret_post'
        ? data.token_endpoint_auth_method
        : preferredMethod,
    registeredAt: Date.now(),
  };

  registeredClientsCache.set(cacheKey, registered);
  return registered;
}

export function resolveSafeAppOrigin(reqOriginHeader?: string, clientOrigin?: string, hostHeader?: string): string {
  const candidates = [process.env.APP_URL, clientOrigin, reqOriginHeader];
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))) {
        return parsed.origin;
      }
    } catch {
      // Try next
    }
  }
  if (hostHeader && typeof hostHeader === 'string') {
    const cleanHost = hostHeader.trim();
    const proto = cleanHost.startsWith('localhost') || cleanHost.startsWith('127.0.0.1') ? 'http' : 'https';
    return `${proto}://${cleanHost}`;
  }
  return 'http://localhost:3000';
}

export async function startMcpOAuthFlow(params: {
  serverId: string;
  serverUrl: string;
  appOrigin: string;
  clientId?: string;
}): Promise<{
  authUrl: string;
  state: string;
  pollToken: string;
  redirectUri: string;
  resourceName?: string;
}> {
  pruneExpiredFlows();

  // First probe the MCP endpoint to capture its exact WWW-Authenticate challenge if any
  const safeMcpUrl = await validateRemoteHttpUrl(params.serverUrl);
  let wwwAuthHeader: string | null = null;
  try {
    const probeResp = await fetch(safeMcpUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'User-Agent': 'NexusAI-MCP/1.0',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'Nexus AI', version: '1.0.0' },
        },
      }),
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });
    wwwAuthHeader = probeResp.headers.get('www-authenticate');
  } catch {
    // Proceed to well-known discovery even if probe failed
  }

  const meta = await discoverMcpOAuthMetadata(params.serverUrl, wwwAuthHeader);
  const redirectUri = `${params.appOrigin.replace(/\/+$/, '')}/api/mcp/oauth/callback`;
  const client = await ensureDynamicClient(meta, redirectUri, params.clientId);

  const { codeVerifier, codeChallenge } = generatePkcePair();
  const state = base64Url(crypto.randomBytes(24));
  const pollToken = base64Url(crypto.randomBytes(24));

  const authUrlObj = new URL(meta.authorizationEndpoint);
  authUrlObj.searchParams.set('response_type', 'code');
  authUrlObj.searchParams.set('client_id', client.clientId);
  authUrlObj.searchParams.set('redirect_uri', redirectUri);
  authUrlObj.searchParams.set('state', state);
  authUrlObj.searchParams.set('code_challenge', codeChallenge);
  authUrlObj.searchParams.set('code_challenge_method', 'S256');
  if (meta.recommendedScope) {
    authUrlObj.searchParams.set('scope', meta.recommendedScope);
  }
  if (meta.resource) {
    authUrlObj.searchParams.set('resource', meta.resource);
  }

  pendingFlows.set(state, {
    state,
    pollToken,
    serverId: params.serverId,
    serverUrl: safeMcpUrl.toString(),
    clientOrigin: params.appOrigin,
    redirectUri,
    codeVerifier,
    clientId: client.clientId,
    clientSecret: client.clientSecret,
    tokenEndpointAuthMethod: client.tokenEndpointAuthMethod,
    tokenEndpoint: meta.tokenEndpoint,
    revocationEndpoint: meta.revocationEndpoint,
    resource: meta.resource,
    resourceName: meta.resourceName,
    authorizationServer: meta.authorizationServer,
    createdAt: Date.now(),
    status: 'pending',
  });

  return {
    authUrl: authUrlObj.toString(),
    state,
    pollToken,
    redirectUri,
    resourceName: meta.resourceName,
  };
}

async function requestOAuthTokens(
  tokenEndpoint: string,
  formParams: Record<string, string>,
  authMethod: 'none' | 'client_secret_post' | 'client_secret_basic',
  clientId: string,
  clientSecret?: string,
): Promise<{ accessToken: string; refreshToken?: string; expiresAt?: number }> {
  const safeTokenUrl = await validateRemoteHttpUrl(tokenEndpoint);
  const body = new URLSearchParams(formParams);
  const headers: Record<string, string> = {
    'Content-Type': 'application/x-www-form-urlencoded',
    Accept: 'application/json',
    'User-Agent': 'NexusAI-MCP/1.0',
  };

  if (authMethod === 'client_secret_basic' && clientSecret) {
    headers['Authorization'] = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
  } else {
    body.set('client_id', clientId);
    if (clientSecret && authMethod === 'client_secret_post') {
      body.set('client_secret', clientSecret);
    }
  }

  const response = await fetch(safeTokenUrl.toString(), {
    method: 'POST',
    headers,
    body: body.toString(),
    redirect: 'manual',
    signal: AbortSignal.timeout(12_000),
  });

  const text = await response.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    // non-json response
  }

  if (!response.ok || !data?.access_token) {
    const errMsg = data?.error_description || data?.error || `Token exchange failed (HTTP ${response.status})`;
    throw new Error(errMsg);
  }

  const expiresInSec = typeof data.expires_in === 'number' ? data.expires_in : Number(data.expires_in);
  const expiresAt = Number.isFinite(expiresInSec) && expiresInSec > 0
    ? Date.now() + expiresInSec * 1000
    : undefined;

  return {
    accessToken: String(data.access_token),
    refreshToken: typeof data.refresh_token === 'string' && data.refresh_token ? data.refresh_token : undefined,
    expiresAt,
  };
}

export async function completeMcpOAuthCallback(params: {
  state?: string;
  code?: string;
  error?: string;
  errorDescription?: string;
}): Promise<{
  ok: boolean;
  state?: string;
  serverId?: string;
  grantId?: string;
  expiresAt?: number;
  resourceName?: string;
  clientOrigin?: string;
  error?: string;
}> {
  pruneExpiredFlows();

  const state = typeof params.state === 'string' ? params.state.trim() : '';
  if (!state) {
    return { ok: false, error: 'Missing OAuth state parameter.' };
  }

  const flow = pendingFlows.get(state);
  if (!flow) {
    return { ok: false, error: 'OAuth sign-in session expired or was already completed. Please try signing in again.' };
  }

  if (flow.status !== 'pending') {
    return {
      ok: flow.status === 'completed',
      state: flow.state,
      serverId: flow.serverId,
      grantId: flow.grantId,
      expiresAt: flow.expiresAt,
      resourceName: flow.resourceName,
      clientOrigin: flow.clientOrigin,
      error: flow.error,
    };
  }

  if (params.error) {
    const msg = params.errorDescription || params.error;
    flow.status = 'error';
    flow.error = msg;
    return {
      ok: false,
      state: flow.state,
      serverId: flow.serverId,
      resourceName: flow.resourceName,
      clientOrigin: flow.clientOrigin,
      error: msg,
    };
  }

  const code = typeof params.code === 'string' ? params.code.trim() : '';
  if (!code) {
    flow.status = 'error';
    flow.error = 'Authorization server did not return an authorization code.';
    return {
      ok: false,
      state: flow.state,
      serverId: flow.serverId,
      resourceName: flow.resourceName,
      clientOrigin: flow.clientOrigin,
      error: flow.error,
    };
  }

  try {
    const formParams: Record<string, string> = {
      grant_type: 'authorization_code',
      code,
      redirect_uri: flow.redirectUri,
      code_verifier: flow.codeVerifier,
    };
    if (flow.resource) {
      formParams.resource = flow.resource;
    }

    const tokens = await requestOAuthTokens(
      flow.tokenEndpoint,
      formParams,
      flow.tokenEndpointAuthMethod,
      flow.clientId,
      flow.clientSecret,
    );

    pruneGrants();
    const grantId = base64Url(crypto.randomBytes(24));
    oauthGrants.set(grantId, {
      grantId,
      serverUrl: flow.serverUrl,
      resource: flow.resource,
      resourceName: flow.resourceName,
      authorizationServer: flow.authorizationServer,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
      tokenEndpoint: flow.tokenEndpoint,
      revocationEndpoint: flow.revocationEndpoint,
      clientId: flow.clientId,
      clientSecret: flow.clientSecret,
      tokenEndpointAuthMethod: flow.tokenEndpointAuthMethod,
      updatedAt: Date.now(),
    });

    flow.status = 'completed';
    flow.grantId = grantId;
    flow.expiresAt = tokens.expiresAt;

    return {
      ok: true,
      state: flow.state,
      serverId: flow.serverId,
      grantId,
      expiresAt: tokens.expiresAt,
      resourceName: flow.resourceName,
      clientOrigin: flow.clientOrigin,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'OAuth token exchange failed.';
    flow.status = 'error';
    flow.error = msg;
    return {
      ok: false,
      state: flow.state,
      serverId: flow.serverId,
      resourceName: flow.resourceName,
      clientOrigin: flow.clientOrigin,
      error: msg,
    };
  }
}

export function pollMcpOAuthFlow(
  state: string,
  pollToken: string,
): {
  status: 'pending' | 'completed' | 'error' | 'expired';
  serverId?: string;
  grantId?: string;
  expiresAt?: number;
  resourceName?: string;
  error?: string;
} {
  pruneExpiredFlows();
  const flow = pendingFlows.get(state);
  if (!flow) {
    return { status: 'expired' };
  }
  if (!constantTimeEquals(flow.pollToken, pollToken)) {
    return { status: 'expired' };
  }

  if (flow.status === 'pending') {
    return { status: 'pending', serverId: flow.serverId };
  }

  // Single-read consume after terminal state
  const result = {
    status: flow.status,
    serverId: flow.serverId,
    grantId: flow.grantId,
    expiresAt: flow.expiresAt,
    resourceName: flow.resourceName,
    error: flow.error,
  } as const;
  pendingFlows.delete(state);
  return result;
}

export async function resolveOAuthAuthorizationHeader(
  grantId?: string,
  expectedServerUrl?: string,
): Promise<string | undefined> {
  if (!grantId || typeof grantId !== 'string') return undefined;
  const grant = oauthGrants.get(grantId.trim());
  if (!grant) return undefined;

  // Bind grant to the exact MCP server origin/path it was issued for
  if (expectedServerUrl) {
    try {
      const expected = new URL(expectedServerUrl);
      const granted = new URL(grant.serverUrl);
      if (expected.origin !== granted.origin) {
        return undefined;
      }
    } catch {
      return undefined;
    }
  }

  const isExpiringSoon =
    typeof grant.expiresAt === 'number' && Date.now() >= grant.expiresAt - TOKEN_REFRESH_BUFFER_MS;

  if (isExpiringSoon && grant.refreshToken) {
    try {
      const formParams: Record<string, string> = {
        grant_type: 'refresh_token',
        refresh_token: grant.refreshToken,
      };
      if (grant.resource) {
        formParams.resource = grant.resource;
      }
      const refreshed = await requestOAuthTokens(
        grant.tokenEndpoint,
        formParams,
        grant.tokenEndpointAuthMethod,
        grant.clientId,
        grant.clientSecret,
      );
      grant.accessToken = refreshed.accessToken;
      if (refreshed.refreshToken) {
        grant.refreshToken = refreshed.refreshToken;
      }
      grant.expiresAt = refreshed.expiresAt;
      grant.updatedAt = Date.now();
    } catch {
      // Keep existing token; if upstream returns 401 the client will prompt re-sign-in
    }
  }

  return `Bearer ${grant.accessToken}`;
}

export async function revokeMcpOAuthGrant(grantId?: string): Promise<void> {
  if (!grantId || typeof grantId !== 'string') return;
  const grant = oauthGrants.get(grantId.trim());
  if (!grant) return;
  oauthGrants.delete(grantId.trim());

  if (!grant.revocationEndpoint) return;
  try {
    const safeRevokeUrl = await validateRemoteHttpUrl(grant.revocationEndpoint);
    const body = new URLSearchParams({
      token: grant.refreshToken || grant.accessToken,
      client_id: grant.clientId,
    });
    if (grant.clientSecret && grant.tokenEndpointAuthMethod === 'client_secret_post') {
      body.set('client_secret', grant.clientSecret);
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'NexusAI-MCP/1.0',
    };
    if (grant.clientSecret && grant.tokenEndpointAuthMethod === 'client_secret_basic') {
      headers['Authorization'] = `Basic ${Buffer.from(`${grant.clientId}:${grant.clientSecret}`).toString('base64')}`;
    }
    await fetch(safeRevokeUrl.toString(), {
      method: 'POST',
      headers,
      body: body.toString(),
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Best-effort revocation
  }
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeJsonForInlineScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
