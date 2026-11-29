import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  type Conversation,
  type ModelConfig,
  type ApiKeys,
  type ToastMessage,
  type ModelId,
  Role,
} from '../types';
import {
  SparklesIcon,
  PlusIcon,
  InfoIcon,
  BotIcon,
  UserIcon,
  FileTextIcon,
  SpinnerIcon,
  CopyIcon,
  CheckIcon,
  PlayIcon,
} from './Icons';
import { Tooltip } from './Sidebar';
import { generateContentStream, generateTestResponse } from '../services/llmService';
import { TextShimmer } from './ui/TextShimmer';
import { AnimatedCounter, DeleteButton } from './ui/rare';
import { formatErrorMessage } from '../lib/utils';

const simpleUuid = () => `id-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

const StudioCard: React.FC<{
  title: string;
  description?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}> = ({ title, description, children, actions }) => (
  <section className="bg-card border border-border rounded-2xl overflow-hidden">
    <div className="px-4 sm:px-5 py-3.5 border-b border-border flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
      {actions && <div className="flex-shrink-0">{actions}</div>}
    </div>
    <div className="p-4 sm:p-5 space-y-4">{children}</div>
  </section>
);

const Slider: React.FC<{
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  tooltip: string;
}> = ({ label, value, onChange, min = 0, max = 1, step = 0.01, tooltip }) => (
  <div className="space-y-1.5">
    <div className="flex justify-between items-center">
      <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
        {label}
        <Tooltip content={tooltip} side="right" sideOffset={4}>
          <InfoIcon className="w-3.5 h-3.5 text-muted-foreground cursor-help" />
        </Tooltip>
      </label>
      <span className="text-xs font-mono font-medium text-foreground tabular-nums">
        {label === 'Top K' ? value : value.toFixed(2)}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1.5 bg-muted rounded-full appearance-none cursor-pointer accent-foreground"
    />
  </div>
);

const FewShotExample: React.FC<{
  index: number;
  example: NonNullable<ModelConfig['fewShotExamples']>[0];
  onUpdate: (id: string, field: 'user' | 'model', value: string) => void;
  onDelete: (id: string) => void;
}> = ({ index, example, onUpdate, onDelete }) => (
  <div className="p-3.5 bg-background rounded-xl border border-border space-y-2.5">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
        Example {String(index + 1).padStart(2, '0')}
      </span>
      <DeleteButton
        onConfirm={() => onDelete(example.id)}
        variant="icon"
        size="sm"
        confirmLabel="Remove?"
        ariaLabel="Delete example"
      />
    </div>
    <div className="flex items-start gap-2.5">
      <div className="w-6 h-6 rounded-md bg-primary text-primary-foreground flex items-center justify-center flex-shrink-0 mt-1">
        <UserIcon className="w-3.5 h-3.5" />
      </div>
      <textarea
        value={example.user}
        onChange={(e) => onUpdate(example.id, 'user', e.target.value)}
        placeholder="User input example..."
        className="w-full bg-card border border-border rounded-lg p-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none resize-none"
        rows={2}
      />
    </div>
    <div className="flex items-start gap-2.5">
      <div className="w-6 h-6 rounded-md bg-muted border border-border text-foreground flex items-center justify-center flex-shrink-0 mt-1">
        <BotIcon className="w-3.5 h-3.5" />
      </div>
      <textarea
        value={example.model}
        onChange={(e) => onUpdate(example.id, 'model', e.target.value)}
        placeholder="Ideal assistant response..."
        className="w-full bg-card border border-border rounded-lg p-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none resize-none"
        rows={3}
      />
    </div>
  </div>
);

interface PromptEngineeringViewProps {
  conversation: Conversation;
  onUpdateModelConfig: (newConfig: ModelConfig) => void;
  apiKeys: ApiKeys;
  showToast: (options: Omit<ToastMessage, 'id'>) => void;
  activeModelId: ModelId;
}

export const PromptEngineeringView: React.FC<PromptEngineeringViewProps> = ({
  conversation,
  onUpdateModelConfig,
  apiKeys,
  showToast,
  activeModelId,
}) => {
  const defaultConfig: ModelConfig = useMemo(
    () =>
      conversation.modelConfig || {
        temperature: 0.7,
        topP: 0.95,
        topK: 40,
        systemInstruction: '',
        fewShotExamples: [],
      },
    [conversation.modelConfig]
  );

  const [config, setConfig] = useState<ModelConfig>(defaultConfig);
  const [testPrompt, setTestPrompt] = useState('');
  const [testResult, setTestResult] = useState<{
    response: string;
    stats: { latencyMs: number; promptTokens: number; completionTokens: number };
    groundedDocCount: number;
  } | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [copiedOutput, setCopiedOutput] = useState(false);
  const debounceTimeout = useRef<number | null>(null);

  useEffect(() => {
    setConfig(defaultConfig);
  }, [conversation.id, defaultConfig]);

  // Keep selectedDocs valid if documents are removed
  useEffect(() => {
    const validIds = new Set((conversation.ragDocuments || []).map((d) => d.id));
    setSelectedDocs((prev) => prev.filter((id) => validIds.has(id)));
  }, [conversation.ragDocuments]);

  const handleConfigChange = useCallback(
    (patch: Partial<ModelConfig>) => {
      setConfig((prev) => {
        const next = { ...prev, ...patch };
        if (debounceTimeout.current) window.clearTimeout(debounceTimeout.current);
        debounceTimeout.current = window.setTimeout(() => {
          onUpdateModelConfig(next);
        }, 650);
        return next;
      });
    },
    [onUpdateModelConfig]
  );

  const handleEnhancePrompt = async () => {
    if (!config.systemInstruction?.trim()) {
      showToast({ message: 'Enter a system prompt first before enhancing.', type: 'info' });
      return;
    }
    setIsEnhancing(true);
    let enhancedPrompt = '';
    try {
      await generateContentStream(
        [
          {
            id: 'enhancer',
            role: Role.User,
            content: [
              `Please enhance the following system prompt for a large language model. Make it clearer, more specific, and more effective. Return only the enhanced prompt text, without any preamble or explanation.\n\nPrompt:\n---\n${config.systemInstruction}`,
            ],
          },
        ],
        'gemini-4-hydrogen',
        apiKeys,
        (chunk) => {
          enhancedPrompt += chunk;
          setConfig((c) => ({ ...c, systemInstruction: enhancedPrompt }));
        },
        (err) => showToast({ message: formatErrorMessage(err), type: 'error' }),
        () => false,
        'direct',
        { temperature: 0.5, topP: 1, topK: 1, systemInstruction: 'You are a prompt engineering expert.' }
      );
      if (enhancedPrompt.trim()) {
        handleConfigChange({ systemInstruction: enhancedPrompt });
        showToast({ message: 'System prompt enhanced.', type: 'success' });
      }
    } catch (error) {
      showToast({ message: formatErrorMessage(error), type: 'error' });
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleRunTest = async () => {
    if (!testPrompt.trim()) {
      showToast({ message: 'Enter a test prompt to run the sandbox.', type: 'info' });
      return;
    }
    setIsTesting(true);
    setTestResult(null);

    try {
      // Wire selected RAG documents directly into effective test context
      const attachedDocs = (conversation.ragDocuments || []).filter(
        (doc) => selectedDocs.includes(doc.id) && doc.status === 'ready'
      );

      let effectiveConfig = config;
      let effectivePrompt = testPrompt.trim();

      if (attachedDocs.length > 0) {
        const docsBlock = attachedDocs
          .map((doc, idx) => {
            const excerpt = doc.content
              ? doc.content.slice(0, 12000)
              : `[Attached file: ${doc.name} (${doc.type || 'document'}, ${doc.size} bytes) — binary content not extracted]`;
            return `### Document ${idx + 1}: ${doc.name}\n${excerpt}`;
          })
          .join('\n\n');

        effectiveConfig = {
          ...config,
          systemInstruction: [
            config.systemInstruction?.trim(),
            'Use the following grounded Knowledge Base documents when answering the user prompt:',
            docsBlock,
          ]
            .filter(Boolean)
            .join('\n\n'),
        };
      }

      if (config.fewShotExamples && config.fewShotExamples.length > 0) {
        const validExamples = config.fewShotExamples.filter((ex) => ex.user.trim() && ex.model.trim());
        if (validExamples.length > 0) {
          const fewShotBlock = validExamples
            .map((ex, i) => `Example ${i + 1}:\nUser: ${ex.user.trim()}\nAssistant: ${ex.model.trim()}`)
            .join('\n\n');
          effectivePrompt = `${fewShotBlock}\n\nNow respond to:\nUser: ${effectivePrompt}`;
        }
      }

      const result = await generateTestResponse(effectivePrompt, activeModelId, effectiveConfig, apiKeys);
      setTestResult({ ...result, groundedDocCount: attachedDocs.length });
    } catch (error) {
      showToast({ message: formatErrorMessage(error), type: 'error' });
    } finally {
      setIsTesting(false);
    }
  };

  const handleUpdateExample = (id: string, field: 'user' | 'model', value: string) => {
    const updatedExamples = (config.fewShotExamples || []).map((ex) =>
      ex.id === id ? { ...ex, [field]: value } : ex
    );
    handleConfigChange({ fewShotExamples: updatedExamples });
  };

  const handleAddExample = () => {
    const newExample = { id: simpleUuid(), user: '', model: '' };
    handleConfigChange({ fewShotExamples: [...(config.fewShotExamples || []), newExample] });
  };

  const handleDeleteExample = (id: string) => {
    handleConfigChange({
      fewShotExamples: (config.fewShotExamples || []).filter((ex) => ex.id !== id),
    });
  };

  const handleCopyResult = () => {
    if (!testResult?.response) return;
    navigator.clipboard?.writeText(testResult.response).then(() => {
      setCopiedOutput(true);
      setTimeout(() => setCopiedOutput(false), 1600);
    }).catch(() => {});
  };

  const readyDocs = (conversation.ragDocuments || []).filter((d) => d.status === 'ready');

  return (
    <div className="flex-1 min-h-0 h-full bg-background overflow-y-auto scroll-pane overscroll-contain pb-safe">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-border">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              Prompt Studio
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Author system instructions, few-shot demonstrations, sampling parameters, and grounded test runs.
            </p>
          </div>
          <div className="text-xs font-mono text-muted-foreground">
            Active Model: <span className="text-foreground font-medium">{activeModelId}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Authoring */}
          <div className="lg:col-span-7 space-y-6">
            <StudioCard
              title="System Instruction"
              description="Defines persona, tone, constraints, and formatting rules for this conversation."
              actions={
                <button
                  type="button"
                  onClick={handleEnhancePrompt}
                  disabled={isEnhancing}
                  className="min-h-[34px] inline-flex items-center gap-1.5 bg-primary text-primary-foreground text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-primary/90 disabled:opacity-60 whitespace-nowrap transition-colors"
                >
                  {isEnhancing ? (
                    <SpinnerIcon className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <SparklesIcon className="w-3.5 h-3.5" />
                  )}
                  {isEnhancing ? (
                    <TextShimmer as="span">Enhancing...</TextShimmer>
                  ) : (
                    <span>Enhance</span>
                  )}
                </button>
              }
            >
              <textarea
                value={config.systemInstruction}
                onChange={(e) => handleConfigChange({ systemInstruction: e.target.value })}
                placeholder="e.g., You are a concise senior systems engineer. Answer with crisp bullet points and verified TypeScript examples."
                className="w-full bg-background border border-border rounded-xl px-3.5 py-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none resize-y min-h-[168px] leading-relaxed"
                rows={7}
              />
            </StudioCard>

            <StudioCard
              title="Few-Shot Examples"
              description="Supply input/output pairs to steer tone, structure, and edge-case formatting."
              actions={
                <span className="text-xs font-mono text-muted-foreground tabular-nums">
                  {(config.fewShotExamples || []).length} pair{(config.fewShotExamples || []).length === 1 ? '' : 's'}
                </span>
              }
            >
              {(config.fewShotExamples || []).length > 0 && (
                <div className="space-y-3">
                  {(config.fewShotExamples || []).map((ex, idx) => (
                    <FewShotExample
                      key={ex.id}
                      index={idx}
                      example={ex}
                      onUpdate={handleUpdateExample}
                      onDelete={handleDeleteExample}
                    />
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={handleAddExample}
                className="w-full min-h-[42px] flex items-center justify-center gap-2 border border-dashed border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground hover:bg-muted/40 transition-colors py-2 rounded-xl text-xs font-medium"
              >
                <PlusIcon className="w-4 h-4" />
                Add Few-Shot Pair
              </button>
            </StudioCard>
          </div>

          {/* Right 5 cols: Sandbox, Parameters, RAG Context */}
          <div className="lg:col-span-5 space-y-6">
            <StudioCard
              title="Test Sandbox"
              description="Run an isolated prompt against your current configuration and selected documents."
            >
              <textarea
                value={testPrompt}
                onChange={(e) => setTestPrompt(e.target.value)}
                placeholder="Enter a test user message..."
                className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none resize-y"
                rows={3}
              />
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] font-mono text-muted-foreground">
                  {selectedDocs.length > 0
                    ? `${selectedDocs.length} doc${selectedDocs.length === 1 ? '' : 's'} attached`
                    : 'No RAG docs attached'}
                </span>
                <button
                  type="button"
                  onClick={handleRunTest}
                  disabled={isTesting || !testPrompt.trim()}
                  className="min-h-[40px] px-4 inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground text-xs font-semibold rounded-lg hover:bg-primary/90 disabled:opacity-50 transition-colors"
                >
                  {isTesting ? (
                    <SpinnerIcon className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <PlayIcon className="w-3.5 h-3.5" />
                  )}
                  <span>{isTesting ? 'Running...' : 'Run Test'}</span>
                </button>
              </div>

              {isTesting && (
                <div className="py-3 text-center text-xs text-muted-foreground">
                  <TextShimmer as="span">Evaluating prompt against model...</TextShimmer>
                </div>
              )}

              {testResult && (
                <div className="border-t border-border pt-4 space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      Model Output
                      {testResult.groundedDocCount > 0 && (
                        <span className="ml-2 font-mono font-normal text-[11px] text-muted-foreground">
                          ({testResult.groundedDocCount} grounded doc{testResult.groundedDocCount === 1 ? '' : 's'})
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyResult}
                      className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {copiedOutput ? (
                        <CheckIcon className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <CopyIcon className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedOutput ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <div className="p-3.5 bg-background border border-border rounded-xl text-sm max-h-64 overflow-y-auto prose-custom">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{testResult.response}</ReactMarkdown>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/70 text-center">
                    <div>
                      <p className="text-sm font-mono font-semibold text-foreground">
                        <AnimatedCounter value={testResult.stats.latencyMs} suffix="ms" />
                      </p>
                      <p className="text-[11px] text-muted-foreground">Latency</p>
                    </div>
                    <div className="border-l border-border">
                      <p className="text-sm font-mono font-semibold text-foreground">
                        <AnimatedCounter value={testResult.stats.promptTokens} />
                      </p>
                      <p className="text-[11px] text-muted-foreground">Prompt tok</p>
                    </div>
                    <div className="border-l border-border">
                      <p className="text-sm font-mono font-semibold text-foreground">
                        <AnimatedCounter value={testResult.stats.completionTokens} />
                      </p>
                      <p className="text-[11px] text-muted-foreground">Output tok</p>
                    </div>
                  </div>
                </div>
              )}
            </StudioCard>

            <StudioCard title="Sampling Parameters">
              <Slider
                label="Temperature"
                value={config.temperature}
                onChange={(v) => handleConfigChange({ temperature: v })}
                tooltip="Controls randomness. Lower values are more deterministic."
              />
              <Slider
                label="Top P"
                value={config.topP}
                onChange={(v) => handleConfigChange({ topP: v })}
                tooltip="Nucleus sampling cumulative probability threshold."
              />
              <Slider
                label="Top K"
                value={config.topK}
                min={1}
                max={100}
                step={1}
                onChange={(v) => handleConfigChange({ topK: v })}
                tooltip="Limits token candidates to the top K choices."
              />
            </StudioCard>

            <StudioCard
              title="RAG Context Injection"
              description="Checked documents are injected directly into Test Sandbox runs."
              actions={
                readyDocs.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDocs(
                        selectedDocs.length === readyDocs.length ? [] : readyDocs.map((d) => d.id)
                      )
                    }
                    className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {selectedDocs.length === readyDocs.length ? 'Clear all' : 'Select all'}
                  </button>
                )
              }
            >
              <div className="max-h-48 overflow-y-auto space-y-2">
                {conversation.ragDocuments && conversation.ragDocuments.length > 0 ? (
                  conversation.ragDocuments.map((doc) => {
                    const checked = selectedDocs.includes(doc.id);
                    const disabled = doc.status !== 'ready';
                    return (
                      <label
                        key={doc.id}
                        className={`flex items-center gap-3 p-2.5 rounded-lg border text-sm cursor-pointer transition-colors ${
                          checked
                            ? 'bg-muted/70 border-foreground/30'
                            : 'bg-background border-border hover:bg-muted/40'
                        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() =>
                            setSelectedDocs((s) =>
                              s.includes(doc.id) ? s.filter((id) => id !== doc.id) : [...s, doc.id]
                            )
                          }
                          className="w-4 h-4 accent-primary flex-shrink-0"
                        />
                        <FileTextIcon className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-foreground truncate">{doc.name}</p>
                          <p className="text-[11px] font-mono text-muted-foreground">
                            {doc.content
                              ? `${doc.content.length.toLocaleString()} chars extracted`
                              : doc.status === 'ready'
                              ? 'Metadata ready'
                              : doc.status}
                          </p>
                        </div>
                      </label>
                    );
                  })
                ) : (
                  <p className="text-xs text-muted-foreground text-center py-4">
                    Upload files in Knowledge Base to ground sandbox test runs.
                  </p>
                )}
              </div>
            </StudioCard>
          </div>
        </div>
      </div>
    </div>
  );
};