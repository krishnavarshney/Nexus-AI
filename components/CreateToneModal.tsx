import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { XIcon } from './Icons';
import { modalOverlayVariants, modalContentVariants } from '../lib/variants';

interface CreateToneModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (name: string, description: string, instruction: string) => void;
}

export const CreateToneModal: React.FC<CreateToneModalProps> = ({ isOpen, onClose, onSave }) => {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [instruction, setInstruction] = useState('');

    const handleSave = () => {
        if (name.trim() && instruction.trim()) {
            onSave(name.trim(), description.trim(), instruction.trim());
            setName('');
            setDescription('');
            setInstruction('');
            onClose();
        }
    };

    if (!isOpen) return null;

    return (
        <motion.div
            className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
            onClick={onClose}
            variants={modalOverlayVariants}
            initial="initial"
            animate="animate"
            exit="exit"
        >
            <motion.div
                onClick={(e) => e.stopPropagation()}
                className="bg-background w-full max-w-md rounded-xl border border-border shadow-2xl flex flex-col overflow-hidden"
                variants={modalContentVariants}
            >
                <div className="flex justify-between items-center p-4 border-b border-border bg-muted/30">
                    <h2 className="text-lg font-semibold text-foreground">Create Custom Tone</h2>
                    <button onClick={onClose} className="p-1 rounded-full hover:bg-accent text-muted-foreground hover:text-foreground">
                        <XIcon className="w-5 h-5" />
                    </button>
                </div>
                
                <div className="p-6 space-y-4">
                    <div>
                        <label className="text-sm font-medium text-foreground mb-1 block">Tone Name</label>
                        <input 
                            type="text" 
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g., Pirate Captain" 
                            className="w-full bg-input border border-border rounded-md px-3 py-2 text-sm focus:border-primary focus:outline-none transition-colors"
                            autoFocus
                        />
                    </div>
                    
                    <div>
                        <label className="text-sm font-medium text-foreground mb-1 block">Short Description</label>
                        <input 
                            type="text" 
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="e.g., Speaks like a pirate" 
                            className="w-full bg-input border border-border rounded-md px-3 py-2 text-sm focus:border-primary focus:outline-none transition-colors"
                        />
                    </div>

                    <div>
                        <label className="text-sm font-medium text-foreground mb-1 block">System Instruction</label>
                        <textarea 
                            value={instruction}
                            onChange={(e) => setInstruction(e.target.value)}
                            placeholder="How should the AI behave? (e.g., You are a pirate captain. Use nautical slang and be boisterous.)" 
                            className="w-full bg-input border border-border rounded-md px-3 py-2 text-sm focus:border-primary focus:outline-none resize-none h-24 transition-colors"
                        />
                        <p className="text-xs text-muted-foreground mt-1">This will be appended to the model's system prompt.</p>
                    </div>
                </div>

                <div className="p-4 border-t border-border bg-muted/30 flex justify-end gap-2">
                    <button onClick={onClose} className="px-4 py-2 rounded-md text-sm font-medium bg-secondary hover:bg-secondary/80 text-secondary-foreground transition-colors">
                        Cancel
                    </button>
                    <button 
                        onClick={handleSave} 
                        disabled={!name.trim() || !instruction.trim()}
                        className="px-4 py-2 rounded-md text-sm font-medium bg-primary hover:bg-primary/90 text-primary-foreground disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                        Create Tone
                    </button>
                </div>
            </motion.div>
        </motion.div>
    );
};