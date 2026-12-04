import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ZapIcon,
  PlusIcon,
  EditIcon,
  TrashIcon,
  XIcon,
  FileUpIcon,
  BrainCircuitIcon,
  BookText,
  CanvasIcon,
  ChevronRightIcon,
} from './Icons';
import { ArrowDown, ArrowUp } from 'lucide-react';
import {
  type AutomationWorkflow,
  type AutomationNode,
  type AutomationNodeType,
  type AutomationEdge,
} from '../types';
import { useAutomations } from '../hooks/useAutomations';
import { Button } from './ui/button';
import { Switch } from './ui/switch';
import { isWorkflowEnabled } from '../services/workflowRunner';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './ui/empty';
import { modalOverlayVariants, modalContentVariants } from '../lib/variants';
import { AnimatedCounter, DeleteButton } from './ui/rare';

const simpleUuid = () => `id-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

const triggerOptions: { type: AutomationNodeType; label: string; icon: React.ReactNode }[] = [
  { type: 'trigger_document_upload', label: 'On Document Upload', icon: <FileUpIcon className="w-4 h-4" /> },
];

const actionOptions: {
  type: AutomationNodeType;
  label: string;
  icon: React.ReactNode;
  description: string;
}[] = [
  {
    type: 'action_summarize',
    label: 'Summarize Document',
    icon: <BookText className="w-4 h-4" />,
    description: 'Generates a concise structured summary of the input text.',
  },
  {
    type: 'action_extract_entities',
    label: 'Extract Key Entities',
    icon: <BrainCircuitIcon className="w-4 h-4" />,
    description: 'Identifies people, organizations, products, and topics.',
  },
  {
    type: 'action_add_to_canvas',
    label: 'Append to Canvas',
    icon: <CanvasIcon className="w-4 h-4" />,
    description: 'Writes the resulting output as a new block on the Document Canvas.',
  },
];

const getActionNodesFromWorkflow = (wf: AutomationWorkflow): AutomationNode[] => {
  if (wf.nodes.length <= 1) return [];

  const nodesMap = new Map(wf.nodes.map((n) => [n.id, n]));
  const edgesMap = new Map(wf.edges.map((e) => [e.source, e.target]));

  const trigger = wf.nodes.find((n) => n.type.startsWith('trigger_'));
  if (!trigger) return [];

  const sortedActions: AutomationNode[] = [];
  let currentNodeId: string | undefined = trigger.id;
  const visited = new Set<string>([trigger.id]);

  while (currentNodeId) {
    const nextNodeId = edgesMap.get(currentNodeId);
    if (nextNodeId && !visited.has(nextNodeId)) {
      visited.add(nextNodeId);
      const nextNode = nodesMap.get(nextNodeId);
      if (nextNode && nextNode.type.startsWith('action_')) {
        sortedActions.push(nextNode);
        currentNodeId = nextNode.id;
      } else {
        currentNodeId = undefined;
      }
    } else {
      currentNodeId = undefined;
    }
  }
  return sortedActions;
};

const WorkflowEditorModal: React.FC<{
  workflow: AutomationWorkflow | 'new';
  onClose: () => void;
  onSave: (workflow: Omit<AutomationWorkflow, 'id'> | AutomationWorkflow) => void;
}> = ({ workflow, onClose, onSave }) => {
  const isNew = workflow === 'new';
  const [name, setName] = useState(isNew ? '' : workflow.name);
  const [nameError, setNameError] = useState<string | null>(null);
  const [triggerType] = useState<AutomationNodeType>('trigger_document_upload');
  const [actions, setActions] = useState<AutomationNode[]>(
    isNew ? [] : getActionNodesFromWorkflow(workflow)
  );

  const handleAddAction = () => {
    setActions((prev) => [
      ...prev,
      { id: simpleUuid(), type: 'action_summarize', position: { x: 0, y: 0 }, data: {} },
    ]);
  };

  const handleUpdateAction = (id: string, newType: AutomationNodeType) => {
    setActions((prev) => prev.map((a) => (a.id === id ? { ...a, type: newType } : a)));
  };

  const handleDeleteAction = (id: string) => {
    setActions((prev) => prev.filter((a) => a.id !== id));
  };

  const handleMoveAction = (index: number, direction: 'up' | 'down') => {
    setActions((prev) => {
      const target = direction === 'up' ? index - 1 : index + 1;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleSave = () => {
    if (!name.trim()) {
      setNameError('Enter a descriptive name for this automation.');
      return;
    }

    const triggerNode: AutomationNode = {
      id: isNew ? 'trigger' : workflow.nodes.find((n) => n.type.startsWith('trigger_'))?.id ?? 'trigger',
      type: triggerType,
      position: { x: 100, y: 150 },
      data: {},
    };

    const actionNodes = actions.map((action, index) => ({
      ...action,
      position: { x: 100, y: 150 + (index + 1) * 100 },
    }));

    const nodes = [triggerNode, ...actionNodes];
    const edges: AutomationEdge[] = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      edges.push({
        id: `e-${nodes[i].id}-${nodes[i + 1].id}`,
        source: nodes[i].id,
        target: nodes[i + 1].id,
      });
    }

    const workflowData = { name: name.trim(), nodes, edges };
    if (isNew) {
      onSave(workflowData as Omit<AutomationWorkflow, 'id'>);
    } else {
      onSave({ ...workflow, ...workflowData });
    }
    onClose();
  };

  return (
    <motion.div
      className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      onClick={onClose}
      variants={modalOverlayVariants}
      initial="initial"
      animate="animate"
      exit="exit"
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        className="bg-card rounded-2xl shadow-2xl border border-border w-full max-w-2xl flex flex-col max-h-[90dvh] overflow-hidden"
        variants={modalContentVariants}
      >
        <header className="flex justify-between items-center px-5 py-4 border-b border-border flex-shrink-0">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {isNew ? 'Create Automation' : 'Edit Automation'}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Define a trigger and an ordered pipeline of AI actions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Automation Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(null);
              }}
              placeholder="e.g., Summarize Uploaded Reports to Canvas"
              className={`w-full min-h-[42px] bg-background border rounded-lg px-3.5 py-2 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-foreground/40 ${
                nameError ? 'border-red-500' : 'border-border'
              }`}
            />
            {nameError && <p className="text-xs text-red-500 font-medium">{nameError}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Trigger</label>
            <div className="bg-background p-3.5 rounded-xl flex items-center gap-3 border border-border">
              <div className="w-8 h-8 rounded-lg bg-muted border border-border flex items-center justify-center text-foreground flex-shrink-0">
                {triggerOptions.find((t) => t.type === triggerType)?.icon}
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">
                  {triggerOptions.find((t) => t.type === triggerType)?.label}
                </p>
                <p className="text-xs text-muted-foreground">
                  Runs automatically whenever a new document is added to Knowledge Base.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex justify-between items-center gap-2">
              <div>
                <label className="text-xs font-medium text-foreground">Action Pipeline</label>
                <p className="text-xs text-muted-foreground">
                  Steps execute sequentially from top to bottom.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddAction}
                className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-primary-foreground bg-primary hover:bg-primary/90 px-3 py-1.5 rounded-lg transition-colors"
              >
                <PlusIcon className="w-3.5 h-3.5" /> Add Step
              </button>
            </div>

            <div className="p-3 bg-background rounded-xl border border-border space-y-2.5">
              {actions.length > 0 ? (
                actions.map((action, index) => {
                  const opt = actionOptions.find((o) => o.type === action.type);
                  return (
                    <div
                      key={action.id}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-lg border border-border bg-card"
                    >
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <span className="text-[11px] font-mono text-muted-foreground bg-muted border border-border w-6 h-6 flex items-center justify-center rounded-md flex-shrink-0 tabular-nums">
                          {index + 1}
                        </span>
                        <span className="text-muted-foreground flex-shrink-0">{opt?.icon}</span>
                        <div className="flex-1 min-w-0">
                          <select
                            value={action.type}
                            onChange={(e) =>
                              handleUpdateAction(action.id, e.target.value as AutomationNodeType)
                            }
                            aria-label={`Action step ${index + 1}`}
                            className="w-full bg-transparent text-sm font-medium text-foreground focus:outline-none cursor-pointer"
                          >
                            {actionOptions.map((o) => (
                              <option key={o.type} value={o.type}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                          {opt && (
                            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                              {opt.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-1 flex-shrink-0">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => handleMoveAction(index, 'up')}
                          aria-label="Move step up"
                          className="w-8 h-8 flex items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground disabled:opacity-35 transition-colors"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === actions.length - 1}
                          onClick={() => handleMoveAction(index, 'down')}
                          aria-label="Move step down"
                          className="w-8 h-8 flex items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground disabled:opacity-35 transition-colors"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAction(action.id)}
                          aria-label="Remove step"
                          className="w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-colors"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-center text-xs text-muted-foreground py-6">
                  No steps configured yet. Click &ldquo;Add Step&rdquo; to chain AI actions.
                </p>
              )}
            </div>
          </div>
        </div>

        <footer className="flex justify-end gap-2.5 px-5 py-3.5 bg-muted/30 border-t border-border flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-lg text-xs font-medium bg-background border border-border hover:bg-muted text-foreground transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[40px] px-4 rounded-lg text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground transition-colors"
          >
            Save Automation
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
};

const formatRunTime = (ts: number) => {
  const mins = Math.round((Date.now() - ts) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  return new Date(ts).toLocaleString();
};

const WorkflowItem: React.FC<{
  workflow: AutomationWorkflow;
  onEdit: () => void;
  onDelete: () => void;
  onToggleEnabled: (enabled: boolean) => void;
}> = ({ workflow, onEdit, onDelete, onToggleEnabled }) => {
  const enabled = isWorkflowEnabled(workflow);
  const run = workflow.lastRun;
  const failedStep = run?.steps.find((st) => !st.ok);
  const triggerNode = workflow.nodes.find((n) => n.type.startsWith('trigger_'));
  const triggerOption = triggerNode ? triggerOptions.find((t) => t.type === triggerNode.type) : null;
  const actionNodes = getActionNodesFromWorkflow(workflow);

  return (
    <article className="bg-card border border-border rounded-2xl flex flex-col justify-between overflow-hidden hover:border-foreground/30 transition-colors">
      <div className="p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className={`text-sm font-semibold leading-snug ${enabled ? 'text-foreground' : 'text-muted-foreground'}`}>{workflow.name}</h3>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
              {actionNodes.length} step{actionNodes.length === 1 ? '' : 's'}
            </span>
            <Switch
              checked={enabled}
              onCheckedChange={onToggleEnabled}
              aria-label={enabled ? `Disable ${workflow.name}` : `Enable ${workflow.name}`}
            />
          </div>
        </div>

        {/* Explicit Trigger -> Pipeline Steps Flow */}
        <div className="space-y-2">
          {triggerOption && (
            <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-background border border-border text-xs">
              <span className="text-muted-foreground">{triggerOption.icon}</span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                When
              </span>
              <span className="font-medium text-foreground truncate">{triggerOption.label}</span>
            </div>
          )}

          {actionNodes.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {actionNodes.map((action, i) => {
                const opt = actionOptions.find((o) => o.type === action.type);
                if (!opt) return null;
                return (
                  <React.Fragment key={action.id}>
                    {i > 0 && <ChevronRightIcon className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />}
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted/70 border border-border text-xs text-foreground">
                      <span className="text-muted-foreground">{opt.icon}</span>
                      <span>{opt.label}</span>
                    </span>
                  </React.Fragment>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground italic">No action steps attached yet.</p>
          )}
        </div>

        <div className="text-[11px] leading-relaxed" data-testid="workflow-last-run">
          {!enabled ? (
            <span className="text-muted-foreground">Paused. Uploads won't trigger this workflow.</span>
          ) : run ? (
            <span className={run.status === 'success' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
              {run.status === 'success' ? 'Last run succeeded' : `Last run failed: ${failedStep?.detail ?? 'unknown error'}`}
              <span className="text-muted-foreground"> · {run.input} · {formatRunTime(run.finishedAt)}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">Not run yet. Runs when a document is uploaded to a chat.</span>
          )}
        </div>
      </div>

      <div className="px-4 py-2.5 bg-muted/25 border-t border-border flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${workflow.name}`}
          className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted inline-flex items-center gap-1.5 transition-colors"
        >
          <EditIcon className="w-3.5 h-3.5" />
          <span>Edit</span>
        </button>
        <DeleteButton
          onConfirm={onDelete}
          variant="ghost"
          size="sm"
          label="Delete"
          confirmLabel="Confirm?"
          ariaLabel={`Delete ${workflow.name}`}
        />
      </div>
    </article>
  );
};

