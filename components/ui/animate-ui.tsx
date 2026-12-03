import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Check, Copy, Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, type ButtonProps } from './button';

export const ANIMATE_UI_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

/**
 * Animate UI MotionHighlight: shared layoutId spring pill for active tabs/nav items.
 */
export interface AnimatedTabsOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface AnimatedSegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: AnimatedTabsOption<T>[];
  layoutId: string;
  className?: string;
  size?: 'sm' | 'md';
}

export function AnimatedSegmentedControl<T extends string>({
  value,
  onChange,
  options,
  layoutId,
  className,
  size = 'md',
}: AnimatedSegmentedControlProps<T>) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      role="tablist"
      className={cn(
        'inline-flex items-center gap-0.5 rounded-lg border border-border/70 bg-muted/70 p-1',
        className
      )}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            role="tab"
            type="button"
            aria-selected={isActive}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none',
              size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-xs',
              isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={prefersReducedMotion ? { duration: 0 } : ANIMATE_UI_SPRING}
                className="absolute inset-0 rounded-md bg-background shadow-xs border border-border/50"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {option.icon}
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Animate UI CopyButton: morphs Copy icon smoothly into a spring Check icon.
 */
interface CopyButtonProps extends Omit<ButtonProps, 'onClick'> {
  content: string;
  label?: string;
  copiedLabel?: string;
  onCopied?: () => void;
}

export const CopyButton: React.FC<CopyButtonProps> = ({
  content,
  label,
  copiedLabel = 'Copied',
  onCopied,
  variant = 'ghost',
  size = 'icon-sm',
  className,
  ...props
}) => {
  const [copied, setCopied] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard denied
    }
  }, [content, onCopied]);

  return (
    <Button
      type="button"
      variant={variant}
      size={label ? 'sm' : size}
      onClick={handleCopy}
      aria-label={copied ? copiedLabel : label || 'Copy to clipboard'}
      className={cn('relative overflow-hidden', className)}
      {...props}
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="copied"
            initial={prefersReducedMotion ? { opacity: 1 } : { scale: 0.65, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { scale: 0.65, opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center gap-1.5 text-emerald-500"
          >
            <Check className="size-3.5" />
            {label && <span>{copiedLabel}</span>}
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            initial={prefersReducedMotion ? { opacity: 1 } : { scale: 0.65, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { scale: 0.65, opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center gap-1.5"
          >
            <Copy className="size-3.5" />
            {label && <span>{label}</span>}
          </motion.span>
        )}
      </AnimatePresence>
    </Button>
  );
};

/**
 * Animate UI SlidingNumber: compositor-only animated numeric readout with tabular-nums.
 */
export const SlidingNumber: React.FC<{
  value: number;
  className?: string;
  formatter?: (n: number) => string;
}> = ({ value, className, formatter }) => {
  const prefersReducedMotion = useReducedMotion();
  const formatted = formatter ? formatter(value) : value.toLocaleString();

  return (
    <span className={cn('inline-flex overflow-hidden tabular-nums', className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={formatted}
          initial={prefersReducedMotion ? false : { y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { y: -8, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {formatted}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

/**
 * Animate UI AnimatedThemeToggler: spring-rotated Sun / Moon button.
 */
export const AnimatedThemeToggler: React.FC<{
  isDark: boolean;
  onToggle: () => void;
  className?: string;
}> = ({ isDark, onToggle, className }) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={onToggle}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={cn('relative overflow-hidden', className)}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isDark ? (
          <motion.span
            key="moon"
            initial={prefersReducedMotion ? { opacity: 1 } : { rotate: -60, scale: 0.7, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { rotate: 60, scale: 0.7, opacity: 0 }}
            transition={ANIMATE_UI_SPRING}
            className="inline-flex"
          >
            <Moon className="size-4" />
          </motion.span>
        ) : (
          <motion.span
            key="sun"
            initial={prefersReducedMotion ? { opacity: 1 } : { rotate: 60, scale: 0.7, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { rotate: -60, scale: 0.7, opacity: 0 }}
            transition={ANIMATE_UI_SPRING}
            className="inline-flex"
          >
            <Sun className="size-4" />
          </motion.span>
        )}
      </AnimatePresence>
    </Button>
  );
};

/**
 * Animate UI FadeInView: subtle spring entrance respecting prefers-reduced-motion.
 */
export const FadeInView: React.FC<{
  children: React.ReactNode;
  className?: string;
  delay?: number;
}> = ({ children, className, delay = 0 }) => {
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};
