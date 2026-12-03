import React, { useState, useEffect, useMemo } from 'react';
import { type Command as AppCommand } from '../types';
import { SparklesIcon, ChevronRightIcon } from './Icons';
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
} from './ui/command';
import { Kbd, KbdGroup } from './ui/kbd';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  commands: AppCommand[];
  onAiSearch: (query: string) => void;
}

const SECTION_ORDER = ['Actions', 'Navigate', 'Models', 'Conversations', 'Themes', 'Settings'];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  commands,
  onAiSearch,
}) => {
  const [searchValue, setSearchValue] = useState('');

  useEffect(() => {
    if (!isOpen) {
      const timer = window.setTimeout(() => setSearchValue(''), 150);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  const { groupedCommands, orderedSections } = useMemo(() => {
    const grouped: Record<string, AppCommand[]> = {};
    for (const cmd of commands) {
      (grouped[cmd.section] = grouped[cmd.section] || []).push(cmd);
    }
    const known = SECTION_ORDER.filter((section) => grouped[section]?.length);
    const extra = Object.keys(grouped).filter((s) => !SECTION_ORDER.includes(s));
    return { groupedCommands: grouped, orderedSections: [...known, ...extra] };
  }, [commands]);

  const runAndClose = (fn?: () => void) => {
    onClose();
    fn?.();
  };

  return (
    <CommandDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Command Palette"
      description="Jump to views, conversations, models, themes, or ask Nexus AI directly."
    >
      <CommandInput
        placeholder="Type a command, jump to a chat, or ask AI..."
        value={searchValue}
        onValueChange={setSearchValue}
      />
      <CommandList>
        <CommandEmpty>No matching commands found.</CommandEmpty>

        {searchValue.trim().length > 0 && (
          <>
            <CommandGroup heading="Ask Nexus AI">
              <CommandItem
                value={`ask ai ${searchValue}`}
                onSelect={() => runAndClose(() => onAiSearch(searchValue.trim()))}
              >
                <SparklesIcon className="size-4 text-primary" />
                <span className="truncate font-medium">Ask AI: &ldquo;{searchValue.trim()}&rdquo;</span>
                <CommandShortcut>
                  <Kbd>↵</Kbd>
                </CommandShortcut>
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {orderedSections.map((section, sectionIdx) => (
          <React.Fragment key={section}>
            {sectionIdx > 0 && <CommandSeparator />}
            <CommandGroup heading={section}>
              {groupedCommands[section].map((cmd) => (
                <CommandItem
                  key={cmd.id}
                  value={`${cmd.label} ${cmd.section} ${(cmd.breadcrumbs || []).join(' ')} ${cmd.subtitle || ''}`}
                  onSelect={() => runAndClose(cmd.action)}
                >
                  {React.cloneElement(cmd.icon, {
                    className: 'size-4 shrink-0 text-muted-foreground',
                  })}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-foreground">{cmd.label}</div>
                    {cmd.breadcrumbs && cmd.breadcrumbs.length > 0 && (
                      <div className="flex items-center text-[11px] text-muted-foreground truncate">
                        {cmd.breadcrumbs.map((b, i) => (
                          <React.Fragment key={`${cmd.id}-bc-${i}`}>
                            <span className="truncate">{b}</span>
                            {i < cmd.breadcrumbs!.length - 1 && (
                              <ChevronRightIcon className="size-3 mx-0.5 shrink-0" />
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </div>
                  {cmd.subtitle && (
                    <CommandShortcut>
                      <Kbd>{cmd.subtitle}</Kbd>
                    </CommandShortcut>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </React.Fragment>
        ))}
      </CommandList>

      <div className="hidden sm:flex items-center justify-between border-t border-border/70 bg-muted/30 px-3.5 py-2 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <KbdGroup>
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
            </KbdGroup>
            <span>Navigate</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd>↵</Kbd>
            <span>Run</span>
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5">
          <Kbd>Esc</Kbd>
          <span>Close</span>
        </span>
      </div>
    </CommandDialog>
  );
};