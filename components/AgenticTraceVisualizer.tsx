import React, { useMemo, useState, useEffect } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Check,
  Eye,
  GitBranch,
  Layers,
  ListTree,
  Sparkles,
  Terminal,
  Wrench,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { type AgentStep, type AgenticTrace, type Conversation, type MCPTool, Role } from '../types';
import { StepPlayer } from './ui/rare';

export interface RecordedTraceEntry {
  id: string;
  conversationId: string;
  conversationTitle: string;
  promptPreview: string;
  modelId: string;
  timestamp: number;
  timeTakenMs?: number;
  trace: AgenticTrace;
  isSample?: boolean;
}

interface NormalizedTraceNode {
  id: string;
  index: number;
  step: AgentStep;
  normalizedType: 'plan' | 'tool' | 'observation' | 'synthesis' | 'final' | 'other';
  label: string;
  dependsOn: string[];
  dependents: string[];
  depth: number;
  row: number;
  status: 'running' | 'completed' | 'error';
  finalOutput: string;
  x: number;
  y: number;
}

interface TraceEdge {
  id: string;
  from: string;
  to: string;
}

const SAMPLE_TRACE_ENTRY: RecordedTraceEntry = {
  id: 'sample-multi-step-trace',
  conversationId: 'sample',
  conversationTitle: 'Sample Multi-Step Reasoning Path',
  promptPreview: 'Compare Q3 solar output (485 kWh) vs Q2 (412 kWh), convert the gain to MJ, and summarize key metrics.',
  modelId: 'gemini-4-hydrogen',
  timestamp: Date.now(),
  timeTakenMs: 2480,
  isSample: true,
  trace: {
    steps: [
      {
        id: 'sample-plan',
        type: 'plan',
        dependsOn: [],
        status: 'completed',
        durationMs: 120,
        thought:
          'Decompose the request into two parallel computations: calculate exact Q3 vs Q2 kWh delta and percentage growth, and fetch current benchmark reference date before converting kWh to megajoules.',
        output: 'Scheduled parallel tools: Built-in Utilities / calculate_expression, Built-in Utilities / get_current_time',
      },
      {
        id: 'sample-tool-1',
        type: 'tool',
        dependsOn: ['sample-plan'],
        status: 'completed',
        durationMs: 18,
        thought: 'Compute absolute kWh difference and percentage growth between Q2 and Q3.',
        toolName: 'Built-in Utilities / calculate_expression',
        toolInput: JSON.stringify({ expression: '(485 - 412) / 412 * 100' }, null, 2),
        output: 'Dispatched calculate_expression with 1 argument.',
      },
      {
        id: 'sample-tool-2',
        type: 'tool',
        dependsOn: ['sample-plan'],
        status: 'completed',
        durationMs: 14,
        thought: 'Capture authoritative UTC timestamp for the report header.',
        toolName: 'Built-in Utilities / get_current_time',
        toolInput: JSON.stringify({ timezone: 'UTC' }, null, 2),
        output: 'Dispatched get_current_time with 1 argument.',
      },
      {
        id: 'sample-obs-1',
        type: 'observation',
        dependsOn: ['sample-tool-1'],
        status: 'completed',
        durationMs: 42,
        thought: 'Received exact calculation result from calculate_expression.',
        toolName: 'Built-in Utilities / calculate_expression',
        observation: 'Result: +73 kWh (+17.7184% increase from Q2 to Q3)',
        output: 'Result: +73 kWh (+17.7184% increase from Q2 to Q3)',
      },
      {
        id: 'sample-obs-2',
        type: 'observation',
        dependsOn: ['sample-tool-2'],
        status: 'completed',
        durationMs: 28,
        thought: 'Received verified UTC timestamp.',
        toolName: 'Built-in Utilities / get_current_time',
        observation: '2026-11-27T12:30:00Z (UTC)',
        output: '2026-11-27T12:30:00Z (UTC)',
      },
      {
        id: 'sample-tool-3',
        type: 'tool',
        dependsOn: ['sample-obs-1'],
        status: 'completed',
        durationMs: 19,
        thought: 'Convert the +73 kWh gain obtained from step 04 into megajoules (MJ).',
        toolName: 'Built-in Utilities / convert_units',
        toolInput: JSON.stringify({ value: 73, from: 'kWh', to: 'MJ' }, null, 2),
        output: 'Dispatched convert_units with 3 arguments.',
      },
      {
        id: 'sample-obs-3',
        type: 'observation',
        dependsOn: ['sample-tool-3'],
        status: 'completed',
        durationMs: 36,
        thought: 'Received converted energy value in megajoules.',
        toolName: 'Built-in Utilities / convert_units',
        observation: '73 kWh = 262.8 MJ (conversion factor: 3.6 MJ/kWh)',
        output: '73 kWh = 262.8 MJ (conversion factor: 3.6 MJ/kWh)',
      },
      {
        id: 'sample-final',
        type: 'final',
        dependsOn: ['sample-obs-2', 'sample-obs-3'],
        status: 'completed',
        durationMs: 310,
        thought: 'Synthesized all verified tool observations into a concise summary.',
        finalAnswer:
          'Q3 solar output rose by +73 kWh (+17.72%) over Q2 (485 kWh vs. 412 kWh), equivalent to +262.8 MJ of additional energy generated. Report timestamp: 2026-11-27T12:30:00Z.',
        output:
          'Q3 solar output rose by +73 kWh (+17.72%) over Q2 (485 kWh vs. 412 kWh), equivalent to +262.8 MJ of additional energy generated. Report timestamp: 2026-11-27T12:30:00Z.',
      },
    ],
  },
};

