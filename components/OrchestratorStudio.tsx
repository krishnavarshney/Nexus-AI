import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  type AgentSkill,
  type ModelDefinition,
  type OrchestrationHarness,
  type OrchestratorWorker,
  type PlannerEffort,
} from '../types';
import {
  PLANNER_EFFORT_OPTIONS,
  DEFAULT_ORCHESTRATOR_WORKERS,
} from '../data/agentFramework';
import { DeleteButton, AnimatedCounter } from './ui/rare';
import {
  Layers,
  Users,
  Code2,
  Database,
  CheckCircle2,
  ArrowRight,
  ArrowDown,
  Sparkles,
  ShieldCheck,
  SlidersHorizontal,
  Play,
  Plus,
  Copy,
  Check,
  Zap,
  Cpu,
} from 'lucide-react';

interface OrchestratorStudioProps {
  harnesses: OrchestrationHarness[];
  activeOrchestratorId: string | null;
  allModels: ModelDefinition[];
  skills: AgentSkill[];
  onCreateHarness: (
    draft: Omit<OrchestrationHarness, 'id' | 'createdAt' | 'updatedAt'>
  ) => OrchestrationHarness;
  onUpdateHarness: (id: string, updates: Partial<OrchestrationHarness>) => void;
  onDuplicateHarness: (id: string) => OrchestrationHarness | null;
  onDeleteHarness: (id: string) => void;
  onActivateInChat: (harnessId: string | null, launchToChat?: boolean) => void;
  onNavigateToSkills: () => void;
}

const WORKER_ACCENTS: Record<
  OrchestratorWorker['accent'],
  { badge: string; ring: string; dot: string }
> = {
  blue: {
    badge: 'bg-blue-500 text-white shadow-blue-500/25',
    ring: 'hover:border-blue-500/40',
    dot: 'bg-blue-500',
  },
  emerald: {
    badge: 'bg-emerald-500 text-white shadow-emerald-500/25',
    ring: 'hover:border-emerald-500/40',
    dot: 'bg-emerald-500',
  },
  amber: {
    badge: 'bg-amber-500 text-white shadow-amber-500/25',
    ring: 'hover:border-amber-500/40',
    dot: 'bg-amber-500',
  },
  rose: {
    badge: 'bg-rose-500 text-white shadow-rose-500/25',
    ring: 'hover:border-rose-500/40',
    dot: 'bg-rose-500',
  },
};

const renderWorkerIcon = (role: OrchestratorWorker['role'], className = 'w-4 h-4') => {
  switch (role) {
    case 'coordinator':
      return <Users className={className} />;
    case 'interface':
      return <Code2 className={className} />;
    case 'logic':
      return <Database className={className} />;
    case 'verifier':
      return <CheckCircle2 className={className} />;
  }
};

