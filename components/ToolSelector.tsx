import React, { useEffect, useRef } from 'react';
import { type MCPTool } from '../types';
import { ServerIcon } from './Icons';

interface ToolSelectorProps {
    isOpen: boolean;
    tools: MCPTool[];
    filter: string;
    onSelect: (tool: MCPTool) => void;
    onClose: () => void;
    selectedIndex: number;
    setSelectedIndex: (index: number) => void;
}

export const ToolSelector: React.FC<ToolSelectorProps> = ({ isOpen, tools, filter, onSelect, onClose, selectedIndex, setSelectedIndex }) => {
    const selectorRef = useRef<HTMLDivElement>(null);
    const filteredTools = tools.filter(tool => 
        tool.command.toLowerCase().includes(filter.toLowerCase()) || 
        tool.description.toLowerCase().includes(filter.toLowerCase())
    );

    useEffect(() => {
        if (selectedIndex >= filteredTools.length) {
            setSelectedIndex(0);
        }
    }, [filteredTools, selectedIndex, setSelectedIndex]);

    useEffect(() => {
        const itemEl = document.getElementById(`tool-item-${selectedIndex}`);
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


    if (!isOpen || filteredTools.length === 0) return null;

    return (
        <div 
            ref={selectorRef}
            className="absolute bottom-full mb-2 w-full bg-background border border-border rounded-lg shadow-2xl z-20 overflow-hidden animate-fade-in"
        >
            <div className="text-xs font-semibold text-muted-foreground px-3 py-2 border-b border-border">
                MCP Tools
            </div>
            <ul className="max-h-64 overflow-y-auto p-2">
                {filteredTools.map((tool, index) => (
                    <li
                        key={tool.id}
                        id={`tool-item-${index}`}
                        onMouseEnter={() => setSelectedIndex(index)}
                        onClick={() => onSelect(tool)}
                        className={`flex items-start gap-3 p-3 rounded-md text-sm cursor-pointer ${
                            selectedIndex === index ? 'bg-accent text-accent-foreground' : 'text-foreground'
                        }`}
                    >
                        <ServerIcon className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                        <div className="flex-1 overflow-hidden">
                            <p className="font-medium">{tool.command}</p>
                            <p className="text-xs text-muted-foreground line-clamp-2">{tool.description}</p>
                            <p className="text-xs text-primary mt-1 font-mono">{tool.serverName}</p>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
};