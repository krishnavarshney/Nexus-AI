import React from 'react';
import { type PromptSuggestion } from './SuggestionCard';
import { Tooltip } from './Sidebar';
import { SparklesIcon } from './Icons';

interface PromptCarouselProps {
    suggestions: PromptSuggestion[];
    onSelect: (prompt: string) => void;
}

const PromptTooltipContent: React.FC<{ suggestion: PromptSuggestion }> = ({ suggestion }) => (
    <div className="p-3 max-w-[280px] w-full text-left">
        <div className="flex items-start gap-3 mb-2">
            <div className="flex-shrink-0 mt-0.5 p-1.5 bg-primary/10 rounded-full">
                <SparklesIcon className="w-4 h-4 text-primary" />
            </div>
            <div>
                <h4 className="font-semibold text-foreground text-sm">{suggestion.title}</h4>
                <p className="text-xs text-muted-foreground">{suggestion.category}</p>
            </div>
        </div>
        <p className="text-sm text-muted-foreground font-sans leading-relaxed border-l-2 border-border pl-3 ml-3">
            "{suggestion.prompt}"
        </p>
        <p className="text-xs text-muted-foreground/70 mt-3 text-right opacity-80">
            Click to use this prompt
        </p>
    </div>
);


export const PromptCarousel: React.FC<PromptCarouselProps> = ({ suggestions, onSelect }) => {
    // Duplicate for a seamless loop
    const duplicatedSuggestions = suggestions.length > 0 ? [...suggestions, ...suggestions] : [];

    if (suggestions.length === 0) {
        return (
            <div className="w-full mt-6 text-center text-sm text-muted-foreground">
                No suggestions in this category.
            </div>
        );
    }

    return (
        <div 
            className="w-full mt-6 overflow-hidden group"
            style={{ maskImage: 'linear-gradient(to right, transparent, black 10%, black 90%, transparent)' }}
        >
            <div className="flex w-max animate-prompt-carousel-scroll group-hover:[animation-play-state:paused]">
                {duplicatedSuggestions.map((suggestion, index) => (
                     <Tooltip
                        key={index}
                        content={<PromptTooltipContent suggestion={suggestion} />}
                        side="bottom"
                        sideOffset={12}
                    >
                        <button
                            onClick={() => onSelect(suggestion.prompt)}
                            className="flex-shrink-0 mx-2 px-4 py-2 bg-muted/50 border border-border/50 rounded-full text-sm text-foreground hover:bg-accent hover:border-primary/30 transition-all duration-200"
                        >
                            {suggestion.title}
                        </button>
                    </Tooltip>
                ))}
            </div>
        </div>
    );
};