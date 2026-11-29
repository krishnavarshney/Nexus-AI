import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { type Command } from '../types';
import { SearchIcon, SparklesIcon, ChevronRightIcon } from './Icons';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  commands: Command[];
  onAiSearch: (query: string) => void;
}

const Kbd: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <kbd className="hidden sm:inline px-1.5 py-0.5 text-xs font-medium rounded-sm bg-muted text-muted-foreground">
        {children}
    </kbd>
);

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose, commands, onAiSearch }) => {
  const [searchValue, setSearchValue] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filteredCommands = searchValue
    ? commands.filter(cmd => 
        cmd.label.toLowerCase().includes(searchValue.toLowerCase()) || 
        (cmd.breadcrumbs && cmd.breadcrumbs.join(' ').toLowerCase().includes(searchValue.toLowerCase()))
      )
    : commands;

  const groupedCommands: Record<string, Command[]> = filteredCommands.reduce((acc, cmd) => {
    (acc[cmd.section] = acc[cmd.section] || []).push(cmd);
    return acc;
  }, {} as Record<string, Command[]>);
  
  const sectionOrder = ['Actions', 'Navigate', 'Conversations', 'Themes', 'Settings'];
  const orderedSections = sectionOrder.filter(section => groupedCommands[section]);

  const flatCommands = orderedSections.flatMap(section => groupedCommands[section]);
  // Add Ask AI command at the beginning
  const allItemsCount = flatCommands.length + (searchValue ? 1 : 0);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
      document.body.style.overflow = 'hidden';
    } else {
        setTimeout(() => {
            setSearchValue('');
            setSelectedIndex(0);
        }, 150);
        document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);
  
  useEffect(() => {
    setSelectedIndex(0);
  }, [searchValue]);

  const handleCommandAction = (command: Command) => {
    if (command.action) {
      command.action();
      onClose();
    }
  };
  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case 'Escape':
          onClose();
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex(prev => (prev > 0 ? prev - 1 : allItemsCount - 1));
          break;
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex(prev => (prev < allItemsCount - 1 ? prev + 1 : 0));
          break;
        case 'Enter':
          e.preventDefault();
          if (searchValue && selectedIndex === 0) {
            onAiSearch(searchValue);
            onClose();
          } else {
            const commandIndex = searchValue ? selectedIndex - 1 : selectedIndex;
            if (flatCommands[commandIndex]) {
              handleCommandAction(flatCommands[commandIndex]);
            }
          }
          break;
      }
    };
    
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, flatCommands, selectedIndex, searchValue, allItemsCount, onAiSearch]);

  useEffect(() => {
      document.getElementById(`command-item-${selectedIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  if (!isOpen) return null;

  return (
    <motion.div
      className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex justify-center items-start pt-4 sm:pt-[15vh] px-3 sm:px-4"
      onClick={onClose}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      aria-modal="true"
    >
      <motion.div 
        onClick={e => e.stopPropagation()} 
        className="bg-card w-full max-w-2xl overflow-hidden flex flex-col rounded-xl border border-border shadow-2xl"
        initial={{ scale: 0.95, y: -20, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.95, y: -20, opacity: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
      >
        <div className="flex items-center gap-3 p-3.5 sm:p-4 border-b border-border">
          <SearchIcon className="w-5 h-5 text-muted-foreground flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Type a command or search..."
            value={searchValue}
            onChange={e => setSearchValue(e.target.value)}
            className="w-full bg-transparent text-base sm:text-lg text-foreground placeholder-muted-foreground focus:outline-none"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div className="max-h-[60dvh] sm:max-h-[450px] overflow-y-auto p-2">
            <ul className="space-y-1">
                {searchValue && (
                    <li
                        id="command-item-0"
                        onMouseEnter={() => setSelectedIndex(0)}
                        onClick={() => { onAiSearch(searchValue); onClose(); }}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm cursor-pointer transition-colors duration-150 ${
                        selectedIndex === 0 ? 'bg-primary/10 text-primary' : 'text-foreground'
                        }`}
                    >
                        <div className="flex items-center gap-3">
                            <SparklesIcon className="w-4 h-4"/>
                            <span>Ask AI: "{searchValue}"</span>
                        </div>
                    </li>
                )}
                
                {flatCommands.length > 0 ? (
                    orderedSections.map((section) => (
                        <div key={section}>
                            <h3 className="px-3 py-2 text-xs font-semibold text-muted-foreground">{section}</h3>
                            {groupedCommands[section].map(cmd => {
                                const currentIndex = flatCommands.findIndex(c => c.id === cmd.id) + (searchValue ? 1 : 0);
                                const isSelected = selectedIndex === currentIndex;
                                return (
                                <li
                                    key={cmd.id}
                                    id={`command-item-${currentIndex}`}
                                    onMouseEnter={() => setSelectedIndex(currentIndex)}
                                    onClick={() => handleCommandAction(cmd)}
                                    className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm cursor-pointer transition-colors duration-150 ${
                                    isSelected ? 'bg-primary/10 text-primary' : 'text-foreground'
                                    }`}
                                >
                                    <div className="flex items-center gap-3 overflow-hidden">
                                        {React.cloneElement(cmd.icon, { className: `w-4 h-4 flex-shrink-0 ${isSelected ? 'text-primary' : 'text-muted-foreground'}` })}
                                        <div className="overflow-hidden">
                                            <span className="font-medium truncate">{cmd.label}</span>
                                            {cmd.breadcrumbs && cmd.breadcrumbs.length > 0 && (
                                                <div className="text-xs text-muted-foreground truncate flex items-center">
                                                    {cmd.breadcrumbs.map((b, i) => (
                                                        <React.Fragment key={i}>
                                                            <span>{b}</span>
                                                            {i < cmd.breadcrumbs!.length - 1 && <ChevronRightIcon className="w-3 h-3 mx-0.5 flex-shrink-0" />}
                                                        </React.Fragment>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    {cmd.subtitle && <Kbd>{cmd.subtitle}</Kbd>}
                                </li>
                                );
                            })}
                        </div>
                    ))
                ) : !searchValue ? (
                    <p className="text-center text-sm text-muted-foreground p-8">Start typing to search...</p>
                ) : null}
            </ul>
             {searchValue && flatCommands.length === 0 && (
                <p className="text-center text-sm text-muted-foreground p-8">No commands found.</p>
            )}
        </div>
      </motion.div>
    </motion.div>
  );
};