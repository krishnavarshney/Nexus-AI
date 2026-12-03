import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SlidersHorizontal, Layers, Check } from 'lucide-react';
import {
  SendIcon,
  StopIcon,
  BrainCircuitIcon,
  XIcon,
  FileUpIcon,
  TuneIcon,
  PaperclipIcon,
  ScanTextIcon,
  BarChart3Icon,
  FileIcon,
  EyeIcon,
  ServerIcon,
} from './Icons';
import {
  type ReasoningMode,
  type MCPTool,
  type RAGDocument,
  type Message,
  type PromptContext,
  type Conversation,
  Role,
  type MemoryType,
  type AgentCommand,
  type Tone,
  type OrchestrationHarness,
  type ModelDefinition,
} from '../types';
import { Tooltip } from './Sidebar';
import { ToolSelector } from './ToolSelector';
import { ContextSelector } from './ContextSelector';
import { AgentSelector } from './AgentSelector';
import { ToneSelector } from './ToneSelector';
import { CreateToneModal } from './CreateToneModal';
import { buildPromptContext } from '../hooks/useConversations';
import { estimateTokensForContext } from '../services/contextService';
import { encode } from 'gpt-tokenizer';
import { useSettingsContext, useToast } from '../contexts/AppContexts';
import { useTones } from '../hooks/useTones';
import { AnimatedCounter } from './ui/rare';
import { BorderBeam, type BorderBeamColorVariant } from 'border-beam';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { Button } from './ui/button';

const MAX_IMAGE_ATTACHMENT_BYTES = 8 * 1024 * 1024; // 8 MB

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read attached image'));
    reader.readAsDataURL(file);
  });
}

interface ChatInputProps {
  onSendMessage: (
    prompt: string,
    attachment?: { type: 'image' | 'file'; url: string; name?: string; size?: number },
    tone?: Tone
  ) => void;
  isGenerating: boolean;
  isAnyGenerating: boolean;
  onStopGeneration: () => void;
  reasoningMode: ReasoningMode;
  setReasoningMode: (mode: ReasoningMode) => void;
  useRAG: boolean;
  setUseRAG: (useRAG: boolean) => void;
  ragDocuments: RAGDocument[];
  mcpTools: MCPTool[];
  activeMcpToolCount?: number;
  onOpenMcpSettings?: () => void;
  messages: Message[];
  onAddMemory: (content: string, type: MemoryType) => void;
  onOpenTokenizer: (text: string) => void;
  activeConversation: Conversation | null;
  onOpenContextViewer: (context: PromptContext) => void;
  orchestrationHarnesses?: OrchestrationHarness[];
  activeOrchestrator?: OrchestrationHarness | null;
  onSelectOrchestrator?: (harnessId: string | null) => void;
  onOpenOrchestratorStudio?: () => void;
  allModels?: ModelDefinition[];
}

const ContextIndicator: React.FC<{
  activeConversation: Conversation;
  currentPrompt: string;
  useRAG: boolean;
  onOpen: (context: PromptContext) => void;
  userName: string;
  tone?: Tone;
  mcpTools?: MCPTool[];
}> = ({ activeConversation, currentPrompt, useRAG, onOpen, userName, tone, mcpTools }) => {
  const { context, tokenEstimates } = useMemo(() => {
    const tempUserMessage: Message = { id: 'temp-user-for-context', role: Role.User, content: [currentPrompt || ''] };
    const recentMessages = activeConversation.messages.slice(-8);
    const messagesForApi = [...recentMessages, tempUserMessage];

    const { promptContext } = buildPromptContext(
      activeConversation,
      messagesForApi,
      useRAG,
      false,
      userName,
      tone,
      mcpTools
    );
    const estimates = estimateTokensForContext(promptContext);
    return { context: promptContext, tokenEstimates: estimates };
  }, [activeConversation, currentPrompt, useRAG, userName, tone, mcpTools]);

  return (
    <Tooltip content="Inspect full prompt context" side="top" sideOffset={8}>
      <button
        type="button"
        onClick={() => onOpen(context)}
        className="inline-flex items-center gap-1.5 min-h-[32px] px-2 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors tabular-nums"
        aria-label="Open context viewer"
      >
        <TuneIcon className="w-3.5 h-3.5" />
        <AnimatedCounter value={tokenEstimates.Total} className="font-mono font-medium text-foreground" />
        <span className="hidden sm:inline">ctx</span>
      </button>
    </Tooltip>
  );
};

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
};

