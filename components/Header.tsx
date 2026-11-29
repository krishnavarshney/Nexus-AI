import React, { useMemo } from 'react';
import {
  PlusIcon,
  ChevronDown,
  BotIcon,
  PanelLeftClose,
  PanelLeftOpen,
  TuneIcon,
  FocusIcon,
  MenuIcon,
  SunIcon,
  MoonIcon,
} from './Icons';
import { type ModelId, type ModelDefinition, type ApiKeys } from '../types';
import { Tooltip } from './Sidebar';
import { createModelIcon, getAllModels, parseIntelligentModelName } from '../services/modelRegistry';
import { ThemeSelector } from './ui/rare';

interface HeaderProps {
  onNewChat: () => void;
  onToggleHistoryPanel: () => void;
  isHistoryPanelCollapsed: boolean;
  activeModels: ModelId[];
  onOpenModelSettings: () => void;
  onOpenModelSelector: () => void;
  isModelSelectorOpen: boolean;
  ollamaModels: string[];
  openRouterModels: string;
  allModels?: ModelDefinition[];
  userName: string;
  userAvatar: string;
  onOpenProfile: () => void;
  isDarkMode: boolean;
  onToggleColorScheme: () => void;
  isFocusMode: boolean;
  onToggleFocusMode: () => void;
  apiKeys: ApiKeys;
  onNavigateToSettings: (fieldId: string) => void;
  onFetchOllama: () => void;
  isMobile: boolean;
  onOpenMobileMenu: () => void;
}

const inferFallbackProvider = (modelId: string): string => {
  const lower = modelId.toLowerCase();
  if (lower.startsWith('openrouter/')) return 'OpenRouter';
  if (lower.startsWith('ollama/')) return 'Ollama';
  if (lower.includes('gemini')) return 'Google';
  if (lower.includes('claude')) return 'Anthropic';
  if (lower.includes('gpt') || lower.startsWith('o1') || lower.startsWith('o3') || lower.startsWith('o4')) return 'OpenAI';
  return '';
};

