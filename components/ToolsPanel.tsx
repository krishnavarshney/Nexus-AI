import React, { useState } from 'react';
import { type Conversation, type MCPTool, type PythonTool } from '../types';
import { PlusIcon, EditIcon, CodeIcon, XIcon, PlayIcon, SpinnerIcon, TerminalIcon } from './Icons';
import { GitBranch } from 'lucide-react';
import { executePythonToolTest, type ExecutionResult } from '../services/codeExecutionService';
import { AgenticTraceVisualizer } from './AgenticTraceVisualizer';
import { DeleteButton } from './ui/rare';

interface ToolEditorModalProps {
  tool?: PythonTool | null;
  onSave: (tool: Omit<PythonTool, 'id'> | PythonTool) => void;
  onClose: () => void;
}

const ToolEditorModal: React.FC<ToolEditorModalProps> = ({ tool, onSave, onClose }) => {
  const [name, setName] = useState(tool?.name || '');
  const [description, setDescription] = useState(tool?.description || '');
  const [code, setCode] = useState(tool?.code || '');
  const [testArgs, setTestArgs] = useState('{\n  "args": [],\n  "kwargs": {}\n}');
  const [formError, setFormError] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<ExecutionResult | null>(null);

  const handleSave = () => {
    if (!name.trim() || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name.trim())) {
      setFormError('Function name must be a valid Python identifier (e.g., get_weather).');
      return;
    }
    if (!description.trim() || !code.trim()) {
      setFormError('Description and Python implementation are both required.');
      return;
    }
    setFormError(null);
    if (tool) {
      onSave({ ...tool, name: name.trim(), description: description.trim(), code });
    } else {
      onSave({ name: name.trim(), description: description.trim(), code });
    }
  };

  const handleTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const result = await executePythonToolTest(code, name, testArgs);
      setTestResult(result);
    } catch (error) {
      setTestResult({
        stdout: '',
        stderr: error instanceof Error ? error.message : 'An unknown error occurred.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-card rounded-2xl shadow-2xl border border-border w-full max-w-2xl flex flex-col max-h-[90dvh] overflow-hidden"
      >
        <div className="flex justify-between items-center px-5 py-4 border-b border-border">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {tool ? 'Edit' : 'Create'} Python Tool
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Define a self-contained Python function callable by agents.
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
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {formError && (
            <div className="px-3.5 py-2.5 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400 font-medium">
              {formError}
            </div>
          )}
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">Function Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., calculate_compound_interest"
              className="w-full min-h-[40px] bg-background border border-border rounded-lg px-3 py-2 text-base sm:text-sm focus:border-foreground/40 focus:outline-none font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what this function computes, its parameters, and return format."
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-base sm:text-sm focus:border-foreground/40 focus:outline-none resize-y"
              rows={2}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">Python Code</label>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={'def calculate_compound_interest(principal: float, rate: float, years: int):\n    return round(principal * ((1 + rate) ** years), 2)'}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs sm:text-sm focus:border-foreground/40 focus:outline-none resize-y font-mono"
              rows={8}
            />
          </div>
          <div className="border-t border-border pt-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Sandbox Test
              </h3>
              <button
                type="button"
                onClick={handleTest}
                disabled={isTesting || !code.trim()}
                className="min-h-[34px] inline-flex items-center gap-1.5 bg-background border border-border text-foreground rounded-lg px-3 hover:bg-muted disabled:opacity-50 text-xs font-medium transition-colors"
              >
                {isTesting ? <SpinnerIcon className="w-3.5 h-3.5 animate-spin" /> : <PlayIcon className="w-3.5 h-3.5" />}
                Run Test
              </button>
            </div>
            <textarea
              value={testArgs}
              onChange={(e) => setTestArgs(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs focus:border-foreground/40 focus:outline-none resize-y font-mono"
              rows={3}
            />
            {testResult && (
              <div className="space-y-1.5">
                <h4
                  className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${
                    testResult.stderr ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  <TerminalIcon className="w-3.5 h-3.5" />
                  {testResult.stderr ? 'Error (stderr)' : 'Output (stdout)'}
                </h4>
                <pre className="text-xs font-mono whitespace-pre-wrap max-h-40 overflow-y-auto p-3 bg-muted/60 border border-border rounded-lg text-foreground">
                  <code>{testResult.stderr || testResult.stdout || '(No output)'}</code>
                </pre>
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2.5 px-5 py-3.5 bg-muted/30 border-t border-border">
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
            Save Tool
          </button>
        </div>
      </div>
    </div>
  );
};

interface ToolsPanelProps {
  tools: PythonTool[];
  onAddTool: (tool: Omit<PythonTool, 'id'>) => void;
  onUpdateTool: (tool: PythonTool) => void;
  onDeleteTool: (id: string) => void;
  conversations?: Conversation[];
  activeConversationId?: string | null;
  mcpTools?: MCPTool[];
  onOpenMcpSettings?: () => void;
}

export const ToolsPanel: React.FC<ToolsPanelProps> = ({
  tools,
  onAddTool,
  onUpdateTool,
  onDeleteTool,
  conversations = [],
  activeConversationId = null,
  mcpTools = [],
  onOpenMcpSettings,
}) => {
  const [activeSection, setActiveSection] = useState<'trace' | 'python'>('trace');
  const [editingTool, setEditingTool] = useState<PythonTool | null | 'new'>(null);

  const handleSave = (toolData: Omit<PythonTool, 'id'> | PythonTool) => {
    if ('id' in toolData) {
      onUpdateTool(toolData);
    } else {
      onAddTool(toolData);
    }
    setEditingTool(null);
  };

  return (
    <div className="flex-1 min-h-0 h-full overflow-y-auto scroll-pane overscroll-contain bg-background pb-safe">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Editorial Header & Segmented View Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 mb-6 border-b border-border">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              Tools &amp; Reasoning Traces
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Inspect multi-step agent execution paths, step dependencies, outputs, and custom Python functions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <div
              role="tablist"
              aria-label="Tools workspace sections"
              className="inline-flex items-center rounded-xl border border-border bg-muted/50 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeSection === 'trace'}
                onClick={() => setActiveSection('trace')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  activeSection === 'trace'
                    ? 'bg-background text-foreground shadow-xs border border-border/60'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                Reasoning Trace
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeSection === 'python'}
                onClick={() => setActiveSection('python')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  activeSection === 'python'
                    ? 'bg-background text-foreground shadow-xs border border-border/60'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <CodeIcon className="w-3.5 h-3.5" />
                Python Tools
                <span className="font-mono text-[11px] opacity-75 tabular-nums">({tools.length})</span>
              </button>
            </div>

            {activeSection === 'python' && (
              <button
                type="button"
                onClick={() => setEditingTool('new')}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 bg-primary text-primary-foreground text-xs font-semibold px-3.5 py-2 rounded-lg hover:bg-primary/90 transition-colors whitespace-nowrap"
              >
                <PlusIcon className="w-4 h-4" /> Add Tool
              </button>
            )}
          </div>
        </div>

        {activeSection === 'trace' ? (
          <AgenticTraceVisualizer
            conversations={conversations}
            activeConversationId={activeConversationId}
            mcpTools={mcpTools}
            onOpenMcpSettings={onOpenMcpSettings}
          />
        ) : tools.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {tools.map((tool) => (
              <div
                key={tool.id}
                className="bg-card border border-border rounded-2xl flex flex-col justify-between overflow-hidden hover:border-foreground/30 transition-colors"
              >
                <div className="p-4 sm:p-5 space-y-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-muted border border-border flex items-center justify-center text-foreground flex-shrink-0">
                      <CodeIcon className="w-4 h-4" />
                    </div>
                    <h3 className="font-mono text-sm font-semibold text-foreground truncate">
                      {tool.name}
                    </h3>
                  </div>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed line-clamp-3">
                    {tool.description}
                  </p>
                </div>
                <div className="px-4 py-2.5 bg-muted/25 border-t border-border flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingTool(tool)}
                    className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted inline-flex items-center gap-1.5 transition-colors"
                  >
                    <EditIcon className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <DeleteButton
                    onConfirm={() => onDeleteTool(tool.id)}
                    variant="ghost"
                    size="sm"
                    label="Delete"
                    confirmLabel="Confirm?"
                    ariaLabel={`Delete ${tool.name}`}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-16 px-6 border border-dashed border-border rounded-2xl bg-card/30">
            <CodeIcon className="mx-auto h-10 w-10 text-muted-foreground/70" />
            <h3 className="mt-4 text-base font-semibold text-foreground">No Python tools defined</h3>
            <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
              Create reusable Python functions with JSON sandbox testing for your workspace.
            </p>
            <button
              type="button"
              onClick={() => setEditingTool('new')}
              className="mt-5 min-h-[40px] inline-flex items-center gap-1.5 bg-primary text-primary-foreground text-xs font-semibold px-4 rounded-lg hover:bg-primary/90 transition-colors"
            >
              <PlusIcon className="w-4 h-4" /> Add First Tool
            </button>
          </div>
        )}
      </div>

      {editingTool && (
        <ToolEditorModal
          tool={editingTool === 'new' ? null : editingTool}
          onSave={handleSave}
          onClose={() => setEditingTool(null)}
        />
      )}
    </div>
  );
};
