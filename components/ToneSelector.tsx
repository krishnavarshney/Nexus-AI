import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { type Tone } from '../types';
import { CheckIcon, PlusIcon, ChevronDown, MessageSquarePlusIcon } from './Icons';

interface ToneSelectorProps {
    selectedTone: Tone;
    tones: Tone[];
    onSelectTone: (tone: Tone) => void;
    onCreateTone: () => void;
}

export const ToneSelector: React.FC<ToneSelectorProps> = ({ selectedTone, tones, onSelectTone, onCreateTone }) => {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen]);

    const handleSelect = (tone: Tone) => {
        onSelectTone(tone);
        setIsOpen(false);
    };

    const handleCreate = () => {
        onCreateTone();
        setIsOpen(false);
    };

    return (
        <div className="relative" ref={containerRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center gap-1.5 min-h-[38px] sm:min-h-[32px] px-2.5 py-1.5 text-xs font-medium rounded-full bg-background/60 hover:bg-muted border border-transparent hover:border-border transition-all duration-200 active:scale-95 text-foreground shadow-sm whitespace-nowrap shrink-0"
            >
                <span className={selectedTone.iconColor || 'text-muted-foreground'}>
                    {selectedTone.icon || <MessageSquarePlusIcon className="w-3.5 h-3.5" />}
                </span>
                <span>{selectedTone.name}</span>
                <ChevronDown className={`w-3 h-3 text-muted-foreground transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 5, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 5, scale: 0.95 }}
                        transition={{ duration: 0.1 }}
                        className="absolute bottom-full left-0 mb-2 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card text-card-foreground shadow-2xl z-50 overflow-hidden"
                    >
                        <div className="p-1.5 max-h-64 overflow-y-auto">
                            {tones.map((tone) => {
                                const isSelected = selectedTone.id === tone.id;
                                const iconColorClass = tone.iconColor || 'text-muted-foreground';
                                const hoverClass = tone.hoverBgColor || 'hover:bg-accent';
                                
                                return (
                                    <button
                                        key={tone.id}
                                        type="button"
                                        onClick={() => handleSelect(tone)}
                                        className={`relative flex w-full cursor-pointer select-none items-center rounded-lg min-h-[40px] py-2 pl-8 pr-2 text-xs outline-none transition-colors ${hoverClass} ${isSelected ? 'bg-accent/70' : ''}`}
                                    >
                                        {isSelected && (
                                            <span className="absolute left-2.5 flex h-3.5 w-3.5 items-center justify-center text-foreground">
                                                <CheckIcon className="h-3.5 w-3.5" />
                                            </span>
                                        )}
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className={iconColorClass}>{tone.icon}</span>
                                            <div className="text-left min-w-0">
                                                <p className="font-medium text-foreground truncate">{tone.name}</p>
                                                <p className="text-[11px] text-muted-foreground line-clamp-1">{tone.description}</p>
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                        <div className="h-px bg-border mx-1 my-1" />
                        <div className="p-1.5">
                            <button
                                type="button"
                                onClick={handleCreate}
                                className="flex w-full cursor-pointer select-none items-center gap-2 rounded-lg min-h-[40px] py-2 px-2.5 text-xs outline-none transition-colors hover:bg-accent hover:text-accent-foreground text-primary font-medium"
                            >
                                <PlusIcon className="h-3.5 w-3.5" />
                                <span>Create custom tone...</span>
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};