const NODE_WIDTH = 244;
const NODE_HEIGHT = 128;
const COL_GAP = 64;
const ROW_GAP = 22;
const PAD_X = 24;
const PAD_Y = 24;

function normalizeStepType(rawType: string): NormalizedTraceNode['normalizedType'] {
  const t = (rawType || '').toLowerCase();
  if (t === 'plan' || t === 'goal_formulation' || t === 'brainstorming') return 'plan';
  if (t === 'tool' || t === 'knowledge_retrieval') return 'tool';
  if (t === 'observation') return 'observation';
  if (t === 'synthesis' || t === 'selection_review') return 'synthesis';
  if (t === 'final') return 'final';
  return 'other';
}

function getStepTypeLabel(type: NormalizedTraceNode['normalizedType'], rawType: string): string {
  switch (type) {
    case 'plan':
      return 'Plan';
    case 'tool':
      return 'Tool Call';
    case 'observation':
      return 'Observation';
    case 'synthesis':
      return 'Synthesis';
    case 'final':
      return 'Final Output';
    default:
      return rawType
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Step';
  }
}

function resolveStepOutput(step: AgentStep): string {
  if (step.output && step.output.trim()) return step.output.trim();
  if (step.finalAnswer && step.finalAnswer.trim()) return step.finalAnswer.trim();
  if (step.observation && step.observation.trim()) return step.observation.trim();
  if (step.toolInput && step.toolInput.trim()) return step.toolInput.trim();
  return step.thought?.trim() || 'No output recorded for this step.';
}

