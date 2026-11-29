import React, { useState, useEffect, useMemo, useCallback, useDeferredValue, useRef } from 'react';
import {
  XIcon,
  SearchIcon,
  CheckIcon,
  KeyRoundIcon,
  ScanIcon,
  CheckCircle2,
  RefreshCwIcon,
  PlusIcon,
} from './Icons';
import { type ModelDefinition, type ModelId, type ApiKeys, type ModelDiscoveryResponse } from '../types';
import { createModelIcon, formatContextLength, getAllModels, groupModelsByProvider } from '../services/modelRegistry';
import { OpenRouterModelBrowser } from './OpenRouterModelBrowser';

interface ModelSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeModels: ModelId[];
  onSave: (modelIds: ModelId[]) => void;
  ollamaModels: string[];
  openRouterModels: string;
  setOpenRouterModels?: (models: string) => void;
  apiKeys: ApiKeys;
  onNavigateToSettings: (fieldId: string) => void;
  onFetchOllama: () => void;
  allModels?: ModelDefinition[];
  isSyncing?: boolean;
  lastSyncedAt?: number | null;
  syncSources?: ModelDiscoveryResponse['sources'] | null;
  onSyncModels?: () => void;
}

const formatRelativeSyncTime = (timestamp: number | null | undefined, now: number): string => {
  if (!timestamp) return 'Auto-sync';
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 45) return 'Synced just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Synced ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `Synced ${diffHr}h ago`;
};

const ModelRowSkeleton: React.FC = () => (
  <div className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl border border-border/60 bg-background animate-pulse">
    <div className="flex items-center gap-3 min-w-0 flex-1">
      <div className="w-8 h-8 rounded-lg bg-muted shrink-0" />
      <div className="space-y-1.5 flex-1 min-w-0">
        <div className="h-3.5 w-32 rounded bg-muted" />
        <div className="h-2.5 w-48 rounded bg-muted/70" />
      </div>
    </div>
    <div className="w-5 h-5 rounded-md bg-muted shrink-0" />
  </div>
);

interface ModelItemRowProps {
  model: ModelDefinition;
  isSelected: boolean;
  isDisabled: boolean;
  disabledReason: string;
  onToggle: (modelId: ModelId) => void;
}

