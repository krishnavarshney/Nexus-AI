import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { SearchIcon, PlusIcon, CheckIcon, RefreshCwIcon, XIcon } from './Icons';
import { createModelIcon, formatContextLength } from '../services/modelRegistry';

export interface OpenRouterSearchModel {
  id: string;
  name: string;
  provider: string;
  description: string;
  contextLength?: number;
  isFree: boolean;
  promptPricePerMillion?: number;
  completionPricePerMillion?: number;
  createdAt?: number;
}

interface OpenRouterModelBrowserProps {
  addedModelIds: string[];
  onToggleModel: (modelId: string) => void;
  compact?: boolean;
}

type FilterTab = 'all' | 'free' | 'added';

export const OpenRouterModelBrowser: React.FC<OpenRouterModelBrowserProps> = ({
  addedModelIds,
  onToggleModel,
  compact = false,
}) => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [models, setModels] = useState<OpenRouterSearchModel[]>([]);
  const [totalCatalog, setTotalCatalog] = useState<number>(0);
  const [matchedCount, setMatchedCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const normalizedAddedSet = useMemo(() => {
    const set = new Set<string>();
    for (const raw of addedModelIds) {
      const cleaned = raw.trim().replace(/^openrouter\//i, '');
      if (cleaned) set.add(cleaned);
    }
    return set;
  }, [addedModelIds]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query]);

  const fetchModels = useCallback(async (search: string, tab: FilterTab, forceRefresh = false) => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (search) params.set('q', search);
      if (tab === 'free') params.set('filter', 'free');
      if (forceRefresh) params.set('refresh', '1');

      const res = await fetch(`/api/openrouter/models?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload?.error || `Failed to load models (${res.status})`);
      }
      const data = await res.json();
      setModels(Array.isArray(data?.models) ? data.models : []);
      setTotalCatalog(typeof data?.total === 'number' ? data.total : 0);
      setMatchedCount(typeof data?.matched === 'number' ? data.matched : 0);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setError(err?.message || 'Unable to load OpenRouter models');
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchModels(debouncedQuery, filterTab, false);
    return () => {
      abortRef.current?.abort();
    };
  }, [debouncedQuery, filterTab, fetchModels]);

  const visibleModels = useMemo(() => {
    if (filterTab !== 'added') return models;
    const byId = new Map(models.map((m) => [m.id, m]));
    const q = debouncedQuery.toLowerCase();
    return Array.from(normalizedAddedSet)
      .map((id) => {
        const found = byId.get(id);
        if (found) return found;
        const vendor = id.split('/')[0] || 'OpenRouter';
        return {
          id,
          name: id.split('/').pop() || id,
          provider: vendor.charAt(0).toUpperCase() + vendor.slice(1),
          description: 'Added OpenRouter model',
          isFree: id.endsWith(':free'),
        } as OpenRouterSearchModel;
      })
      .filter((m) => {
        if (!q) return true;
        return `${m.name} ${m.id} ${m.provider}`.toLowerCase().includes(q);
      });
  }, [filterTab, models, normalizedAddedSet, debouncedQuery]);

  const formatPrice = (model: OpenRouterSearchModel) => {
    if (model.isFree) return 'Free';
    if (
      typeof model.promptPricePerMillion === 'number' &&
      typeof model.completionPricePerMillion === 'number' &&
      (model.promptPricePerMillion > 0 || model.completionPricePerMillion > 0)
    ) {
      return `$${model.promptPricePerMillion}/$${model.completionPricePerMillion} per 1M`;
    }
    return null;
  };

  return (
    <div className="rounded-xl border border-border bg-background/70 overflow-hidden">
      {/* Header & Search */}
      <div className="p-3 border-b border-border/70 space-y-2.5 bg-muted/20">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h5 className="text-xs font-semibold text-foreground tracking-tight">
              Search OpenRouter Models
            </h5>
            <p className="text-[11px] text-muted-foreground tabular-nums truncate">
              {totalCatalog > 0
                ? `${totalCatalog} models available · ${normalizedAddedSet.size} added`
                : 'Browse and add any OpenRouter model'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => fetchModels(debouncedQuery, filterTab, true)}
            disabled={isLoading}
            aria-label="Refresh OpenRouter model catalog"
            className="inline-flex items-center gap-1 min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium border border-border bg-background hover:bg-muted text-foreground transition-colors disabled:opacity-50 shrink-0"
          >
            <RefreshCwIcon className={`w-3 h-3 ${isLoading ? 'animate-spin text-primary' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="relative">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search models (e.g., nemotron, deepseek, claude, llama, qwen)..."
            aria-label="Search OpenRouter AI models"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="w-full min-h-[38px] bg-background border border-border rounded-lg pl-8 pr-8 py-1.5 text-sm sm:text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear OpenRouter model search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
            >
              <XIcon className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {([
              { id: 'all', label: 'All' },
              { id: 'free', label: 'Free' },
              { id: 'added', label: `Added (${normalizedAddedSet.size})` },
            ] as Array<{ id: FilterTab; label: string }>).map((tab) => {
              const active = filterTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-2.5 min-h-[28px] rounded-md text-[11px] font-medium border transition-colors ${
                    active
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background text-muted-foreground border-border/70 hover:text-foreground hover:bg-muted/60'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          {filterTab !== 'added' && matchedCount > 0 && !isLoading && (
            <span className="text-[11px] text-muted-foreground tabular-nums">
              Showing {Math.min(visibleModels.length, matchedCount)} of {matchedCount}
            </span>
          )}
        </div>
      </div>

      {/* Results list */}
      <div className={`overflow-y-auto divide-y divide-border/50 ${compact ? 'max-h-60' : 'max-h-72'}`}>
        {isLoading && visibleModels.length === 0 ? (
          <div className="p-4 space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-3 animate-pulse">
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-muted shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3 w-36 rounded bg-muted" />
                    <div className="h-2.5 w-48 rounded bg-muted/70" />
                  </div>
                </div>
                <div className="h-7 w-16 rounded-lg bg-muted shrink-0" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-4 text-center space-y-2">
            <p className="text-xs text-red-500">{error}</p>
            <button
              type="button"
              onClick={() => fetchModels(debouncedQuery, filterTab, true)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-muted hover:bg-accent text-foreground"
            >
              Try again
            </button>
          </div>
        ) : visibleModels.length === 0 ? (
          <div className="p-5 text-center text-xs text-muted-foreground">
            {filterTab === 'added'
              ? 'No OpenRouter models added yet. Switch to All or Free to add models.'
              : `No OpenRouter models matched "${debouncedQuery}".`}
          </div>
        ) : (
          visibleModels.map((model) => {
            const isAdded = normalizedAddedSet.has(model.id);
            const ctxLabel = formatContextLength(model.contextLength);
            const priceLabel = formatPrice(model);

            return (
              <div
                key={model.id}
                className="px-3 py-2.5 flex items-center justify-between gap-2.5 hover:bg-muted/30 transition-colors"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="w-7 h-7 rounded-lg bg-muted/60 flex items-center justify-center shrink-0 mt-0.5">
                    {createModelIcon(model.provider, model.id, 'w-4 h-4')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-foreground truncate">{model.name}</p>
                    <p className="text-[11px] font-mono text-muted-foreground truncate">{model.id}</p>
                    <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                      <span>{model.provider}</span>
                      {model.isFree && (
                        <>
                          <span className="text-border" aria-hidden="true">·</span>
                          <span className="font-medium text-emerald-600 dark:text-emerald-400">Free</span>
                        </>
                      )}
                      {ctxLabel && (
                        <>
                          <span className="text-border" aria-hidden="true">·</span>
                          <span>{ctxLabel}</span>
                        </>
                      )}
                      {priceLabel && !model.isFree && (
                        <>
                          <span className="text-border" aria-hidden="true">·</span>
                          <span>{priceLabel}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleModel(model.id)}
                  className={`inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg text-xs font-medium border transition-colors shrink-0 ${
                    isAdded
                      ? 'bg-primary/15 text-primary border-primary/40 hover:bg-red-500/10 hover:text-red-500 hover:border-red-500/40'
                      : 'bg-background text-foreground border-border hover:border-primary/60 hover:bg-primary/10 hover:text-primary'
                  }`}
                >
                  {isAdded ? (
                    <>
                      <CheckIcon className="w-3.5 h-3.5" />
                      <span>Added</span>
                    </>
                  ) : (
                    <>
                      <PlusIcon className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </>
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
