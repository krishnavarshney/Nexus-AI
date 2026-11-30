import React, { useEffect, useRef, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  type Message,
  type ModelId,
  type ReasoningMode,
  Role,
  type ResponseVersion,
  type MCPTool,
  type RAGDocument,
  type PromptContext,
  type CanvasBlockType,
  type Conversation,
  type MemoryType,
  type ModelDefinition,
  type OrchestrationHarness,
  type Theme,
} from '../types';
import { ChatMessage } from './ChatMessage';
import { ChatInput } from './ChatInput';
import {
  ArrowDownIcon,
  PenSquareIcon,
  BarChart3Icon,
  BriefcaseIcon,
  RefreshCwIcon,
  MessageCircleIcon,
  BookText,
  Shrink,
  BrainCircuitIcon,
  SparklesIcon,
  EditIcon,
  CodeIcon,
  BracesIcon,
  WrenchIcon,
  CanvasIcon,
  UserIcon,
  CheckCircle2,
  SmileIcon,
  KeyRoundIcon,
} from './Icons';
import { SuggestionCard, type PromptSuggestion } from './SuggestionCard';
import { Tooltip } from './Sidebar';
import { getAllModels } from '../services/modelRegistry';
import { useSettingsContext } from '../contexts/AppContexts';
import { ScrollProgress } from './ui/rare';
import { ThinkingOrb } from 'thinking-orbs';

