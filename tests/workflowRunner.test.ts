import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runWorkflow, getOrderedActionNodes, workflowsForTrigger, type WorkflowDeps } from '../services/workflowRunner.ts';
import type { AutomationWorkflow, AutomationNodeType, CanvasBlock } from '../types.ts';

const wf = (actions: AutomationNodeType[], extra: Partial<AutomationWorkflow> = {}): AutomationWorkflow => {
    const nodes = [{ id: 'trigger', type: 'trigger_document_upload' as const, position: { x: 0, y: 0 }, data: {} },
        ...actions.map((type, i) => ({ id: `a${i}`, type, position: { x: 0, y: 0 }, data: {} }))];
    const edges = nodes.slice(1).map((n, i) => ({ id: `e${i}`, source: nodes[i].id, target: n.id }));
    return { id: 'wf1', name: 'Digest', nodes, edges, ...extra };
};

const makeDeps = (overrides: Partial<WorkflowDeps> = {}) => {
    const canvas: Omit<CanvasBlock, 'id'>[] = [];
    const calls: string[] = [];
    const deps: WorkflowDeps = {
        summarize: async (t) => { calls.push(`summarize:${t}`); return 'SUMMARY'; },
        extractEntities: async (t) => { calls.push(`entities:${t}`); return ['Acme', 'Bob']; },
        appendToCanvas: (blocks) => { canvas.push(...blocks); },
        ...overrides,
    };
    return { deps, canvas, calls };
};

test('steps chain output to input, in edge order', async () => {
    const { deps, canvas, calls } = makeDeps();
    const run = await runWorkflow(wf(['action_summarize', 'action_extract_entities', 'action_add_to_canvas']), { label: 'q3.pdf', text: 'DOC' }, deps);
    assert.equal(run.status, 'success');
    assert.deepEqual(calls, ['summarize:DOC', 'entities:SUMMARY']);
    assert.deepEqual(canvas, [
        { type: 'heading2', content: 'Digest: q3.pdf' },
        { type: 'paragraph', content: 'Key entities: Acme, Bob' },
    ]);
    assert.equal(run.steps.length, 3);
    assert.equal(run.input, 'q3.pdf');
});

test('a failing step stops the run and reports the error', async () => {
    const { deps, canvas } = makeDeps({ summarize: async () => { throw new Error('quota exceeded'); } });
    const run = await runWorkflow(wf(['action_summarize', 'action_add_to_canvas']), { label: 'a.txt', text: 'DOC' }, deps);
    assert.equal(run.status, 'error');
    assert.equal(run.steps.length, 1);
    assert.equal(run.steps[0].detail, 'quota exceeded');
    assert.equal(canvas.length, 0, 'canvas step must not run after a failure');
});

test('empty model output is treated as a failure', async () => {
    const { deps } = makeDeps({ summarize: async () => '   ' });
    const run = await runWorkflow(wf(['action_summarize']), { label: 'a', text: 'DOC' }, deps);
    assert.equal(run.status, 'error');
});

test('ordering follows edges, not node array order, and stops on cycles', () => {
    const w = wf(['action_summarize', 'action_add_to_canvas']);
    w.nodes.reverse();
    assert.deepEqual(getOrderedActionNodes(w).map(n => n.type), ['action_summarize', 'action_add_to_canvas']);
    w.edges.push({ id: 'cycle', source: 'a1', target: 'a0' });
    assert.equal(getOrderedActionNodes(w).length, 2);
});

test('only enabled workflows with actions are triggered', () => {
    const list = [
        wf(['action_summarize'], { id: 'on' }),
        wf(['action_summarize'], { id: 'off', enabled: false }),
        wf([], { id: 'empty' }),
    ];
    assert.deepEqual(workflowsForTrigger(list, 'trigger_document_upload').map(w => w.id), ['on']);
});
