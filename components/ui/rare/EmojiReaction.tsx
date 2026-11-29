import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SmilePlus } from 'lucide-react';
import { cn } from '../../../lib/utils';

/**
 * EmojiReaction — adapted from RareUI (swamimalode07/rare-ui/emoji-reaction)
 * Compact tactile reaction bar for assistant messages.
 */
const REACTIONS = [
  { id: 'useful', label: 'Helpful', glyph: '👍' },
  { id: 'insight', label: 'Insightful', glyph: '💡' },
  { id: 'exact', label: 'Accurate', glyph: '🎯' },
  { id: 'issue', label: 'Needs work', glyph: '👎' },
];

interface EmojiReactionProps {
  value?: string | null;
  onChange?: (reactionId: string | null) => void;
  className?: string;
}

export const EmojiReaction: React.FC<EmojiReactionProps> = ({
  value,
  onChange,
  className,
}) => {
  const [local, setLocal] = useState<string | null>(value ?? null);
  const [open, setOpen] = useState(false);

  const selected = value !== undefined ? value : local;
  const activeItem = REACTIONS.find((r) => r.id === selected);

  const pick = (id: string) => {
    const next = selected === id ? null : id;
    setLocal(next);
    onChange?.(next);
    setOpen(false);
  };

  return (
    <div className={cn('relative inline-flex items-center', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={activeItem ? `Reaction: ${activeItem.label}` : 'Add reaction'}
        className={cn(
          'inline-flex items-center justify-center gap-1 min-w-[30px] h-[30px] px-1.5 rounded-md text-xs transition-colors',
          activeItem
            ? 'bg-muted text-foreground border border-border'
            : 'text-muted-foreground hover:text-foreground hover:bg-muted'
        )}
      >
        {activeItem ? (
          <span className="leading-none text-sm">{activeItem.glyph}</span>
        ) : (
          <SmilePlus className="w-3.5 h-3.5" />
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 4 }}
            transition={{ duration: 0.14 }}
            className="absolute bottom-full left-0 mb-1.5 z-30 flex items-center gap-0.5 p-1 rounded-lg border border-border bg-card shadow-lg"
          >
            {REACTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={item.label}
                onClick={() => pick(item.id)}
                className={cn(
                  'w-7 h-7 flex items-center justify-center rounded-md text-sm transition-transform hover:scale-110 hover:bg-muted',
                  selected === item.id && 'bg-muted ring-1 ring-border'
                )}
              >
                {item.glyph}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