interface ChatViewProps {
  messages: Message[];
  onSendMessage: (prompt: string, attachment?: Message['attachment']) => void;
  onStartSuggestedPrompt?: (prompt: string) => void;
  isGenerating: boolean;
  isAnyGenerating: boolean;
  onStopGeneration: () => void;
  onRegenerate: (messageId: string, modelId: ModelId) => void;
  onEditMessage: (messageId: string, newContent: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onPinMessage: (content: string) => void;
  onAddToCanvas: (content: string, type: CanvasBlockType) => void;
  onAiMemorize: (content: string) => void;
  onAddMemory: (content: string, type: MemoryType) => void;
  onResponseChange: (messageId: string, modelId: ModelId, newIndex: number) => void;
  onOpenSearchResults: (sources: ResponseVersion['sources']) => void;
  onOpenContextViewer: (context: PromptContext, sources?: ResponseVersion['sources']) => void;
  onOpenTokenizer: (text: string) => void;
  onOpenHtmlPreview: (content: string) => void;
  activeModels: ModelId[];
  reasoningMode: ReasoningMode;
  setReasoningMode: (mode: ReasoningMode) => void;
  useRAG: boolean;
  setUseRAG: (useRAG: boolean) => void;
  ragDocuments: RAGDocument[];
  mcpTools: MCPTool[];
  activeMcpToolCount?: number;
  onOpenMcpSettings?: () => void;
  activeConversation: Conversation | null;
  onOpenModelSelector: () => void;
  userName: string;
  onUserVersionChange?: (messageId: string, newIndex: number) => void;
  allModels?: ModelDefinition[];
  orchestrationHarnesses?: OrchestrationHarness[];
  activeOrchestrator?: OrchestrationHarness | null;
  onSelectOrchestrator?: (harnessId: string | null) => void;
  onOpenOrchestratorStudio?: () => void;
}

const neutralColor = { from: '', to: '', icon: '' };

const allPrompts: PromptSuggestion[] = [
  { category: 'Engineering', icon: <WrenchIcon />, color: neutralColor, title: 'Optimize a slow SQL query', prompt: 'Analyze and optimize this slow PostgreSQL query:\n\nSELECT u.email, COUNT(o.id) FROM users u LEFT JOIN orders o ON LOWER(o.user_email) = LOWER(u.email) WHERE EXTRACT(YEAR FROM o.created_at) = 2026 GROUP BY u.email ORDER BY COUNT(o.id) DESC;' },
  { category: 'Synthesis', icon: <Shrink />, color: neutralColor, title: 'Summarize Q3 metrics & risks', prompt: 'Summarize the key findings, risks, and 3 concrete action items for a SaaS company whose Q3 ARR grew 18% to $4.2M, net retention dropped from 112% to 104%, and enterprise onboarding time increased from 14 to 23 days.' },
  { category: 'Web Development', icon: <BracesIcon />, color: neutralColor, title: 'Build an accessible React Modal', prompt: 'Generate the code for a reusable, accessible Modal component in React with TypeScript, keyboard focus trapping, and Escape key handling.' },
  { category: 'Strategy', icon: <BarChart3Icon />, color: neutralColor, title: 'Compare flagship smartphones', prompt: 'Create a structured comparison table for the latest iPhone and Google Pixel, focusing on camera system, battery life, on-device AI, and value.' },
  { category: 'Communication', icon: <MessageCircleIcon />, color: neutralColor, title: 'Draft a client timeline update', prompt: 'Draft a clear, candid email to an enterprise client explaining a 1-week milestone delay, proposing a revised delivery plan, and keeping confidence high.' },
  { category: 'Architecture', icon: <BrainCircuitIcon />, color: neutralColor, title: 'Explain quantum computing clearly', prompt: 'Explain quantum superposition, entanglement, and practical near-term use cases with crisp analogies and zero buzzwords.' },
  { category: 'Marketing', icon: <BriefcaseIcon />, color: neutralColor, title: 'Plan a launch campaign', prompt: 'Outline 5 high-leverage launch campaign ideas for a sustainable apparel brand with a lean growth budget.' },
  { category: 'Scripting', icon: <CodeIcon />, color: neutralColor, title: 'Write a resilient Python scraper', prompt: 'Write a clean Python script using httpx and BeautifulSoup to fetch and summarize front-page tech headlines with retries and rate limiting.' },
  { category: 'Writing', icon: <PenSquareIcon />, color: neutralColor, title: 'Draft a technical essay', prompt: 'Write a crisp, opinionated 600-word essay on why deterministic tool calling matters more than larger context windows in production AI agents.' },
  { category: 'Product', icon: <SparklesIcon />, color: neutralColor, title: 'Name a developer tool', prompt: 'Suggest 10 sharp, memorable names for a local-first AI code review CLI, grouped by naming style.' },
  { category: 'Workshops', icon: <EditIcon />, color: neutralColor, title: 'Outline a remote team workshop', prompt: 'Design a practical 90-minute workshop agenda on asynchronous decision-making for distributed engineering teams.' },
  { category: 'Business', icon: <CanvasIcon />, color: neutralColor, title: 'Build a business model canvas', prompt: 'Outline a concise business model canvas for a B2B developer observability platform.' },
  { category: 'Career', icon: <UserIcon />, color: neutralColor, title: 'Prepare for a negotiation', prompt: 'I am preparing for a Staff Engineer compensation negotiation. Give me a structured talking-point script and counter-offer framework.' },
  { category: 'Planning', icon: <CheckCircle2 />, color: neutralColor, title: 'Define quarterly SMART goals', prompt: 'Help me define three measurable SMART goals for improving system reliability and incident response over the next quarter.' },
  { category: 'Learning', icon: <BookText />, color: neutralColor, title: 'Create a 30-day ML study plan', prompt: 'Create a practical 4-week study plan with hands-on projects to go from strong TypeScript engineer to shipping RAG and evaluation pipelines.' },
  { category: 'Focus', icon: <SmileIcon />, color: neutralColor, title: 'Reset between deep work blocks', prompt: 'Give me a concise 3-minute cognitive reset routine to decompress between intense debugging sessions.' },
];

const analystPrompts: PromptSuggestion[] = [
  {
    category: 'Data Analysis',
    icon: <BarChart3Icon />,
    color: neutralColor,
    title: 'Analyze monthly sales trends',
    prompt: `Analyze the monthly sales trends from the following data and create a bar chart visualizing the sales per month.\n\n\`\`\`csv\nDate,Product,Sales\n2024-01-15,Widget A,1500\n2024-01-22,Widget B,2200\n2024-02-10,Widget A,1800\n2024-02-28,Widget C,3100\n2024-03-12,Widget B,2500\n2024-03-20,Widget A,2100\n2024-04-05,Widget C,3500\n\`\`\``,
  },
  {
    category: 'Data Analysis',
    icon: <BarChart3Icon />,
    color: neutralColor,
    title: 'Segment customers by spend',
    prompt: `Segment the following customers into 'High', 'Medium', and 'Low' spenders based on their total purchase amount. Provide a table with the segmentation.\n\n\`\`\`csv\nCustomerID,PurchaseAmount\n101,450\n102,120\n103,890\n104,50\n105,1500\n106,320\n107,75\n\`\`\``,
  },
  {
    category: 'Data Analysis',
    icon: <BarChart3Icon />,
    color: neutralColor,
    title: 'Find correlation in ad spend',
    prompt: `Find the correlation between 'AdSpend' and 'Revenue' from the data below. Explain the result.\n\n\`\`\`csv\nMonth,AdSpend,Revenue\nJan,5000,55000\nFeb,5500,60000\nMar,6200,68000\nApr,4800,51000\nMay,7000,78000\n\`\`\``,
  },
  {
    category: 'Data Analysis',
    icon: <BarChart3Icon />,
    color: neutralColor,
    title: 'Forecast next quarter sales',
    prompt: `Using the sales data below, perform a simple time series forecast for the next 3 months (Jul, Aug, Sep). Visualize the historical data and the forecast on a line chart.\n\n\`\`\`csv\nMonth,Sales\nJan,12000\nFeb,15000\nMar,14000\nApr,18000\nMay,21000\nJun,20000\n\`\`\``,
  },
];

const shuffleArray = <T,>(array: T[]): T[] => {
  const newArray = [...array];
  for (let i = newArray.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
  }
  return newArray;
};

export const ChatView: React.FC<ChatViewProps> = (props) => {
  const {
    messages,
    onSendMessage,
    onStartSuggestedPrompt,
    isGenerating,
    isAnyGenerating,
    onStopGeneration,
    onRegenerate,
    onEditMessage,
    onDeleteMessage,
    onPinMessage,
    onAddToCanvas,
    onAiMemorize,
    onAddMemory,
    onResponseChange,
    onOpenSearchResults,
    onOpenContextViewer,
    onOpenTokenizer,
    onOpenHtmlPreview,
    activeModels,
    reasoningMode,
    setReasoningMode,
    useRAG,
    setUseRAG,
    ragDocuments,
    mcpTools,
    activeMcpToolCount,
    onOpenMcpSettings,
    activeConversation,
    onOpenModelSelector,
    userName,
    onUserVersionChange,
    allModels: providedModels,
    orchestrationHarnesses,
    activeOrchestrator,
    onSelectOrchestrator,
    onOpenOrchestratorStudio,
  } = props;

  const { showSuggestionCards, autoScrollLock, theme } = useSettingsContext();

  const chatContainerRef = useRef<HTMLDivElement>(null);
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [shuffleTrigger, setShuffleTrigger] = useState(0);
  const isEmpty = messages.length === 0;

  const isDarkMode = useMemo(() => {
    const t: Theme = theme;
    if (t === 'auto') {
      return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return t === 'nexus' || t.endsWith('-dark');
  }, [theme]);

  const allModels = useMemo(
    () => (providedModels && providedModels.length > 0 ? providedModels : getAllModels([], '')),
    [providedModels]
  );

  const targetPrompts = useMemo(() => {
    if (!isEmpty) return [];
    const sourcePrompts = reasoningMode === 'analyst' ? analystPrompts : allPrompts;
    return shuffleArray(sourcePrompts).slice(0, 4);
  }, [isEmpty, shuffleTrigger, reasoningMode]);

  const scrollToBottom = (behavior: 'smooth' | 'auto' = 'smooth') => {
    const container = chatContainerRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior });
    }
  };

  useEffect(() => {
    if (isEmpty || autoScrollLock) return;
    const container = chatContainerRef.current;
    if (!container) return;

    const isAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 150;
    if (isAtBottom) {
      scrollToBottom('auto');
    } else {
      setIsScrolledUp(true);
    }
  }, [messages, isEmpty, autoScrollLock]);

  const handleScroll = () => {
    const container = chatContainerRef.current;
    if (container) {
      const atBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 16;
      setIsScrolledUp(!atBottom);
    }
  };

  const handleSuggestionClick = (prompt: string) => {
    if (onStartSuggestedPrompt) {
      onStartSuggestedPrompt(prompt);
    } else {
      onSendMessage(prompt);
    }
  };

  const needsSetup = activeModels.length === 0;
  const firstName = userName && userName !== 'User' ? userName.split(' ')[0] : '';

  const emptyState = needsSetup ? (
    <div className="flex flex-col items-center justify-center text-center max-w-md mx-auto py-8">
      <div className="w-12 h-12 rounded-xl border border-border bg-muted/40 flex items-center justify-center mb-5">
        <KeyRoundIcon className="w-5 h-5 text-foreground" />
      </div>
      <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">Select a model to begin</h1>
      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
        Choose one or more models from the catalog to start a conversation or compare outputs side-by-side.
      </p>
      <button
        type="button"
        onClick={onOpenModelSelector}
        className="mt-6 min-h-[42px] px-5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors text-sm font-semibold shadow-xs"
      >
        Choose Model
      </button>
    </div>
  ) : (
    <div className="flex flex-col items-center justify-center text-center max-w-3xl mx-auto w-full">
      <div className="mb-5 flex items-center justify-center">
        <ThinkingOrb
          state={
            reasoningMode === 'analyst'
              ? 'working'
              : reasoningMode === 'agentic'
                ? 'solving'
                : 'breathing'
          }
          size={64}
          theme={isDarkMode ? 'dark' : 'light'}
        />
      </div>

      <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
        {reasoningMode === 'analyst'
          ? 'Analyst Studio'
          : firstName
          ? `What are we working on, ${firstName}?`
          : 'What are we working on?'}
      </h1>

      <div className="flex items-center justify-center gap-2 mt-2 px-2">
        <p className="text-sm text-muted-foreground">
          {reasoningMode === 'analyst'
            ? 'Upload CSV or tabular data, or start with an analysis workflow below.'
            : 'Ask a question, invoke /tools, attach #docs, or launch a starter prompt.'}
        </p>
        {showSuggestionCards && (
          <Tooltip content="Shuffle starter prompts" side="right">
            <button
              type="button"
              onClick={() => setShuffleTrigger((t) => t + 1)}
              aria-label="Shuffle starter prompts"
              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors flex-shrink-0"
            >
              <RefreshCwIcon className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
        )}
      </div>

      {showSuggestionCards && (
        <div className="w-full mt-7 sm:mt-8">
          <div
            key={shuffleTrigger}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          >
            {targetPrompts.map((s, i) => (
              <SuggestionCard
                key={`${s.title}-${i}`}
                promptData={s}
                onClick={() => handleSuggestionClick(s.prompt)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full overflow-hidden bg-background relative">
      <div
        ref={chatContainerRef}
        className="w-full flex-1 min-h-0 overflow-y-auto scroll-pane overscroll-contain relative"
        onScroll={!isEmpty ? handleScroll : undefined}
      >
        {!isEmpty && <ScrollProgress containerRef={chatContainerRef} />}
        <div
          className={`max-w-3xl mx-auto px-4 sm:px-6 ${
            isEmpty ? 'min-h-full flex flex-col justify-center py-6 sm:py-10' : 'pt-4 pb-14 sm:py-7'
          }`}
        >
          {isEmpty ? (
            emptyState
          ) : (
            <div className="space-y-5 sm:space-y-6">
              {messages.map((msg, index) => (
                <ChatMessage
                  key={msg.id}
                  message={msg}
                  index={index}
                  isGenerating={isGenerating && index === messages.length - 1 && msg.role === Role.Model}
                  isLastMessage={index === messages.length - 1}
                  onRegenerate={onRegenerate}
                  onEditMessage={onEditMessage}
                  onDeleteMessage={onDeleteMessage}
                  onPinMessage={onPinMessage}
                  onAddToCanvas={onAddToCanvas}
                  onAiMemorize={onAiMemorize}
                  onResponseChange={onResponseChange}
                  onOpenSearchResults={onOpenSearchResults}
                  onOpenContextViewer={onOpenContextViewer}
                  onOpenHtmlPreview={onOpenHtmlPreview}
                  activeModels={activeModels}
                  allModels={allModels}
                  reasoningMode={reasoningMode}
                  userName={userName}
                  useRAG={useRAG}
                  onStopGeneration={onStopGeneration}
                  onSendMessage={onSendMessage}
                  onUserVersionChange={onUserVersionChange}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="relative flex-shrink-0">
        <AnimatePresence>
          {isScrolledUp && !isEmpty && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="absolute bottom-full inset-x-0 flex justify-center mb-2.5 z-20 pointer-events-none"
            >
              <button
                type="button"
                onClick={() => scrollToBottom()}
                aria-label="Jump to latest"
                title="Jump to latest"
                className="pointer-events-auto bg-card/95 border border-border rounded-full shadow-md min-w-[44px] min-h-[44px] w-11 h-11 sm:min-w-0 sm:min-h-[36px] sm:w-auto sm:h-auto sm:px-3.5 sm:py-1.5 text-xs font-medium text-foreground hover:bg-muted active:scale-95 transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <ArrowDownIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Jump to latest</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {!needsSetup && (
          <ChatInput
            onSendMessage={onSendMessage}
            isGenerating={isGenerating}
            isAnyGenerating={isAnyGenerating}
            onStopGeneration={onStopGeneration}
            reasoningMode={reasoningMode}
            setReasoningMode={setReasoningMode}
            useRAG={useRAG}
            setUseRAG={setUseRAG}
            ragDocuments={ragDocuments}
            mcpTools={mcpTools}
            activeMcpToolCount={activeMcpToolCount}
            onOpenMcpSettings={onOpenMcpSettings}
            messages={messages}
            onAddMemory={onAddMemory}
            onOpenTokenizer={onOpenTokenizer}
            activeConversation={activeConversation}
            onOpenContextViewer={onOpenContextViewer}
            orchestrationHarnesses={orchestrationHarnesses}
            activeOrchestrator={activeOrchestrator}
            onSelectOrchestrator={onSelectOrchestrator}
            onOpenOrchestratorStudio={onOpenOrchestratorStudio}
            allModels={allModels}
          />
        )}
      </div>
    </div>
  );
};