interface AutomationViewProps {
  workflows?: AutomationWorkflow[];
  addWorkflow?: (name: string) => AutomationWorkflow;
  updateWorkflow?: (
    id: string,
    updates: Partial<AutomationWorkflow> | ((wf: AutomationWorkflow) => Partial<AutomationWorkflow>)
  ) => void;
  deleteWorkflow?: (id: string) => void;
}

export const AutomationView: React.FC<AutomationViewProps> = ({
  workflows: propWorkflows,
  addWorkflow: propAddWorkflow,
  updateWorkflow: propUpdateWorkflow,
  deleteWorkflow: propDeleteWorkflow,
}) => {
  const localAutomations = useAutomations();
  const workflows = propWorkflows ?? localAutomations.workflows;
  const addWorkflow = propAddWorkflow ?? localAutomations.addWorkflow;
  const updateWorkflow = propUpdateWorkflow ?? localAutomations.updateWorkflow;
  const deleteWorkflow = propDeleteWorkflow ?? localAutomations.deleteWorkflow;

  const [editorWorkflow, setEditorWorkflow] = useState<AutomationWorkflow | 'new' | null>(null);

  const handleSave = (workflowData: Omit<AutomationWorkflow, 'id'> | AutomationWorkflow) => {
    if ('id' in workflowData) {
      updateWorkflow(workflowData.id, workflowData);
    } else {
      const newWorkflow = addWorkflow(workflowData.name);
      updateWorkflow(newWorkflow.id, {
        nodes: workflowData.nodes,
        edges: workflowData.edges,
      });
    }
    setEditorWorkflow(null);
  };

  return (
    <div className="flex-1 min-h-0 h-full bg-background overflow-y-auto scroll-pane overscroll-contain pb-safe">
      <AnimatePresence>
        {editorWorkflow && (
          <WorkflowEditorModal
            workflow={editorWorkflow}
            onClose={() => setEditorWorkflow(null)}
            onSave={handleSave}
          />
        )}
      </AnimatePresence>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              Automations
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Chain triggers and AI pipeline steps to process documents automatically.
            </p>
          </div>
          <div className="flex items-center gap-3 self-start sm:self-auto">
            <span className="text-xs font-mono text-muted-foreground tabular-nums">
              <AnimatedCounter value={workflows.filter(isWorkflowEnabled).length} className="text-foreground font-semibold" /> active
            </span>
            <Button type="button" size="sm" onClick={() => setEditorWorkflow('new')} className="h-9">
              <PlusIcon className="w-4 h-4" />
              <span>Create Automation</span>
            </Button>
          </div>
        </div>

        {workflows.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {workflows.map((wf) => (
              <WorkflowItem
                key={wf.id}
                workflow={wf}
                onEdit={() => setEditorWorkflow(wf)}
                onDelete={() => deleteWorkflow(wf.id)}
                onToggleEnabled={(enabled) => updateWorkflow(wf.id, { enabled })}
              />
            ))}
          </div>
        ) : (
          <Empty className="py-16">
            <EmptyHeader>
              <EmptyMedia>
                <ZapIcon className="size-5" />
              </EmptyMedia>
              <EmptyTitle>No automations configured</EmptyTitle>
              <EmptyDescription>
                Build a pipeline that summarizes uploaded files, extracts entities, and writes directly to Canvas.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button type="button" size="sm" onClick={() => setEditorWorkflow('new')}>
                <PlusIcon className="w-4 h-4" />
                <span>Create First Automation</span>
              </Button>
            </EmptyContent>
          </Empty>
        )}
      </div>
    </div>
  );
};