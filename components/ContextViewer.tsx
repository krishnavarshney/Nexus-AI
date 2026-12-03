import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { motion, AnimatePresence } from 'framer-motion';
import { type PromptContext, type Message, Role, type ResponseVersion } from '../types';
import {
  BotIcon,
  BrainCircuitIcon,
  PinIcon,
  MessageSquareIcon,
  FileUpIcon,
  PlugZapIcon,
  UserIcon,
  ChevronDown,
  TuneIcon,
  SearchIcon,
} from './Icons';
import { estimateTokensForContext } from '../services/contextService';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from './ui/sheet';
import { Badge } from './ui/badge';
import { SlidingNumber } from './ui/animate-ui';

interface ContextViewerProps {
  data: PromptContext | null;
  sources?: ResponseVersion['sources'];
  onClose: () => void;
}

const getSafeSourceMeta = (rawUrl: string): { safeHref: string | null; host: string } => {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '');
    const safeHref =
      parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
    return { safeHref, host };
  } catch {
    return { safeHref: null, host: rawUrl };
  }
};

const TokenDonutChart: React.FC<{
  tokenEstimates: Record<string, number> & { Total: number };
  hoveredSegment: string | null;
  onHoverSegment: (name: string | null) => void;
}> = ({ tokenEstimates, hoveredSegment, onHoverSegment }) => {
  const total = tokenEstimates.Total || 1;
  const radius = 58;
  const strokeWidth = 12;
  const innerRadius = radius - strokeWidth / 2;
  const circumference = 2 * Math.PI * innerRadius;

  const colors: Record<string, string> = {
    'System Instructions': 'stroke-purple-500',
    'Long-Term Memory': 'stroke-blue-500',
    'Pinned Memories': 'stroke-amber-500',
    'Short-Term Memory': 'stroke-emerald-500',
    'Retrieved Documents': 'stroke-sky-500',
    'Tool Definitions': 'stroke-rose-500',
    'Current Prompt': 'stroke-pink-500',
  };

  const segments = useMemo(() => {
    let accumulatedPercentage = 0;
    return Object.entries(tokenEstimates)
      .filter(([key, value]) => key !== 'Total' && typeof value === 'number' && value > 0)
      .map(([key, value]) => {
        const percentage = (Number(value) / total) * 100;
        const segment = {
          name: key,
          value,
          percentage,
          color: colors[key] || 'stroke-muted-foreground',
          offset: (accumulatedPercentage / 100) * circumference,
        };
        accumulatedPercentage += percentage;
        return segment;
      });
  }, [tokenEstimates, total, circumference]);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6 p-4 bg-muted/35 rounded-xl border border-border/70">
      <div className="relative w-36 h-36 flex-shrink-0">
        <svg viewBox="0 0 140 140" className="transform -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={innerRadius}
            fill="transparent"
            strokeWidth={strokeWidth}
            className="stroke-border/60"
          />
          {segments.map((seg) => (
            <circle
              key={seg.name}
              cx="70"
              cy="70"
              r={innerRadius}
              fill="transparent"
              strokeWidth={strokeWidth}
              className={`${seg.color} transition-transform duration-200 cursor-pointer`}
              strokeDasharray={`${(seg.percentage / 100) * circumference} ${circumference}`}
              strokeDashoffset={-seg.offset}
              strokeLinecap="round"
              onMouseEnter={() => onHoverSegment(seg.name)}
              onMouseLeave={() => onHoverSegment(null)}
              style={{
                transformOrigin: 'center center',
                transform: hoveredSegment === seg.name ? 'scale(1.04)' : 'scale(1)',
              }}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <SlidingNumber
            value={tokenEstimates.Total}
            className="text-2xl font-bold text-foreground"
          />
          <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Tokens
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs w-full">
        {segments.map((s) => (
          <div
            key={s.name}
            className={`flex items-center justify-between gap-2 cursor-pointer px-2 py-1 rounded-md transition-colors ${
              hoveredSegment === s.name ? 'bg-accent' : 'hover:bg-accent/50'
            }`}
            onMouseEnter={() => onHoverSegment(s.name)}
            onMouseLeave={() => onHoverSegment(null)}
          >
            <div className="flex items-center gap-2 overflow-hidden">
              <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${s.color.replace('stroke-', 'bg-')}`} />
              <span className="text-muted-foreground truncate">{s.name}</span>
            </div>
            <span className="font-mono font-medium text-foreground ml-auto shrink-0 tabular-nums">
              {s.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

const CodeBlock: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <pre className={`bg-muted/60 p-3 rounded-lg overflow-x-auto border border-border/50 ${className}`}>
    <code className="text-foreground whitespace-pre-wrap text-xs font-mono">{children}</code>
  </pre>
);

const MessageDisplay: React.FC<{ message: Message }> = ({ message }) => (
  <div className="flex items-start gap-2.5 my-2.5">
    <div
      className={`shrink-0 size-6 rounded-full flex items-center justify-center ${
        message.role === Role.User ? 'bg-accent' : 'bg-primary/15'
      }`}
    >
      {message.role === Role.User ? (
        <UserIcon className="w-3.5 h-3.5 text-accent-foreground" />
      ) : (
        <BotIcon className="w-3.5 h-3.5 text-primary" />
      )}
    </div>
    <div className="prose-custom prose-sm text-muted-foreground max-w-none pt-0.5 text-xs">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content.join('\n')}</ReactMarkdown>
    </div>
  </div>
);

const CollapsibleSection: React.FC<{
  title: string;
  icon: React.ReactNode;
  isHighlighted: boolean;
  tokenCount?: number;
  children: React.ReactNode;
}> = ({ title, icon, isHighlighted, tokenCount, children }) => {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <div
      className={`border rounded-xl transition-colors overflow-hidden ${
        isHighlighted ? 'bg-primary/5 border-primary/40' : 'bg-background/60 border-border/80'
      }`}
    >
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-foreground hover:bg-accent/50 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 font-semibold">
          {icon}
          <span>{title}</span>
          {typeof tokenCount === 'number' && tokenCount > 0 && (
            <Badge variant="muted" className="text-[10px] tabular-nums">
              {tokenCount} tok
            </Badge>
          )}
        </div>
        <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="content"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="p-3.5 border-t border-border/70">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const ContextViewer: React.FC<ContextViewerProps> = ({ data, sources, onClose }) => {
  const tokenEstimates = useMemo(() => (data ? estimateTokensForContext(data) : null), [data]);
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);

  const sections = useMemo(() => {
    if (!data) return [];
    return [
      {
        name: 'System Instructions',
        icon: <BotIcon className="w-4 h-4" />,
        content: data.systemInstruction,
        isVisible: !!data.systemInstruction,
      },
      {
        name: 'Long-Term Memory',
        icon: <BrainCircuitIcon className="w-4 h-4" />,
        content: data.longTermSummary,
        isVisible: !!data.longTermSummary,
      },
      {
        name: 'Pinned Memories',
        icon: <PinIcon className="w-4 h-4" />,
        content: data.pinnedMemories?.join('\n- '),
        isVisible: (data.pinnedMemories?.length || 0) > 0,
      },
      {
        name: 'Short-Term Memory',
        icon: <MessageSquareIcon className="w-4 h-4" />,
        content: data.shortTermHistory,
        isVisible: data.shortTermHistory.length > 0,
      },
      {
        name: 'Retrieved Documents',
        icon: <FileUpIcon className="w-4 h-4" />,
        content: data.retrievedDocuments,
        isVisible: (data.retrievedDocuments?.length || 0) > 0,
      },
      {
        name: 'Tool Definitions',
        icon: <PlugZapIcon className="w-4 h-4" />,
        content: data.usedTools,
        isVisible: (data.usedTools?.length || 0) > 0,
      },
      {
        name: 'Web Search Results',
        icon: <SearchIcon className="w-4 h-4" />,
        content: sources,
        isVisible: (sources?.length || 0) > 0,
      },
      {
        name: 'Current Prompt',
        icon: <UserIcon className="w-4 h-4" />,
        content: data.finalUserPrompt,
        isVisible: !!data.finalUserPrompt,
      },
    ];
  }, [data, sources]);

  return (
    <Sheet
      open={Boolean(data)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent side="right" className="sm:max-w-2xl p-0 gap-0">
        <SheetHeader className="pr-12">
          <SheetTitle className="flex items-center gap-2">
            <TuneIcon className="w-4 h-4 text-primary" />
            Prompt Context Inspector
          </SheetTitle>
          <SheetDescription>
            Full token budget breakdown sent to the active model for this turn.
          </SheetDescription>
        </SheetHeader>

        {data && tokenEstimates && (
          <div className="flex-1 overflow-y-auto p-5 space-y-4 scroll-pane">
            <TokenDonutChart
              tokenEstimates={tokenEstimates}
              hoveredSegment={hoveredSegment}
              onHoverSegment={setHoveredSegment}
            />

            {sections
              .filter((s) => s.isVisible)
              .map((section) => (
                <CollapsibleSection
                  key={section.name}
                  title={section.name}
                  icon={section.icon}
                  tokenCount={tokenEstimates[section.name]}
                  isHighlighted={hoveredSegment === section.name}
                >
                  {(() => {
                    if (section.name === 'Short-Term Memory') {
                      return (
                        <div className="p-2 border border-border/70 rounded-lg max-h-80 overflow-y-auto scroll-pane">
                          {(section.content as Message[]).map((m) => (
                            <MessageDisplay key={m.id} message={m} />
                          ))}
                        </div>
                      );
                    }
                    if (section.name === 'Retrieved Documents') {
                      return (section.content as NonNullable<PromptContext['retrievedDocuments']>).map(
                        (doc, i) => (
                          <div key={i} className="mb-2 last:mb-0">
                            <p className="font-semibold text-foreground text-xs mb-1">{doc.name}</p>
                            <CodeBlock>{doc.content}</CodeBlock>
                          </div>
                        )
                      );
                    }
                    if (section.name === 'Tool Definitions') {
                      return (section.content as NonNullable<PromptContext['usedTools']>).map(
                        (tool, i) => (
                          <div key={i} className="mb-2 last:mb-0 text-xs">
                            <p className="font-semibold text-foreground">{tool.name}</p>
                            <p className="text-muted-foreground">{tool.description}</p>
                          </div>
                        )
                      );
                    }
                    if (section.name === 'Web Search Results') {
                      return (
                        <div className="space-y-2">
                          {(section.content as NonNullable<ResponseVersion['sources']>).map(
                            (source, i) => {
                              const { safeHref, host } = getSafeSourceMeta(source.url);
                              return safeHref ? (
                                <a
                                  href={safeHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  key={i}
                                  className="block p-2.5 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                                >
                                  <p className="font-medium truncate text-foreground text-xs">
                                    {source.title || 'Untitled'}
                                  </p>
                                  <div className="flex items-center gap-2 mt-1 text-[11px] text-muted-foreground">
                                    <img
                                      src={`https://www.google.com/s2/favicons?sz=16&domain_url=${encodeURIComponent(host)}`}
                                      alt=""
                                      className="w-3.5 h-3.5 rounded-sm shrink-0"
                                    />
                                    <span className="truncate">{source.url}</span>
                                  </div>
                                </a>
                              ) : (
                                <div key={i} className="block p-2.5 rounded-lg bg-muted/50">
                                  <p className="font-medium truncate text-foreground text-xs">
                                    {source.title || 'Untitled'}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                                    {source.url}
                                  </p>
                                </div>
                              );
                            }
                          )}
                        </div>
                      );
                    }
                    return <CodeBlock>{section.content as string}</CodeBlock>;
                  })()}
                </CollapsibleSection>
              ))}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};