const ModelItemRow: React.FC<ModelItemRowProps> = React.memo(
  ({ model, isSelected, isDisabled, disabledReason, onToggle }) => {
    const contextLabel = formatContextLength(model.contextLength);
    const metaParts = useMemo(() => {
      const items: Array<{ label: string; tone?: 'accent' | 'free' }> = [];
      if (model.isNew) items.push({ label: 'New', tone: 'accent' });
      if (contextLabel) items.push({ label: contextLabel });
      if (model.tags && model.tags.length > 0) {
        for (const tag of model.tags.slice(0, 2)) {
          if (tag !== 'New' && tag !== contextLabel) {
            items.push({ label: tag, tone: tag.toLowerCase() === 'free' ? 'free' : undefined });
          }
        }
      }
      return items;
    }, [model.isNew, model.tags, contextLabel]);

    return (
      <button
        type="button"
        onClick={() => onToggle(model.id)}
        disabled={isDisabled}
        title={isDisabled ? disabledReason : model.description}
        style={{ contentVisibility: 'auto', containIntrinsicSize: '0 76px' }}
        className={`group relative w-full text-left px-3.5 py-3 rounded-xl border transition-colors duration-150 flex items-start justify-between gap-3
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50
          ${
            isSelected
              ? 'border-primary bg-primary/[0.06] dark:bg-primary/[0.11]'
              : 'border-border/75 bg-background hover:border-foreground/25 hover:bg-muted/35'
          }
          ${isDisabled ? 'opacity-45 cursor-not-allowed hover:border-border/75 hover:bg-background' : 'cursor-pointer'}`}
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
              isSelected ? 'bg-primary/12' : 'bg-muted/70'
            }`}
          >
            {model.icon}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="font-semibold text-[13.5px] text-foreground truncate leading-snug">
                {model.name}
              </span>
            </div>

            <p className="text-[11px] font-mono text-muted-foreground/85 truncate mt-0.5">
              {model.id}
            </p>

            {metaParts.length > 0 && (
              <div className="mt-1.5 flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground tabular-nums">
                {metaParts.map((item, idx) => (
                  <React.Fragment key={`${item.label}-${idx}`}>
                    {idx > 0 && (
                      <span className="text-border select-none" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <span
                      className={
                        item.tone === 'accent'
                          ? 'text-primary font-semibold'
                          : item.tone === 'free'
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                          : ''
                      }
                    >
                      {item.label}
                    </span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </div>

        <div
          aria-hidden="true"
          className={`w-5 h-5 mt-0.5 shrink-0 rounded-md border flex items-center justify-center transition-colors ${
            isSelected
              ? 'bg-primary border-primary text-primary-foreground'
              : 'bg-background border-border group-hover:border-foreground/40'
          }`}
        >
          {isSelected && <CheckIcon className="w-3.5 h-3.5" />}
        </div>
      </button>
    );
  },
);

ModelItemRow.displayName = 'ModelItemRow';

const PROVIDER_API_KEYS: Record<string, { key: keyof ApiKeys; id: string }> = {
  OpenAI: { key: 'openAI', id: 'api-key-openai' },
  Anthropic: { key: 'anthropic', id: 'api-key-anthropic' },
  OpenRouter: { key: 'openRouter', id: 'api-key-openrouter' },
};

export const ModelSelectorModal: React.FC<ModelSelectorModalProps> = ({
  isOpen,
  onClose,
  activeModels,
  onSave,
  ollamaModels,
  openRouterModels,
  setOpenRouterModels,
  apiKeys,
  onNavigateToSettings,
  onFetchOllama,
  allModels,
  isSyncing = false,
  lastSyncedAt = null,
  syncSources = null,
  onSyncModels,
}) => {
  const [tempSelection, setTempSelection] = useState<ModelId[]>(activeModels);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [selectedProvider, setSelectedProvider] = useState<string>('All');
  const [isOpenRouterBrowserOpen, setIsOpenRouterBrowserOpen] = useState(false);
  const [openTimestamp] = useState(() => Date.now());
  const searchInputRef = useRef<HTMLInputElement>(null);

  const openRouterIdList = useMemo(
    () =>
      (openRouterModels || '')
        .split(',')
        .map((s) => s.trim().replace(/^openrouter\//i, ''))
        .filter(Boolean),
    [openRouterModels],
  );

  const handleToggleOpenRouterCatalogModel = useCallback(
    (rawModelId: string) => {
      if (!setOpenRouterModels) return;
      const cleaned = rawModelId.trim().replace(/^openrouter\//i, '');
      if (!cleaned) return;
      const exists = openRouterIdList.includes(cleaned);
      const nextList = exists
        ? openRouterIdList.filter((id) => id !== cleaned)
        : [...openRouterIdList, cleaned];
      setOpenRouterModels(nextList.join(','));
      if (exists) {
        const fullId = `openrouter/${cleaned}`;
        setTempSelection((prev) => prev.filter((id) => id !== fullId));
      }
    },
    [openRouterIdList, setOpenRouterModels],
  );

  const allModelsFlat = useMemo(
    () => (allModels && allModels.length > 0 ? allModels : getAllModels(ollamaModels, openRouterModels)),
    [allModels, ollamaModels, openRouterModels],
  );

  const modelsById = useMemo(() => {
    const map = new Map<string, ModelDefinition>();
    for (const m of allModelsFlat) {
      map.set(m.id, m);
    }
    return map;
  }, [allModelsFlat]);

  const selectedSet = useMemo(() => new Set<string>(tempSelection), [tempSelection]);

  const baseGroups = useMemo(() => groupModelsByProvider(allModelsFlat), [allModelsFlat]);

  const providerTabs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of baseGroups) {
      counts.set(g.provider, g.models.length);
    }
    const orderedProviders = baseGroups.map((g) => g.provider);
    // Keep OpenRouter accessible even if the user removed all OpenRouter models in Settings
    if (!counts.has('OpenRouter')) {
      orderedProviders.push('OpenRouter');
      counts.set('OpenRouter', 0);
    }
    return [
      { name: 'All', count: allModelsFlat.length },
      ...orderedProviders.map((name) => ({ name, count: counts.get(name) ?? 0 })),
    ];
  }, [baseGroups, allModelsFlat.length]);

  const filteredGroups = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const filtered = allModelsFlat.filter((m) => {
      if (selectedProvider !== 'All' && m.provider !== selectedProvider) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.tags?.some((t) => t.toLowerCase().includes(q))
      );
    });
    const groups = groupModelsByProvider(filtered);
    // If OpenRouter tab is active and user has 0 added OpenRouter models (and no search query), show the OpenRouter section so they can add models
    if (selectedProvider === 'OpenRouter' && !q && groups.length === 0) {
      return [
        {
          provider: 'OpenRouter',
          icon: createModelIcon('OpenRouter', 'openrouter', 'w-5 h-5'),
          models: [] as ModelDefinition[],
        },
      ];
    }
    return groups;
  }, [allModelsFlat, deferredSearch, selectedProvider]);

  useEffect(() => {
    if (!isOpen) return;
    setTempSelection(activeModels);
    setSearchQuery('');
    setSelectedProvider('All');
    setIsOpenRouterBrowserOpen(false);
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === '/' && document.activeElement !== searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, activeModels, onClose]);

  const handleToggleModel = useCallback((modelId: ModelId) => {
    setTempSelection((prev) =>
      prev.includes(modelId) ? prev.filter((id) => id !== modelId) : [...prev, modelId],
    );
  }, []);

  const handleSave = useCallback(() => {
    if (tempSelection.length === 0) return;
    onSave(tempSelection);
    onClose();
  }, [tempSelection, onSave, onClose]);

  if (!isOpen) return null;

  const selectedModelDetails = tempSelection
    .map((id) => modelsById.get(id))
    .filter((m): m is ModelDefinition => !!m);

  const liveSourceCount = syncSources
    ? Object.values(syncSources).filter((v) => v === 'live').length
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-5"
      onClick={onClose}
      aria-modal="true"
      role="dialog"
      aria-labelledby="model-selector-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl h-[90dvh] sm:h-[82vh] max-h-[820px] flex flex-col rounded-t-2xl sm:rounded-2xl bg-background border border-border shadow-2xl overflow-hidden pb-safe"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-9 h-1 rounded-full bg-border" />
        </div>

        {/* Header */}
        <div className="shrink-0 px-4 pt-2 pb-3 sm:px-6 sm:pt-5 sm:pb-4 border-b border-border/70 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="model-selector-title"
                className="text-base sm:text-lg font-semibold text-foreground tracking-tight leading-snug"
              >
                Select Models
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5 tabular-nums truncate">
                {allModelsFlat.length} available
                <span className="mx-1.5 text-border" aria-hidden="true">·</span>
                {isSyncing
                  ? 'Checking providers...'
                  : formatRelativeSyncTime(lastSyncedAt, openTimestamp)}
                {!isSyncing && liveSourceCount > 0 && (
                  <>
                    <span className="mx-1.5 text-border" aria-hidden="true">·</span>
                    {liveSourceCount} live feed{liveSourceCount > 1 ? 's' : ''}
                  </>
                )}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onSyncModels && (
                <button
                  type="button"
                  onClick={onSyncModels}
                  disabled={isSyncing}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-xs font-medium bg-muted/55 hover:bg-muted text-foreground border border-border/70 transition-colors disabled:opacity-55 whitespace-nowrap shrink-0"
                >
                  <RefreshCwIcon className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-primary' : ''}`} />
                  <span>{isSyncing ? 'Syncing' : 'Sync'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
                aria-label="Close model selector"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search input */}
          <div className="relative">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search models by name, ID, or provider..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="w-full min-h-[40px] bg-muted/40 border border-border rounded-lg pl-9 pr-9 py-2 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:bg-background focus:outline-none transition-colors"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <XIcon className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground border border-border rounded bg-background pointer-events-none">
                /
              </kbd>
            )}
          </div>

          {/* Segmented Provider Filter Bar */}
          <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar -mx-1 px-1">
            {providerTabs.map((tab) => {
              const isActive = selectedProvider === tab.name;
              return (
                <button
                  key={tab.name}
                  type="button"
                  onClick={() => setSelectedProvider(tab.name)}
                  className={`inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'bg-foreground text-background'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
                  }`}
                >
                  <span>{tab.name}</span>
                  <span
                    className={`tabular-nums text-[11px] ${
                      isActive ? 'text-background/75' : 'text-muted-foreground/75'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Model List */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          {isSyncing && allModelsFlat.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {Array.from({ length: 8 }).map((_, i) => (
                <ModelRowSkeleton key={i} />
              ))}
            </div>
          ) : filteredGroups.length > 0 ? (
            <div className="space-y-6">
              {filteredGroups.map((group) => {
                const apiKeyInfo = PROVIDER_API_KEYS[group.provider];
                const isKeySet = apiKeyInfo ? !!apiKeys[apiKeyInfo.key] : true;
                const isOllama = group.provider === 'Ollama';
                const isDisabled = !isKeySet;

                return (
                  <section key={group.provider}>
                    {/* Sticky opaque section header (zero backdrop-blur for 60fps scroll) */}
                    <div className="sticky -top-4 sm:-top-5 z-10 bg-background py-2.5 border-b border-border/60 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-5 h-5 flex items-center justify-center shrink-0">
                          {group.icon}
                        </div>
                        <h3 className="font-semibold text-sm text-foreground truncate">
                          {group.provider}
                        </h3>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {group.models.length}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {group.provider === 'OpenRouter' && setOpenRouterModels && (
                          <button
                            type="button"
                            onClick={() => setIsOpenRouterBrowserOpen((v) => !v)}
                            className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 min-h-[30px] rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                              isOpenRouterBrowserOpen
                                ? 'bg-foreground text-background border-foreground'
                                : 'bg-background text-foreground border-border hover:bg-muted'
                            }`}
                          >
                            <PlusIcon className="w-3.5 h-3.5" />
                            <span>{isOpenRouterBrowserOpen ? 'Hide Catalog' : 'Add Models'}</span>
                          </button>
                        )}

                        {apiKeyInfo &&
                          (isKeySet ? (
                            <div className="flex items-center gap-2 shrink-0 text-xs">
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Key Set</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onNavigateToSettings(apiKeyInfo.id);
                                }}
                                className="text-muted-foreground hover:text-foreground font-medium whitespace-nowrap"
                              >
                                Edit
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onNavigateToSettings(apiKeyInfo.id);
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
                            >
                              <KeyRoundIcon className="w-3.5 h-3.5" />
                              <span>Set API Key</span>
                            </button>
                          ))}

                        {isOllama && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!apiKeys.ollamaUrl) {
                                onClose();
                                onNavigateToSettings('api-key-ollama');
                              } else {
                                onFetchOllama();
                              }
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                          >
                            <ScanIcon className="w-3.5 h-3.5" />
                            <span>Connect Ollama</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {group.provider === 'OpenRouter' && isOpenRouterBrowserOpen && setOpenRouterModels && (
                      <div className="mt-3">
                        <OpenRouterModelBrowser
                          addedModelIds={openRouterIdList}
                          onToggleModel={handleToggleOpenRouterCatalogModel}
                          compact
                        />
                      </div>
                    )}

                    {group.models.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-3">
                        {group.models.map((model) => (
                          <ModelItemRow
                            key={model.id}
                            model={model}
                            isSelected={selectedSet.has(model.id)}
                            isDisabled={isDisabled}
                            disabledReason={`${group.provider} API key required in Settings`}
                            onToggle={handleToggleModel}
                          />
                        ))}
                      </div>
                    ) : (
                      group.provider === 'OpenRouter' && !isOpenRouterBrowserOpen && (
                        <div className="mt-3 px-4 py-6 rounded-xl border border-dashed border-border text-center space-y-2">
                          <p className="text-sm font-medium text-foreground">No OpenRouter models added yet</p>
                          <p className="text-xs text-muted-foreground">
                            Models you add here stay in sync with Settings.
                          </p>
                          {setOpenRouterModels && (
                            <button
                              type="button"
                              onClick={() => setIsOpenRouterBrowserOpen(true)}
                              className="mt-1 inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                            >
                              <PlusIcon className="w-3.5 h-3.5" />
                              <span>Browse OpenRouter Catalog</span>
                            </button>
                          )}
                        </div>
                      )
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-14 space-y-2">
              <p className="text-sm font-medium text-foreground">No matching models</p>
              <p className="text-xs text-muted-foreground">
                No models matched &ldquo;{searchQuery}&rdquo;
                {selectedProvider !== 'All' ? ` in ${selectedProvider}` : ''}.
              </p>
              {selectedProvider === 'OpenRouter' && setOpenRouterModels && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setIsOpenRouterBrowserOpen(true);
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-lg text-xs font-medium border border-border hover:bg-muted text-foreground transition-colors"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  <span>Search Full OpenRouter Catalog</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 py-3 sm:px-6 sm:py-3.5 bg-muted/25 border-t border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            {selectedModelDetails.length > 0 && (
              <div className="hidden sm:flex -space-x-1.5 shrink-0">
                {selectedModelDetails.slice(0, 3).map((m) => (
                  <div
                    key={m.id}
                    title={m.name}
                    className="w-7 h-7 rounded-full flex items-center justify-center bg-background border border-border"
                  >
                    {React.cloneElement(m.icon, { className: 'w-3.5 h-3.5' })}
                  </div>
                ))}
              </div>
            )}
            <span className="text-xs sm:text-sm font-medium text-foreground tabular-nums truncate">
              {selectedModelDetails.length === 1
                ? selectedModelDetails[0].name
                : selectedModelDetails.length > 1
                ? `${selectedModelDetails.length} models selected`
                : 'Select at least 1 model'}
            </span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none min-h-[42px] px-4 py-2 rounded-lg text-sm font-medium border border-border bg-background hover:bg-muted text-foreground transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={tempSelection.length === 0}
              className="flex-1 sm:flex-none min-h-[42px] px-5 py-2 rounded-lg text-sm font-semibold bg-foreground text-background hover:opacity-90 disabled:opacity-45 transition-opacity whitespace-nowrap"
            >
              Confirm
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