export const OrchestratorStudio: React.FC<OrchestratorStudioProps> = ({
  harnesses,
  activeOrchestratorId,
  allModels,
  skills,
  onCreateHarness,
  onUpdateHarness,
  onDuplicateHarness,
  onDeleteHarness,
  onActivateInChat,
  onNavigateToSkills,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    activeOrchestratorId || harnesses[0]?.id || ''
  );
  const [editingWorkerId, setEditingWorkerId] = useState<string | null>(null);

  const selectedHarness = useMemo(
    () => harnesses.find((h) => h.id === selectedId) || harnesses[0] || null,
    [harnesses, selectedId]
  );

  // Group all available models by provider for crisp dropdown navigation
  const modelsByProvider = useMemo(() => {
    const map = new Map<string, ModelDefinition[]>();
    for (const m of allModels) {
      const list = map.get(m.provider) || [];
      list.push(m);
      map.set(m.provider, list);
    }
    return Array.from(map.entries());
  }, [allModels]);

  const getModelById = (id: string) =>
    allModels.find((m) => m.id === id) || allModels[0] || null;

  const handleCreateNew = () => {
    const planner = allModels[0]?.id || 'gemini-4-hydrogen';
    const executor = allModels[1]?.id || allModels[0]?.id || 'gemini-3.1-flash-lite';
    const created = onCreateHarness({
      name: `Custom Orchestrator ${harnesses.length + 1}`,
      description: 'Custom multi-model routing pipeline for planning, execution, and verification.',
      plannerModelId: planner,
      executorModelId: executor,
      reviewerModelId: planner,
      plannerEffort: 'high',
      enableReviewPhase: true,
      workers: DEFAULT_ORCHESTRATOR_WORKERS.map((w) => ({ ...w })),
      attachedSkillIds: [],
      systemDirective: '',
    });
    setSelectedId(created.id);
    setEditingWorkerId(null);
  };

  const handleUpdateWorker = (
    workerId: string,
    updates: Partial<OrchestratorWorker>
  ) => {
    if (!selectedHarness) return;
    const nextWorkers = selectedHarness.workers.map((w) =>
      w.id === workerId ? { ...w, ...updates } : w
    );
    onUpdateHarness(selectedHarness.id, { workers: nextWorkers });
  };

  const toggleSkillOnHarness = (skillId: string) => {
    if (!selectedHarness) return;
    const exists = selectedHarness.attachedSkillIds.includes(skillId);
    const next = exists
      ? selectedHarness.attachedSkillIds.filter((id) => id !== skillId)
      : [...selectedHarness.attachedSkillIds, skillId];
    onUpdateHarness(selectedHarness.id, { attachedSkillIds: next });
  };

  if (!selectedHarness) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center">
        <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center mb-3">
          <Layers className="w-6 h-6 text-muted-foreground" />
        </div>
        <h2 className="text-base font-semibold">No orchestration harnesses</h2>
        <p className="text-xs text-muted-foreground mt-1 max-w-sm">
          Create an orchestration harness to route planning, execution, and review across different models.
        </p>
        <button
          type="button"
          onClick={handleCreateNew}
          className="mt-4 min-h-[44px] px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          New Orchestrator
        </button>
      </div>
    );
  }

  const plannerModel = getModelById(selectedHarness.plannerModelId);
  const executorModel = getModelById(selectedHarness.executorModelId);
  const reviewerModel = getModelById(selectedHarness.reviewerModelId);
  const isLiveInChat = activeOrchestratorId === selectedHarness.id;
  const activeWorkerCount = selectedHarness.workers.filter((w) => w.enabled).length;
  const activeStageCount = selectedHarness.enableReviewPhase ? 3 : 2;
  const editingWorker = selectedHarness.workers.find((w) => w.id === editingWorkerId) || null;
  const attachedSkillCount = selectedHarness.attachedSkillIds.filter((id) =>
    skills.some((s) => s.id === id)
  ).length;

  return (
    <div className="h-full max-w-7xl mx-auto flex flex-col lg:flex-row min-h-0">
      {/* DESKTOP Left Harness Directory Rail (hidden on mobile/tablet to avoid dual-scroll traps) */}
      <aside className="hidden lg:flex lg:w-72 shrink-0 border-r border-border bg-card/20 flex-col min-h-0">
        <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1.5">
            <span>Harnesses</span>
            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-muted text-foreground">
              <AnimatedCounter value={harnesses.length} />
            </span>
          </span>
          <button
            type="button"
            onClick={handleCreateNew}
            className="min-h-[32px] px-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium inline-flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto scroll-pane p-2.5 space-y-1.5">
          {harnesses.map((h) => {
            const isSelected = h.id === selectedHarness.id;
            const isActiveChat = activeOrchestratorId === h.id;
            const pMod = getModelById(h.plannerModelId);
            const eMod = getModelById(h.executorModelId);
            return (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  setSelectedId(h.id);
                  setEditingWorkerId(null);
                }}
                className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 min-h-[56px] ${
                  isSelected
                    ? 'bg-card border-foreground/25 shadow-sm'
                    : 'bg-transparent border-transparent hover:bg-muted/50'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                    isSelected
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-muted text-foreground border-border'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-sm font-semibold truncate">{h.name}</span>
                    {isActiveChat && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                        In Chat
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                    {pMod?.name || h.plannerModelId} → {eMod?.name || h.executorModelId}
                  </p>
                  <div className="flex items-center gap-1.5 mt-1 text-[10px] text-muted-foreground">
                    <span className="uppercase font-medium">{h.plannerEffort}</span>
                    <span>·</span>
                    <span>{h.enableReviewPhase ? '3 stages' : '2 stages'}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {activeOrchestratorId && (
          <div className="p-2.5 border-t border-border/60 bg-muted/20">
            <button
              type="button"
              onClick={() => onActivateInChat(null, false)}
              className="w-full min-h-[36px] px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Disable Orchestrator in Chat
            </button>
          </div>
        )}
      </aside>

      {/* Main Single-Scroll Workspace (Adaptive Mobile Horizontal Switcher + Full Topology Canvas) */}
      <main className="flex-1 min-h-0 overflow-y-auto scroll-pane px-3.5 py-4 sm:p-6">
        <div className="max-w-5xl mx-auto space-y-4 sm:space-y-5 pb-10">
          {/* MOBILE / TABLET Horizontal Snap Harness Switcher (replaces stacked scroll aside) */}
          <div className="lg:hidden space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Harnesses
                </span>
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-muted text-foreground">
                  {harnesses.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {activeOrchestratorId && (
                  <button
                    type="button"
                    onClick={() => onActivateInChat(null, false)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-border bg-background text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    Turn Off
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCreateNew}
                  className="min-h-[34px] px-2.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>
            </div>

            <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5 -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
              {harnesses.map((h) => {
                const isSelected = h.id === selectedHarness.id;
                const isActiveChat = activeOrchestratorId === h.id;
                const pMod = getModelById(h.plannerModelId);
                const eMod = getModelById(h.executorModelId);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(h.id);
                      setEditingWorkerId(null);
                    }}
                    className={`snap-start shrink-0 w-[220px] sm:w-[240px] text-left p-3 rounded-2xl border transition-all flex items-start gap-2.5 ${
                      isSelected
                        ? 'bg-card border-foreground/30 shadow-sm ring-1 ring-foreground/10'
                        : 'bg-card/50 border-border/70 hover:bg-card'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-muted text-foreground'
                      }`}
                    >
                      <Layers className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold truncate">{h.name}</span>
                        {isActiveChat && (
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Active in Chat" />
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {pMod?.name || h.plannerModelId} → {eMod?.name || h.executorModelId}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1 text-[10px] text-muted-foreground">
                        <span className="uppercase font-medium">{h.plannerEffort}</span>
                        <span>·</span>
                        <span>{h.enableReviewPhase ? '3 stages' : '2 stages'}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Header Identity + Adaptive Mobile Action Bar */}
          <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3.5">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Layers className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <input
                    type="text"
                    value={selectedHarness.name}
                    onChange={(e) =>
                      onUpdateHarness(selectedHarness.id, { name: e.target.value })
                    }
                    placeholder="Orchestration harness name"
                    className="w-full bg-transparent text-base sm:text-lg font-semibold tracking-tight focus:outline-none border-b border-transparent focus:border-border pb-0.5"
                  />
                  <textarea
                    rows={2}
                    value={selectedHarness.description}
                    onChange={(e) =>
                      onUpdateHarness(selectedHarness.id, { description: e.target.value })
                    }
                    placeholder="Describe when to use this multi-model routing harness..."
                    className="w-full bg-transparent text-xs sm:text-sm text-muted-foreground leading-snug focus:outline-none focus:text-foreground border-b border-transparent focus:border-border resize-none"
                  />
                </div>
              </div>

              {/* Action Controls — full-width primary CTA on mobile, crisp cluster on desktop */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onActivateInChat(selectedHarness.id, true)}
                  className={`flex-1 md:flex-none min-h-[44px] sm:min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-sm active:scale-[0.98] ${
                    isLiveInChat
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : 'bg-foreground text-background hover:opacity-90'
                  }`}
                >
                  {isLiveInChat ? <Check className="w-4 h-4" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isLiveInChat ? 'Active — Open Chat' : 'Use in Chat'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const copy = onDuplicateHarness(selectedHarness.id);
                    if (copy) setSelectedId(copy.id);
                  }}
                  className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 sm:px-3 rounded-xl border border-border bg-background hover:bg-muted text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                  title="Duplicate harness"
                  aria-label="Duplicate harness"
                >
                  <Copy className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">Duplicate</span>
                </button>

                {harnesses.length > 1 && (
                  <DeleteButton
                    variant="icon"
                    size="md"
                    ariaLabel="Delete harness"
                    onConfirm={() => onDeleteHarness(selectedHarness.id)}
                    className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] border border-border bg-background rounded-xl"
                  />
                )}
              </div>
            </div>
          </section>

          {/* VISUAL ORCHESTRATION ROUTING TOPOLOGY */}
          <section className="relative rounded-2xl sm:rounded-3xl border border-border bg-gradient-to-b from-card via-card to-muted/25 p-4 sm:p-6 overflow-hidden">
            {/* Subtle Architectural Dot Backdrop */}
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.3] dark:opacity-[0.16]"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
                backgroundSize: '20px 20px',
                color: 'var(--border)',
              }}
            />

            <div className="relative z-10 space-y-4 sm:space-y-5">
              {/* Header row inside topology */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Model Routing Pipeline
                  </span>
                  <h2 className="text-sm sm:text-lg font-semibold tracking-tight leading-snug">
                    Set {plannerModel?.name || 'Planner'} to plan and {executorModel?.name || 'Executor'} to execute
                  </h2>
                </div>
                <span className="self-start sm:self-auto text-[11px] font-medium px-2.5 py-1 rounded-full border border-border bg-background/90 backdrop-blur-sm text-muted-foreground shrink-0">
                  {activeStageCount} stages · {activeWorkerCount} worker{activeWorkerCount === 1 ? '' : 's'}
                </span>
              </div>

              {/* STAGE 1 -> STAGE 2 -> STAGE 3 ROUTING CARDS */}
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch gap-2.5 lg:gap-3">
                {/* PLANNER CARD */}
                <div className="rounded-2xl border border-blue-500/30 bg-background/95 backdrop-blur-sm p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center shrink-0">
                        {plannerModel?.icon || <Cpu className="w-4 h-4 text-blue-600" />}
                      </span>
                      <span className="text-xs font-semibold text-foreground truncate">
                        Planner Model
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-500/12 text-blue-600 dark:text-blue-400 shrink-0">
                      Planner
                    </span>
                  </div>

                  <select
                    aria-label="Planner Model"
                    value={selectedHarness.plannerModelId}
                    onChange={(e) =>
                      onUpdateHarness(selectedHarness.id, { plannerModelId: e.target.value })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-border bg-card text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  >
                    {modelsByProvider.map(([provider, list]) => (
                      <optgroup key={provider} label={provider}>
                        {list.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Architecture, task decomposition, and planning ({selectedHarness.plannerEffort} effort)
                  </p>
                </div>

                {/* Flow Connector 1: Vertical on Mobile, Horizontal on Desktop */}
                <div className="flex lg:hidden items-center justify-center py-0.5 text-muted-foreground/60">
                  <ArrowDown className="w-4 h-4" />
                </div>
                <div className="hidden lg:flex items-center justify-center text-muted-foreground/60">
                  <ArrowRight className="w-5 h-5" />
                </div>

                {/* EXECUTOR CARD */}
                <div className="rounded-2xl border border-emerald-500/30 bg-background/95 backdrop-blur-sm p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                        {executorModel?.icon || <Zap className="w-4 h-4 text-emerald-600" />}
                      </span>
                      <span className="text-xs font-semibold text-foreground truncate">
                        Executor Model
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 shrink-0">
                      Executor
                    </span>
                  </div>

                  <select
                    aria-label="Executor Model"
                    value={selectedHarness.executorModelId}
                    onChange={(e) =>
                      onUpdateHarness(selectedHarness.id, { executorModelId: e.target.value })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-border bg-card text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  >
                    {modelsByProvider.map(([provider, list]) => (
                      <optgroup key={provider} label={provider}>
                        {list.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Searches, edits, builds, MCP tool calls, and implementation
                  </p>
                </div>

                {/* Flow Connector 2: Vertical on Mobile, Horizontal on Desktop */}
                <div className="flex lg:hidden items-center justify-center py-0.5 text-muted-foreground/60">
                  <ArrowDown className="w-4 h-4" />
                </div>
                <div className="hidden lg:flex items-center justify-center text-muted-foreground/60">
                  <ArrowRight className="w-5 h-5" />
                </div>

                {/* REVIEWER / VERIFIER CARD */}
                <div
                  className={`rounded-2xl border bg-background/95 backdrop-blur-sm p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-2.5 transition-opacity ${
                    selectedHarness.enableReviewPhase
                      ? 'border-rose-500/30 opacity-100'
                      : 'border-border opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center shrink-0">
                        {reviewerModel?.icon || <ShieldCheck className="w-4 h-4 text-rose-600" />}
                      </span>
                      <span className="text-xs font-semibold text-foreground truncate">
                        Reviewer Model
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateHarness(selectedHarness.id, {
                          enableReviewPhase: !selectedHarness.enableReviewPhase,
                        })
                      }
                      className={`min-h-[28px] text-[11px] font-semibold px-2.5 py-0.5 rounded-full transition-colors shrink-0 ${
                        selectedHarness.enableReviewPhase
                          ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {selectedHarness.enableReviewPhase ? 'Review On' : 'Skipped'}
                    </button>
                  </div>

                  <select
                    aria-label="Reviewer Model"
                    disabled={!selectedHarness.enableReviewPhase}
                    value={selectedHarness.reviewerModelId}
                    onChange={(e) =>
                      onUpdateHarness(selectedHarness.id, { reviewerModelId: e.target.value })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-border bg-card text-sm font-medium disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                  >
                    {modelsByProvider.map(([provider, list]) => (
                      <optgroup key={provider} label={provider}>
                        {list.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Audits output against plan, catches edge cases, verifies quality
                  </p>
                </div>
              </div>

              {/* CONNECTING LINES -> CENTRAL ORCHESTRATOR HUB */}
              <div className="flex flex-col items-center py-1 sm:py-0">
                <svg
                  viewBox="0 0 600 42"
                  className="w-full max-w-2xl h-8 text-border hidden sm:block"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M 100 0 C 100 22, 300 18, 300 42"
                    stroke="currentColor"
                    strokeWidth="1.75"
                  />
                  <path d="M 300 0 L 300 42" stroke="currentColor" strokeWidth="1.75" />
                  <path
                    d="M 500 0 C 500 22, 300 18, 300 42"
                    stroke="currentColor"
                    strokeWidth="1.75"
                  />
                </svg>

                <div className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-4 sm:px-5 py-2.5 rounded-2xl border border-border bg-background shadow-sm">
                  <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-sm shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div className="text-left">
                    <span className="text-sm font-semibold tracking-tight block leading-none">
                      Orchestrator Hub
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Dispatches {activeWorkerCount} active worker role{activeWorkerCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>

                <svg
                  viewBox="0 0 800 42"
                  className="w-full max-w-4xl h-8 text-border hidden sm:block"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M 400 0 C 400 20, 100 16, 100 42"
                    stroke="currentColor"
                    strokeWidth="1.75"
                  />
                  <path
                    d="M 400 0 C 400 20, 300 18, 300 42"
                    stroke="currentColor"
                    strokeWidth="1.75"
                  />
                  <path
                    d="M 400 0 C 400 20, 500 18, 500 42"
                    stroke="currentColor"
                    strokeWidth="1.75"
                  />
                  <path
                    d="M 400 0 C 400 20, 700 16, 700 42"
                    stroke="currentColor"
                    strokeWidth="1.75"
                  />
                </svg>
              </div>

              {/* 4 SPECIALIZED WORKER CARDS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                {selectedHarness.workers.map((worker) => {
                  const accent = WORKER_ACCENTS[worker.accent] || WORKER_ACCENTS.blue;
                  const isEditing = editingWorkerId === worker.id;
                  return (
                    <div
                      key={worker.id}
                      className={`rounded-2xl border bg-background/95 backdrop-blur-sm p-3.5 sm:p-4 transition-all flex flex-col justify-between gap-3 ${
                        worker.enabled
                          ? `border-border ${accent.ring} shadow-sm`
                          : 'border-border/60 opacity-55'
                      } ${isEditing ? 'ring-2 ring-foreground/20' : ''}`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-sm ${accent.badge}`}
                            >
                              {renderWorkerIcon(worker.role, 'w-4 h-4')}
                            </span>
                            <h3 className="text-sm font-semibold truncate">{worker.name}</h3>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateWorker(worker.id, { enabled: !worker.enabled })
                            }
                            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors shrink-0 ${
                              worker.enabled
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : 'border-border bg-muted text-muted-foreground'
                            }`}
                          >
                            {worker.enabled ? 'On' : 'Off'}
                          </button>
                        </div>

                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {worker.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setEditingWorkerId(isEditing ? null : worker.id)
                        }
                        className="min-h-[30px] text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 self-start"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>{isEditing ? 'Done editing' : 'Customize role'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Animated Inline Worker Editor Drawer */}
              <AnimatePresence initial={false}>
                {editingWorker && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="rounded-2xl border border-border bg-background p-4 space-y-3 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">
                        Customize Worker: {editingWorker.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingWorkerId(null)}
                        className="min-h-[30px] px-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        Close
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                          Worker Label
                        </label>
                        <input
                          type="text"
                          value={editingWorker.name}
                          onChange={(e) =>
                            handleUpdateWorker(editingWorker.id, { name: e.target.value })
                          }
                          className="w-full min-h-[42px] px-3 rounded-xl border border-border bg-card text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                          Responsibility & Focus
                        </label>
                        <input
                          type="text"
                          value={editingWorker.description}
                          onChange={(e) =>
                            handleUpdateWorker(editingWorker.id, { description: e.target.value })
                          }
                          className="w-full min-h-[42px] px-3 rounded-xl border border-border bg-card text-sm"
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>

          {/* BOTTOM 3-CARD CONFIGURATION ROW */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 sm:gap-4">
            {/* 1. Thinking Effort (Planner) */}
            <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold">
                  Thinking effort <span className="font-normal text-muted-foreground">(planner)</span>
                </h3>
              </div>

              <div className="space-y-1.5">
                {PLANNER_EFFORT_OPTIONS.map((opt) => {
                  const active = selectedHarness.plannerEffort === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdateHarness(selectedHarness.id, {
                          plannerEffort: opt.id as PlannerEffort,
                        })
                      }
                      className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs transition-all flex items-center gap-2.5 min-h-[44px] ${
                        active
                          ? 'border-blue-500/40 bg-blue-500/10 text-foreground font-medium'
                          : 'border-transparent hover:bg-muted/60 text-muted-foreground'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          active ? 'bg-blue-600 dark:bg-blue-400' : 'bg-muted-foreground/40'
                        }`}
                      />
                      <span>
                        <strong className="text-foreground">{opt.label}</strong> — {opt.summary}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 2. Chat Harness & Directive */}
            <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Chat Harness Routing</h3>
                  <button
                    type="button"
                    onClick={() =>
                      onActivateInChat(isLiveInChat ? null : selectedHarness.id, false)
                    }
                    className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-semibold border transition-colors ${
                      isLiveInChat
                        ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                        : 'border-border bg-muted text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {isLiveInChat ? 'Active in Chat' : 'Inactive'}
                  </button>
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed">
                  When active, every chat message runs{' '}
                  <strong className="text-foreground">Planner → Executor</strong>
                  {selectedHarness.enableReviewPhase ? (
                    <>
                      {' '}
                      → <strong className="text-foreground">Reviewer</strong>
                    </>
                  ) : null}{' '}
                  with live trace steps and MCP / RAG grounding.
                </p>

                <div>
                  <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                    Orchestration Directive (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={selectedHarness.systemDirective || ''}
                    onChange={(e) =>
                      onUpdateHarness(selectedHarness.id, { systemDirective: e.target.value })
                    }
                    placeholder="e.g., Always include verification checklists and prioritize minimal diffs..."
                    className="w-full rounded-xl border border-border bg-background p-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-foreground/30 resize-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => onActivateInChat(selectedHarness.id, true)}
                className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl bg-foreground text-background hover:opacity-90 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-opacity"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Run This Harness in Chat</span>
              </button>
            </section>

            {/* 3. Attached Skills */}
            <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    Harness Skills ({attachedSkillCount})
                  </h3>
                  <button
                    type="button"
                    onClick={onNavigateToSkills}
                    className="min-h-[30px] px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    + Install
                  </button>
                </div>

                {skills.length === 0 ? (
                  <p className="text-xs text-muted-foreground leading-relaxed py-2">
                    No skills installed yet. Install skills from <strong>skills.sh</strong>, GitHub, or ZIP uploads to inject them into this orchestration harness.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto scroll-pane pr-0.5">
                    {skills.map((skill) => {
                      const attached = selectedHarness.attachedSkillIds.includes(skill.id);
                      return (
                        <button
                          key={skill.id}
                          type="button"
                          onClick={() => toggleSkillOnHarness(skill.id)}
                          className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition-colors min-h-[40px] ${
                            attached
                              ? 'border-foreground bg-foreground/[0.04] font-medium'
                              : 'border-border bg-background hover:bg-muted/50 text-muted-foreground'
                          }`}
                        >
                          <span className="truncate">{skill.name}</span>
                          {attached && <Check className="w-3.5 h-3.5 shrink-0 text-foreground" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="text-[11px] text-muted-foreground pt-2 border-t border-border/60">
                Toggle harnesses directly inside Chat via the <strong>Orchestrator</strong> mode control.
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
};
