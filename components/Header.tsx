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
} from './Icons';
import { type ModelId, type ModelDefinition, type ApiKeys } from '../types';
import { SimpleTooltip } from './ui/tooltip';
import { Button } from './ui/button';
import { Separator } from './ui/separator';
import { Kbd } from './ui/kbd';
import { AnimatedThemeToggler } from './ui/animate-ui';
import { createModelIcon, getAllModels, parseIntelligentModelName } from '../services/modelRegistry';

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
  if (lower.includes('gpt') || lower.startsWith('o1') || lower.startsWith('o3') || lower.startsWith('o4'))
    return 'OpenAI';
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
    <header className="flex-shrink-0 min-h-[3.5rem] py-1.5 px-2.5 sm:px-4 border-b border-border/70 bg-background/85 backdrop-blur-xl flex items-center justify-between gap-2 pt-safe z-20">
      {/* Left Zone: Navigation trigger + Model Selector + Parameters */}
      <div
        className={`flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 transition-opacity duration-150 ${
          isFocusMode ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {isMobile ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="size-10 shrink-0"
          >
            <MenuIcon className="w-5 h-5" />
          </Button>
        ) : (
          <SimpleTooltip
            content={
              <span className="inline-flex items-center gap-1.5">
                <span>{isHistoryPanelCollapsed ? 'Open Sidebar' : 'Close Sidebar'}</span>
                <Kbd>⌘B</Kbd>
              </span>
            }
            side="right"
            sideOffset={8}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onToggleHistoryPanel}
              aria-label={isHistoryPanelCollapsed ? 'Open sidebar' : 'Close sidebar'}
              className="shrink-0"
            >
              {isHistoryPanelCollapsed ? (
                <PanelLeftOpen className="w-[18px] h-[18px]" />
              ) : (
                <PanelLeftClose className="w-[18px] h-[18px]" />
              )}
            </Button>
          </SimpleTooltip>
        )}

        <Separator orientation="vertical" className="hidden sm:block h-4" />

        {/* Model Selector Trigger */}
        <div className="flex items-center gap-1 min-w-0 flex-1 sm:flex-initial">
          <Button
            type="button"
            variant={isModelSelectorOpen ? 'secondary' : 'outline'}
            onClick={onOpenModelSelector}
            aria-label="Select AI model"
            aria-expanded={isModelSelectorOpen}
            className="group h-10 sm:h-9 min-w-0 max-w-full sm:max-w-[340px] justify-start px-2.5 sm:px-3 rounded-xl border-border/70 bg-muted/35 hover:bg-muted/75"
          >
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

            <div className="flex items-center gap-1.5 min-w-0 text-left">
              {primaryLabel.provider && (
                <>
                  <span className="hidden md:inline text-xs font-normal text-muted-foreground whitespace-nowrap shrink-0">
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
              className={`ml-auto w-3.5 h-3.5 text-muted-foreground/70 group-hover:text-foreground transition-transform duration-150 shrink-0 ${
                isModelSelectorOpen ? 'rotate-180' : ''
              }`}
            />
          </Button>

          <SimpleTooltip content="Model Parameters" side="bottom" sideOffset={8}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onOpenModelSettings}
              aria-label="Tune model parameters"
              className="size-10 sm:size-8 shrink-0"
            >
              <TuneIcon className="w-[17px] h-[17px]" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      {/* Right Zone: Utilities + Primary New Chat Action */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <div className="hidden md:block">
          <SimpleTooltip
            content={
              <span className="inline-flex items-center gap-1.5">
                <span>{isFocusMode ? 'Exit Focus Mode' : 'Focus Mode'}</span>
                <Kbd>⌘.</Kbd>
              </span>
            }
            side="bottom"
            sideOffset={8}
          >
            <Button
              type="button"
              variant={isFocusMode ? 'secondary' : 'ghost'}
              size="icon-sm"
              onClick={onToggleFocusMode}
              aria-label={isFocusMode ? 'Exit focus mode' : 'Enter focus mode'}
              aria-pressed={isFocusMode}
            >
              <FocusIcon className="w-[17px] h-[17px]" />
            </Button>
          </SimpleTooltip>
        </div>

        <SimpleTooltip
          content={isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          side="bottom"
          sideOffset={8}
        >
          <span className="inline-flex">
            <AnimatedThemeToggler
              isDark={isDarkMode}
              onToggle={onToggleColorScheme}
              className="size-10 sm:size-8"
            />
          </span>
        </SimpleTooltip>

        <Separator orientation="vertical" className="hidden sm:block h-4" />

        <SimpleTooltip
          content={
            <span className="inline-flex items-center gap-1.5">
              <span>New Chat</span>
              <Kbd>⌘⇧N</Kbd>
            </span>
          }
          side="bottom"
          sideOffset={8}
        >
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={onNewChat}
            aria-label="Start new chat"
            className="h-10 w-10 p-0 sm:h-9 sm:w-auto sm:px-3.5 rounded-xl"
          >
            <PlusIcon className="w-4 h-4 stroke-[2.2]" />
            <span className="hidden sm:inline">New Chat</span>
          </Button>
        </SimpleTooltip>
      </div>
    </header>
  );
};
