import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { XIcon, LinkIcon, FileTextIcon, ArrowUpRight } from './Icons';
import { type ResponseVersion } from '../types';
import { modalOverlayVariants, slideInPanelVariants } from '../lib/variants';

interface SearchResultsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  sources: ResponseVersion['sources'];
}

const getHostname = (url: string) => {
    try {
        if (url.startsWith('doc://')) return 'Document';
        const hostname = new URL(url).hostname;
        return hostname.replace(/^www\./, '');
    } catch (e) {
        return url.split('/')[0] || url;
    }
};

export const SearchResultsPanel: React.FC<SearchResultsPanelProps> = ({ isOpen, onClose, sources }) => {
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
                        className="fixed top-0 right-0 h-full w-full max-w-md bg-background border-l border-border shadow-2xl flex flex-col"
                        onClick={e => e.stopPropagation()}
                        variants={slideInPanelVariants}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="search-results-title"
                    >
                        <div className="flex justify-between items-center p-4 border-b border-border flex-shrink-0">
                            <h2 id="search-results-title" className="text-lg font-semibold text-foreground flex items-center gap-2">
                                <LinkIcon className="w-5 h-5 text-primary"/>
                                Sources
                            </h2>
                            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-accent" aria-label="Close search results">
                                <XIcon className="w-5 h-5 text-muted-foreground"/>
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-4">
                            {sources?.map((source, index) => {
                                if (!source || !source.url) return null;
                                const hostname = getHostname(source.url);
                                const isDoc = source.url.startsWith('doc://');
                                const faviconUrl = isDoc ? null : `https://www.google.com/s2/favicons?sz=32&domain_url=${hostname}`;

                                const content = (
                                    <div className="flex items-start gap-4">
                                        <div className="flex-shrink-0 mt-1 w-6 h-6 flex items-center justify-center rounded-full bg-muted text-muted-foreground text-xs font-bold">{index + 1}</div>
                                        <div className="flex-1 min-w-0">
                                            <p className={`font-medium truncate ${isDoc ? 'text-foreground' : 'text-primary'}`}>{source.title || 'Untitled'}</p>
                                            <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                                                {isDoc ? <FileTextIcon className="w-4 h-4" /> : faviconUrl && <img src={faviconUrl} alt="" className="w-4 h-4 rounded-sm" />}
                                                <span>{hostname}</span>
                                            </div>
                                        </div>
                                        {!isDoc && <ArrowUpRight className="w-5 h-5 text-muted-foreground transition-transform transform-gpu group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />}
                                    </div>
                                );
                                
                                return isDoc ? (
                                    <div key={index} className="group block p-3 rounded-lg bg-background border border-border">
                                        {content}
                                    </div>
                                ) : (
                                    <a
                                        href={source.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        key={index}
                                        className="group block p-3 rounded-lg bg-background border border-border transition-colors hover:bg-muted hover:border-border/80"
                                    >
                                        {content}
                                    </a>
                                );
                            })}
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};