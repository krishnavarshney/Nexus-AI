import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../../lib/utils';

/**
 * FolderChip — adapted from RareUI (swamimalode07/rare-ui/folder-component)
 * Compact tactile folder icon that opens subtly on active/expanded state.
 */
interface FolderChipProps {
  isOpen?: boolean;
  count?: number;
  size?: 'sm' | 'md';
  className?: string;
}

export const FolderChip: React.FC<FolderChipProps> = ({
  isOpen = false,
  count,
  size = 'sm',
  className,
}) => {
  const dims = size === 'sm' ? 'w-6 h-5' : 'w-8 h-7';
  return (
    <div className={cn('relative inline-flex items-center justify-center flex-shrink-0', dims, className)}>
      {/* Back folder tab */}
      <div className="absolute inset-x-0 top-0 h-2 w-3/5 rounded-t-[4px] bg-foreground/20 border border-border/80" />
      {/* Back body */}
      <div className="absolute inset-x-0 bottom-0 top-[3px] rounded-[5px] bg-muted border border-border" />
      {/* Inner sheet peeking out when open */}
      <motion.div
        animate={{ y: isOpen ? -2.5 : 0, opacity: isOpen ? 1 : 0.45 }}
        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
        className="absolute inset-x-[3px] top-[5px] bottom-[3px] rounded-[3px] bg-background border border-border/70"
      />
      {/* Front flap */}
      <motion.div
        animate={{ rotateX: isOpen ? -24 : 0, y: isOpen ? 1 : 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
        className="absolute inset-x-0 bottom-0 h-[68%] rounded-[5px] bg-card border border-border flex items-center justify-center shadow-xs origin-bottom"
      >
        {typeof count === 'number' && (
          <span className="text-[9px] font-mono font-semibold text-muted-foreground tabular-nums leading-none">
            {count}
          </span>
        )}
      </motion.div>
    </div>
  );
};
