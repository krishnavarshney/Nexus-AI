import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Globe, ChevronDown, ExternalLink } from 'lucide-react';
import { cn } from '../../../lib/utils';

/**
 * WebSearchCard — adapted from RareUI (swamimalode07/rare-ui/web-search)
 * Collapsible editorial card displaying web search citations and links.
 */
export interface WebSearchSource {
  title: string;
  uri: string;
  snippet?: string;
}

interface WebSearchCardProps {
  sources: WebSearchSource[];
  query?: string;
  onInspectAll?: () => void;
  className?: string;
}

function getHostname(uri: string): string {
  try {
    return new URL(uri).hostname.replace(/^www\./, '');
  } catch {
    return uri;
  }
}

export const WebSearchCard: React.FC<WebSearchCardProps> = ({
  sources,
  query,
  onInspectAll,
  className,
}) => {
  const [open, setOpen] = useState(false);

  if (!sources || sources.length === 0) return null;

  return (
    <div
      className={cn(
        'my-2.5 rounded-xl border border-border bg-muted/30 overflow-hidden',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 text-xs font-medium text-foreground hover:text-foreground/80 min-w-0 flex-1 text-left"
        >
          <Globe className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
          <span className="truncate">
            {query ? `Searched "${query}"` : 'Grounded Web Sources'}
          </span>
          <span className="text-muted-foreground tabular-nums flex-shrink-0">
            · {sources.length} {sources.length === 1 ? 'source' : 'sources'}
          </span>
          <ChevronDown
            className={cn(
              'w-3.5 h-3.5 text-muted-foreground transition-transform flex-shrink-0 ml-auto',
              open && 'rotate-180'
            )}
          />
        </button>
        {onInspectAll && (
          <button
            type="button"
            onClick={onInspectAll}
            className="text-[11px] font-medium text-muted-foreground hover:text-foreground border-l border-border pl-2.5 whitespace-nowrap"
          >
            Panel
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden border-t border-border/80"
          >
            <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {sources.map((src, idx) => (
                <a
                  key={`${src.uri}-${idx}`}
                  href={src.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col justify-between p-2.5 rounded-lg border border-border/70 bg-background hover:border-foreground/30 transition-colors min-w-0"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-foreground line-clamp-1">
                      {src.title || getHostname(src.uri)}
                    </span>
                    <ExternalLink className="w-3 h-3 text-muted-foreground group-hover:text-foreground flex-shrink-0 mt-0.5" />
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground truncate mt-1">
                    {getHostname(src.uri)}
                  </span>
                </a>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
