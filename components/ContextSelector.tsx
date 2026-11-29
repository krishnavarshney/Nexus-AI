import React, { useEffect, useRef, useState } from 'react';
import { type RAGDocument } from '../types';
import { FileIcon, LinkIcon, SearchIcon, XIcon } from './Icons';

interface ContextSelectorProps {
    isOpen: boolean;
    documents: RAGDocument[];
    onSelect: (tag: string) => void;
    onClose: () => void;
}

type ContextMode = 'list' | 'url' | 'search';

export const ContextSelector: React.FC<ContextSelectorProps> = ({ isOpen, documents, onSelect, onClose }) => {
    const selectorRef = useRef<HTMLDivElement>(null);
    const [mode, setMode] = useState<ContextMode>('list');
    const [inputValue, setInputValue] = useState('');

    useEffect(() => {
        if (isOpen) {
            setMode('list');
            setInputValue('');
        }
    }, [isOpen]);

    const handleSelectDoc = (docName: string) => {
        onSelect(`[doc: ${docName}] `);
        onClose();
    };

    const handleAddUrl = () => {
        if (inputValue.trim()) {
            onSelect(`[url: ${inputValue.trim()}] `);
        }
        onClose();
    };

    const handleAddSearch = () => {
         if (inputValue.trim()) {
            onSelect(`[search: ${inputValue.trim()}] `);
        }
        onClose();
    };

    if (!isOpen) return null;
    
    const readyDocs = documents.filter(d => d.status === 'ready');

    return (
        <div 
            ref={selectorRef}
            className="absolute bottom-full mb-2 w-full max-w-md bg-background border border-border rounded-lg shadow-2xl z-20 overflow-hidden animate-fade-in"
        >
            <div className="flex items-center justify-between p-2 border-b border-border">
                <div className="flex items-center gap-1">
                    <button onClick={() => setMode('list')} className={`px-2 py-1 text-xs rounded-md flex items-center gap-1.5 ${mode === 'list' ? 'bg-accent text-accent-foreground' : 'hover:bg-muted'}`}><FileIcon className="w-3.5 h-3.5"/> Documents</button>
                    <button onClick={() => setMode('url')} className={`px-2 py-1 text-xs rounded-md flex items-center gap-1.5 ${mode === 'url' ? 'bg-accent text-accent-foreground' : 'hover:bg-muted'}`}><LinkIcon className="w-3.5 h-3.5"/> Web Page</button>
                    <button onClick={() => setMode('search')} className={`px-2 py-1 text-xs rounded-md flex items-center gap-1.5 ${mode === 'search' ? 'bg-accent text-accent-foreground' : 'hover:bg-muted'}`}><SearchIcon className="w-3.5 h-3.5"/> Web Search</button>
                </div>
                 <button onClick={onClose} className="p-1 rounded-full hover:bg-accent"><XIcon className="w-4 h-4"/></button>
            </div>
            <div className="p-2">
                {mode === 'list' && (
                    <ul className="max-h-48 overflow-y-auto">
                        {readyDocs.length > 0 ? readyDocs.map(doc => (
                            <li key={doc.id} onClick={() => handleSelectDoc(doc.name)} className="p-2 rounded-md hover:bg-accent cursor-pointer text-sm flex items-center gap-2">
                                <FileIcon className="w-4 h-4 text-muted-foreground"/>
                                <span>{doc.name}</span>
                            </li>
                        )) : (
                            <p className="text-center text-sm text-muted-foreground p-4">No documents ready. Go to the Documents panel to add some.</p>
                        )}
                    </ul>
                )}
                {mode === 'url' && (
                    <div className="p-2">
                        <input type="url" value={inputValue} onChange={e => setInputValue(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddUrl()} placeholder="https://example.com" className="w-full bg-input border border-border rounded-md px-3 py-1.5 text-sm focus:border-primary focus:outline-none" autoFocus />
                        <button onClick={handleAddUrl} className="w-full mt-2 bg-primary text-primary-foreground rounded-md py-1.5 text-sm font-medium">Add Web Page</button>
                    </div>
                )}
                 {mode === 'search' && (
                    <div className="p-2">
                        <input type="text" value={inputValue} onChange={e => setInputValue(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddSearch()} placeholder="Enter search query..." className="w-full bg-input border border-border rounded-md px-3 py-1.5 text-sm focus:border-primary focus:outline-none" autoFocus />
                        <button onClick={handleAddSearch} className="w-full mt-2 bg-primary text-primary-foreground rounded-md py-1.5 text-sm font-medium">Search the Web</button>
                    </div>
                )}
            </div>
        </div>
    );
};