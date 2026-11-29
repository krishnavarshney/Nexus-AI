import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  MessageSquareIcon,
  ArchiveIcon,
  PlusIcon,
  EditIcon,
  CheckIcon,
  XIcon,
  RefreshCwIcon,
  PinIcon,
  SpinnerIcon,
  BotIcon,
  UserIcon,
  SearchIcon,
} from './Icons';
import { type MemoryItem, type Message, Role, type MemoryType, type ModelOutput } from '../types';
import { AnimatedCounter, DeleteButton } from './ui/rare';

interface MemoryPanelProps {
  memories: MemoryItem[];
  messages: Message[];
  onAddMemory: (content: string, type: MemoryType) => void;
  onUpdateMemory: (id: string, newContent: string) => void;
  onDeleteMemory: (id: string) => void;
  longTermSummary?: string;
  entities?: string[];
  onGenerate: () => void;
  isGenerating: boolean;
}

const formatRelativeTime = (timestamp: number): string => {
  const now = Date.now();
  const seconds = Math.floor((now - timestamp) / 1000);
  if (seconds < 2) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
};

const cleanExcerpt = (raw: string): string => {
  return raw
    .replace(/\[OLLAMA_THINKING\][\s\S]*?\[\/OLLAMA_THINKING\]/g, '')
    .replace(/```[\s\S]*?```/g, '[code block]')
    .replace(/[#*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
};

const PinnedMemoryItem: React.FC<{
  item: MemoryItem;
  onUpdate: (id: string, content: string) => void;
  onDelete: (id: string) => void;
}> = ({ item, onUpdate, onDelete }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [content, setContent] = useState(item.content);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [isEditing]);

  const handleSave = () => {
    if (content.trim()) onUpdate(item.id, content.trim());
    setIsEditing(false);
  };

  const handleCancel = () => {
    setContent(item.content);
    setIsEditing(false);
  };

  return (
    <div className="group p-3.5 rounded-xl border border-border bg-card hover:border-foreground/25 transition-colors">
      {isEditing ? (
        <div className="space-y-2.5">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${e.target.scrollHeight}px`;
            }}
            className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-foreground/40 focus:outline-none resize-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[34px] px-3 rounded-lg border border-border bg-background text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
            >
              <XIcon className="w-3.5 h-3.5" />
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[34px] px-3 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 inline-flex items-center gap-1"
            >
              <CheckIcon className="w-3.5 h-3.5" />
              Save
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap break-words">
            {item.content}
          </p>
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
            <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
              {formatRelativeTime(item.timestamp)}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                aria-label="Edit memory"
                className="min-h-[32px] px-2 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors inline-flex items-center gap-1"
              >
                <EditIcon className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
              <DeleteButton
                onConfirm={() => onDelete(item.id)}
                variant="icon"
                size="sm"
                confirmLabel="Delete?"
                ariaLabel="Delete memory"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const SummarySkeleton: React.FC = () => (
  <div className="space-y-4 animate-pulse">
    <div className="space-y-2">
      <div className="h-3.5 bg-muted rounded w-full" />
      <div className="h-3.5 bg-muted rounded w-5/6" />
      <div className="h-3.5 bg-muted rounded w-2/3" />
    </div>
    <div className="pt-3 border-t border-border/60">
      <div className="h-3 bg-muted rounded w-24 mb-2.5" />
      <div className="flex flex-wrap gap-2">
        <div className="h-6 bg-muted rounded-md w-20" />
        <div className="h-6 bg-muted rounded-md w-24" />
        <div className="h-6 bg-muted rounded-md w-16" />
      </div>
    </div>
  </div>
);

export const MemoryPanel: React.FC<MemoryPanelProps> = ({
  messages,
  memories,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  longTermSummary,
  entities,
  onGenerate,
  isGenerating,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newMemoryContent, setNewMemoryContent] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const query = searchQuery.trim().toLowerCase();

  const pinnedMemories = useMemo(() => {
    const pinned = memories.filter((m) => m.type === 'pinned');
    if (!query) return pinned;
    return pinned.filter((m) => m.content.toLowerCase().includes(query));
  }, [memories, query]);

  const filteredEntities = useMemo(() => {
    if (!entities?.length) return [];
    if (!query) return entities;
    return entities.filter((e) => e.toLowerCase().includes(query));
  }, [entities, query]);

  const shortTermMemories = useMemo(() => {
    const recent = messages.slice(-8).map((msg) => {
      const rawText =
        msg.role === Role.User
          ? msg.content[msg.activeVersionIndex ?? msg.content.length - 1] || msg.content.join('\n')
          : (() => {
              const modelOutput = Object.values(msg.modelOutputs || {}).find(
                (o: ModelOutput | undefined): o is ModelOutput =>
                  !!(o && o.responses && o.responses[o.activeResponseIndex])
              );
              return modelOutput
                ? modelOutput.responses[modelOutput.activeResponseIndex].content.join('\n')
                : '';
            })();
      return {
        id: msg.id,
        role: msg.role,
        excerpt: cleanExcerpt(rawText),
      };
    });
    if (!query) return recent;
    return recent.filter((item) => item.excerpt.toLowerCase().includes(query));
  }, [messages, query]);

  const handleAddMemory = () => {
    if (newMemoryContent.trim()) {
      onAddMemory(newMemoryContent.trim(), 'pinned');
      setNewMemoryContent('');
      setIsAdding(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 h-full overflow-y-auto scroll-pane overscroll-contain bg-background pb-safe">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Editorial Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              Memory
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Pinned facts, synthesized long-term recall, and immediate context window for this thread.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter memories & context..."
              className="w-full min-h-[40px] bg-card border border-border rounded-lg pl-9 pr-8 py-2 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
              >
                <XIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Unboxed KPI Strip */}
        <div className="grid grid-cols-3 gap-4 py-1">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Pinned Facts
            </p>
            <p className="mt-1 text-xl font-semibold font-mono text-foreground">
              <AnimatedCounter value={memories.filter((m) => m.type === 'pinned').length} />
            </p>
          </div>
          <div className="border-l border-border pl-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Tracked Entities
            </p>
            <p className="mt-1 text-xl font-semibold font-mono text-foreground">
              <AnimatedCounter value={entities?.length || 0} />
            </p>
          </div>
          <div className="border-l border-border pl-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Context Turns
            </p>
            <p className="mt-1 text-xl font-semibold font-mono text-foreground">
              <AnimatedCounter value={Math.min(messages.length, 8)} />
            </p>
          </div>
        </div>

        {/* Clean Two-Zone Editorial Layout (No nested fixed-height scroll traps) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Pinned Facts + Long-Term Summary */}
          <div className="lg:col-span-7 space-y-6">
            {/* Pinned Memories Section */}
            <section className="rounded-2xl border border-border bg-card/40 overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-border flex items-center justify-between gap-3 bg-card">
                <div className="flex items-center gap-2.5">
                  <PinIcon className="w-4 h-4 text-foreground" />
                  <h2 className="text-sm font-semibold text-foreground">Pinned Facts</h2>
                  <span className="text-xs font-mono text-muted-foreground tabular-nums">
                    ({pinnedMemories.length})
                  </span>
                </div>
                {!isAdding && (
                  <button
                    type="button"
                    onClick={() => setIsAdding(true)}
                    className="min-h-[34px] px-3 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <PlusIcon className="w-3.5 h-3.5" />
                    <span>Add Fact</span>
                  </button>
                )}
              </div>

              <div className="p-4 space-y-3">
                {isAdding && (
                  <div className="p-3.5 bg-card rounded-xl border border-foreground/30 space-y-3">
                    <textarea
                      value={newMemoryContent}
                      onChange={(e) => setNewMemoryContent(e.target.value)}
                      placeholder="Enter a persistent fact or preference for the AI to remember..."
                      className="w-full bg-background border border-border rounded-lg p-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none resize-none"
                      rows={3}
                      autoFocus
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAdding(false);
                          setNewMemoryContent('');
                        }}
                        className="min-h-[36px] px-3 text-xs font-medium rounded-lg border border-border bg-background hover:bg-muted text-foreground"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleAddMemory}
                        disabled={!newMemoryContent.trim()}
                        className="min-h-[36px] px-3.5 text-xs font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                      >
                        Save Fact
                      </button>
                    </div>
                  </div>
                )}

                {pinnedMemories.length > 0 ? (
                  pinnedMemories.map((item) => (
                    <PinnedMemoryItem
                      key={item.id}
                      item={item}
                      onUpdate={onUpdateMemory}
                      onDelete={onDeleteMemory}
                    />
                  ))
                ) : (
                  !isAdding && (
                    <div className="text-center py-8 px-4 border border-dashed border-border rounded-xl bg-background/60">
                      <p className="text-sm font-medium text-foreground">
                        {query ? 'No pinned facts match your filter' : 'No pinned facts yet'}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                        {query
                          ? 'Try clearing the filter to view all saved memories.'
                          : 'Pin rules, preferences, or project constraints so the assistant always remembers them.'}
                      </p>
                      {!query && (
                        <button
                          type="button"
                          onClick={() => setIsAdding(true)}
                          className="mt-4 min-h-[36px] px-3.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium text-foreground inline-flex items-center gap-1.5 transition-colors"
                        >
                          <PlusIcon className="w-3.5 h-3.5" />
                          Pin First Fact
                        </button>
                      )}
                    </div>
                  )
                )}
              </div>
            </section>

            {/* Long-Term Memory Summary */}
            <section className="rounded-2xl border border-border bg-card/40 overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-border flex items-center justify-between gap-3 bg-card">
                <div className="flex items-center gap-2.5">
                  <ArchiveIcon className="w-4 h-4 text-foreground" />
                  <h2 className="text-sm font-semibold text-foreground">Long-Term Summary</h2>
                </div>
                <button
                  type="button"
                  onClick={onGenerate}
                  disabled={isGenerating}
                  className="min-h-[34px] px-3 rounded-lg border border-border bg-background hover:bg-muted text-foreground text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                >
                  {isGenerating ? (
                    <SpinnerIcon className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCwIcon className="w-3.5 h-3.5" />
                  )}
                  <span>{isGenerating ? 'Synthesizing...' : longTermSummary ? 'Refresh' : 'Generate Summary'}</span>
                </button>
              </div>

              <div className="p-4 sm:p-5">
                {isGenerating ? (
                  <SummarySkeleton />
                ) : longTermSummary ? (
                  <div className="space-y-4">
                    <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap">
                      {longTermSummary}
                    </p>
                    {filteredEntities.length > 0 && (
                      <div className="pt-3 border-t border-border/70">
                        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                          Key Entities
                        </h3>
                        <div className="flex flex-wrap gap-1.5">
                          {filteredEntities.map((entity, idx) => (
                            <span
                              key={`${entity}-${idx}`}
                              className="px-2 py-1 rounded-md border border-border bg-background font-mono text-xs text-foreground"
                            >
                              {entity}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-8 px-4 border border-dashed border-border rounded-xl bg-background/60">
                    <p className="text-sm font-medium text-foreground">No long-term summary yet</p>
                    <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                      Distill this conversation into a concise summary and extract key entities for recall.
                    </p>
                    <button
                      type="button"
                      onClick={onGenerate}
                      disabled={isGenerating || messages.length === 0}
                      className="mt-4 min-h-[36px] px-3.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                    >
                      <RefreshCwIcon className="w-3.5 h-3.5" />
                      Generate Summary
                    </button>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right 5 cols: Short-Term Context Window */}
          <section className="lg:col-span-5 rounded-2xl border border-border bg-card/40 overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-border flex items-center justify-between gap-2 bg-card">
              <div className="flex items-center gap-2.5">
                <MessageSquareIcon className="w-4 h-4 text-foreground" />
                <h2 className="text-sm font-semibold text-foreground">Short-Term Context</h2>
              </div>
              <span className="text-[11px] font-mono text-muted-foreground">Last 8 turns</span>
            </div>

            <div className="divide-y divide-border/70">
              {shortTermMemories.length > 0 ? (
                shortTermMemories.map((item) => (
                  <div key={item.id} className="p-4 flex items-start gap-3">
                    <div
                      className={`flex-shrink-0 w-7 h-7 rounded-lg border flex items-center justify-center ${
                        item.role === Role.Model
                          ? 'bg-muted border-border text-foreground'
                          : 'bg-primary text-primary-foreground border-primary'
                      }`}
                    >
                      {item.role === Role.Model ? (
                        <BotIcon className="w-3.5 h-3.5" />
                      ) : (
                        <UserIcon className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                        {item.role === Role.Model ? 'Assistant' : 'User'}
                      </span>
                      <p className="mt-0.5 text-xs sm:text-sm text-foreground/85 leading-relaxed line-clamp-3 break-words">
                        {item.excerpt || '(empty turn)'}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center">
                  <p className="text-sm font-medium text-foreground">
                    {query ? 'No matching turns' : 'No recent turns yet'}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {query
                      ? 'Try another search term.'
                      : 'Recent messages in this conversation appear here as immediate context.'}
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};