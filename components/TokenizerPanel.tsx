import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { XIcon, CopyIcon, CheckIcon, ScanTextIcon } from './Icons';
import { encode, decode } from 'gpt-tokenizer';
import { modalOverlayVariants, slideInPanelVariants } from '../lib/variants';

interface TokenizerPanelProps {
  isOpen: boolean;
  onClose: () => void;
  text: string;
}

// Define the token structure
interface Token {
    text: string;
    id: number;
}

const tokenize = (text: string): Token[] => {
    if (!text) return [];
    try {
        const tokenIds = encode(text);
        return tokenIds.map(id => ({
            id,
            text: decode([id]),
        }));
    } catch (e) {
        console.error("Error during tokenization:", e);
        // Return a graceful error state if tokenization fails
        return [{ id: -1, text: "Failed to tokenize content." }];
    }
};


// A cycling list of colors for token highlighting.
const tokenColors = [
    'bg-red-500/20 text-red-800 dark:text-red-300',
    'bg-green-500/20 text-green-800 dark:text-green-300',
    'bg-blue-500/20 text-blue-800 dark:text-blue-300',
    'bg-yellow-500/20 text-yellow-800 dark:text-yellow-300',
    'bg-purple-500/20 text-purple-800 dark:text-purple-300',
    'bg-indigo-500/20 text-indigo-800 dark:text-indigo-300',
];

export const TokenizerPanel: React.FC<TokenizerPanelProps> = ({ isOpen, onClose, text }) => {
    const [activeTab, setActiveTab] = useState<'text' | 'id'>('text');
    const [hoveredTokenInfo, setHoveredTokenInfo] = useState<{ id: number; top: number; left: number; } | null>(null);
    const tokenContainerRef = useRef<HTMLDivElement>(null);
    const [copied, setCopied] = useState(false);

    const tokens = useMemo(() => tokenize(text), [text]);
    const tokenIdsString = useMemo(() => `[${tokens.map(t => t.id).join(', ')}]`, [tokens]);

    useEffect(() => {
        setHoveredTokenInfo(null);
    }, [activeTab]);

    const handleCopy = () => {
        navigator.clipboard.writeText(tokenIdsString);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const renderTextView = () => (
        <div ref={tokenContainerRef} className="relative p-4 bg-muted/30 rounded-lg border border-border text-base leading-relaxed whitespace-pre-wrap">
            {tokens.map((token, index) => (
                <span
                    key={index}
                    className={`px-1 py-0.5 rounded-sm cursor-default ${tokenColors[index % tokenColors.length]}`}
                    onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const containerRect = tokenContainerRef.current?.getBoundingClientRect();
                        if (containerRect) {
                            setHoveredTokenInfo({
                                id: token.id,
                                top: rect.bottom - containerRect.top,
                                left: rect.left - containerRect.left + rect.width / 2,
                            });
                        }
                    }}
                    onMouseLeave={() => setHoveredTokenInfo(null)}
                >
                    {token.text}
                </span>
            ))}
            {hoveredTokenInfo && (
                <div
                    className="absolute bg-foreground text-background text-xs px-2 py-1 rounded-md shadow-lg pointer-events-none"
                    style={{
                        top: `${hoveredTokenInfo.top + 8}px`,
                        left: `${hoveredTokenInfo.left}px`,
                        transform: 'translateX(-50%)',
                    }}
                >
                    Token ID: {hoveredTokenInfo.id}
                </div>
            )}
        </div>
    );

    const renderIdView = () => (
        <div className="relative p-4 bg-muted/30 rounded-lg border border-border text-base leading-relaxed">
            <button
                onClick={handleCopy}
                className="absolute top-2 right-2 p-1.5 text-muted-foreground hover:text-foreground hover:bg-background/50 rounded-md transition-colors"
                aria-label="Copy token IDs"
            >
                {copied ? <CheckIcon className="w-4 h-4 text-green-500"/> : <CopyIcon className="w-4 h-4"/>}
            </button>
            <code className="whitespace-pre-wrap break-all font-mono text-foreground">
                {tokenIdsString}
            </code>
        </div>
    );

    return (
        <AnimatePresence>
            {isOpen && (
                 <motion.div
                    className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40"
                    onClick={onClose}
                    variants={modalOverlayVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                >
                    <motion.div
                        className="fixed top-0 right-0 h-full w-full sm:max-w-md bg-background border-l border-border shadow-2xl flex flex-col"
                        onClick={e => e.stopPropagation()}
                        variants={slideInPanelVariants}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="tokenizer-title"
                    >
                        <div className="flex justify-between items-center p-4 border-b border-border flex-shrink-0">
                            <h2 id="tokenizer-title" className="text-lg font-semibold text-foreground flex items-center gap-2">
                                <ScanTextIcon className="w-5 h-5 text-primary"/>
                                Prompt Tokenizer
                            </h2>
                            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-accent" aria-label="Close tokenizer panel">
                                <XIcon className="w-5 h-5 text-muted-foreground"/>
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-4">
                            <p className="text-sm text-muted-foreground">
                                Large language models process text by breaking it into tokens. This tool visualizes how your prompt is tokenized using the 'gpt-tokenizer' library, which is a common standard. Different models may have slightly different tokenization rules.
                            </p>

                            <div className="bg-background border border-border rounded-lg shadow-sm">
                                <div className="p-3 flex justify-between items-center">
                                    <span className="text-sm font-medium">Total Tokens</span>
                                    <span className="text-xl font-bold font-mono text-primary">{tokens.length}</span>
                                </div>
                            </div>

                            <div>
                                <div className="flex border-b border-border">
                                    <button
                                        onClick={() => setActiveTab('text')}
                                        className={`px-4 py-2 text-sm font-medium -mb-px ${activeTab === 'text' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:bg-muted border-b-2 border-transparent'}`}
                                    >
                                        Visualizer
                                    </button>
                                    <button
                                        onClick={() => setActiveTab('id')}
                                        className={`px-4 py-2 text-sm font-medium -mb-px ${activeTab === 'id' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:bg-muted border-b-2 border-transparent'}`}
                                    >
                                        Token IDs
                                    </button>
                                </div>
                                <div className="pt-4">
                                    {activeTab === 'text' ? renderTextView() : renderIdView()}
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};