import React from 'react';
import { motion } from 'framer-motion';
import { Sun, Moon } from 'lucide-react';
import { cn } from '../../../lib/utils';

/**
 * ThemeSelector — adapted from RareUI (swamimalode07/rare-ui/theme-selector)
 * Tactile editorial monochrome light/dark segmented switcher.
 */
interface ThemeSelectorProps {
  isDarkMode: boolean;
  onToggle: () => void;
  compact?: boolean;
  className?: string;
}

export const ThemeSelector: React.FC<ThemeSelectorProps> = ({
  isDarkMode,
  onToggle,
  compact = false,
  className,
}) => {
  if (compact) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
        className={cn(
          'relative inline-flex items-center p-0.5 rounded-lg border border-border bg-muted/60 min-h-[36px] transition-colors hover:bg-muted',
          className
        )}
      >
        <span
          className={cn(
            'relative z-10 w-8 h-7 flex items-center justify-center rounded-md transition-colors',
            !isDarkMode ? 'text-foreground' : 'text-muted-foreground'
          )}
        >
          {!isDarkMode && (
            <motion.span
              layoutId="rare-theme-pill"
              className="absolute inset-0 bg-background rounded-md shadow-sm border border-border/60 -z-10"
              transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            />
          )}
          <Sun className="w-3.5 h-3.5" />
        </span>
        <span
          className={cn(
            'relative z-10 w-8 h-7 flex items-center justify-center rounded-md transition-colors',
            isDarkMode ? 'text-foreground' : 'text-muted-foreground'
          )}
        >
          {isDarkMode && (
            <motion.span
              layoutId="rare-theme-pill"
              className="absolute inset-0 bg-background rounded-md shadow-sm border border-border/60 -z-10"
              transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            />
          )}
          <Moon className="w-3.5 h-3.5" />
        </span>
      </button>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Color mode"
      className={cn(
        'inline-flex items-center p-1 rounded-lg border border-border bg-muted/60',
        className
      )}
    >
      <button
        type="button"
        role="radio"
        aria-checked={!isDarkMode}
        onClick={() => isDarkMode && onToggle()}
        className={cn(
          'relative inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-md text-xs font-medium transition-colors',
          !isDarkMode ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
        )}
      >
        {!isDarkMode && (
          <motion.span
            layoutId="rare-theme-full-pill"
            className="absolute inset-0 bg-background rounded-md shadow-sm border border-border/60"
            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
          />
        )}
        <Sun className="w-3.5 h-3.5 relative z-10" />
        <span className="relative z-10">Light</span>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={isDarkMode}
        onClick={() => !isDarkMode && onToggle()}
        className={cn(
          'relative inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-md text-xs font-medium transition-colors',
          isDarkMode ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
        )}
      >
        {isDarkMode && (
          <motion.span
            layoutId="rare-theme-full-pill"
            className="absolute inset-0 bg-background rounded-md shadow-sm border border-border/60"
            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
          />
        )}
        <Moon className="w-3.5 h-3.5 relative z-10" />
        <span className="relative z-10">Dark</span>
      </button>
    </div>
  );
};
