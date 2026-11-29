import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Play, Pause, RotateCcw } from 'lucide-react';
import { cn } from '../../../lib/utils';

/**
 * StepPlayer — adapted from RareUI (swamimalode07/rare-ui/step-player)
 * Interactive step-by-step controller with auto-play, scrubber segments, and keyboard-friendly controls.
 */
interface StepPlayerProps {
  totalSteps: number;
  currentStep: number;
  onStepChange: (step: number) => void;
  stepLabels?: string[];
  autoPlayMs?: number;
  allowAutoPlay?: boolean;
  className?: string;
}

export const StepPlayer: React.FC<StepPlayerProps> = ({
  totalSteps,
  currentStep,
  onStepChange,
  stepLabels,
  autoPlayMs = 2600,
  allowAutoPlay = true,
  className,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (!isPlaying || totalSteps <= 1) return;
    const id = window.setInterval(() => {
      onStepChange(currentStep + 1 >= totalSteps ? 0 : currentStep + 1);
    }, autoPlayMs);
    return () => window.clearInterval(id);
  }, [isPlaying, currentStep, totalSteps, autoPlayMs, onStepChange]);

  if (totalSteps <= 0) return null;

  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-border bg-muted/30',
        className
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        {allowAutoPlay && totalSteps > 1 && (
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? 'Pause step playback' : 'Play steps'}
            className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-background text-foreground hover:bg-muted transition-colors flex-shrink-0"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setIsPlaying(false);
            onStepChange(Math.max(0, currentStep - 1));
          }}
          disabled={currentStep <= 0}
          aria-label="Previous step"
          className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 transition-colors flex-shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setIsPlaying(false);
            onStepChange(Math.min(totalSteps - 1, currentStep + 1));
          }}
          disabled={currentStep >= totalSteps - 1}
          aria-label="Next step"
          className="w-8 h-8 flex items-center justify-center rounded-lg border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 transition-colors flex-shrink-0"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        {currentStep > 0 && (
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onStepChange(0);
            }}
            aria-label="Reset to first step"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors flex-shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
        <div className="min-w-0 ml-1">
          <p className="text-xs font-medium text-foreground truncate">
            {stepLabels?.[currentStep] || `Step ${currentStep + 1}`}
          </p>
          <p className="text-[11px] font-mono text-muted-foreground tabular-nums">
            {currentStep + 1} / {totalSteps}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:w-44">
        {Array.from({ length: totalSteps }).map((_, idx) => {
          const active = idx === currentStep;
          const passed = idx < currentStep;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onStepChange(idx);
              }}
              aria-label={`Jump to step ${idx + 1}`}
              className="relative h-1.5 flex-1 rounded-full bg-border overflow-hidden transition-opacity hover:opacity-90"
            >
              {(active || passed) && (
                <motion.span
                  layoutId={active ? 'step-player-active' : undefined}
                  className={cn(
                    'absolute inset-0 rounded-full',
                    active ? 'bg-foreground' : 'bg-foreground/45'
                  )}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
