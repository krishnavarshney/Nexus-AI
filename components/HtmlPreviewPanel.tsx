
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { XIcon, CodeIcon } from './Icons';
import { modalOverlayVariants, slideInPanelVariants } from '../lib/variants';
import DOMPurify from 'dompurify';

interface HtmlPreviewPanelProps {
  isOpen: boolean;
  onClose: () => void;
  htmlContent: string;
}

export const HtmlPreviewPanel: React.FC<HtmlPreviewPanelProps> = ({ isOpen, onClose, htmlContent }) => {
    const sanitizedHtml = DOMPurify.sanitize(htmlContent, {
        ADD_TAGS: ['iframe'], 
        ADD_ATTR: ['allow', 'allowfullscreen', 'frameborder', 'scrolling'] 
    });

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div 
                    className="fixed inset-0 bg-black/30 z-40" 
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
                        aria-labelledby="html-preview-title"
                    >
                        <div className="flex justify-between items-center p-4 border-b border-border flex-shrink-0">
                            <h2 id="html-preview-title" className="text-lg font-semibold text-foreground flex items-center gap-2">
                                <CodeIcon className="w-5 h-5"/>
                                HTML Preview
                            </h2>
                            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-accent" aria-label="Close HTML preview">
                                <XIcon className="w-5 h-5 text-muted-foreground"/>
                            </button>
                        </div>
                        <div className="flex-1 bg-white">
                            <iframe
                                srcDoc={sanitizedHtml}
                                title="HTML Preview"
                                className="w-full h-full border-none"
                                sandbox="allow-scripts"
                            />
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
