import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { type PythonTool, type MCPTool, type MCPServer } from '../types';
import {
  testMCPServer,
  callMCPTool,
  fetchTools,
  mapDiscoveredToolsToServer,
  buildActiveMcpToolsPayload,
  startMCPOAuth,
  pollMCPOAuth,
  disconnectMCPOAuth,
  type ActiveMcpToolPayload,
} from '../services/mcpService';
import { fetchOllamaModels } from '../services/llmService';
import { useSettingsContext, useToast } from '../contexts/AppContexts';

const simpleUuid = () => `id-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

interface ActiveOAuthSession {
  serverId: string;
  state: string;
  pollToken: string;
  authUrl: string;
  cleanup: () => void;
}

export const useTools = () => {
  const { mcpServers, setMcpServers, apiKeys } = useSettingsContext();
  const { showToast } = useToast();

  const [pythonTools, setPythonTools] = useState<PythonTool[]>([]);
  const [mcpTools, setMcpTools] = useState<MCPTool[]>([]);
  const [testingServerIds, setTestingServerIds] = useState<Set<string>>(new Set());
  const [authenticatingServerIds, setAuthenticatingServerIds] = useState<Set<string>>(new Set());
  const [pendingAuthUrls, setPendingAuthUrls] = useState<Record<string, string>>({});
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [isLoadingOllama, setIsLoadingOllama] = useState(false);
  const [ollamaError, setOllamaError] = useState<string | null>(null);

  const mcpServersRef = useRef<MCPServer[]>(mcpServers);
  useEffect(() => {
    mcpServersRef.current = mcpServers;
  }, [mcpServers]);

  const activeOAuthSessionsRef = useRef<Map<string, ActiveOAuthSession>>(new Map());

  useEffect(() => {
    return () => {
      for (const session of activeOAuthSessionsRef.current.values()) {
        session.cleanup();
      }
      activeOAuthSessionsRef.current.clear();
    };
  }, []);

  useEffect(() => {
    try {
      const savedPythonTools = localStorage.getItem('pythonTools');
      if (savedPythonTools) setPythonTools(JSON.parse(savedPythonTools));
      const savedOllamaModels = localStorage.getItem('ollamaModels');
      if (savedOllamaModels) setOllamaModels(JSON.parse(savedOllamaModels));
    } catch (error) {
      console.error('Failed to parse tools from localStorage', error);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchTools(mcpServers).then((tools) => {
      if (active) setMcpTools(tools);
    });
    return () => {
      active = false;
    };
  }, [mcpServers]);

  const handleFetchOllama = useCallback(async () => {
    setIsLoadingOllama(true);
    setOllamaError(null);
    try {
      const models = await fetchOllamaModels(apiKeys.ollamaUrl || 'http://localhost:11434');
      setOllamaModels(models);
      localStorage.setItem('ollamaModels', JSON.stringify(models));
      if (models.length > 0) showToast({ message: `Found ${models.length} Ollama models.`, type: 'success' });
      else showToast({ message: 'Connected to Ollama, but no models found.', type: 'info' });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      setOllamaError(errorMessage);
      setOllamaModels([]);
      localStorage.removeItem('ollamaModels');
      showToast({ message: errorMessage, type: 'error' });
    } finally {
      setIsLoadingOllama(false);
    }
  }, [apiKeys.ollamaUrl, showToast]);

  const handleAddPythonTool = (tool: Omit<PythonTool, 'id'>) => {
    const newTool = { ...tool, id: simpleUuid() };
    const updatedTools = [...pythonTools, newTool];
    setPythonTools(updatedTools);
    localStorage.setItem('pythonTools', JSON.stringify(updatedTools));
    showToast({ message: `Tool "${newTool.name}" created.`, type: 'success' });
  };

  const handleUpdatePythonTool = (tool: PythonTool) => {
    const updatedTools = pythonTools.map((t) => (t.id === tool.id ? tool : t));
    setPythonTools(updatedTools);
    localStorage.setItem('pythonTools', JSON.stringify(updatedTools));
    showToast({ message: `Tool "${tool.name}" updated.`, type: 'success' });
  };

  const handleDeletePythonTool = (toolId: string) => {
    const updatedTools = pythonTools.filter((t) => t.id !== toolId);
    setPythonTools(updatedTools);
    localStorage.setItem('pythonTools', JSON.stringify(updatedTools));
    showToast({ message: 'Tool deleted.', type: 'success' });
  };

  const handleTestMcpServer = useCallback(
    async (serverId: string, serversSnapshot?: MCPServer[]) => {
      const currentList = serversSnapshot || mcpServersRef.current;
      const server = currentList.find((s) => s.id === serverId);
      if (!server) return;

      setTestingServerIds((prev) => new Set(prev).add(serverId));
      try {
        const result = await testMCPServer(server.url, server.authHeader, server.oauth?.grantId);

        const latestList = serversSnapshot || mcpServersRef.current;
        const updatedServers = latestList.map((s) => {
          if (s.id !== serverId) return s;
          if (result.status === 'online') {
            const serverName = s.name.trim() || result.name;
            const discoveredTools = mapDiscoveredToolsToServer(
              { id: s.id, name: serverName, url: s.url, transport: result.transport },
              result.tools,
            );
            // Preserve individual tool enabled toggles if already stored
            const existingDisabled = new Set((s.tools || []).filter((t) => t.enabled === false).map((t) => t.command));
            const mergedTools = discoveredTools.map((t) => ({
              ...t,
              enabled: !existingDisabled.has(t.command),
            }));

            return {
              ...s,
              name: serverName,
              status: 'online' as const,
              enabled: s.enabled !== false,
              transport: result.transport,
              toolCount: mergedTools.length,
              tools: mergedTools,
              lastSyncedAt: Date.now(),
              error: undefined,
            };
          }

          if (result.status === 'auth_required') {
            return {
              ...s,
              status: 'auth_required' as const,
              toolCount: 0,
              error: result.error,
              oauth: {
                ...s.oauth,
                authorized: false,
                grantId: undefined,
                authorizationServer: result.oauth?.authorizationServer || s.oauth?.authorizationServer,
                resourceName: result.oauth?.resourceName || s.oauth?.resourceName,
                supportsDynamicRegistration:
                  result.oauth?.supportsDynamicRegistration ?? s.oauth?.supportsDynamicRegistration,
              },
            };
          }

          return {
            ...s,
            status: 'offline' as const,
            toolCount: 0,
            error: result.error,
          };
        });

        mcpServersRef.current = updatedServers;
        setMcpServers(updatedServers);

        if (result.status === 'online') {
          showToast({
            message: `${server.name || result.name} connected (${result.toolCount} tool${result.toolCount === 1 ? '' : 's'} ready).`,
            type: 'success',
          });
        } else if (result.status === 'auth_required') {
          showToast({
            message: `${server.name} requires sign-in. Click "Sign in to Connect" to authorize.`,
            type: 'info',
          });
        } else {
          showToast({
            message: `Could not connect to ${server.name}: ${result.error}`,
            type: 'error',
          });
        }
      } finally {
        setTestingServerIds((prev) => {
          const next = new Set(prev);
          next.delete(serverId);
          return next;
        });
      }
    },
    [setMcpServers, showToast],
  );

  const handleAuthorizeMcpServer = useCallback(
    async (serverId: string) => {
      const server = mcpServersRef.current.find((s) => s.id === serverId);
      if (!server) return;

      // Cancel any in-flight OAuth flow for this server
      const existing = activeOAuthSessionsRef.current.get(serverId);
      if (existing) {
        existing.cleanup();
        activeOAuthSessionsRef.current.delete(serverId);
      }

      setAuthenticatingServerIds((prev) => new Set(prev).add(serverId));

      try {
        const started = await startMCPOAuth(server.id, server.url);
        setPendingAuthUrls((prev) => ({ ...prev, [serverId]: started.authUrl }));

        // Open OAuth provider authorization URL directly in a popup (required for iframe compatibility)
        const popup = window.open(
          started.authUrl,
          'mcp_oauth_popup',
          'width=540,height=720,resizable=yes,scrollbars=yes',
        );

        if (!popup) {
          showToast({
            message: 'Popup was blocked — tap "Open Sign-In Page" on the server card to finish signing in.',
            type: 'info',
          });
        }

        let settled = false;
        let pollTimer: number | null = null;
        let timeoutTimer: number | null = null;

        const finishCleanup = () => {
          if (pollTimer !== null) {
            window.clearInterval(pollTimer);
            pollTimer = null;
          }
          if (timeoutTimer !== null) {
            window.clearTimeout(timeoutTimer);
            timeoutTimer = null;
          }
          window.removeEventListener('message', handleMessage);
          activeOAuthSessionsRef.current.delete(serverId);
          setAuthenticatingServerIds((prev) => {
            const next = new Set(prev);
            next.delete(serverId);
            return next;
          });
          setPendingAuthUrls((prev) => {
            if (!(serverId in prev)) return prev;
            const next = { ...prev };
            delete next[serverId];
            return next;
          });
        };

        const handleSuccess = async (grantId: string, expiresAt?: number, resourceName?: string) => {
          if (settled) return;
          settled = true;
          finishCleanup();

          const updatedServers = mcpServersRef.current.map((s) => {
            if (s.id !== serverId) return s;
            return {
              ...s,
              error: undefined,
              oauth: {
                ...s.oauth,
                grantId,
                authorized: true,
                expiresAt,
                resourceName: resourceName || s.oauth?.resourceName,
              },
            };
          });
          mcpServersRef.current = updatedServers;
          setMcpServers(updatedServers);
          await handleTestMcpServer(serverId, updatedServers);
        };

        const handleFailure = (message: string) => {
          if (settled) return;
          settled = true;
          finishCleanup();
          showToast({ message: `MCP sign-in failed: ${message}`, type: 'error' });
        };

        const expectedCallbackOrigin = (() => {
          try {
            return new URL(started.redirectUri).origin;
          } catch {
            return window.location.origin;
          }
        })();

        const handleMessage = (event: MessageEvent) => {
          if (settled) return;
          if (event.origin !== expectedCallbackOrigin && event.origin !== window.location.origin) {
            return;
          }
          const data = event.data;
          if (!data || data.type !== 'MCP_OAUTH_RESULT') return;
          if (data.state !== started.state || data.serverId !== serverId) return;

          if (data.ok && typeof data.grantId === 'string') {
            void handleSuccess(data.grantId, data.expiresAt, data.resourceName);
          } else {
            handleFailure(typeof data.error === 'string' ? data.error : 'Authorization declined.');
          }
        };

        window.addEventListener('message', handleMessage);

        // COOP-safe server poll fallback (crucial for mobile tabs / cross-origin Clerk or Google sign-in)
        pollTimer = window.setInterval(async () => {
          if (settled) return;
          try {
            const poll = await pollMCPOAuth(started.state, started.pollToken);
            if (settled) return;
            if (poll.status === 'completed' && poll.grantId) {
              void handleSuccess(poll.grantId, poll.expiresAt, poll.resourceName);
            } else if (poll.status === 'error') {
              handleFailure(poll.error || 'Authorization was declined.');
            } else if (poll.status === 'expired') {
              handleFailure('Sign-in session expired. Please try again.');
            }
          } catch {
            // Keep polling until timeout
          }
        }, 1600);

        // Auto-timeout after 4 minutes
        timeoutTimer = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            finishCleanup();
            showToast({ message: 'Sign-in timed out. Please try signing in again.', type: 'warning' });
          }
        }, 4 * 60 * 1000);

        activeOAuthSessionsRef.current.set(serverId, {
          serverId,
          state: started.state,
          pollToken: started.pollToken,
          authUrl: started.authUrl,
          cleanup: () => {
            settled = true;
            finishCleanup();
          },
        });
      } catch (error) {
        setAuthenticatingServerIds((prev) => {
          const next = new Set(prev);
          next.delete(serverId);
          return next;
        });
        showToast({
          message: error instanceof Error ? error.message : 'Unable to start MCP OAuth sign-in.',
          type: 'error',
        });
      }
    },
    [handleTestMcpServer, setMcpServers, showToast],
  );

  const handleDisconnectMcpOAuth = useCallback(
    async (serverId: string) => {
      const server = mcpServersRef.current.find((s) => s.id === serverId);
      if (!server) return;

      const existing = activeOAuthSessionsRef.current.get(serverId);
      if (existing) {
        existing.cleanup();
      }

      if (server.oauth?.grantId) {
        await disconnectMCPOAuth(server.oauth.grantId);
      }

      const updated = mcpServersRef.current.map((s) =>
        s.id === serverId
          ? {
              ...s,
              status: 'auth_required' as const,
              toolCount: 0,
              tools: [],
              error: 'Signed out. Click "Sign in to Connect" to re-authorize.',
              oauth: {
                ...s.oauth,
                grantId: undefined,
                authorized: false,
                expiresAt: undefined,
              },
            }
          : s,
      );
      mcpServersRef.current = updated;
      setMcpServers(updated);
      showToast({ message: `Signed out of ${server.name}.`, type: 'info' });
    },
    [setMcpServers, showToast],
  );

  const handleAddMcpServer = useCallback(
    async (name: string, url: string, authHeader?: string) => {
      const cleanUrl = url.trim();
      const cleanName = name.trim();
      if (!cleanName || !cleanUrl) {
        showToast({ message: 'Server name and endpoint URL are required.', type: 'error' });
        return;
      }

      if (mcpServersRef.current.some((s) => s.url.toLowerCase() === cleanUrl.toLowerCase())) {
        showToast({ message: 'An MCP server with this URL is already added.', type: 'info' });
        return;
      }

      const newServer: MCPServer = {
        id: simpleUuid(),
        name: cleanName,
        url: cleanUrl,
        authHeader: authHeader?.trim() || undefined,
        status: 'untested',
        enabled: true,
        toolCount: 0,
        tools: [],
      };

      const nextServers = [...mcpServersRef.current, newServer];
      mcpServersRef.current = nextServers;
      setMcpServers(nextServers);
      await handleTestMcpServer(newServer.id, nextServers);
    },
    [setMcpServers, handleTestMcpServer, showToast],
  );

  const handleToggleMcpServer = useCallback(
    (serverId: string) => {
      const updated = mcpServersRef.current.map((s) =>
        s.id === serverId ? { ...s, enabled: s.enabled === false ? true : false } : s,
      );
      mcpServersRef.current = updated;
      setMcpServers(updated);
    },
    [setMcpServers],
  );

  const handleToggleMcpTool = useCallback(
    (serverId: string, toolCommand: string) => {
      const updated = mcpServersRef.current.map((s) => {
        if (s.id !== serverId || !s.tools) return s;
        return {
          ...s,
          tools: s.tools.map((t) =>
            t.command === toolCommand ? { ...t, enabled: t.enabled === false ? true : false } : t,
          ),
        };
      });
      mcpServersRef.current = updated;
      setMcpServers(updated);
    },
    [setMcpServers],
  );

  const handleDeleteMcpServer = useCallback(
    (serverId: string) => {
      const existing = activeOAuthSessionsRef.current.get(serverId);
      if (existing) existing.cleanup();
      const target = mcpServersRef.current.find((s) => s.id === serverId);
      if (target?.oauth?.grantId) {
        void disconnectMCPOAuth(target.oauth.grantId);
      }
      const next = mcpServersRef.current.filter((s) => s.id !== serverId);
      mcpServersRef.current = next;
      setMcpServers(next);
      showToast({ message: 'MCP server removed.', type: 'success' });
    },
    [setMcpServers, showToast],
  );

  const handleCallMcpTool = useCallback(
    async (serverId: string, toolName: string, args: Record<string, unknown>) => {
      const server = mcpServersRef.current.find((s) => s.id === serverId);
      if (!server) {
        return { isError: true, text: 'MCP server not found.' };
      }
      return callMCPTool(server, toolName, args);
    },
    [],
  );

  const activeMcpToolsPayload = useMemo<ActiveMcpToolPayload[]>(
    () => buildActiveMcpToolsPayload(mcpServers),
    [mcpServers],
  );

  const allTools = useMemo<MCPTool[]>(() => {
    const localPythonTools: MCPTool[] = pythonTools.map((t) => ({
      id: t.id,
      command: t.name,
      description: t.description,
      serverName: 'Local Python',
      serverUrl: 'local',
    }));
    return [...mcpTools, ...localPythonTools];
  }, [mcpTools, pythonTools]);

  return {
    pythonTools,
    mcpTools,
    allTools,
    activeMcpToolsPayload,
    testingServerIds,
    authenticatingServerIds,
    pendingAuthUrls,
    handleAddPythonTool,
    handleUpdatePythonTool,
    handleDeletePythonTool,
    handleAddMcpServer,
    handleToggleMcpServer,
    handleToggleMcpTool,
    handleDeleteMcpServer,
    handleTestMcpServer,
    handleAuthorizeMcpServer,
    handleDisconnectMcpOAuth,
    handleCallMcpTool,
    ollamaModels,
    isLoadingOllama,
    ollamaError,
    handleFetchOllama,
  };
};