function formatDuration(ms?: number): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function buildTraceGraph(steps: AgentStep[]): {
  nodes: NormalizedTraceNode[];
  edges: TraceEdge[];
  canvasWidth: number;
  canvasHeight: number;
} {
  if (!steps.length) {
    return { nodes: [], edges: [], canvasWidth: 640, canvasHeight: 240 };
  }

  // Pass 1: assign stable unique IDs
  const ids = steps.map((step, idx) => step.id?.trim() || `step-${idx + 1}`);
  const idSet = new Set(ids);

  // Pass 2: resolve explicit or inferred dependencies
  const resolvedDeps: string[][] = [];
  let lastPlanId: string | null = null;
  let lastObservationIds: string[] = [];
  const pendingToolIds: string[] = [];

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const id = ids[i];
    const normType = normalizeStepType(step.type);

    let deps: string[] = [];
    if (Array.isArray(step.dependsOn)) {
      deps = step.dependsOn.filter((depId) => depId !== id && idSet.has(depId));
    } else {
      // Infer clean dependencies for legacy sequential traces
      if (i === 0) {
        deps = [];
      } else if (normType === 'tool') {
        if (lastObservationIds.length > 0) {
          deps = [...lastObservationIds];
        } else if (lastPlanId) {
          deps = [lastPlanId];
        } else {
          deps = [ids[i - 1]];
        }
      } else if (normType === 'observation') {
        const matchingTool = pendingToolIds.shift();
        deps = [matchingTool || ids[i - 1]];
      } else if (normType === 'final' || normType === 'synthesis') {
        if (lastObservationIds.length > 0) {
          deps = [...lastObservationIds];
        } else {
          deps = [ids[i - 1]];
        }
      } else {
        deps = [ids[i - 1]];
      }
    }

    if (normType === 'plan') {
      lastPlanId = id;
    } else if (normType === 'tool') {
      pendingToolIds.push(id);
    } else if (normType === 'observation') {
      const prevNorm = i > 0 ? normalizeStepType(steps[i - 1].type) : null;
      if (prevNorm === 'observation') {
        lastObservationIds = [...lastObservationIds, id];
      } else {
        lastObservationIds = [id];
      }
    }

    resolvedDeps.push(Array.from(new Set(deps)));
  }

  // Pass 3: compute reverse edges (dependents)
  const dependentsMap = new Map<string, string[]>();
  ids.forEach((id) => dependentsMap.set(id, []));
  const edges: TraceEdge[] = [];

  resolvedDeps.forEach((deps, idx) => {
    const targetId = ids[idx];
    deps.forEach((sourceId) => {
      edges.push({ id: `${sourceId}->${targetId}`, from: sourceId, to: targetId });
      dependentsMap.get(sourceId)?.push(targetId);
    });
  });

  // Pass 4: compute topological depth (column index) with cycle guard
  const depthMap = new Map<string, number>();
  const visiting = new Set<string>();
  const depsById = new Map<string, string[]>();
  ids.forEach((id, idx) => depsById.set(id, resolvedDeps[idx]));

  const computeDepth = (id: string): number => {
    if (depthMap.has(id)) return depthMap.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const parents = depsById.get(id) || [];
    let d = 0;
    for (const p of parents) {
      d = Math.max(d, computeDepth(p) + 1);
    }
    visiting.delete(id);
    depthMap.set(id, d);
    return d;
  };

  ids.forEach((id) => computeDepth(id));

  // Group nodes by depth column to assign vertical rows
  const columns = new Map<number, number[]>();
  ids.forEach((id, idx) => {
    const d = depthMap.get(id) || 0;
    const list = columns.get(d) || [];
    list.push(idx);
    columns.set(d, list);
  });

  const maxCol = Math.max(0, ...Array.from(columns.keys()));
  const maxRowsInAnyCol = Math.max(1, ...Array.from(columns.values()).map((col) => col.length));
  const totalGraphHeight = maxRowsInAnyCol * NODE_HEIGHT + (maxRowsInAnyCol - 1) * ROW_GAP;

  const nodes: NormalizedTraceNode[] = steps.map((step, idx) => {
    const id = ids[idx];
    const depth = depthMap.get(id) || 0;
    const colIndices = columns.get(depth) || [idx];
    const row = colIndices.indexOf(idx);
    const colHeight = colIndices.length * NODE_HEIGHT + (colIndices.length - 1) * ROW_GAP;
    const verticalOffset = (totalGraphHeight - colHeight) / 2;

    const normalizedType = normalizeStepType(step.type);
    const inferredError =
      step.status === 'error' ||
      (normalizedType === 'observation' && /\berror\b|failed|unavailable/i.test(step.thought || ''));

    return {
      id,
      index: idx + 1,
      step,
      normalizedType,
      label: getStepTypeLabel(normalizedType, step.type),
      dependsOn: resolvedDeps[idx],
      dependents: dependentsMap.get(id) || [],
      depth,
      row,
      status: step.status || (inferredError ? 'error' : 'completed'),
      finalOutput: resolveStepOutput(step),
      x: PAD_X + depth * (NODE_WIDTH + COL_GAP),
      y: PAD_Y + verticalOffset + row * (NODE_HEIGHT + ROW_GAP),
    };
  });

  const canvasWidth = PAD_X * 2 + (maxCol + 1) * NODE_WIDTH + maxCol * COL_GAP;
  const canvasHeight = PAD_Y * 2 + totalGraphHeight;

  return { nodes, edges, canvasWidth, canvasHeight };
}

function computeLineage(
  targetId: string | null,
  nodesById: Map<string, NormalizedTraceNode>
): { ancestors: Set<string>; descendants: Set<string> } {
  const ancestors = new Set<string>();
  const descendants = new Set<string>();
  if (!targetId || !nodesById.has(targetId)) return { ancestors, descendants };

  const walkUp = (id: string) => {
    const node = nodesById.get(id);
    if (!node) return;
    for (const parentId of node.dependsOn) {
      if (!ancestors.has(parentId)) {
        ancestors.add(parentId);
        walkUp(parentId);
      }
    }
  };

  const walkDown = (id: string) => {
    const node = nodesById.get(id);
    if (!node) return;
    for (const childId of node.dependents) {
      if (!descendants.has(childId)) {
        descendants.add(childId);
        walkDown(childId);
      }
    }
  };

  walkUp(targetId);
  walkDown(targetId);
  return { ancestors, descendants };
}

function extractRecordedTraces(
  conversations: Conversation[],
  activeConversationId?: string | null
): RecordedTraceEntry[] {
  const entries: RecordedTraceEntry[] = [];

  for (const convo of conversations) {
    for (let mIdx = 0; mIdx < convo.messages.length; mIdx++) {
      const msg = convo.messages[mIdx];
      if (msg.role !== Role.Model || !msg.modelOutputs) continue;

      const prevUserMsg =
        mIdx > 0 && convo.messages[mIdx - 1].role === Role.User ? convo.messages[mIdx - 1] : null;
      const promptPreview = prevUserMsg
        ? prevUserMsg.content[prevUserMsg.activeVersionIndex ?? prevUserMsg.content.length - 1] || 'User prompt'
        : convo.title;

      for (const [modelId, output] of Object.entries(msg.modelOutputs)) {
        if (!output?.responses) continue;
        output.responses.forEach((resp, rIdx) => {
          if (resp.agenticTrace?.steps && resp.agenticTrace.steps.length > 0) {
            entries.push({
              id: `${convo.id}:${msg.id}:${modelId}:${rIdx}`,
              conversationId: convo.id,
              conversationTitle: convo.title || 'Untitled Conversation',
              promptPreview,
              modelId,
              timestamp: msg.timestamp || convo.lastActivity,
              timeTakenMs: resp.metadata?.timeTakenMs,
              trace: resp.agenticTrace,
            });
          }
        });
      }
    }
  }

  return entries.sort((a, b) => {
    const aActive = a.conversationId === activeConversationId ? 1 : 0;
    const bActive = b.conversationId === activeConversationId ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;
    return b.timestamp - a.timestamp;
  });
}

