import { useState, useEffect, useCallback } from 'react';
import { type AutomationWorkflow, type AutomationNode, AutomationNodeType, AutomationEdge } from '../types';
import { useToast } from '../contexts/AppContexts';

const simpleUuid = () => `id-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

export const useAutomations = () => {
    const { showToast } = useToast();
    const [workflows, setWorkflows] = useState<AutomationWorkflow[]>(() => {
        try {
            const saved = localStorage.getItem('automationWorkflows');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch (e) {
            console.error('Failed to load automation workflows', e);
        }
        return [];
    });

    useEffect(() => {
        try {
            localStorage.setItem('automationWorkflows', JSON.stringify(workflows));
        } catch (e) {
            console.error('Failed to save automation workflows', e);
        }
    }, [workflows]);

    const addWorkflow = (name: string): AutomationWorkflow => {
        const triggerNode: AutomationNode = {
            id: 'trigger',
            type: 'trigger_document_upload',
            position: { x: 100, y: 150 },
            data: {},
        };
        const newWorkflow: AutomationWorkflow = { 
            id: simpleUuid(), 
            name,
            nodes: [triggerNode],
            edges: [],
        };
        setWorkflows(prev => [newWorkflow, ...prev]);
        showToast({ message: `Automation "${name}" created.`, type: 'success' });
        return newWorkflow;
    };

    const updateWorkflow = useCallback((id: string, updates: Partial<AutomationWorkflow> | ((wf: AutomationWorkflow) => Partial<AutomationWorkflow>)) => {
        setWorkflows(prev => 
            prev.map(w => {
                if (w.id === id) {
                    const newUpdates = typeof updates === 'function' ? updates(w) : updates;
                    return { ...w, ...newUpdates };
                }
                return w;
            })
        );
    }, []);


    const deleteWorkflow = (id: string) => {
        setWorkflows(prev => prev.filter(w => w.id !== id));
        showToast({ message: "Automation deleted.", type: 'success' });
    };

    const addNode = (workflowId: string, type: AutomationNodeType, position: {x: number, y: number}) => {
        const newNode: AutomationNode = {
            id: simpleUuid(),
            type,
            position,
            data: {},
        };
        updateWorkflow(workflowId, (wf) => ({
            nodes: [...wf.nodes, newNode]
        }));
    };

    const addEdge = (workflowId: string, source: string, target: string) => {
        const newEdge: AutomationEdge = {
            id: `edge_${source}_${target}`,
            source,
            target
        };
        updateWorkflow(workflowId, (wf) => ({
            // Prevent duplicate edges
            edges: [...wf.edges.filter(e => !(e.source === source && e.target === target)), newEdge]
        }));
    };

    const deleteNode = (workflowId: string, nodeId: string) => {
        updateWorkflow(workflowId, (wf) => ({
            nodes: wf.nodes.filter(n => n.id !== nodeId),
            edges: wf.edges.filter(e => e.source !== nodeId && e.target !== nodeId)
        }));
    };

    const deleteEdge = (workflowId: string, edgeId: string) => {
        updateWorkflow(workflowId, (wf) => ({
            edges: wf.edges.filter(e => e.id !== edgeId)
        }));
    };

    return {
        workflows,
        addWorkflow,
        updateWorkflow,
        deleteWorkflow,
        addNode,
        addEdge,
        deleteNode,
        deleteEdge,
    };
};