import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { type ApiKeys, type DiscoveredModelPayload, type ModelDefinition, type ModelDiscoveryResponse } from '../types';
import { discoverLatestModels, isCacheFresh, readCachedDiscovery } from '../services/modelDiscoveryService';
import { getAllModels } from '../services/modelRegistry';
import { registerModelContextLengths } from '../services/contextWindow';

export const useModelCatalog = (
  ollamaModels: string[],
  openRouterModels: string,
  apiKeys: ApiKeys
) => {
  const initialCache = useMemo(() => readCachedDiscovery(), []);
  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredModelPayload[]>(
    initialCache?.models || []
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(initialCache?.updatedAt || null);
  const [syncSources, setSyncSources] = useState<ModelDiscoveryResponse['sources'] | null>(
    initialCache?.sources || null
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const hasSyncedInitialRef = useRef(false);

  const refreshModels = useCallback(
    async (forceRefresh = true): Promise<ModelDiscoveryResponse | null> => {
      setIsSyncing(true);
      setSyncError(null);
      try {
        const result = await discoverLatestModels(apiKeys, forceRefresh);
        setDiscoveredModels(result.models);
        setLastSyncedAt(result.updatedAt);
        setSyncSources(result.sources);
        return result;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to sync latest models.';
        setSyncError(message);
        return null;
      } finally {
        setIsSyncing(false);
      }
    },
    [apiKeys]
  );

  // Automatic discovery on first load (immediate from cache if fresh, background sync if stale or missing)
  useEffect(() => {
    if (hasSyncedInitialRef.current) return;
    hasSyncedInitialRef.current = true;
    if (!isCacheFresh(initialCache)) {
      void refreshModels(false);
    }
  }, [initialCache, refreshModels]);

  // Automatically re-discover when user adds OpenAI or Anthropic keys
  const keySignature = `${apiKeys.openAI ? '1' : '0'}-${apiKeys.anthropic ? '1' : '0'}`;
  const prevKeySignatureRef = useRef(keySignature);
  useEffect(() => {
    if (prevKeySignatureRef.current !== keySignature) {
      prevKeySignatureRef.current = keySignature;
      void refreshModels(false);
    }
  }, [keySignature, refreshModels]);

  const allModels: ModelDefinition[] = useMemo(() => {
    const models = getAllModels(ollamaModels, openRouterModels, discoveredModels);
    // Feed known context windows to the history trimmer (services/contextWindow).
    registerModelContextLengths(models);
    return models;
  }, [ollamaModels, openRouterModels, discoveredModels]);

  return {
    allModels,
    discoveredModels,
    isSyncing,
    lastSyncedAt,
    syncSources,
    syncError,
    refreshModels,
  };
};