const StepTypeIcon: React.FC<{ type: NormalizedTraceNode['normalizedType']; className?: string }> = ({
  type,
  className = 'w-4 h-4',
}) => {
  switch (type) {
    case 'plan':
      return <GitBranch className={className} />;
    case 'tool':
      return <Wrench className={className} />;
    case 'observation':
      return <Eye className={className} />;
    case 'synthesis':
      return <Layers className={className} />;
    case 'final':
      return <Sparkles className={className} />;
    default:
      return <Activity className={className} />;
  }
};

function getStepAccentClasses(type: NormalizedTraceNode['normalizedType']): string {
  switch (type) {
    case 'plan':
      return 'text-indigo-600 dark:text-indigo-400';
    case 'tool':
      return 'text-blue-600 dark:text-blue-400';
    case 'observation':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'synthesis':
      return 'text-amber-600 dark:text-amber-400';
    case 'final':
      return 'text-primary';
    default:
      return 'text-muted-foreground';
  }
}

interface AgenticTraceVisualizerProps {
  conversations: Conversation[];
  activeConversationId?: string | null;
  mcpTools?: MCPTool[];
  onOpenMcpSettings?: () => void;
}

export const AgenticTraceVisualizer: React.FC<AgenticTraceVisualizerProps> = ({
  conversations,
  activeConversationId,
  mcpTools = [],
  onOpenMcpSettings,
}) => {
  const recordedTraces = useMemo(
    () => extractRecordedTraces(conversations, activeConversationId),
    [conversations, activeConversationId]
  );

  const [useSample, setUseSample] = useState<boolean>(recordedTraces.length === 0);
  const [explicitSampleChoice, setExplicitSampleChoice] = useState<boolean>(false);
  const [selectedTraceId, setSelectedTraceId] = useState<string>(
    recordedTraces[0]?.id || SAMPLE_TRACE_ENTRY.id
  );
  const [layoutMode, setLayoutMode] = useState<'graph' | 'list'>('graph');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Sync active trace selection when recorded traces arrive
  useEffect(() => {
    if (recordedTraces.length > 0 && useSample && !explicitSampleChoice) {
      setUseSample(false);
      setSelectedTraceId(recordedTraces[0].id);
      return;
    }
    if (!useSample && !recordedTraces.some((t) => t.id === selectedTraceId)) {
      if (recordedTraces.length > 0) {
        setSelectedTraceId(recordedTraces[0].id);
      } else {
        setUseSample(true);
        setSelectedTraceId(SAMPLE_TRACE_ENTRY.id);
      }
    }
  }, [recordedTraces, selectedTraceId, useSample, explicitSampleChoice]);

  const activeEntry: RecordedTraceEntry = useMemo(() => {
    if (useSample || recordedTraces.length === 0) return SAMPLE_TRACE_ENTRY;
    return recordedTraces.find((t) => t.id === selectedTraceId) || recordedTraces[0];
  }, [useSample, recordedTraces, selectedTraceId]);

  const { nodes, edges, canvasWidth, canvasHeight } = useMemo(
    () => buildTraceGraph(activeEntry.trace.steps),
    [activeEntry]
  );

  const nodesById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Select the final step (or last step) whenever the active trace changes
  useEffect(() => {
    if (nodes.length === 0) {
      setSelectedNodeId(null);
      return;
    }
    if (!selectedNodeId || !nodesById.has(selectedNodeId)) {
      const finalNode = [...nodes].reverse().find((n) => n.normalizedType === 'final');
      setSelectedNodeId(finalNode?.id || nodes[nodes.length - 1].id);
    }
  }, [nodes, nodesById, selectedNodeId]);

  const focusNodeId = hoveredNodeId || selectedNodeId;
  const { ancestors, descendants } = useMemo(
    () => computeLineage(focusNodeId, nodesById),
    [focusNodeId, nodesById]
  );

  const selectedNode = selectedNodeId ? nodesById.get(selectedNodeId) || null : null;

  const summary = useMemo(() => {
    const toolsCalled = new Set<string>();
    let toolCallCount = 0;
    let errorCount = 0;
    let summedStepMs = 0;

    for (const node of nodes) {
      if (node.normalizedType === 'tool') {
        toolCallCount += 1;
        if (node.step.toolName) toolsCalled.add(node.step.toolName);
      }
      if (node.status === 'error') errorCount += 1;
      if (typeof node.step.durationMs === 'number') summedStepMs += node.step.durationMs;
    }

    const totalDurationMs = activeEntry.timeTakenMs || summedStepMs || undefined;

    return {
      stepCount: nodes.length,
      toolCallCount,
      uniqueTools: Array.from(toolsCalled),
      dependencyCount: edges.length,
      errorCount,
      totalDurationMs,
    };
  }, [nodes, edges, activeEntry.timeTakenMs]);

  const handleCopy = (fieldKey: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField((prev) => (prev === fieldKey ? null : prev)), 1600);
  };

  const enabledMcpToolsCount = mcpTools.filter((t) => t.enabled !== false).length;

  return (
    <div className="space-y-5">
      {/* Trace Session Selector & Controls */}
      <div className="bg-background border border-border rounded-lg p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold text-foreground truncate">
                {activeEntry.conversationTitle}
              </h2>
              {activeEntry.isSample && (
                <span className="text-xs font-medium text-amber-600 dark:text-amber-400 font-mono">
                  [Sample Trace]
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
              {activeEntry.promptPreview}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {recordedTraces.length > 0 && (
              <select
                aria-label="Select recorded reasoning trace"
                value={useSample ? '__sample__' : activeEntry.id}
                onChange={(e) => {
                  if (e.target.value === '__sample__') {
                    setExplicitSampleChoice(true);
                    setUseSample(true);
                    setSelectedTraceId(SAMPLE_TRACE_ENTRY.id);
                  } else {
                    setExplicitSampleChoice(false);
                    setUseSample(false);
                    setSelectedTraceId(e.target.value);
                  }
                  setSelectedNodeId(null);
                }}
                className="min-h-[40px] max-w-[240px] bg-input border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:border-primary"
              >
                {recordedTraces.map((entry, idx) => (
                  <option key={entry.id} value={entry.id}>
                    #{recordedTraces.length - idx} · {entry.conversationTitle.slice(0, 28)} ({entry.trace.steps.length} steps)
                  </option>
                ))}
                <option value="__sample__">Sample Multi-Step Trace (Demo)</option>
              </select>
            )}

            {/* Graph vs List Segmented Toggle */}
            <div
              role="group"
              aria-label="Trace view layout"
              className="inline-flex items-center rounded-md border border-border bg-muted/60 p-0.5"
            >
              <button
                type="button"
                onClick={() => setLayoutMode('graph')}
                className={`min-h-[36px] px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  layoutMode === 'graph'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                Flow Graph
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('list')}
                className={`min-h-[36px] px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  layoutMode === 'list'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <ListTree className="w-3.5 h-3.5" />
                Step List
              </button>
            </div>
          </div>
        </div>

        {/* Empty-state helper banner when viewing Sample Trace */}
        {recordedTraces.length === 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-border text-xs text-muted-foreground">
            <div className="flex items-start sm:items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                Showing an interactive sample trace. Run a chat with MCP tools ({enabledMcpToolsCount} active) or Reasoning mode to record live multi-step traces here.
              </span>
            </div>
            {onOpenMcpSettings && (
              <button
                type="button"
                onClick={onOpenMcpSettings}
                className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                Configure MCP Tools
              </button>
            )}
          </div>
        )}

        {/* Unboxed Tabular KPI Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-border">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
              Reasoning Steps
            </div>
            <div className="mt-0.5 text-lg font-semibold text-foreground font-mono tabular-nums">
              {summary.stepCount}
            </div>
          </div>
          <div className="sm:border-l sm:border-border sm:pl-4">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
              Tools Invoked
            </div>
            <div className="mt-0.5 text-lg font-semibold text-foreground font-mono tabular-nums">
              {summary.toolCallCount}
              <span className="ml-1.5 text-xs font-sans font-normal text-muted-foreground">
                ({summary.uniqueTools.length} unique)
              </span>
            </div>
          </div>
          <div className="sm:border-l sm:border-border sm:pl-4">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
              Dependency Edges
            </div>
            <div className="mt-0.5 text-lg font-semibold text-foreground font-mono tabular-nums">
              {summary.dependencyCount}
            </div>
          </div>
          <div className="sm:border-l sm:border-border sm:pl-4">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
              Trace Latency
            </div>
            <div className="mt-0.5 text-lg font-semibold text-foreground font-mono tabular-nums">
              {formatDuration(summary.totalDurationMs)}
            </div>
          </div>
        </div>

        {/* Distinct Tools Called Line (Zero-pill typographic metadata) */}
        {summary.uniqueTools.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2.5 border-t border-border/60 overflow-x-auto">
            <Wrench className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="font-medium text-foreground shrink-0">Tools called:</span>
            <span className="font-mono text-foreground/90 whitespace-nowrap">
              {summary.uniqueTools.join('  ·  ')}
            </span>
          </div>
        )}
      </div>

      {/* Interactive Step Replay Player (RareUI StepPlayer) */}
      {nodes.length > 1 && (
        <StepPlayer
          totalSteps={nodes.length}
          currentStep={Math.max(0, nodes.findIndex((n) => n.id === selectedNodeId))}
          onStepChange={(stepIndex) => {
            const target = nodes[stepIndex];
            if (target) setSelectedNodeId(target.id);
          }}
          stepLabels={nodes.map(
            (n) =>
              `${String(n.index).padStart(2, '0')} · ${n.label}${
                n.step.toolName ? ` (${n.step.toolName.split('/').pop()?.trim()})` : ''
              }`
          )}
          autoPlayMs={2200}
        />
      )}

      {/* Main Visualization + Step Inspector Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Graph or Step List */}
        <div className="xl:col-span-8 bg-card border border-border rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-muted/30">
            <div className="text-xs font-semibold text-foreground flex items-center gap-2">
              {layoutMode === 'graph' ? (
                <>
                  <GitBranch className="w-4 h-4 text-primary" />
                  <span>Execution Dependency Path</span>
                </>
              ) : (
                <>
                  <ListTree className="w-4 h-4 text-primary" />
                  <span>Sequential Step Breakdown</span>
                </>
              )}
              <span className="text-muted-foreground font-normal">
                · Click any step to inspect inputs, dependencies & output
              </span>
            </div>

            {layoutMode === 'graph' && (
              <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-indigo-500 inline-block" />
                  Upstream
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-emerald-500 inline-block" />
                  Downstream
                </span>
              </div>
            )}
          </div>

          {layoutMode === 'graph' ? (
            <div className="overflow-x-auto overflow-y-auto max-h-[540px] bg-muted/15">
              <div
                className="relative"
                style={{ width: `${canvasWidth}px`, height: `${canvasHeight}px`, minWidth: '100%' }}
              >
                {/* SVG Dependency Edges */}
                <svg
                  width={canvasWidth}
                  height={canvasHeight}
                  className="absolute inset-0 pointer-events-none"
                  aria-hidden="true"
                >
                  <defs>
                    <marker
                      id="trace-arrow-default"
                      markerWidth="8"
                      markerHeight="8"
                      refX="7"
                      refY="4"
                      orient="auto"
                    >
                      <path d="M 0 1 L 7 4 L 0 7 z" className="fill-border" />
                    </marker>
                    <marker
                      id="trace-arrow-upstream"
                      markerWidth="8"
                      markerHeight="8"
                      refX="7"
                      refY="4"
                      orient="auto"
                    >
                      <path d="M 0 1 L 7 4 L 0 7 z" fill="#6366f1" />
                    </marker>
                    <marker
                      id="trace-arrow-downstream"
                      markerWidth="8"
                      markerHeight="8"
                      refX="7"
                      refY="4"
                      orient="auto"
                    >
                      <path d="M 0 1 L 7 4 L 0 7 z" fill="#10b981" />
                    </marker>
                  </defs>

                  {edges.map((edge) => {
                    const source = nodesById.get(edge.from);
                    const target = nodesById.get(edge.to);
                    if (!source || !target) return null;

                    const x1 = source.x + NODE_WIDTH;
                    const y1 = source.y + NODE_HEIGHT / 2;
                    const x2 = target.x;
                    const y2 = target.y + NODE_HEIGHT / 2;
                    const dx = Math.max(28, (x2 - x1) * 0.5);
                    const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2 - 2} ${y2}`;

                    const isUpstreamEdge =
                      focusNodeId !== null &&
                      (edge.to === focusNodeId || ancestors.has(edge.to)) &&
                      ancestors.has(edge.from);
                    const isDownstreamEdge =
                      focusNodeId !== null &&
                      (edge.from === focusNodeId || descendants.has(edge.from)) &&
                      descendants.has(edge.to);

                    let strokeClass = 'stroke-border';
                    let strokeColor: string | undefined;
                    let strokeWidth = 1.5;
                    let markerEnd = 'url(#trace-arrow-default)';
                    let opacity = focusNodeId ? 0.35 : 0.9;

                    if (isUpstreamEdge) {
                      strokeClass = '';
                      strokeColor = '#6366f1';
                      strokeWidth = 2.25;
                      markerEnd = 'url(#trace-arrow-upstream)';
                      opacity = 1;
                    } else if (isDownstreamEdge) {
                      strokeClass = '';
                      strokeColor = '#10b981';
                      strokeWidth = 2.25;
                      markerEnd = 'url(#trace-arrow-downstream)';
                      opacity = 1;
                    }

                    return (
                      <path
                        key={edge.id}
                        d={d}
                        fill="none"
                        stroke={strokeColor}
                        className={strokeClass}
                        strokeWidth={strokeWidth}
                        strokeOpacity={opacity}
                        markerEnd={markerEnd}
                      />
                    );
                  })}
                </svg>

                {/* Interactive Step Nodes */}
                {nodes.map((node) => {
                  const isSelected = node.id === selectedNodeId;
                  const isAncestor = ancestors.has(node.id);
                  const isDescendant = descendants.has(node.id);
                  const isDimmed =
                    focusNodeId !== null && !isSelected && !isAncestor && !isDescendant;

                  const depIndices = node.dependsOn
                    .map((depId) => nodesById.get(depId)?.index)
                    .filter((n): n is number => typeof n === 'number')
                    .map((n) => `#${String(n).padStart(2, '0')}`);

                  const borderClasses = isSelected
                    ? 'border-primary ring-2 ring-primary/20 bg-background'
                    : isAncestor
                      ? 'border-indigo-500/70 bg-background'
                      : isDescendant
                        ? 'border-emerald-500/70 bg-background'
                        : 'border-border bg-background hover:border-foreground/35';

                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelectedNodeId(node.id)}
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                      style={{
                        left: `${node.x}px`,
                        top: `${node.y}px`,
                        width: `${NODE_WIDTH}px`,
                        height: `${NODE_HEIGHT}px`,
                      }}
                      className={`absolute text-left rounded-lg border p-3 flex flex-col justify-between transition-all cursor-pointer ${borderClasses} ${
                        isDimmed ? 'opacity-45' : 'opacity-100'
                      }`}
                    >
                      {/* Top Row: Index + Type + Status */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-[11px] font-semibold text-muted-foreground tabular-nums">
                            {String(node.index).padStart(2, '0')}
                          </span>
                          <StepTypeIcon
                            type={node.normalizedType}
                            className={`w-3.5 h-3.5 shrink-0 ${getStepAccentClasses(node.normalizedType)}`}
                          />
                          <span className="text-xs font-semibold text-foreground truncate">
                            {node.label}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {node.step.durationMs ? (
                            <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                              {formatDuration(node.step.durationMs)}
                            </span>
                          ) : null}
                          {node.status === 'error' ? (
                            <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          )}
                        </div>
                      </div>

                      {/* Middle: Tool Name (if applicable) + Output Preview */}
                      <div className="min-w-0 my-1">
                        {node.step.toolName && (
                          <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400 truncate mb-0.5">
                            {node.step.toolName}
                          </div>
                        )}
                        <p className="text-[11px] leading-snug text-muted-foreground line-clamp-2 break-words">
                          {node.finalOutput}
                        </p>
                      </div>

                      {/* Bottom Metadata: Dependencies */}
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/60 text-[10px] text-muted-foreground font-mono">
                        <span className="truncate">
                          {depIndices.length > 0 ? `← ${depIndices.join(', ')}` : 'Root step'}
                        </span>
                        {node.dependents.length > 0 && (
                          <span className="shrink-0 tabular-nums">
                            → {node.dependents.length}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Step List View (Compact Dependency Timeline, mobile-friendly) */
            <div className="divide-y divide-border max-h-[540px] overflow-y-auto">
              {nodes.map((node) => {
                const isSelected = node.id === selectedNodeId;
                const depIndices = node.dependsOn
                  .map((depId) => nodesById.get(depId)?.index)
                  .filter((n): n is number => typeof n === 'number')
                  .map((n) => `#${String(n).padStart(2, '0')}`);

                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelectedNodeId(node.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors flex flex-col gap-1.5 cursor-pointer ${
                      isSelected ? 'bg-primary/5' : 'hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-semibold text-muted-foreground tabular-nums">
                          #{String(node.index).padStart(2, '0')}
                        </span>
                        <StepTypeIcon
                          type={node.normalizedType}
                          className={`w-4 h-4 shrink-0 ${getStepAccentClasses(node.normalizedType)}`}
                        />
                        <span className="text-sm font-semibold text-foreground truncate">
                          {node.label}
                        </span>
                        {node.step.toolName && (
                          <span className="font-mono text-xs text-blue-600 dark:text-blue-400 truncate hidden sm:inline">
                            · {node.step.toolName}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-xs text-muted-foreground font-mono tabular-nums">
                        {node.step.durationMs ? <span>{formatDuration(node.step.durationMs)}</span> : null}
                        {node.status === 'error' ? (
                          <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-sans font-medium">
                            <XCircle className="w-3.5 h-3.5" /> Error
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-sans font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Done
                          </span>
                        )}
                      </div>
                    </div>

                    {node.step.toolName && (
                      <div className="font-mono text-xs text-blue-600 dark:text-blue-400 truncate sm:hidden">
                        {node.step.toolName}
                      </div>
                    )}

                    <div className="text-xs text-muted-foreground flex items-center gap-2 font-mono">
                      <span>
                        {depIndices.length > 0
                          ? `Depends on: ${depIndices.join(', ')}`
                          : 'Entry point (no upstream dependencies)'}
                      </span>
                    </div>

                    <p className="text-xs text-foreground/85 line-clamp-2 break-words">
                      <span className="text-muted-foreground font-medium">Output: </span>
                      {node.finalOutput}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Step Detail Inspector */}
        <div className="xl:col-span-4 bg-background border border-border rounded-lg overflow-hidden">
          {selectedNode ? (
            <>
              <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs font-semibold text-muted-foreground tabular-nums">
                    #{String(selectedNode.index).padStart(2, '0')}
                  </span>
                  <StepTypeIcon
                    type={selectedNode.normalizedType}
                    className={`w-4 h-4 shrink-0 ${getStepAccentClasses(selectedNode.normalizedType)}`}
                  />
                  <h3 className="text-sm font-semibold text-foreground truncate">
                    {selectedNode.label}
                  </h3>
                </div>
                <div className="flex items-center gap-2 shrink-0 text-xs">
                  {selectedNode.status === 'error' ? (
                    <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-medium">
                      <XCircle className="w-3.5 h-3.5" />
                      Error
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Completed
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 space-y-4 max-h-[540px] overflow-y-auto">
                {/* Timing & Column Depth Metadata */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {formatDuration(selectedNode.step.durationMs)}
                  </span>
                  <span>·</span>
                  <span>Stage {selectedNode.depth + 1}</span>
                  <span>·</span>
                  <span>ID: {selectedNode.id}</span>
                </div>

                {/* Dependencies Navigation */}
                <div className="space-y-2.5 pt-2 border-t border-border">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                      Depends On ({selectedNode.dependsOn.length})
                    </div>
                    {selectedNode.dependsOn.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedNode.dependsOn.map((depId) => {
                          const depNode = nodesById.get(depId);
                          if (!depNode) return null;
                          return (
                            <button
                              key={depId}
                              type="button"
                              onClick={() => setSelectedNodeId(depId)}
                              className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md border border-indigo-500/30 bg-indigo-500/5 text-foreground hover:bg-indigo-500/15 transition-colors cursor-pointer"
                            >
                              <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400 tabular-nums">
                                #{String(depNode.index).padStart(2, '0')}
                              </span>
                              <span className="truncate max-w-[140px]">
                                {depNode.step.toolName ? depNode.step.toolName.split('/').pop()?.trim() : depNode.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">None — root step of this reasoning trace.</p>
                    )}
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                      Feeds Into ({selectedNode.dependents.length})
                    </div>
                    {selectedNode.dependents.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedNode.dependents.map((childId) => {
                          const childNode = nodesById.get(childId);
                          if (!childNode) return null;
                          return (
                            <button
                              key={childId}
                              type="button"
                              onClick={() => setSelectedNodeId(childId)}
                              className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/5 text-foreground hover:bg-emerald-500/15 transition-colors cursor-pointer"
                            >
                              <ChevronRight className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                                #{String(childNode.index).padStart(2, '0')}
                              </span>
                              <span className="truncate max-w-[140px]">
                                {childNode.step.toolName ? childNode.step.toolName.split('/').pop()?.trim() : childNode.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">Terminal step — produces final trace output.</p>
                    )}
                  </div>
                </div>

                {/* Tool Called & Arguments */}
                {selectedNode.step.toolName && (
                  <div className="space-y-1.5 pt-2 border-t border-border">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        Tool Invoked
                      </span>
                      {selectedNode.step.toolInput && (
                        <button
                          type="button"
                          onClick={() => handleCopy('toolInput', selectedNode.step.toolInput || '')}
                          className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          {copiedField === 'toolInput' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          {copiedField === 'toolInput' ? 'Copied' : 'Copy Args'}
                        </button>
                      )}
                    </div>
                    <div className="font-mono text-xs font-medium text-foreground bg-muted/50 border border-border rounded-md px-2.5 py-1.5 break-all">
                      {selectedNode.step.toolName}
                    </div>
                    {selectedNode.step.toolInput && (
                      <pre className="text-xs font-mono bg-muted/60 border border-border rounded-md p-2.5 overflow-x-auto max-h-40 whitespace-pre-wrap break-words text-foreground/90">
                        <code>{selectedNode.step.toolInput}</code>
                      </pre>
                    )}
                  </div>
                )}

                {/* Reasoning / Thought */}
                {selectedNode.step.thought && (
                  <div className="space-y-1.5 pt-2 border-t border-border">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Step Reasoning
                    </div>
                    <p className="text-xs leading-relaxed text-foreground/90 whitespace-pre-wrap break-words">
                      {selectedNode.step.thought}
                    </p>
                  </div>
                )}

                {/* Final Output for Step */}
                <div className="space-y-1.5 pt-2 border-t border-border">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Terminal className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Step Final Output
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('output', selectedNode.finalOutput)}
                      className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {copiedField === 'output' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      {copiedField === 'output' ? 'Copied' : 'Copy Output'}
                    </button>
                  </div>
                  <div
                    className={`text-xs font-mono leading-relaxed rounded-md border p-3 max-h-56 overflow-y-auto whitespace-pre-wrap break-words ${
                      selectedNode.status === 'error'
                        ? 'bg-red-500/5 border-red-500/30 text-red-700 dark:text-red-300'
                        : 'bg-muted/50 border-border text-foreground'
                    }`}
                  >
                    {selectedNode.finalOutput}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Select a step in the trace path to inspect its dependencies, tool arguments, and final output.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
