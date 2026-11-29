import React, { useEffect, useRef } from 'react';
import { type AgentCommand } from '../types';
import { BrainCircuitIcon } from './Icons';

interface AgentSelectorProps {
    isOpen: boolean;
    commands: AgentCommand[];
    filter: string;
    onSelect: (command: AgentCommand) => void;
    onClose: () => void;
    selectedIndex: number;
    setSelectedIndex: (index: number) => void;
}

export const AgentSelector: React.FC<AgentSelectorProps> = ({ isOpen, commands, filter, onSelect, onClose, selectedIndex, setSelectedIndex }) => {
    const selectorRef = useRef<HTMLDivElement>(null);
    const filteredCommands = commands.filter(cmd => 
        cmd.command.toLowerCase().includes(filter.toLowerCase()) || 
        cmd.description.toLowerCase().includes(filter.toLowerCase())
    );

    useEffect(() => {
        if (selectedIndex >= filteredCommands.length) {
            setSelectedIndex(0);
        }
    }, [filteredCommands, selectedIndex, setSelectedIndex]);

    useEffect(() => {
        const itemEl = document.getElementById(`agent-cmd-item-${selectedIndex}`);
        itemEl?.scrollIntoView({ block: 'nearest' });
    }, [selectedIndex]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (selectorRef.current && !selectorRef.current.contains(event.target as Node)) {
                onClose();
            }
        };
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen, onClose]);


    if (!isOpen || filteredCommands.length === 0) return null;

    return (
        <div 
            ref={selectorRef}
            className="absolute bottom-full mb-2 w-full bg-background border border-border rounded-lg shadow-2xl z-20 overflow-hidden animate-fade-in"
        >
            <div className="text-xs font-semibold text-muted-foreground px-3 py-2 border-b border-border flex items-center gap-2">
                <BrainCircuitIcon className="w-4 h-4" /> Agent Commands
            </div>
            <ul className="max-h-64 overflow-y-auto p-2">
                {filteredCommands.map((cmd, index) => (
                    <li
                        key={cmd.id}
                        id={`agent-cmd-item-${index}`}
                        onMouseEnter={() => setSelectedIndex(index)}
                        onClick={() => onSelect(cmd)}
                        className={`flex items-start gap-3 p-3 rounded-md text-sm cursor-pointer ${
                            selectedIndex === index ? 'bg-accent text-accent-foreground' : 'text-foreground'
                        }`}
                    >
                        <div className="w-5 h-5 flex-shrink-0 flex items-center justify-center text-muted-foreground mt-0.5">{cmd.agent.icon}</div>
                        <div className="flex-1 overflow-hidden">
                            <p className="font-medium">{cmd.command}</p>
                            <p className="text-xs text-muted-foreground line-clamp-2">{cmd.description}</p>
                            <p className="text-xs text-primary mt-1">{cmd.agent.name}</p>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
};