// Defined at module scope: declaring it inside ChatInput gave it a new identity on every
// render, so React remounted the button mid-click and the first click was dropped.
const ModeToggle: React.FC<{
  isActive: boolean;
  onClick: () => void;
  children: React.ReactNode;
  tooltip: string;
  disabled?: boolean;
}> = ({ isActive, onClick, children, tooltip, disabled }) => (
  <Tooltip content={tooltip} side="top" sideOffset={8}>
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 min-h-[34px] sm:min-h-[30px] px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors disabled:opacity-50 active:scale-[0.98] whitespace-nowrap shrink-0 ${
        isActive
          ? 'bg-primary text-primary-foreground border-primary'
          : 'bg-background hover:bg-muted text-muted-foreground hover:text-foreground border-border/80'
      }`}
    >
      {children}
    </button>
  </Tooltip>
);

export const ChatInput: React.FC<ChatInputProps> = ({
  onSendMessage,
  isGenerating,
  onStopGeneration,
  reasoningMode,
  setReasoningMode,
  useRAG,
  setUseRAG,
  ragDocuments,
  mcpTools,
  activeMcpToolCount = 0,
  onOpenMcpSettings,
  onAddMemory,
  onOpenTokenizer,
  activeConversation,
  onOpenContextViewer,
  orchestrationHarnesses = [],
  activeOrchestrator = null,
  onSelectOrchestrator,
  onOpenOrchestratorStudio,
  allModels = [],
}) => {
  const { enterToSend, userName, reasoningParsePdfAsImage, theme } = useSettingsContext();
  const { showToast } = useToast();
  const { tones, addCustomTone } = useTones();
  const [selectedTone, setSelectedTone] = useState<Tone>(tones[0]);
  const [isCreateToneModalOpen, setIsCreateToneModalOpen] = useState(false);
  const [isMobileTrayOpen, setIsMobileTrayOpen] = useState(false);
  const [isOrchestratorMenuOpen, setIsOrchestratorMenuOpen] = useState(false);
  const [isComposerFocused, setIsComposerFocused] = useState(false);

  const resolveModelLabel = useCallback(
    (id: string) => allModels.find((m) => m.id === id)?.name || id,
    [allModels]
  );

  const isDarkMode = useMemo(() => {
    if (theme === 'auto') {
      return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return theme === 'nexus' || theme.endsWith('-dark');
  }, [theme]);

  const beamVariant: BorderBeamColorVariant = isGenerating
    ? 'colorful'
    : reasoningMode === 'analyst'
      ? 'ocean'
      : reasoningMode === 'agentic'
        ? 'sunset'
        : 'colorful';

  const [prompt, setPrompt] = useState('');
  const [attachment, setAttachment] = useState<{ type: 'image' | 'file'; file: File; previewUrl: string } | null>(null);

  const isBeamBoosted = isGenerating || isComposerFocused || prompt.trim().length > 0;

  const [isToolSelectorOpen, setIsToolSelectorOpen] = useState(false);
  const [toolQuery, setToolQuery] = useState('');
  const [selectedToolIndex, setSelectedToolIndex] = useState(0);
  const [isContextSelectorOpen, setIsContextSelectorOpen] = useState(false);
  const [isAgentSelectorOpen, setIsAgentSelectorOpen] = useState(false);
  const [agentQuery, setAgentQuery] = useState('');
  const [selectedAgentCommandIndex, setSelectedAgentCommandIndex] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const highlighterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const exists = tones.find((t) => t.id === selectedTone.id);
    setSelectedTone(exists || tones[0]);
  }, [tones]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const rememberRegex = /^@(?:nexus|ai)\s+remember(?:\s+this)?:?\s+(.*)/is;
    const match = prompt.match(rememberRegex);

    if (match && match[1]) {
      const contentToRemember = match[1].trim();
      if (contentToRemember) {
        onAddMemory(contentToRemember, 'pinned');
        setPrompt('');
        setAttachment(null);
      }
    } else if (prompt.trim() || attachment) {
      const attachmentPayload = attachment
        ? { type: attachment.type, url: attachment.previewUrl, name: attachment.file.name, size: attachment.file.size }
        : undefined;

      if (attachment && attachment.file.type === 'application/pdf' && reasoningParsePdfAsImage) {
        showToast({ message: 'PDF will be processed as an image.', type: 'info' });
      }

      onSendMessage(prompt, attachmentPayload, selectedTone);
      setPrompt('');
      setAttachment(null);
      setIsMobileTrayOpen(false);
    }
  };

  const attachFileSafely = useCallback(
    async (file: File) => {
      const isImage = file.type.startsWith('image/');
      if (isImage) {
        if (file.size > MAX_IMAGE_ATTACHMENT_BYTES) {
          showToast({
            message: 'Image exceeds the 8 MB limit. Please choose a smaller image.',
            type: 'warning',
          });
          return;
        }
        try {
          const dataUrl = await readFileAsDataUrl(file);
          setAttachment({ type: 'image', file, previewUrl: dataUrl });
        } catch {
          showToast({ message: 'Could not read the selected image.', type: 'error' });
        }
        return;
      }
      setAttachment({ type: 'file', file, previewUrl: '' });
    },
    [showToast]
  );

  useEffect(() => {
    const textarea = textareaRef.current;
    const highlighter = highlighterRef.current;
    if (textarea && highlighter) {
      textarea.style.height = 'auto';
      highlighter.style.height = 'auto';
      const cappedHeight = Math.min(textarea.scrollHeight, 160);
      textarea.style.height = `${cappedHeight}px`;
      highlighter.style.height = `${cappedHeight}px`;
      highlighter.scrollTop = textarea.scrollTop;
    }
  }, [prompt]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void attachFileSafely(file);
    }
    e.target.value = '';
  };

  const handleToolSelect = useCallback(
    (tool: MCPTool) => {
      setPrompt(prompt.replace(/\/(\S*)$/, `/${tool.command} `));
      setIsToolSelectorOpen(false);
      textareaRef.current?.focus();
    },
    [prompt]
  );

  const handleContextSelect = useCallback(
    (tag: string) => {
      setPrompt(prompt.replace(/#\S*$/, tag));
      setIsContextSelectorOpen(false);
      textareaRef.current?.focus();
    },
    [prompt]
  );

  const handleAgentCommandSelect = useCallback(
    (command: AgentCommand) => {
      setPrompt(prompt.replace(/@\S*$/, `@nexus ${command.command}: `));
      setIsAgentSelectorOpen(false);
      textareaRef.current?.focus();
    },
    [prompt]
  );

  const handlePromptChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setPrompt(value);
    const cursorPosition = e.target.selectionStart;
    const textBeforeCursor = value.substring(0, cursorPosition);

    const toolTriggerMatch = textBeforeCursor.match(/\/(\S*)$/);
    if (toolTriggerMatch) {
      setIsToolSelectorOpen(true);
      setToolQuery(toolTriggerMatch[1]);
      setSelectedToolIndex(0);
      setIsContextSelectorOpen(false);
      setIsAgentSelectorOpen(false);
      return;
    } else {
      setIsToolSelectorOpen(false);
    }

    const agentTriggerMatch = textBeforeCursor.match(/@(\S*)$/);
    if (agentTriggerMatch) {
      setIsAgentSelectorOpen(true);
      setAgentQuery(agentTriggerMatch[1]);
      setSelectedAgentCommandIndex(0);
      setIsToolSelectorOpen(false);
      setIsContextSelectorOpen(false);
      return;
    } else {
      setIsAgentSelectorOpen(false);
    }

    const contextTriggerMatch = textBeforeCursor.match(/#(\S*)$/);
    if (contextTriggerMatch) {
      setIsContextSelectorOpen(true);
      setIsToolSelectorOpen(false);
      setIsAgentSelectorOpen(false);
    } else {
      setIsContextSelectorOpen(false);
    }
  };

  const agentCommands: AgentCommand[] = useMemo(
    () => [
      {
        id: 'nexus-remember',
        command: 'remember',
        description: "Adds content to the conversation's pinned memory.",
        agent: { name: 'Nexus AI Agent', icon: <BrainCircuitIcon className="w-4 h-4" /> },
      },
    ],
    []
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (isToolSelectorOpen) {
      const filteredTools = mcpTools.filter(
        (t) =>
          t.command.toLowerCase().includes(toolQuery.toLowerCase()) ||
          t.description.toLowerCase().includes(toolQuery.toLowerCase())
      );
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedToolIndex((p) => (p + 1) % Math.max(1, filteredTools.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedToolIndex((p) => (p - 1 + Math.max(1, filteredTools.length)) % Math.max(1, filteredTools.length));
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        if (filteredTools[selectedToolIndex]) handleToolSelect(filteredTools[selectedToolIndex]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setIsToolSelectorOpen(false);
      }
    } else if (isAgentSelectorOpen) {
      const filteredCommands = agentCommands.filter((c) => c.command.toLowerCase().includes(agentQuery.toLowerCase()));
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedAgentCommandIndex((p) => (p + 1) % Math.max(1, filteredCommands.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedAgentCommandIndex((p) => (p - 1 + Math.max(1, filteredCommands.length)) % Math.max(1, filteredCommands.length));
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        if (filteredCommands[selectedAgentCommandIndex]) handleAgentCommandSelect(filteredCommands[selectedAgentCommandIndex]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setIsAgentSelectorOpen(false);
      }
    } else if (isContextSelectorOpen) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsContextSelectorOpen(false);
      }
    } else if (e.key === 'Enter' && !e.shiftKey && enterToSend) {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (e.clipboardData.files.length > 0) {
      e.preventDefault();
      const file = e.clipboardData.files[0];
      if (file) {
        void attachFileSafely(file);
      }
      return;
    }

    const pastedText = e.clipboardData.getData('text');
    if (pastedText.length > 2000) {
      e.preventDefault();
      const textFile = new File([pastedText], 'pasted_text.txt', { type: 'text/plain' });
      setAttachment({ type: 'file', file: textFile, previewUrl: '' });
      showToast({
        type: 'info',
        message: 'Long pasted text attached as pasted_text.txt.',
      });
    }
  };

  const ragDocumentCount = ragDocuments.filter((d) => d.status === 'ready').length;
  const promptTokenCount = useMemo(() => {
    try {
      return encode(prompt || '').length;
    } catch {
      return Math.ceil((prompt || '').length / 4);
    }
  }, [prompt]);

  const activeModesCount =
    (useRAG ? 1 : 0) +
    (reasoningMode !== 'direct' ? 1 : 0) +
    (activeMcpToolCount > 0 ? 1 : 0);

  const renderHighlightedPrompt = useMemo(() => {
    const rememberRegex = /^((?:@(?:nexus|ai)\s+remember:?))\s*(.*)/is;
    const match = prompt.match(rememberRegex);
    let commandPart = '';
    let spacePart = '';
    let contentPart = prompt;

    if (match) {
      commandPart = match[1];
      contentPart = match[2];
      spacePart = prompt.substring(commandPart.length, prompt.length - contentPart.length);
    }

    return (
      <>
        <span className={commandPart ? 'text-foreground bg-muted rounded px-0.5 font-medium' : ''}>{commandPart}</span>
        <span>{spacePart}</span>
        <span className={commandPart ? 'text-amber-600 dark:text-amber-400' : ''}>{contentPart}</span>
      </>
    );
  }, [prompt]);


  const modeControls = (
    <>
      <ToneSelector
        selectedTone={selectedTone}
        tones={tones}
        onSelectTone={setSelectedTone}
        onCreateTone={() => setIsCreateToneModalOpen(true)}
      />
      <ModeToggle
        isActive={useRAG}
        onClick={() => setUseRAG(!useRAG)}
        tooltip={useRAG ? 'Disable Web & Docs grounding' : 'Enable Web & Docs grounding'}
      >
        <FileUpIcon className="w-3.5 h-3.5" />
        <span>Web & Docs</span>
        {ragDocumentCount > 0 && <span className="font-mono text-[11px] opacity-80">{ragDocumentCount}</span>}
      </ModeToggle>
      <ModeToggle
        isActive={reasoningMode === 'agentic'}
        onClick={() => setReasoningMode(reasoningMode === 'agentic' ? 'direct' : 'agentic')}
        tooltip="Multi-step agentic reasoning"
      >
        <BrainCircuitIcon className="w-3.5 h-3.5" />
        <span>Reasoning</span>
      </ModeToggle>
      <ModeToggle
        isActive={reasoningMode === 'analyst'}
        onClick={() => setReasoningMode(reasoningMode === 'analyst' ? 'direct' : 'analyst')}
        tooltip="Structured data analyst mode"
      >
        <BarChart3Icon className="w-3.5 h-3.5" />
        <span>Analyst</span>
      </ModeToggle>
      {onSelectOrchestrator && (
        <Popover open={isOrchestratorMenuOpen} onOpenChange={setIsOrchestratorMenuOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={`inline-flex items-center justify-center gap-1.5 min-h-[34px] sm:min-h-[30px] px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeOrchestrator
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background hover:bg-muted text-muted-foreground hover:text-foreground border-border/80'
              }`}
              title={
                activeOrchestrator
                  ? `Orchestrator active: ${activeOrchestrator.name}`
                  : 'Route chat through a multi-model Orchestration Harness'
              }
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{activeOrchestrator ? activeOrchestrator.name : 'Orchestrator'}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" side="top" sideOffset={8} className="w-80 p-2">
            <div className="px-2 py-1.5 border-b border-border/60 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Orchestration Harness
              </span>
              {onOpenOrchestratorStudio && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => {
                    setIsOrchestratorMenuOpen(false);
                    onOpenOrchestratorStudio();
                  }}
                  className="h-auto p-0 text-xs"
                >
                  Configure
                </Button>
              )}
            </div>

            <div className="py-1 space-y-0.5 max-h-64 overflow-y-auto scroll-pane">
              <button
                type="button"
                onClick={() => {
                  onSelectOrchestrator(null);
                  setIsOrchestratorMenuOpen(false);
                }}
                className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors min-h-[38px] cursor-pointer ${
                  !activeOrchestrator
                    ? 'bg-accent text-accent-foreground font-medium'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                }`}
              >
                <span>Off (Direct single model)</span>
                {!activeOrchestrator && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>

              {orchestrationHarnesses.map((h) => {
                const selected = activeOrchestrator?.id === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      onSelectOrchestrator(h.id);
                      setIsOrchestratorMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-start justify-between gap-2 transition-colors min-h-[42px] cursor-pointer ${
                      selected
                        ? 'bg-primary/10 text-foreground font-medium'
                        : 'text-foreground hover:bg-accent/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{h.name}</div>
                      <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {resolveModelLabel(h.plannerModelId)} → {resolveModelLabel(h.executorModelId)}
                        {h.enableReviewPhase ? ` → ${resolveModelLabel(h.reviewerModelId)}` : ''}
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 shrink-0 text-primary mt-0.5" />}
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
      )}
      {onOpenMcpSettings && (
        <ModeToggle
          isActive={activeMcpToolCount > 0}
          onClick={onOpenMcpSettings}
          tooltip={
            activeMcpToolCount > 0
              ? `${activeMcpToolCount} MCP tool${activeMcpToolCount === 1 ? '' : 's'} active`
              : 'Configure MCP Agent Tools'
          }
        >
          <ServerIcon className="w-3.5 h-3.5" />
          <span>MCP</span>
          {activeMcpToolCount > 0 && <span className="font-mono text-[11px] opacity-80">{activeMcpToolCount}</span>}
        </ModeToggle>
      )}
    </>
  );

  const handleCreateTone = (name: string, description: string, instruction: string) => {
    addCustomTone(name, description, instruction);
    showToast({ message: `Tone "${name}" created.`, type: 'success' });
  };

  return (
    <div className="w-full pb-safe bg-background/95 backdrop-blur-md">
      <CreateToneModal
        isOpen={isCreateToneModalOpen}
        onClose={() => setIsCreateToneModalOpen(false)}
        onSave={handleCreateTone}
      />

      <div className="max-w-3xl mx-auto px-2.5 py-2 sm:px-4 sm:py-3">
        <div
          className="relative"
          onFocus={() => setIsComposerFocused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setIsComposerFocused(false);
            }
          }}
        >
          <ToolSelector
            isOpen={isToolSelectorOpen}
            tools={mcpTools}
            filter={toolQuery}
            onSelect={handleToolSelect}
            onClose={() => setIsToolSelectorOpen(false)}
            selectedIndex={selectedToolIndex}
            setSelectedIndex={setSelectedToolIndex}
          />
          <ContextSelector
            isOpen={isContextSelectorOpen}
            documents={ragDocuments}
            onSelect={handleContextSelect}
            onClose={() => setIsContextSelectorOpen(false)}
          />
          <AgentSelector
            isOpen={isAgentSelectorOpen}
            commands={agentCommands}
            filter={agentQuery}
            onSelect={handleAgentCommandSelect}
            onClose={() => setIsAgentSelectorOpen(false)}
            selectedIndex={selectedAgentCommandIndex}
            setSelectedIndex={setSelectedAgentCommandIndex}
          />

          {/* Orchestrator menu now uses Radix Popover anchored to the mode toggle */}

          <BorderBeam
            size="md"
            borderRadius={16}
            colorVariant={beamVariant}
            strength={isGenerating ? 1 : isBeamBoosted ? 0.95 : 0.78}
            brightness={isDarkMode ? 1.55 : 1.35}
            saturation={1.45}
            glowSize={1.35}
            duration={isGenerating ? 1.7 : isBeamBoosted ? 2.5 : 3.8}
            active={true}
            theme={isDarkMode ? 'dark' : 'light'}
            css={`[data-beam="{id}"] { overflow: visible; } [data-beam="{id}"]::after { padding: 2px; }`}
            className="w-full"
            style={{
              display: 'block',
              width: '100%',
              '--beam-stroke-opacity': isDarkMode ? 3.2 : 4.5,
              '--beam-inner-opacity': isDarkMode ? 1.5 : 1.8,
              '--beam-bloom-opacity': isDarkMode ? 2.0 : 2.2,
            } as React.CSSProperties}
          >
            <div className="relative rounded-2xl border border-border/80 bg-card shadow-sm transition-colors">

          {activeOrchestrator && (
            <div className="px-3.5 py-2 border-b border-border/70 bg-blue-500/[0.06] flex items-center justify-between gap-2 rounded-t-2xl">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <Layers className="w-3 h-3" />
                </span>
                <div className="min-w-0 text-xs flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold text-foreground truncate">{activeOrchestrator.name}</span>
                  <span className="text-muted-foreground hidden sm:inline">·</span>
                  <span className="text-[11px] text-muted-foreground truncate hidden sm:inline">
                    {resolveModelLabel(activeOrchestrator.plannerModelId)} → {resolveModelLabel(activeOrchestrator.executorModelId)}
                    {activeOrchestrator.enableReviewPhase
                      ? ` → ${resolveModelLabel(activeOrchestrator.reviewerModelId)}`
                      : ''}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onOpenOrchestratorStudio && (
                  <button
                    type="button"
                    onClick={onOpenOrchestratorStudio}
                    className="px-2 py-1 rounded-md text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 transition-colors"
                  >
                    Edit
                  </button>
                )}
                {onSelectOrchestrator && (
                  <button
                    type="button"
                    onClick={() => onSelectOrchestrator(null)}
                    aria-label="Disable orchestrator harness"
                    className="min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  >
                    <XIcon className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {attachment && (
            <div className="px-3.5 py-2.5 border-b border-border flex items-center justify-between gap-3">
              {attachment.type === 'image' ? (
                <img src={attachment.previewUrl} alt="Preview" className="w-12 h-12 object-cover rounded-lg border border-border flex-shrink-0" />
              ) : (
                <div className="w-12 h-12 bg-muted rounded-lg border border-border flex items-center justify-center flex-shrink-0">
                  <FileIcon className="w-5 h-5 text-muted-foreground" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-medium text-foreground truncate">{attachment.file.name}</p>
                  {attachment.file.type === 'application/pdf' && reasoningParsePdfAsImage && (
                    <EyeIcon className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                  )}
                </div>
                <p className="text-[11px] font-mono text-muted-foreground tabular-nums">{formatFileSize(attachment.file.size)}</p>
              </div>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                aria-label="Remove attachment"
                className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Mobile Expandable Modes Tray */}
          <AnimatePresence initial={false}>
            {isMobileTrayOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="sm:hidden overflow-hidden border-b border-border bg-muted/20"
              >
                <div className="p-2.5 flex flex-wrap gap-1.5">{modeControls}</div>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="px-2 py-1.5 sm:px-3 sm:py-2 flex items-end gap-1.5 sm:gap-2">
            <div className="flex-shrink-0 pb-0.5">
              <Tooltip content="Attach file" side="top" sideOffset={8}>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Attach file"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                >
                  <PaperclipIcon className="w-4 h-4" />
                </button>
              </Tooltip>
              <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
            </div>

            <div className="relative flex-1 min-w-0">
              <div
                ref={highlighterRef}
                className="absolute inset-0 py-2.5 px-1.5 sm:px-2 text-sm sm:text-[15px] leading-relaxed bg-transparent pointer-events-none whitespace-pre-wrap overflow-hidden font-sans break-words max-h-40"
                style={{ minHeight: '44px' }}
              >
                {renderHighlightedPrompt}
              </div>
              <textarea
                ref={textareaRef}
                value={prompt}
                onChange={handlePromptChange}
                onScroll={(e) => {
                  if (highlighterRef.current) highlighterRef.current.scrollTop = e.currentTarget.scrollTop;
                }}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                placeholder="Ask anything... (/ tools, # docs, @ memory)"
                className="w-full bg-transparent py-2.5 px-1.5 sm:px-2 resize-none focus:ring-0 focus:outline-none border-none text-sm sm:text-[15px] leading-relaxed text-transparent caret-foreground font-sans whitespace-pre-wrap break-words max-h-40 overflow-y-auto"
                rows={1}
                style={{ minHeight: '44px' }}
              />
            </div>

            <div className="flex-shrink-0 pb-0.5">
              {isGenerating ? (
                <Tooltip content="Stop generation" side="top" sideOffset={8}>
                  <button
                    type="button"
                    onClick={onStopGeneration}
                    aria-label="Stop generation"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center bg-red-600 text-white rounded-lg hover:bg-red-700 transition-all active:scale-95"
                  >
                    <StopIcon className="w-4 h-4" />
                  </button>
                </Tooltip>
              ) : (
                <Tooltip content="Send message" side="top" sideOffset={8}>
                  <button
                    type="submit"
                    disabled={!prompt.trim() && !attachment}
                    aria-label="Send message"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground transition-all active:scale-95"
                  >
                    <SendIcon className="w-4 h-4" />
                  </button>
                </Tooltip>
              )}
            </div>
          </form>

          {/* Footer Toolbar — Spacious Desktop + Clean Compact Mobile */}
          <div className="flex items-center justify-between gap-2 px-2.5 sm:px-3.5 pb-2 pt-1 border-t border-border/60">
            {/* Desktop full mode row */}
            <div className="hidden sm:flex items-center gap-1.5 flex-wrap">{modeControls}</div>

            {/* Mobile compact Modes drawer button */}
            <div className="flex sm:hidden items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsMobileTrayOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-lg border text-xs font-medium transition-colors ${
                  isMobileTrayOpen || activeModesCount > 0
                    ? 'bg-muted text-foreground border-border'
                    : 'bg-background text-muted-foreground border-border/70'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Modes</span>
                {activeModesCount > 0 && (
                  <span className="inline-flex items-center justify-center w-4 h-4 rounded bg-primary text-primary-foreground text-[10px] font-mono font-semibold">
                    {activeModesCount}
                  </span>
                )}
              </button>
              {reasoningMode !== 'direct' && (
                <span className="text-[11px] font-mono text-muted-foreground capitalize">
                  {reasoningMode}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              {activeConversation && (
                <ContextIndicator
                  activeConversation={activeConversation}
                  currentPrompt={prompt}
                  useRAG={useRAG}
                  onOpen={onOpenContextViewer}
                  userName={userName}
                  tone={selectedTone}
                  mcpTools={mcpTools}
                />
              )}
              <Tooltip content="Prompt token breakdown" side="top" sideOffset={8}>
                <button
                  type="button"
                  onClick={() => onOpenTokenizer(prompt)}
                  className="inline-flex items-center gap-1 min-h-[32px] px-1.5 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors tabular-nums"
                >
                  <ScanTextIcon className="w-3.5 h-3.5" />
                  <AnimatedCounter value={promptTokenCount} className="font-mono" />
                </button>
              </Tooltip>
            </div>
          </div>
          </div>
          </BorderBeam>
        </div>
      </div>
    </div>
  );
};