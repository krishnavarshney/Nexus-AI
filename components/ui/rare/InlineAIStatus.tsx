import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { ThinkingOrb, type OrbState } from 'thinking-orbs';
import { cn } from '../../../lib/utils';
import { TextShimmer } from '../TextShimmer';
import { useSettingsContext } from '../../../contexts/AppContexts';

/**
 * InlineAIStatus — phase-aware indicator powered by Libraries.dev ThinkingOrb
 * with live elapsed timer and source count.
 */
export type AIStatusPhase =
  | 'connecting'
  | 'searching'
  | 'reading'
  | 'tool'
  | 'reasoning'
  | 'analyzing'
  | 'writing'
  | 'done'
  | 'error';

interface InlineAIStatusProps {
  status: string;
  phase?: AIStatusPhase;
  sourceCount?: number;
  startTime?: number;
  className?: string;
}

export function inferStatusPhase(status: string): AIStatusPhase {
  const s = status.toLowerCase();
  if (/search|web|source|reviewing/.test(s)) return 'searching';
  if (/document|file|knowledge|rag|reading/.test(s)) return 'reading';
  if (/mcp|tool|running|executing|python|synthesiz/.test(s)) return 'tool';
  if (/analyst|chart|data|table/.test(s)) return 'analyzing';
  if (/think|reason|plan|agent/.test(s)) return 'reasoning';
  if (/writ|stream|finaliz|draft/.test(s)) return 'writing';
  if (/error|fail|unavailable/.test(s)) return 'error';
  if (/done|complete/.test(s)) return 'done';
  return 'connecting';
}

const PHASE_TO_ORB_STATE: Record<Exclude<AIStatusPhase, 'done' | 'error'>, OrbState> = {
  connecting: 'connecting',
  searching: 'searching',
  reading: 'weaving',
  tool: 'shaping',
  reasoning: 'solving',
  analyzing: 'working',
  writing: 'composing',
};

export const InlineAIStatus: React.FC<InlineAIStatusProps> = ({
  status,
  phase,
  sourceCount = 0,
  startTime,
  className,
}) => {
  const { theme } = useSettingsContext();
  const [elapsed, setElapsed] = useState(0);
  const resolvedPhase = phase || inferStatusPhase(status);

  const orbTheme = useMemo<'dark' | 'light'>(() => {
    if (theme === 'auto') {
      return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    }
    return theme === 'nexus' || theme.endsWith('-dark') ? 'dark' : 'light';
  }, [theme]);

  useEffect(() => {
    if (resolvedPhase === 'done' || resolvedPhase === 'error') return;
    const base = startTime || Date.now();
    const tick = () => setElapsed((Date.now() - base) / 1000);
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [startTime, resolvedPhase]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        'inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-border bg-muted/40 text-xs max-w-full',
        className
      )}
    >
      <span className="flex-shrink-0 flex items-center justify-center w-5 h-5">
        {resolvedPhase === 'done' ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
        ) : resolvedPhase === 'error' ? (
          <AlertCircle className="w-4 h-4 text-red-500" />
        ) : (
          <ThinkingOrb
            state={PHASE_TO_ORB_STATE[resolvedPhase]}
            size={20}
            theme={orbTheme}
            aria-label={status}
          />
        )}
      </span>

      <div className="min-w-0 truncate font-medium">
        {resolvedPhase === 'done' || resolvedPhase === 'error' ? (
          <span className="text-foreground">{status}</span>
        ) : (
          <TextShimmer as="span" duration={2.2} className="font-medium text-xs">
            {status}
          </TextShimmer>
        )}
      </div>

      {sourceCount > 0 && (
        <span className="text-[11px] text-muted-foreground border-l border-border pl-2 tabular-nums whitespace-nowrap">
          {sourceCount} {sourceCount === 1 ? 'source' : 'sources'}
        </span>
      )}

      {resolvedPhase !== 'done' && resolvedPhase !== 'error' && elapsed > 0.2 && (
        <span className="text-[11px] font-mono text-muted-foreground border-l border-border pl-2 tabular-nums whitespace-nowrap">
          {elapsed.toFixed(1)}s
        </span>
      )}
    </motion.div>
  );
};

