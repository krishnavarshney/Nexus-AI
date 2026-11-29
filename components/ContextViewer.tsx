import React, { useMemo, useState } from 'react';
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { motion, AnimatePresence } from 'framer-motion';
import { type PromptContext, type Message, Role, ResponseVersion } from '../types';
import { XIcon, BotIcon, BrainCircuitIcon, PinIcon, MessageSquareIcon, FileUpIcon, PlugZapIcon, UserIcon, ChevronDown, TuneIcon, SearchIcon, BookText, InfoIcon } from './Icons';
import { estimateTokensForContext } from '../services/contextService';
import { Tooltip } from './Sidebar';
import { modalOverlayVariants, slideInPanelVariants } from '../lib/variants';

interface ContextViewerProps {
  data: PromptContext | null;
  sources?: ResponseVersion['sources'];
  onClose: () => void;
}

const TokenDonutChart: React.FC<{ 
    tokenEstimates: Record<string, number> & { Total: number };
    hoveredSegment: string | null;
    onHoverSegment: (name: string | null) => void;
}> = ({ tokenEstimates, hoveredSegment, onHoverSegment }) => {
    const total = tokenEstimates.Total || 1;
    const radius = 60;
    const strokeWidth = 14;
    const innerRadius = radius - strokeWidth / 2;
    const circumference = 2 * Math.PI * innerRadius;

    const colors: Record<string, string> = {
        'System Instructions': 'stroke-purple-500',
        'Long-Term Memory': 'stroke-blue-500',
        'Pinned Memories': 'stroke-amber-500',
        'Short-Term Memory': 'stroke-green-500',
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
                    name: key, value, percentage, color: colors[key] || 'stroke-gray-500',
                    offset: (accumulatedPercentage / 100) * circumference,
                };
                accumulatedPercentage += percentage;
                return segment;
            });
    }, [tokenEstimates, total, circumference]);

    return (
        <div className="flex flex-col sm:flex-row items-center gap-6 p-4 bg-muted/30 rounded-lg">
            <div className="relative w-40 h-40 flex-shrink-0">
                <svg viewBox="0 0 140 140" className="transform -rotate-90">
                    <circle cx="70" cy="70" r={innerRadius} fill="transparent" strokeWidth={strokeWidth} className="stroke-border/50" />
                    {segments.map(seg => (
                        <circle
                            key={seg.name}
                            cx="70" cy="70" r={innerRadius} fill="transparent"
                            strokeWidth={strokeWidth}
                            className={`${seg.color} transition-all duration-300 cursor-pointer`}
                            strokeDasharray={`${(seg.percentage / 100) * circumference} ${circumference}`}
                            strokeDashoffset={-seg.offset}
                            strokeLinecap="round"
                            onMouseEnter={() => onHoverSegment(seg.name)}
                            onMouseLeave={() => onHoverSegment(null)}
                            style={{ transformOrigin: 'center center', transform: hoveredSegment === seg.name ? 'scale(1.05)' : 'scale(1)' }}
                        />
                    ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-3xl font-bold text-foreground">{tokenEstimates.Total}</span>
                    <span className="text-xs text-muted-foreground -mt-1">TOKENS</span>
                </div>
            </div>
             <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm w-full">
                {segments.map(s => (
                    <div 
                        key={s.name} 
                        className="flex items-center justify-between gap-2 cursor-pointer p-1 -m-1 rounded-md"
                        onMouseEnter={() => onHoverSegment(s.name)}
                        onMouseLeave={() => onHoverSegment(null)}
                    >
                        <div className="flex items-center gap-2 overflow-hidden">
                            <div className={`w-2.5 h-2.5 rounded-full ${s.color.replace('stroke-', 'bg-')}`}></div>
                            <span className="text-muted-foreground truncate">{s.name}</span>
                        </div>
                        <span className="font-mono text-foreground ml-auto flex-shrink-0">{s.value}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

const CodeBlock: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
    <pre className={`bg-muted/70 p-3 rounded-md overflow-x-auto ${className}`}>
        <code className="text-foreground whitespace-pre-wrap text-xs font-mono">{children}</code>
    </pre>
);

const MessageDisplay: React.FC<{ message: Message }> = ({ message }) => (
    <div className="flex items-start gap-3 my-3">
        <div className={`flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center ${message.role === Role.User ? 'bg-accent' : 'bg-primary/20'}`}>
            {message.role === Role.User ? <UserIcon className="w-4 h-4 text-accent-foreground"/> : <BotIcon className="w-4 h-4 text-primary"/>}
        </div>
        <div className="prose-custom prose-sm text-muted-foreground max-w-none pt-0.5"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content.join('\n')}</ReactMarkdown></div>
    </div>
);

const CollapsibleSection: React.FC<{
    title: string;
    icon: React.ReactNode;
    isHighlighted: boolean;
    children: React.ReactNode;
}> = ({ title, icon, isHighlighted, children }) => {
    const [isOpen, setIsOpen] = useState(true);
    return (
        <div className={`border border-border/70 rounded-lg transition-all duration-300 ${isHighlighted ? 'bg-primary/10 border-primary/30' : 'bg-background'}`}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="w-full flex items-center justify-between p-3 text-sm font-medium text-foreground hover:bg-muted/50"
            >
                <div className="flex items-center gap-2 font-semibold">
                    {icon} {title}
                </div>
                <ChevronDown className={`w-5 h-5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence initial={false}>
                {isOpen && (
                    <motion.div
                        key="content"
                        initial="collapsed"
                        animate="open"
                        exit="collapsed"
                        variants={{
                            open: { opacity: 1, height: "auto" },
                            collapsed: { opacity: 0, height: 0 }
                        }}
                        transition={{ duration: 0.3, ease: [0.04, 0.62, 0.23, 0.98] }}
                        className="overflow-hidden"
                    >
                        <div className="p-3 border-t border-border/70">{children}</div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export const ContextViewer: React.FC<ContextViewerProps> = ({ data, sources, onClose }) => {
    const tokenEstimates = useMemo(() => data ? estimateTokensForContext(data) : null, [data]);
    const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);
    
    if (!data || !tokenEstimates) return null;

    const sections = [
        { name: 'System Instructions', icon: <BotIcon className="w-4 h-4" />, content: data.systemInstruction, isVisible: !!data.systemInstruction },
        { name: 'Long-Term Memory', icon: <BrainCircuitIcon className="w-4 h-4" />, content: data.longTermSummary, isVisible: !!data.longTermSummary },
        { name: 'Pinned Memories', icon: <PinIcon className="w-4 h-4" />, content: data.pinnedMemories?.join('\n- '), isVisible: (data.pinnedMemories?.length || 0) > 0 },
        { name: 'Short-Term Memory', icon: <MessageSquareIcon className="w-4 h-4" />, content: data.shortTermHistory, isVisible: data.shortTermHistory.length > 0 },
        { name: 'Retrieved Documents', icon: <FileUpIcon className="w-4 h-4" />, content: data.retrievedDocuments, isVisible: (data.retrievedDocuments?.length || 0) > 0 },
        { name: 'Tool Definitions', icon: <PlugZapIcon className="w-4 h-4" />, content: data.usedTools, isVisible: (data.usedTools?.length || 0) > 0 },
        { name: 'Web Search Results', icon: <SearchIcon className="w-4 h-4" />, content: sources, isVisible: (sources?.length || 0) > 0 },
        { name: 'Current Prompt', icon: <UserIcon className="w-4 h-4" />, content: data.finalUserPrompt, isVisible: !!data.finalUserPrompt },
    ];
    
    return (
        <AnimatePresence>
            {data && (
                 <motion.div
                    className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40"
                    onClick={onClose}
                    variants={modalOverlayVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                >
                    <motion.div
                        className="fixed top-0 right-0 h-full w-full max-w-2xl bg-background border-l border-border shadow-2xl flex flex-col"
                        onClick={e => e.stopPropagation()}
                        variants={slideInPanelVariants}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="context-inspector-title"
                    >
                        <header className="flex justify-between items-center p-4 border-b border-border flex-shrink-0">
                            <h2 id="context-inspector-title" className="text-lg font-semibold text-foreground flex items-center gap-3">
                                <TuneIcon className="w-6 h-6 text-primary"/>
                                Prompt Context Inspector
                            </h2>
                            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-accent">
                                <XIcon className="w-5 h-5 text-muted-foreground" />
                            </button>
                        </header>

                        <div className="flex-1 overflow-y-auto p-6 space-y-6">
                            <TokenDonutChart tokenEstimates={tokenEstimates} hoveredSegment={hoveredSegment} onHoverSegment={setHoveredSegment} />
                            
                            {sections.filter(s => s.isVisible).map(section => (
                                <CollapsibleSection
                                    key={section.name}
                                    title={section.name}
                                    icon={section.icon}
                                    isHighlighted={hoveredSegment === section.name}
                                >
                                    {(() => {
                                        if (section.name === 'Short-Term Memory') return (
                                            <div className="p-2 border border-border rounded-md max-h-96 overflow-y-auto">{ (section.content as Message[]).map(m => <MessageDisplay key={m.id} message={m}/>) }</div>
                                        );
                                        if (section.name === 'Retrieved Documents') return (
                                            (section.content as NonNullable<PromptContext['retrievedDocuments']>).map((doc, i) => (
                                                <div key={i} className="mb-2"><p className="font-semibold text-foreground text-xs">{doc.name}</p><CodeBlock>{doc.content}</CodeBlock></div>
                                            ))
                                        );
                                        if (section.name === 'Tool Definitions') return (
                                            (section.content as NonNullable<PromptContext['usedTools']>).map((tool, i) => (
                                                <div key={i} className="mb-2 text-sm"><p className="font-semibold text-foreground">{tool.name}</p><p className="text-muted-foreground text-xs">{tool.description}</p></div>
                                            ))
                                        );
                                        if (section.name === 'Web Search Results') return (
                                            <div className="space-y-2">{(section.content as NonNullable<ResponseVersion['sources']>).map((source,i)=>{const host=new URL(source.url).hostname.replace(/^www\./,'');return(<a href={source.url} target="_blank" rel="noopener noreferrer" key={i} className="block p-2 rounded-lg bg-muted/50 hover:bg-muted"><p className="font-medium truncate text-primary text-xs">{source.title||'Untitled'}</p><div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground"><img src={`https://www.google.com/s2/favicons?sz=16&domain_url=${host}`} alt="" className="w-4 h-4 rounded-sm"/><span className="truncate">{source.url}</span></div></a>)})}</div>
                                        );
                                        return <CodeBlock>{section.content as string}</CodeBlock>;
                                    })()}
                                </CollapsibleSection>
                            ))}
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};