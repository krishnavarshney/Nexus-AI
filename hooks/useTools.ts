import { useState, useEffect, useMemo, useCallback } from 'react';
import { type PythonTool, type MCPTool, type MCPServer } from '../types';
import {
  testMCPServer,
  callMCPTool,
  fetchTools,
  mapDiscoveredToolsToServer,
  buildActiveMcpToolsPayload,
  type ActiveMcpToolPayload,
} from '../services/mcpService';
import { fetchOllamaModels } from '../services/llmService';
import { useSettingsContext, useToast } from '../contexts/AppContexts';

const simpleUuid = () => `id-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

export const useTools = () => {
  const { mcpServers, setMcpServers, apiKeys } = useSettingsContext();
  const { showToast } = useToast();

  const [pythonTools, setPythonTools] = useState<PythonTool[]>([]);
  const [mcpTools, setMcpTools] = useState<MCPTool[]>([]);
  const [testingServerIds, setTestingServerIds] = useState<Set<string>>(new Set());
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [isLoadingOllama, setIsLoadingOllama] = useState(false);
  const [ollamaError, setOllamaError] = useState<string | null>(null);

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
      const currentList = serversSnapshot || mcpServers;
      const server = currentList.find((s) => s.id === serverId);
      if (!server) return;

      setTestingServerIds((prev) => new Set(prev).add(serverId));
      try {
        const result = await testMCPServer(server.url, server.authHeader);

        const updatedServers = currentList.map((s) => {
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
          return {
            ...s,
            status: 'offline' as const,
            toolCount: 0,
            error: result.error,
          };
        });

        setMcpServers(updatedServers);

        if (result.status === 'online') {
          showToast({
            message: `${server.name || result.name} connected (${result.toolCount} tool${result.toolCount === 1 ? '' : 's'} ready).`,
            type: 'success',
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
    [mcpServers, setMcpServers, showToast],
  );

  const handleAddMcpServer = useCallback(
    async (name: string, url: string, authHeader?: string) => {
      const cleanUrl = url.trim();
      const cleanName = name.trim();
      if (!cleanName || !cleanUrl) {
        showToast({ message: 'Server name and endpoint URL are required.', type: 'error' });
        return;
      }

      if (mcpServers.some((s) => s.url.toLowerCase() === cleanUrl.toLowerCase())) {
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

      const nextServers = [...mcpServers, newServer];
      setMcpServers(nextServers);
      await handleTestMcpServer(newServer.id, nextServers);
    },
    [mcpServers, setMcpServers, handleTestMcpServer, showToast],
  );

  const handleToggleMcpServer = useCallback(
    (serverId: string) => {
      const updated = mcpServers.map((s) =>
        s.id === serverId ? { ...s, enabled: s.enabled === false ? true : false } : s,
      );
      setMcpServers(updated);
    },
    [mcpServers, setMcpServers],
  );

  const handleToggleMcpTool = useCallback(
    (serverId: string, toolCommand: string) => {
      const updated = mcpServers.map((s) => {
        if (s.id !== serverId || !s.tools) return s;
        return {
          ...s,
          tools: s.tools.map((t) =>
            t.command === toolCommand ? { ...t, enabled: t.enabled === false ? true : false } : t,
          ),
        };
      });
      setMcpServers(updated);
    },
    [mcpServers, setMcpServers],
  );

  const handleDeleteMcpServer = useCallback(
    (serverId: string) => {
      setMcpServers(mcpServers.filter((s) => s.id !== serverId));
      showToast({ message: 'MCP server removed.', type: 'success' });
    },
    [mcpServers, setMcpServers, showToast],
  );

  const handleCallMcpTool = useCallback(
    async (serverId: string, toolName: string, args: Record<string, unknown>) => {
      const server = mcpServers.find((s) => s.id === serverId);
      if (!server) {
        return { isError: true, text: 'MCP server not found.' };
      }
      return callMCPTool(server, toolName, args);
    },
    [mcpServers],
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
    handleAddPythonTool,
    handleUpdatePythonTool,
    handleDeletePythonTool,
    handleAddMcpServer,
    handleToggleMcpServer,
    handleToggleMcpTool,
    handleDeleteMcpServer,
    handleTestMcpServer,
    handleCallMcpTool,
    ollamaModels,
    isLoadingOllama,
    ollamaError,
    handleFetchOllama,
  };
};