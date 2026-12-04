import type { AutomationNode, AutomationRun, AutomationStepResult, AutomationWorkflow, CanvasBlock } from '../types';

/**
 * Executes automation workflows. Model calls and side effects are injected so the runner
 * can be unit-tested without a network or React state.
 *
 * Steps run in order and pass text along: each step receives the previous step's text
 * output (the document text for the first step). A failing step stops the run.
 */

export interface WorkflowDeps {
    summarize: (text: string) => Promise<string>;
    extractEntities: (text: string) => Promise<string[]>;
    appendToCanvas: (blocks: Omit<CanvasBlock, 'id'>[]) => void;
}

export interface WorkflowTriggerInput {
    /** Shown in run history and canvas headings. */
    label: string;
    text: string;
}

const PREVIEW_CHARS = 160;
const preview = (text: string) => (text.length > PREVIEW_CHARS ? `${text.slice(0, PREVIEW_CHARS).trimEnd()}…` : text);

/** Action nodes in execution order, following edges from the trigger. Cycles and dangling edges end the chain. */
export const getOrderedActionNodes = (wf: AutomationWorkflow): AutomationNode[] => {
    const nodesById = new Map(wf.nodes.map(n => [n.id, n]));
    const nextBySource = new Map(wf.edges.map(e => [e.source, e.target]));
    const trigger = wf.nodes.find(n => n.type.startsWith('trigger_'));
    if (!trigger) return [];

    const ordered: AutomationNode[] = [];
    const visited = new Set([trigger.id]);
    let nextId = nextBySource.get(trigger.id);
    while (nextId && !visited.has(nextId)) {
        visited.add(nextId);
        const node = nodesById.get(nextId);
        if (!node || !node.type.startsWith('action_')) break;
        ordered.push(node);
        nextId = nextBySource.get(node.id);
    }
    return ordered;
};

export const isWorkflowEnabled = (wf: AutomationWorkflow) => wf.enabled !== false;

export const workflowsForTrigger = (workflows: AutomationWorkflow[], trigger: AutomationNode['type']) =>
    workflows.filter(wf =>
        isWorkflowEnabled(wf) &&
        wf.nodes.some(n => n.type === trigger) &&
        getOrderedActionNodes(wf).length > 0
    );

export const runWorkflow = async (
    wf: AutomationWorkflow,
    input: WorkflowTriggerInput,
    deps: WorkflowDeps,
): Promise<AutomationRun> => {
    const startedAt = Date.now();
    const steps: AutomationStepResult[] = [];
    let current = input.text;

    for (const node of getOrderedActionNodes(wf)) {
        try {
            if (!current.trim()) throw new Error('No text to work on (previous step produced nothing).');
            switch (node.type) {
                case 'action_summarize': {
                    current = (await deps.summarize(current)).trim();
                    if (!current) throw new Error('The model returned an empty summary.');
                    steps.push({ nodeId: node.id, type: node.type, ok: true, detail: preview(current) });
                    break;
                }
                case 'action_extract_entities': {
                    const entities = (await deps.extractEntities(current)).map(e => e.trim()).filter(Boolean);
                    if (entities.length === 0) throw new Error('No entities found.');
                    current = `Key entities: ${entities.join(', ')}`;
                    steps.push({ nodeId: node.id, type: node.type, ok: true, detail: preview(entities.join(', ')) });
                    break;
                }
                case 'action_add_to_canvas': {
                    deps.appendToCanvas([
                        { type: 'heading2', content: `${wf.name}: ${input.label}` },
                        { type: 'paragraph', content: current },
                    ]);
                    steps.push({ nodeId: node.id, type: node.type, ok: true, detail: 'Added to canvas.' });
                    break;
                }
                default:
                    throw new Error(`Unknown step type "${node.type}".`);
            }
        } catch (err) {
            steps.push({ nodeId: node.id, type: node.type, ok: false, detail: err instanceof Error ? err.message : String(err) });
            return { startedAt, finishedAt: Date.now(), status: 'error', input: input.label, steps };
        }
    }

    return { startedAt, finishedAt: Date.now(), status: 'success', input: input.label, steps };
};
