import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, Check, X } from 'lucide-react';
import { cn } from '../../../lib/utils';

/**
 * DeleteButton — adapted from RareUI (swamimalode07/rare-ui/delete-button)
 * Two-step inline confirmation button that prevents accidental destructive clicks
 * without resorting to blocking browser dialogs.
 */
interface DeleteButtonProps {
  onConfirm: () => void;
  label?: string;
  confirmLabel?: string;
  size?: 'sm' | 'md';
  variant?: 'solid' | 'ghost' | 'icon';
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

export const DeleteButton: React.FC<DeleteButtonProps> = ({
  onConfirm,
  label = 'Delete',
  confirmLabel = 'Confirm?',
  size = 'sm',
  variant = 'ghost',
  disabled = false,
  className,
  ariaLabel,
}) => {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(t);
  }, [armed]);

  const heightCls = size === 'sm' ? 'min-h-[34px] text-xs' : 'min-h-[40px] text-sm';

  if (armed) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className={cn('inline-flex items-center gap-1', className)}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation();
            setArmed(false);
            onConfirm();
          }}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg font-medium bg-red-600 text-white hover:bg-red-700 transition-colors active:scale-95 whitespace-nowrap',
            heightCls
          )}
        >
          <Check className="w-3.5 h-3.5" />
          <span>{confirmLabel}</span>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setArmed(false);
          }}
          aria-label="Cancel delete"
          className={cn(
            'inline-flex items-center justify-center px-2 rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors',
            heightCls
          )}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </motion.div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || label}
        onClick={(e) => {
          e.stopPropagation();
          setArmed(true);
        }}
        className={cn(
          'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors active:scale-95 disabled:opacity-50 whitespace-nowrap',
          heightCls,
          variant === 'solid' && 'bg-red-600/10 text-red-600 dark:text-red-400 border border-red-500/30 hover:bg-red-600 hover:text-white px-3',
          variant === 'ghost' && 'text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 px-2.5',
          variant === 'icon' && 'min-w-[34px] text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 px-2',
          className
        )}
      >
        <Trash2 className="w-3.5 h-3.5 flex-shrink-0" />
        {variant !== 'icon' && <span>{label}</span>}
      </button>
    </AnimatePresence>
  );
};
