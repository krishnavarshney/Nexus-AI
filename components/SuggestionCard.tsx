import React from 'react';
import { ArrowUpRight } from './Icons';

export interface PromptSuggestion {
  category: string;
  icon: React.ReactElement<{ className?: string }>;
  color: {
    from: string;
    to: string;
    icon: string;
  };
  title: string;
  prompt: string;
}

interface SuggestionCardProps {
  promptData: PromptSuggestion;
  onClick: () => void;
}

export const SuggestionCard: React.FC<SuggestionCardProps> = ({ promptData, onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative w-full h-full min-h-[88px] rounded-xl border border-border bg-card hover:bg-muted/50 hover:border-foreground/25 p-3.5 sm:p-4 text-left transition-all duration-150 active:scale-[0.99] flex flex-col justify-between gap-2.5 cursor-pointer"
    >
      <div className="flex items-start justify-between gap-3 w-full">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg border border-border bg-muted/60 flex items-center justify-center flex-shrink-0 text-foreground/80 group-hover:text-foreground transition-colors mt-0.5">
            {React.cloneElement(promptData.icon, { className: 'w-4 h-4' })}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground leading-snug line-clamp-1">
              {promptData.title}
            </h3>
            <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
              {promptData.prompt}
            </p>
          </div>
        </div>
        <ArrowUpRight className="w-4 h-4 text-muted-foreground/70 group-hover:text-foreground group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all flex-shrink-0 mt-0.5" />
      </div>

      <div className="flex items-center justify-between w-full pt-1 border-t border-border/50">
        <span className="text-[11px] font-mono text-muted-foreground">{promptData.category}</span>
        <span className="text-[11px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
          Start chat
        </span>
      </div>
    </button>
  );
};