export const Header: React.FC<HeaderProps> = ({
  onNewChat,
  onToggleHistoryPanel,
  isHistoryPanelCollapsed,
  activeModels,
  onOpenModelSettings,
  onOpenModelSelector,
  isModelSelectorOpen,
  ollamaModels,
  openRouterModels,
  allModels,
  isDarkMode,
  onToggleColorScheme,
  isFocusMode,
  onToggleFocusMode,
  isMobile,
  onOpenMobileMenu,
}) => {
  const allModelsFlat = useMemo(
    () => allModels || getAllModels(ollamaModels, openRouterModels),
    [allModels, ollamaModels, openRouterModels]
  );

  const activeModelDetails = useMemo(
    () =>
      activeModels
        .map((id) => allModelsFlat.find((m) => m.id === id || m.id.toLowerCase() === id.toLowerCase()))
        .filter((m): m is ModelDefinition => !!m),
    [activeModels, allModelsFlat]
  );

  const primaryLabel = useMemo(() => {
    if (activeModels.length === 0) return { provider: '', name: 'Select Model' };
    if (activeModels.length > 1) return { provider: 'Compare', name: `${activeModels.length} Models` };
    const id = activeModels[0];
    const model = allModelsFlat.find((m) => m.id === id || m.id.toLowerCase() === id.toLowerCase());
    if (model) {
      const cleanName = model.name.includes('/') ? parseIntelligentModelName(model.name) : model.name;
      return { provider: model.provider, name: cleanName };
    }
    return {
      provider: inferFallbackProvider(id),
      name: parseIntelligentModelName(id),
    };
  }, [activeModels, allModelsFlat]);

  const isCompareMode = activeModels.length > 1;

  return (
    <header className="flex-shrink-0 min-h-[3.5rem] py-1.5 px-2 sm:px-4 border-b border-border/60 bg-background/85 backdrop-blur-xl flex items-center justify-between gap-1.5 sm:gap-2 pt-safe z-20">
      {/* Left Zone: Navigation trigger + Model Selector + Parameters */}
      <div
        className={`flex items-center gap-1 sm:gap-2 min-w-0 flex-1 transition-opacity duration-150 ${
          isFocusMode ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {isMobile ? (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="min-w-[44px] min-h-[44px] w-11 h-11 -ml-0.5 flex items-center justify-center rounded-xl text-foreground/80 hover:text-foreground hover:bg-muted/70 active:scale-95 transition-all flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <MenuIcon className="w-5 h-5" />
          </button>
        ) : (
          <Tooltip content={isHistoryPanelCollapsed ? 'Open Sidebar (⌘B)' : 'Close Sidebar (⌘B)'} side="right" sideOffset={8}>
            <button
              type="button"
              onClick={onToggleHistoryPanel}
              aria-label={isHistoryPanelCollapsed ? 'Open sidebar' : 'Close sidebar'}
              className="w-9 h-9 flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/70 active:scale-95 transition-all flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              {isHistoryPanelCollapsed ? <PanelLeftOpen className="w-[18px] h-[18px]" /> : <PanelLeftClose className="w-[18px] h-[18px]" />}
            </button>
          </Tooltip>
        )}

        <div className="hidden sm:block h-4 w-px bg-border/70 flex-shrink-0" aria-hidden="true" />

        {/* Model Selector Trigger */}
        <div className="flex items-center gap-1 min-w-0 flex-1 sm:flex-initial">
          <button
            type="button"
            onClick={onOpenModelSelector}
            aria-label="Select AI model"
            aria-expanded={isModelSelectorOpen}
            className={`group min-h-[44px] sm:min-h-[36px] h-11 sm:h-9 min-w-0 max-w-full sm:max-w-[340px] flex items-center gap-2 px-2.5 sm:px-3 rounded-xl border transition-all duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 ${
              isModelSelectorOpen
                ? 'bg-muted border-border text-foreground shadow-xs'
                : 'bg-muted/40 hover:bg-muted/80 border-border/60 hover:border-border/90 text-foreground'
            }`}
          >
            {/* Model Icon(s) */}
            <div className="relative flex-shrink-0 flex items-center">
              {isCompareMode ? (
                <div className="flex -space-x-1.5">
                  {(activeModelDetails.length > 0 ? activeModelDetails : activeModels).slice(0, 3).map((item, i) => {
                    const isDef = typeof item !== 'string';
                    const key = isDef ? item.id : item;
                    return (
                      <div
                        key={key}
                        className="w-5 h-5 rounded-md flex items-center justify-center bg-background border border-border/80"
                        style={{ zIndex: 3 - i }}
                      >
                        {isDef
                          ? React.cloneElement(item.icon, { className: 'w-3.5 h-3.5' })
                          : createModelIcon('', item, 'w-3.5 h-3.5')}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="w-5 h-5 flex items-center justify-center flex-shrink-0">
                  {activeModelDetails[0] ? (
                    React.cloneElement(activeModelDetails[0].icon, { className: 'w-[18px] h-[18px]' })
                  ) : activeModels[0] ? (
                    createModelIcon('', activeModels[0], 'w-[18px] h-[18px]')
                  ) : (
                    <BotIcon className="w-[18px] h-[18px] text-muted-foreground" />
                  )}
                </div>
              )}
              {activeModels.length > 3 && (
                <span className="ml-1 text-[10px] font-semibold text-muted-foreground tabular-nums">
                  +{activeModels.length - 3}
                </span>
              )}
            </div>

            {/* Clean Provider + Model Label */}
            <div className="flex items-center gap-1.5 min-w-0 text-left">
              {primaryLabel.provider && (
                <>
                  <span className="hidden md:inline text-[12.5px] font-normal text-muted-foreground whitespace-nowrap shrink-0">
                    {primaryLabel.provider}
                  </span>
                  <span className="hidden md:inline text-muted-foreground/40 text-xs select-none" aria-hidden="true">
                    /
                  </span>
                </>
              )}
              <span className="text-[13px] sm:text-[13.5px] font-semibold tracking-[-0.01em] text-foreground truncate">
                {primaryLabel.name}
              </span>
            </div>

            <ChevronDown
              className={`w-3.5 h-3.5 text-muted-foreground/70 group-hover:text-foreground transition-transform duration-150 flex-shrink-0 ${
                isModelSelectorOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <Tooltip content="Model Parameters" side="bottom" sideOffset={8}>
            <button
              type="button"
              onClick={onOpenModelSettings}
              aria-label="Tune model parameters"
              className="min-w-[44px] min-h-[44px] w-11 h-11 sm:min-w-[36px] sm:min-h-[36px] sm:w-9 sm:h-9 flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/70 active:scale-95 transition-all flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <TuneIcon className="w-[18px] h-[18px] sm:w-[17px] sm:h-[17px]" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Right Zone: Utilities + Primary New Chat Action */}
      <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
        {/* Desktop Focus Mode Toggle */}
        <div className="hidden md:block">
          <Tooltip content={isFocusMode ? 'Exit Focus Mode (⌘+.)' : 'Focus Mode (⌘+.)'} side="bottom" sideOffset={8}>
            <button
              type="button"
              onClick={onToggleFocusMode}
              aria-label={isFocusMode ? 'Exit focus mode' : 'Enter focus mode'}
              aria-pressed={isFocusMode}
              className={`w-9 h-9 flex items-center justify-center rounded-xl border transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 ${
                isFocusMode
                  ? 'text-foreground bg-muted border-border/80'
                  : 'text-muted-foreground border-transparent hover:text-foreground hover:bg-muted/70'
              }`}
            >
              <FocusIcon className="w-[17px] h-[17px]" />
            </button>
          </Tooltip>
        </div>

        {/* Mobile: sleek single-button theme toggle to keep the bar airy */}
        <button
          type="button"
          onClick={onToggleColorScheme}
          aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="md:hidden min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/70 active:scale-95 transition-all flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          {isDarkMode ? <SunIcon className="w-[18px] h-[18px]" /> : <MoonIcon className="w-[18px] h-[18px]" />}
        </button>

        {/* Desktop: refined segmented light/dark selector */}
        <div className="hidden md:block">
          <ThemeSelector isDarkMode={isDarkMode} onToggle={onToggleColorScheme} compact />
        </div>

        <div className="hidden sm:block h-4 w-px bg-border/70 flex-shrink-0" aria-hidden="true" />

        {/* Primary Action: New Chat */}
        <button
          type="button"
          onClick={onNewChat}
          className="min-w-[44px] min-h-[44px] h-11 w-11 sm:min-w-0 sm:min-h-[36px] sm:h-9 sm:w-auto sm:px-3.5 flex items-center justify-center gap-1.5 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 active:scale-[0.97] transition-all duration-150 text-[13px] font-medium shadow-xs whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          title="New Chat (⌘+Shift+N)"
          aria-label="Start new chat"
        >
          <PlusIcon className="w-[18px] h-[18px] sm:w-4 sm:h-4 stroke-[2.2]" />
          <span className="hidden sm:inline">New Chat</span>
        </button>
      </div>
    </header>
  );
};
