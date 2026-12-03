import { type MCPOAuthState, type MCPServer, type MCPTool, type MCPTransportType } from '../types';

export const BUILTIN_MCP_URL = 'builtin://nexus-mcp';

export interface ActiveMcpToolPayload {
  id: string;
  command: string;
  description: string;
  serverId: string;
  serverName: string;
  serverUrl: string;
  inputSchema?: Record<string, any>;
  transport?: MCPTransportType;
  authHeader?: string;
  oauthGrantId?: string;
}

export interface MCPConnectSuccess {
  status: 'online';
  name: string;
  transport: MCPTransportType;
  toolCount: number;
  tools: Array<{
    name: string;
    description: string;
    inputSchema?: Record<string, any>;
  }>;
}

export interface MCPConnectAuthRequired {
  status: 'auth_required';
  error: string;
  oauth?: Pick<
    MCPOAuthState,
    'authorizationServer' | 'resourceName' | 'supportsDynamicRegistration'
  > & { scope?: string };
}

export interface MCPConnectFailure {
  status: 'offline';
  error: string;
}

export type MCPConnectResult = MCPConnectSuccess | MCPConnectAuthRequired | MCPConnectFailure;

export const testMCPServer = async (
  url: string,
  authHeader?: string,
  oauthGrantId?: string,
): Promise<MCPConnectResult> => {
  try {
    const response = await fetch('/api/mcp/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, authHeader, oauthGrantId }),
    });

    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && data?.requiresAuth) {
      return {
        status: 'auth_required',
        error:
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : 'Sign in required to connect to this MCP server.',
        oauth: data?.oauth && typeof data.oauth === 'object' ? {
          authorizationServer: data.oauth.authorizationServer,
          resourceName: data.oauth.resourceName,
          supportsDynamicRegistration: Boolean(data.oauth.supportsDynamicRegistration),
          scope: data.oauth.scope,
        } : undefined,
      };
    }

    if (!response.ok) {
      return {
        status: 'offline',
        error: typeof data?.error === 'string' ? data.error : `Connection failed (HTTP ${response.status})`,
      };
    }

    const rawTools = Array.isArray(data?.tools) ? data.tools : [];
    return {
      status: 'online',
      name: typeof data?.name === 'string' && data.name.trim() ? data.name.trim() : url,
      transport:
        data?.transport === 'mcp-http' || data?.transport === 'registry' || data?.transport === 'builtin'
          ? data.transport
          : 'mcp-http',
      toolCount: rawTools.length,
      tools: rawTools.map((t: any) => ({
        name: String(t.name),
        description: typeof t.description === 'string' ? t.description : `MCP tool "${t.name}"`,
        inputSchema: t.inputSchema && typeof t.inputSchema === 'object' ? t.inputSchema : undefined,
      })),
    };
  } catch (error) {
    return {
      status: 'offline',
      error: error instanceof Error ? error.message : 'Unable to reach MCP proxy endpoint.',
    };
  }
};

export interface StartMCPOAuthResponse {
  authUrl: string;
  state: string;
  pollToken: string;
  redirectUri: string;
  resourceName?: string;
}

export const startMCPOAuth = async (
  serverId: string,
  serverUrl: string,
): Promise<StartMCPOAuthResponse> => {
  const response = await fetch('/api/mcp/oauth/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      serverId,
      serverUrl,
      clientOrigin: window.location.origin,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.authUrl || !data?.state || !data?.pollToken) {
    throw new Error(
      typeof data?.error === 'string' ? data.error : `Could not start OAuth sign-in (HTTP ${response.status})`,
    );
  }
  const parsedAuthUrl = new URL(String(data.authUrl));
  if (parsedAuthUrl.protocol !== 'https:' && parsedAuthUrl.protocol !== 'http:') {
    throw new Error('OAuth provider returned an unsupported authorization URL scheme.');
  }
  return data as StartMCPOAuthResponse;
};

export interface PollMCPOAuthResponse {
  status: 'pending' | 'completed' | 'error' | 'expired';
  serverId?: string;
  grantId?: string;
  expiresAt?: number;
  resourceName?: string;
  error?: string;
}

export const pollMCPOAuth = async (
  state: string,
  pollToken: string,
): Promise<PollMCPOAuthResponse> => {
  const response = await fetch('/api/mcp/oauth/poll', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state, pollToken }),
  });
  const data = await response.json().catch(() => ({ status: 'expired' }));
  return data as PollMCPOAuthResponse;
};

export const disconnectMCPOAuth = async (grantId?: string): Promise<void> => {
  if (!grantId) return;
  await fetch('/api/mcp/oauth/disconnect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grantId }),
  }).catch(() => {});
};

export const callMCPTool = async (
  server: Pick<MCPServer, 'url' | 'transport' | 'authHeader' | 'oauth'>,
  toolName: string,
  args: Record<string, unknown> = {},
): Promise<{ isError: boolean; text: string; raw?: unknown }> => {
  const response = await fetch('/api/mcp/call', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: server.url,
      toolName,
      arguments: args,
      transport: server.transport,
      authHeader: server.authHeader,
      oauthGrantId: server.oauth?.grantId,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      isError: true,
      text: typeof data?.error === 'string' ? data.error : `Tool call failed (HTTP ${response.status})`,
    };
  }

  return {
    isError: Boolean(data?.isError),
    text: typeof data?.text === 'string' ? data.text : JSON.stringify(data, null, 2),
    raw: data?.raw,
  };
};

export const mapDiscoveredToolsToServer = (
  server: Pick<MCPServer, 'id' | 'name' | 'url' | 'transport'>,
  tools: MCPConnectSuccess['tools'],
): MCPTool[] =>
  tools.map((t) => ({
    id: `${server.id}:${t.name}`,
    command: t.name,
    description: t.description,
    serverId: server.id,
    serverName: server.name,
    serverUrl: server.url,
    inputSchema: t.inputSchema,
    enabled: true,
    transport: server.transport,
  }));

export const fetchTools = async (servers: MCPServer[]): Promise<MCPTool[]> => {
  const allTools: MCPTool[] = [];

  for (const server of servers) {
    if (server.status !== 'online' || server.enabled === false) continue;

    if (Array.isArray(server.tools) && server.tools.length > 0) {
      allTools.push(
        ...server.tools.filter((t) => t.enabled !== false).map((t) => ({
          ...t,
          serverId: server.id,
          serverName: server.name,
          serverUrl: server.url,
          transport: server.transport,
        })),
      );
      continue;
    }

    const result = await testMCPServer(server.url, server.authHeader, server.oauth?.grantId);
    if (result.status === 'online') {
      allTools.push(
        ...mapDiscoveredToolsToServer(
          { id: server.id, name: server.name || result.name, url: server.url, transport: result.transport },
          result.tools,
        ),
      );
    }
  }

  return allTools;
};

export const buildActiveMcpToolsPayload = (servers: MCPServer[]): ActiveMcpToolPayload[] => {
  const payload: ActiveMcpToolPayload[] = [];

  for (const server of servers) {
    if (server.status !== 'online' || server.enabled === false) continue;
    if (!Array.isArray(server.tools)) continue;

    for (const tool of server.tools) {
      if (tool.enabled === false) continue;
      payload.push({
        id: tool.id,
        command: tool.command,
        description: tool.description,
        serverId: server.id,
        serverName: server.name,
        serverUrl: server.url,
        inputSchema: tool.inputSchema,
        transport: server.transport,
        authHeader: server.authHeader,
        oauthGrantId: server.oauth?.grantId,
      });
    }
  }

  return payload;
};