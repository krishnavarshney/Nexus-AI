import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  KeyRoundIcon,
  ScanIcon,
  PaletteIcon,
  MessageCircleIcon,
  PlugZapIcon,
  DatabaseIcon,
  InfoIcon,
  UploadIcon,
  DownloadIcon,
  ServerIcon,
  CheckCircle2,
  XCircle,
  SparklesIcon,
  CheckIcon,
  OpenAIIcon,
  AnthropicIcon,
  OpenRouterIcon,
  OllamaIcon,
  WrenchIcon,
  SearchIcon,
  ChevronDown,
  PlayIcon,
  RefreshCwIcon,
  PlusIcon,
  TerminalIcon,
  XIcon,
} from './Icons';
import {
  type Theme,
  type TypingSpeed,
  type AnimationStyle,
  type ApiKeys,
  type FontSize,
  type MCPServer,
  type MCPTool,
  ToastMessage,
  SettingsTab,
  UIFont,
  ModelIconStyle,
} from '../types';
import { BUILTIN_MCP_URL } from '../services/mcpService';
import { Tooltip } from './Sidebar';
import { ThemeToggler } from './settings/ThemeToggler';
import { DeleteButton, ThemeSelector } from './ui/rare';
import { OpenRouterModelBrowser } from './OpenRouterModelBrowser';
import { CircleDashed, ExternalLink, Eye, EyeOff, Lock, LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Switch as ShadcnSwitch } from './ui/switch';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from './ui/input-group';
import { Button } from './ui/button';
import { AnimatedSegmentedControl } from './ui/animate-ui';

const SettingsCard: React.FC<{ title: string; description: string; children: React.ReactNode }> = ({
  title,
  description,
  children,
}) => (
  <Card className="py-0 gap-0 overflow-hidden rounded-2xl">
    <CardHeader className="px-4 sm:px-6 py-4 sm:py-5 border-b border-border/70">
      <CardTitle className="text-base">{title}</CardTitle>
      <CardDescription className="text-xs sm:text-sm">{description}</CardDescription>
    </CardHeader>
    <CardContent className="px-4 sm:px-6 py-2 divide-y divide-border/70">{children}</CardContent>
  </Card>
);

const SettingRow: React.FC<{ label: string; description?: string; children: React.ReactNode; id?: string }> = ({
  label,
  description,
  children,
  id,
}) => (
  <div
    id={id}
    className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 sm:gap-4 py-4 border-t border-border/70 first:border-t-0"
  >
    <div className="flex-shrink-0">
      <label className="text-sm font-medium text-foreground">{label}</label>
      {description && <p className="text-xs text-muted-foreground mt-1 max-w-xs">{description}</p>}
    </div>
    <div className="flex-1 flex justify-start sm:justify-end">{children}</div>
  </div>
);

const Switch: React.FC<{ checked: boolean; onChange: (checked: boolean) => void; ariaLabel?: string }> = ({
  checked,
  onChange,
  ariaLabel,
}) => (
  <ShadcnSwitch
    checked={checked}
    onCheckedChange={onChange}
    aria-label={ariaLabel}
  />
);

const SegmentedControl: React.FC<{
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}> = ({ options, value, onChange }) => {
  const layoutId = React.useId();
  return (
    <AnimatedSegmentedControl
      layoutId={`settings-seg-${layoutId}`}
      options={options}
      value={value}
      onChange={onChange}
      size="sm"
      className="max-w-full overflow-x-auto hide-scrollbar"
    />
  );
};

interface SettingsPanelProps {
  theme: Theme; setTheme: (theme: Theme) => void;
  typingSpeed: TypingSpeed; setTypingSpeed: (speed: TypingSpeed) => void;
  animationStyle: AnimationStyle; setAnimationStyle: (style: AnimationStyle) => void;
  fontSize: FontSize; setFontSize: (size: FontSize) => void;
  enterToSend: boolean; setEnterToSend: (enabled: boolean) => void;
  apiKeys: ApiKeys; setApiKeys: (keys: Partial<ApiKeys>) => void;
  mcpServers: MCPServer[];
  onSetMcpServers: (servers: MCPServer[]) => void;
  onAddMcpServer?: (name: string, url: string, authHeader?: string) => Promise<void>;
  onToggleMcpServer?: (serverId: string) => void;
  onToggleMcpTool?: (serverId: string, toolCommand: string) => void;
  onDeleteMcpServer?: (serverId: string) => void;
  onTestMcpServer: (serverId: string) => void | Promise<void>;
  onAuthorizeMcpServer?: (serverId: string) => Promise<void>;
  onDisconnectMcpOAuth?: (serverId: string) => Promise<void>;
  onCallMcpTool?: (serverId: string, toolName: string, args: Record<string, unknown>) => Promise<{ isError: boolean; text: string }>;
  testingMcpServerIds?: Set<string>;
  authenticatingMcpServerIds?: Set<string>;
  pendingMcpAuthUrls?: Record<string, string>;
  showToast: (options: Omit<ToastMessage, 'id'>) => void;
  onExportData: () => void;
  onImportData: (file: File) => void;
  onClearAllData: () => void;
  ollamaModels: string[];
  isLoadingOllama: boolean;
  ollamaError: string | null;
  onFetchOllama: () => void;
  activeTab: SettingsTab;
  setActiveTab: (tab: SettingsTab) => void;
  isDarkMode: boolean;
  onToggleColorScheme: () => void;
  uiFont: UIFont;
  setUiFont: (font: UIFont) => void;
  modelIconStyle: ModelIconStyle;
  setModelIconStyle: (style: ModelIconStyle) => void;
  autoScrollLock: boolean;
  setAutoScrollLock: (enabled: boolean) => void;
  showSuggestionCards: boolean;
  setShowSuggestionCards: (enabled: boolean) => void;
  showThinkingAnimation: boolean;
  setShowThinkingAnimation: (enabled: boolean) => void;
  highlightedSetting: string | null;
  onHighlightComplete: () => void;
  openRouterModels: string;
  setOpenRouterModels: (models: string) => void;
}

const AppearanceSettings: React.FC<Pick<SettingsPanelProps, 'theme' | 'setTheme' | 'fontSize' | 'setFontSize' | 'isDarkMode' | 'onToggleColorScheme' | 'uiFont' | 'setUiFont' | 'modelIconStyle' | 'setModelIconStyle'>> = (props) => (
  <SettingsCard title="Appearance" description="Customize contrast mode, editorial typography, and surface styling.">
    <SettingRow label="Color Mode" description="Switch cleanly between crisp Light and obsidian Dark surfaces.">
      <ThemeSelector isDarkMode={props.isDarkMode} onToggle={props.onToggleColorScheme} />
    </SettingRow>
    <SettingRow label="Theme Palette" description="Select a base palette preset for the workspace.">
      <ThemeToggler currentTheme={props.theme} setTheme={props.setTheme} />
    </SettingRow>
    <SettingRow label="UI Font Family" description="Change the primary font used throughout the interface.">
      <SegmentedControl value={props.uiFont} onChange={(v) => props.setUiFont(v as UIFont)} options={[{ value: 'sans', label: 'Sans-Serif' }, { value: 'serif', label: 'Serif' }, { value: 'mono', label: 'Monospace' }]} />
    </SettingRow>
    <SettingRow label="Font Size">
      <SegmentedControl value={props.fontSize} onChange={(val) => props.setFontSize(val as FontSize)} options={[{ value: 'sm', label: 'Small' }, { value: 'base', label: 'Medium' }, { value: 'lg', label: 'Large' }]} />
    </SettingRow>
    <SettingRow label="Model Icon Style" description="Choose between subtle accent glow or minimal monochrome icons.">
      <SegmentedControl value={props.modelIconStyle} onChange={(v) => props.setModelIconStyle(v as ModelIconStyle)} options={[{ value: 'plain', label: 'Plain' }, { value: 'glow', label: 'Glow' }]} />
    </SettingRow>
  </SettingsCard>
);

const ChatSettings: React.FC<Pick<SettingsPanelProps, 'enterToSend' | 'setEnterToSend' | 'typingSpeed' | 'setTypingSpeed' | 'animationStyle' | 'setAnimationStyle' | 'autoScrollLock' | 'setAutoScrollLock' | 'showSuggestionCards' | 'setShowSuggestionCards' | 'showThinkingAnimation' | 'setShowThinkingAnimation'>> = (props) => (
  <SettingsCard title="Chat Experience" description="Control how you interact with the chat interface.">
    <SettingRow label="Enter to Send" description="Use the Enter key to send messages. Shift+Enter will create a new line.">
      <Switch checked={props.enterToSend} onChange={props.setEnterToSend} ariaLabel="Enter to Send" />
    </SettingRow>
    <SettingRow label="Typing Speed" description="The simulated typing speed for the AI's streaming response.">
      <SegmentedControl value={props.typingSpeed} onChange={(v) => props.setTypingSpeed(v as TypingSpeed)} options={[{ value: 'slow', label: 'Slow' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Fast' }]} />
    </SettingRow>
    <SettingRow label="Animation Style" description="The style of animation for new messages appearing.">
      <SegmentedControl value={props.animationStyle} onChange={(v) => props.setAnimationStyle(v as AnimationStyle)} options={[{ value: 'fade', label: 'Fade' }, { value: 'scale', label: 'Scale' }, { value: 'none', label: 'None' }]} />
    </SettingRow>
    <SettingRow label="Show 'Thinking' Animation" description="Display the step-by-step thinking process and MCP tool traces before a response is generated.">
      <Switch checked={props.showThinkingAnimation} onChange={props.setShowThinkingAnimation} ariaLabel="Show Thinking Animation" />
    </SettingRow>
    <SettingRow label="Show Suggestion Cards" description="Show prompt suggestion cards on new, empty chats.">
      <Switch checked={props.showSuggestionCards} onChange={props.setShowSuggestionCards} ariaLabel="Show Suggestion Cards" />
    </SettingRow>
    <SettingRow label="Auto-Scroll Lock" description="Prevent the chat from scrolling down automatically when new messages arrive while you are scrolled up.">
      <Switch checked={props.autoScrollLock} onChange={props.setAutoScrollLock} ariaLabel="Auto-Scroll Lock" />
    </SettingRow>
  </SettingsCard>
);

const MCPStatusIndicator: React.FC<{ status: MCPServer['status']; isTesting?: boolean; isAuthenticating?: boolean }> = ({ status, isTesting, isAuthenticating }) => {
  if (isAuthenticating) {
    return (
      <span className="flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
        <RefreshCwIcon className="w-3.5 h-3.5 animate-spin" />
        Waiting for sign-in...
      </span>
    );
  }
  if (isTesting) {
    return (
      <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
        <RefreshCwIcon className="w-3.5 h-3.5 animate-spin" />
        Connecting...
      </span>
    );
  }
  const statusMap = {
    online: { text: 'Online', color: 'text-emerald-600 dark:text-emerald-400', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
    auth_required: { text: 'Sign-in required', color: 'text-amber-600 dark:text-amber-400', icon: <Lock className="w-3.5 h-3.5" /> },
    offline: { text: 'Offline', color: 'text-red-500', icon: <XCircle className="w-3.5 h-3.5" /> },
    untested: { text: 'Untested', color: 'text-muted-foreground', icon: <CircleDashed className="w-3.5 h-3.5" /> },
  };
  const { text, color, icon } = statusMap[status] ?? statusMap.untested;
  return <span className={`flex items-center gap-1.5 text-xs font-medium ${color}`}>{icon}{text}</span>;
};

const TagInput: React.FC<{
  tags: string[];
  setTags: (tags: string[]) => void;
  placeholder: string;
}> = ({ tags, setTags, placeholder }) => {
  const [inputValue, setInputValue] = useState('');

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && inputValue.trim()) {
      e.preventDefault();
      const newTag = inputValue.trim();
      if (!tags.includes(newTag)) {
        setTags([...tags, newTag]);
      }
      setInputValue('');
    }
  };

  const removeTag = (tagToRemove: string) => {
    setTags(tags.filter((tag) => tag !== tagToRemove));
  };

  return (
    <div className="bg-input border border-border rounded-md px-3 py-2 text-base sm:text-sm focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
      <div className="flex flex-wrap gap-2">
        {tags.map((tag) => (
          <div key={tag} className="flex items-center gap-1.5 bg-primary/10 text-primary font-medium text-xs rounded-md pl-2 pr-1 py-0.5">
            <span className="break-all">{tag}</span>
            <button type="button" onClick={() => removeTag(tag)} className="p-0.5 rounded-full hover:bg-primary/20" aria-label={`Remove ${tag}`}>
              <XCircle className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="bg-transparent focus:outline-none flex-1 min-w-[140px] text-base sm:text-sm"
        />
      </div>
    </div>
  );
};

const ProviderCard = (props: any) => {
  const { provider, apiKeys, setApiKeys, showToast, highlightedSetting, onHighlightComplete } = props;
  const safeApiKeys = apiKeys || {};
  const safeOllamaModels = Array.isArray(props.ollamaModels) ? props.ollamaModels : [];
  const [isExpanded, setIsExpanded] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [key, setKey] = useState<string>(safeApiKeys[provider.apiKeyName] || '');

  useEffect(() => {
    setKey(safeApiKeys[provider.apiKeyName] || '');
  }, [safeApiKeys[provider.apiKeyName]]);

  const [openRouterModelsState, setOpenRouterModelsState] = useState<string[]>(
    provider.id === 'api-key-openrouter' ? (props.openRouterModels || '').split(',').map((s: string) => s.trim()).filter(Boolean) : [],
  );

  useEffect(() => {
    if (provider.id === 'api-key-openrouter') {
      setOpenRouterModelsState(
        (props.openRouterModels || '').split(',').map((s: string) => s.trim()).filter(Boolean),
      );
    }
  }, [provider.id, props.openRouterModels]);

  const handleUpdateOpenRouterModels = (nextModels: string[]) => {
    const deduped = Array.from(
      new Set(nextModels.map((m) => m.trim().replace(/^openrouter\//i, '')).filter(Boolean)),
    );
    setOpenRouterModelsState(deduped);
    props.setOpenRouterModels?.(deduped.join(','));
  };

  const handleToggleOpenRouterModel = (modelId: string) => {
    const cleaned = modelId.trim().replace(/^openrouter\//i, '');
    if (!cleaned) return;
    const exists = openRouterModelsState.includes(cleaned);
    const next = exists
      ? openRouterModelsState.filter((id) => id !== cleaned)
      : [...openRouterModelsState, cleaned];
    handleUpdateOpenRouterModels(next);
    showToast({
      message: exists ? `Removed ${cleaned}` : `Added ${cleaned} to OpenRouter`,
      type: exists ? 'info' : 'success',
    });
  };

  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (highlightedSetting === provider.id) {
      setIsExpanded(true);
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      ref.current?.classList.add('ring-2', 'ring-primary/80', 'ring-offset-2', 'ring-offset-background');
      setTimeout(() => {
        ref.current?.classList.remove('ring-2', 'ring-primary/80', 'ring-offset-2', 'ring-offset-background');
        onHighlightComplete();
      }, 2500);
    }
  }, [highlightedSetting, provider.id, onHighlightComplete]);

  const isOllama = provider.id === 'api-key-ollama';
  const isConfigured = !!safeApiKeys[provider.apiKeyName];
  const isOllamaConnected = isOllama && safeOllamaModels.length > 0;
  const isOllamaError = isOllama && props.ollamaError;
  const isOllamaLoading = props.isLoadingOllama;

  const handleSave = () => {
    const trimmedKey = key.trim();
    setKey(trimmedKey);
    setApiKeys({ [provider.apiKeyName]: trimmedKey });
    showToast({ message: `${provider.name} settings saved!`, type: 'success' });
    if (provider.id !== 'api-key-ollama') {
      setIsExpanded(false);
    }
  };

  const handleOpenRouterSave = () => {
    props.setOpenRouterModels(openRouterModelsState.join(','));
    handleSave();
  };

  const handleOllamaConnect = () => {
    const trimmedUrl = key.trim();
    setKey(trimmedUrl);
    setApiKeys({ ollamaUrl: trimmedUrl });
    props.onFetchOllama();
  };

  const renderPlainApiKeyInput = () => {
    const isSecretField = !isOllama;
    return (
      <InputGroup className="h-10">
        <InputGroupInput
          type={isSecretField && !showSecret ? 'password' : 'text'}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={provider.placeholder}
          aria-label={`${provider.name} API key`}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          className="font-mono text-sm"
        />
        <InputGroupAddon align="inline-end" className="gap-1">
          {isSecretField && (
            <InputGroupButton
              onClick={() => setShowSecret((prev) => !prev)}
              aria-label={showSecret ? `Hide ${provider.name} API key` : `Show ${provider.name} API key`}
            >
              {showSecret ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </InputGroupButton>
          )}
          {key && (
            <InputGroupButton
              onClick={() => setKey('')}
              aria-label={`Clear ${provider.name} API key`}
            >
              <XIcon className="size-3.5" />
            </InputGroupButton>
          )}
        </InputGroupAddon>
      </InputGroup>
    );
  };

  return (
    <div ref={ref} className="bg-card/80 border border-border rounded-xl shadow-sm transition-all duration-300">
      <div className="p-4">
        <div className="flex justify-between items-start gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 flex items-center justify-center flex-shrink-0">{provider.icon}</div>
            <h4 className="font-semibold text-foreground truncate">{provider.name}</h4>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-medium flex-shrink-0">
            {isConfigured ? (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Configured</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <CircleDashed className="w-3.5 h-3.5" />
                <span>Not set</span>
              </span>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-2 min-h-[2.25rem]">{provider.description}</p>
      </div>
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="border-t border-border p-4 space-y-3.5">
              {provider.id === 'api-key-openrouter' ? (
                <>
                  {renderPlainApiKeyInput()}
                  <div className="space-y-2">
                    <label className="text-[11px] font-medium text-muted-foreground block">
                      Added OpenRouter Models (or type an ID and press Enter)
                    </label>
                    <TagInput
                      tags={openRouterModelsState}
                      setTags={handleUpdateOpenRouterModels}
                      placeholder="e.g. nvidia/nemotron-3-super-120b-a12b:free"
                    />
                  </div>
                  <OpenRouterModelBrowser
                    addedModelIds={openRouterModelsState}
                    onToggleModel={handleToggleOpenRouterModel}
                  />
                </>
              ) : isOllama ? (
                <>
                  <input
                    type="text"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder={provider.placeholder}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    className="w-full min-h-[42px] bg-background border border-border rounded-lg px-3 py-2 text-base sm:text-sm font-mono focus:border-foreground/40 focus:outline-none"
                  />
                  {key && (
                    <div className="pt-1">
                      <button type="button" onClick={handleOllamaConnect} disabled={isOllamaLoading} className="w-full min-h-[40px] flex items-center justify-center gap-2 bg-secondary text-secondary-foreground text-xs font-medium px-3 py-2 rounded-lg hover:bg-secondary/90 disabled:opacity-70">
                        {isOllamaLoading ? <div className="w-4 h-4 border-2 border-t-transparent border-current rounded-full animate-spin" /> : <ScanIcon className="w-4 h-4" />}
                        {isOllamaLoading ? 'Fetching...' : 'Connect & Fetch Models'}
                      </button>
                      {isOllamaError && <p className="text-xs text-red-500 mt-2">{props.ollamaError}</p>}
                      {isOllamaConnected && (
                        <div className="mt-2 text-xs text-emerald-500 flex items-center gap-1.5"><CheckIcon className="w-3.5 h-3.5" /> Connected. Found {safeOllamaModels.length} models.</div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                renderPlainApiKeyInput()
              )}
              <div className="flex justify-end gap-2">
                {!isOllama && (
                  <button type="button" onClick={provider.id === 'api-key-openrouter' ? handleOpenRouterSave : handleSave} className="min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90">
                    Save
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="p-2 border-t border-border">
        <button type="button" onClick={() => setIsExpanded((p) => !p)} className="w-full min-h-[36px] text-center text-xs font-medium text-primary hover:bg-primary/10 rounded-md py-1.5 transition-colors">
          {isExpanded ? 'Collapse' : 'Configure'}
        </button>
      </div>
    </div>
  );
};

const formatSchemaSummary = (schema?: Record<string, any>): string => {
  if (!schema || typeof schema !== 'object' || !schema.properties) return 'No parameters';
  const props = Object.keys(schema.properties);
  if (props.length === 0) return 'No parameters';
  const required = new Set<string>(Array.isArray(schema.required) ? schema.required : []);
  return props.map((key) => `${key}${required.has(key) ? '*' : ''}`).join(', ');
};

const buildSampleArgs = (schema?: Record<string, any>): string => {
  if (!schema || typeof schema !== 'object' || !schema.properties) return '{}';
  const sample: Record<string, any> = {};
  for (const [key, propSchema] of Object.entries<any>(schema.properties)) {
    if (propSchema?.default !== undefined) {
      sample[key] = propSchema.default;
    } else if (propSchema?.type === 'number' || propSchema?.type === 'integer') {
      sample[key] = 1;
    } else if (propSchema?.type === 'boolean') {
      sample[key] = true;
    } else if (propSchema?.type === 'array') {
      sample[key] = [];
    } else {
      sample[key] = '';
    }
  }
  return JSON.stringify(sample, null, 2);
};

const MCPToolRow: React.FC<{
  server: MCPServer;
  tool: MCPTool;
  onToggle?: () => void;
  onCallTool?: (args: Record<string, unknown>) => Promise<{ isError: boolean; text: string }>;
}> = ({ server, tool, onToggle, onCallTool }) => {
  const [isTestOpen, setIsTestOpen] = useState(false);
  const [argsJson, setArgsJson] = useState(() => buildSampleArgs(tool.inputSchema));
  const [isRunning, setIsRunning] = useState(false);
  const [testResult, setTestResult] = useState<{ isError: boolean; text: string } | null>(null);

  const isToolEnabled = server.enabled !== false && tool.enabled !== false;

  const handleRunTest = async () => {
    if (!onCallTool) return;
    let parsedArgs: Record<string, unknown> = {};
    try {
      const trimmed = argsJson.trim();
      parsedArgs = trimmed ? JSON.parse(trimmed) : {};
      if (!parsedArgs || typeof parsedArgs !== 'object' || Array.isArray(parsedArgs)) {
        setTestResult({ isError: true, text: 'Arguments must be a JSON object.' });
        return;
      }
    } catch {
      setTestResult({ isError: true, text: 'Invalid JSON syntax in tool arguments.' });
      return;
    }

    setIsRunning(true);
    setTestResult(null);
    try {
      const res = await onCallTool(parsedArgs);
      setTestResult(res);
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className={`rounded-lg border transition-colors ${isToolEnabled ? 'bg-background/70 border-border' : 'bg-muted/30 border-border/60 opacity-75'}`}>
      <div className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <code className="text-xs font-mono font-semibold text-primary">/{tool.command}</code>
            <span className="text-[11px] font-mono text-muted-foreground">
              ({formatSchemaSummary(tool.inputSchema)})
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{tool.description || 'MCP tool'}</p>
        </div>
        <div className="flex items-center gap-2.5 flex-shrink-0">
          {onCallTool && (
            <button
              type="button"
              onClick={() => setIsTestOpen((v) => !v)}
              className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-medium border transition-colors flex items-center gap-1.5 ${
                isTestOpen ? 'bg-primary/10 text-primary border-primary/40' : 'bg-background text-muted-foreground border-border hover:text-foreground hover:bg-accent'
              }`}
            >
              <PlayIcon className="w-3.5 h-3.5" />
              <span>Test</span>
            </button>
          )}
          {onToggle && (
            <Switch
              checked={tool.enabled !== false}
              onChange={() => onToggle()}
              ariaLabel={`Toggle tool ${tool.command}`}
            />
          )}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {isTestOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-border"
          >
            <div className="p-3 space-y-2.5 bg-muted/20">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">JSON Arguments</label>
                <button
                  type="button"
                  onClick={handleRunTest}
                  disabled={isRunning}
                  className="min-h-[34px] px-3 py-1 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-60 flex items-center gap-1.5"
                >
                  {isRunning ? <RefreshCwIcon className="w-3.5 h-3.5 animate-spin" /> : <PlayIcon className="w-3.5 h-3.5" />}
                  <span>{isRunning ? 'Running...' : 'Run Tool'}</span>
                </button>
              </div>
              <textarea
                value={argsJson}
                onChange={(e) => setArgsJson(e.target.value)}
                rows={3}
                spellCheck={false}
                className="w-full bg-input border border-border rounded-md p-2 font-mono text-xs text-foreground focus:border-primary focus:outline-none"
              />
              {testResult && (
                <div className={`rounded-md p-2.5 border text-xs font-mono whitespace-pre-wrap break-words max-h-48 overflow-y-auto ${testResult.isError ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-background border-border text-foreground'}`}>
                  <div className="flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase mb-1 opacity-80">
                    <TerminalIcon className="w-3.5 h-3.5" />
                    <span>{testResult.isError ? 'Error' : 'Tool Output'}</span>
                  </div>
                  {testResult.text}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const MCP_PRESETS = [
  {
    name: 'DeepWiki MCP',
    url: 'https://mcp.deepwiki.com/mcp',
    description: 'Query public GitHub repo documentation',
  },
  {
    name: 'Cloudflare Docs MCP',
    url: 'https://docs.mcp.cloudflare.com/mcp',
    description: 'Search Cloudflare developer documentation',
  },
];

const MCPAgentToolsCard: React.FC<SettingsPanelProps> = (props) => {
  const {
    mcpServers,
    onAddMcpServer,
    onToggleMcpServer,
    onToggleMcpTool,
    onDeleteMcpServer,
    onTestMcpServer,
    onAuthorizeMcpServer,
    onDisconnectMcpOAuth,
    onCallMcpTool,
    testingMcpServerIds,
    authenticatingMcpServerIds,
    pendingMcpAuthUrls,
    highlightedSetting,
    onHighlightComplete,
  } = props;

  const [newMcpName, setNewMcpName] = useState('');
  const [newMcpUrl, setNewMcpUrl] = useState('');
  const [newMcpAuth, setNewMcpAuth] = useState('');
  const [showAuthInput, setShowAuthInput] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [expandedServers, setExpandedServers] = useState<Record<string, boolean>>({});
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (highlightedSetting === 'mcp-servers') {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      cardRef.current?.classList.add('ring-2', 'ring-primary/80', 'ring-offset-2', 'ring-offset-background');
      const timer = setTimeout(() => {
        cardRef.current?.classList.remove('ring-2', 'ring-primary/80', 'ring-offset-2', 'ring-offset-background');
        onHighlightComplete();
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [highlightedSetting, onHighlightComplete]);

  const safeMcpServers = Array.isArray(mcpServers) ? mcpServers : [];
  const hasBuiltin = safeMcpServers.some((s) => (s.url || '').toLowerCase() === BUILTIN_MCP_URL);
  const activeServerCount = safeMcpServers.filter((s) => s.enabled !== false && s.status === 'online').length;
  const activeToolCount = safeMcpServers.reduce((acc, s) => {
    if (s.enabled === false || s.status !== 'online') return acc;
    const tools = s.tools || [];
    return acc + tools.filter((t) => t.enabled !== false).length;
  }, 0);

  const toggleServerToolsPanel = (serverId: string) => {
    setExpandedServers((prev) => ({ ...prev, [serverId]: !prev[serverId] }));
  };

  const handleEnableBuiltin = async () => {
    if (!onAddMcpServer || hasBuiltin) return;
    setIsAdding(true);
    try {
      await onAddMcpServer('Nexus Built-in MCP', BUILTIN_MCP_URL);
    } finally {
      setIsAdding(false);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddMcpServer) return;
    if (!newMcpName.trim() || !newMcpUrl.trim()) {
      props.showToast({ message: 'Server name and endpoint URL are required.', type: 'error' });
      return;
    }
    setIsAdding(true);
    try {
      await onAddMcpServer(newMcpName.trim(), newMcpUrl.trim(), newMcpAuth.trim() || undefined);
      setNewMcpName('');
      setNewMcpUrl('');
      setNewMcpAuth('');
      setShowAuthInput(false);
    } finally {
      setIsAdding(false);
    }
  };

  const transportLabel = (transport?: MCPServer['transport']) => {
    if (transport === 'builtin') return 'Built-in MCP';
    if (transport === 'registry') return 'Registry JSON';
    return 'MCP Streamable HTTP';
  };

  return (
    <div ref={cardRef} id="mcp-servers" className="md:col-span-2 xl:col-span-3 bg-card border border-border rounded-xl shadow-sm transition-all duration-300 overflow-hidden">
      {/* Header */}
      <div className="p-4 sm:p-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary flex-shrink-0">
            <ServerIcon className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-base sm:text-lg font-semibold text-foreground">MCP Agent Tools</h4>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Connect Model Context Protocol (MCP) servers over Streamable HTTP or enable built-in tools so your AI agents can discover and invoke tools automatically during chat.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0 text-xs font-medium tabular-nums text-muted-foreground bg-muted/50 px-3 py-2 rounded-lg border border-border self-start sm:self-center">
          {activeToolCount > 0 ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <CircleDashed className="w-3.5 h-3.5 text-muted-foreground" />
          )}
          <span>{activeServerCount} online · {activeToolCount} tool{activeToolCount === 1 ? '' : 's'} active</span>
        </div>
      </div>

      {/* Quick Start Bar */}
      <div className="px-4 sm:px-6 py-3.5 bg-muted/30 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleEnableBuiltin}
            disabled={hasBuiltin || isAdding}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              hasBuiltin
                ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30 cursor-default'
                : 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm'
            }`}
          >
            {hasBuiltin ? <CheckIcon className="w-4 h-4" /> : <SparklesIcon className="w-4 h-4" />}
            <span>{hasBuiltin ? 'Built-in Nexus MCP Enabled' : 'Enable Built-in Nexus MCP (5 Tools)'}</span>
          </button>
          <span className="text-xs text-muted-foreground hidden sm:inline">or pre-fill a public server:</span>
          {MCP_PRESETS.map((preset) => (
            <button
              key={preset.url}
              type="button"
              onClick={() => {
                setNewMcpName(preset.name);
                setNewMcpUrl(preset.url);
              }}
              className="min-h-[36px] px-2.5 py-1 rounded-md text-xs font-medium bg-background border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
            >
              + {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Connected Servers List */}
      <div className="p-4 sm:p-6 space-y-4">
        {safeMcpServers.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-6 text-center bg-muted/20">
            <ServerIcon className="w-8 h-8 mx-auto text-muted-foreground/60 mb-2" />
            <p className="text-sm font-medium text-foreground">No MCP servers connected yet</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
              Enable the Built-in Nexus MCP server above for instant time, math, unit conversion, webpage inspection, and JSON tools — or add any Streamable HTTP MCP endpoint below.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {safeMcpServers.map((server) => {
              const isTesting = testingMcpServerIds?.has(server.id) ?? false;
              const isAuthenticating = authenticatingMcpServerIds?.has(server.id) ?? false;
              const pendingAuthUrl = pendingMcpAuthUrls?.[server.id];
              const serverTools = server.tools || [];
              const enabledToolCount = serverTools.filter((t) => t.enabled !== false).length;
              const isToolsOpen = !!expandedServers[server.id];
              const isServerEnabled = server.enabled !== false;
              const needsOAuthSignIn =
                server.url !== BUILTIN_MCP_URL &&
                (server.status === 'auth_required' ||
                  (server.status === 'offline' &&
                    typeof server.error === 'string' &&
                    /sign\s*in|401|unauthori[sz]ed|oauth|authenticate/i.test(server.error)));

              return (
                <div key={server.id} className={`rounded-xl border transition-colors ${isServerEnabled ? 'bg-background/60 border-border' : 'bg-muted/20 border-border/70'}`}>
                  <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 border ${server.status === 'online' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500' : needsOAuthSignIn ? 'bg-amber-500/10 border-amber-500/25 text-amber-500' : 'bg-muted border-border text-muted-foreground'}`}>
                        <ServerIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-sm text-foreground truncate">{server.name}</p>
                          <span className="text-[11px] font-medium text-muted-foreground">· {transportLabel(server.transport)}</span>
                          <MCPStatusIndicator status={needsOAuthSignIn ? 'auth_required' : server.status} isTesting={isTesting} isAuthenticating={isAuthenticating} />
                          {server.status === 'online' && server.oauth?.authorized && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              <ShieldCheck className="w-3 h-3" />
                              OAuth
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-muted-foreground truncate mt-0.5">{server.url}</p>
                        {(server.status === 'offline' || server.status === 'auth_required') && server.error && (
                          <p className={`text-xs mt-1.5 break-words ${needsOAuthSignIn ? 'text-amber-700 dark:text-amber-300' : 'text-red-500'}`}>
                            {server.error}
                          </p>
                        )}

                        {/* OAuth 2.1 Sign-In Action Banner */}
                        {needsOAuthSignIn && onAuthorizeMcpServer && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isAuthenticating || isTesting}
                              onClick={() => void onAuthorizeMcpServer(server.id)}
                              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-foreground text-background hover:opacity-90 disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-2 transition-opacity shadow-xs"
                            >
                              {isAuthenticating ? (
                                <RefreshCwIcon className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <LogIn className="w-3.5 h-3.5" />
                              )}
                              <span>{isAuthenticating ? 'Waiting for sign-in...' : 'Sign in to Connect'}</span>
                            </button>

                            {isAuthenticating && pendingAuthUrl && (
                              <a
                                href={pendingAuthUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[40px] px-3 py-2 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium text-foreground inline-flex items-center gap-1.5 transition-colors"
                              >
                                <span>Open Sign-In Page</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleServerToolsPanel(server.id)}
                        className="min-h-[36px] px-2.5 py-1 rounded-md text-xs font-medium bg-muted/60 hover:bg-muted text-foreground flex items-center gap-1.5 transition-colors tabular-nums"
                      >
                        <WrenchIcon className="w-3.5 h-3.5 text-primary" />
                        <span>Tools ({enabledToolCount}/{serverTools.length})</span>
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isToolsOpen ? 'rotate-180' : ''}`} />
                      </button>

                      {server.oauth?.authorized && onDisconnectMcpOAuth && (
                        <Tooltip content="Sign out of OAuth session">
                          <button
                            type="button"
                            onClick={() => void onDisconnectMcpOAuth(server.id)}
                            aria-label={`Sign out of ${server.name}`}
                            className="min-w-[36px] min-h-[36px] px-2 flex items-center justify-center gap-1 hover:bg-accent rounded-md text-xs text-muted-foreground hover:text-foreground"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                          </button>
                        </Tooltip>
                      )}

                      {onToggleMcpServer && (
                        <Switch
                          checked={isServerEnabled}
                          onChange={() => onToggleMcpServer(server.id)}
                          ariaLabel={`Enable ${server.name}`}
                        />
                      )}

                      <Tooltip content="Reconnect & Refresh Tools">
                        <button
                          type="button"
                          onClick={() => onTestMcpServer(server.id)}
                          disabled={isTesting}
                          aria-label={`Refresh ${server.name}`}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center hover:bg-accent rounded-md text-muted-foreground hover:text-foreground disabled:opacity-50"
                        >
                          <RefreshCwIcon className={`w-4 h-4 ${isTesting ? 'animate-spin text-primary' : ''}`} />
                        </button>
                      </Tooltip>

                      <DeleteButton
                        onConfirm={() => onDeleteMcpServer ? onDeleteMcpServer(server.id) : props.onSetMcpServers(safeMcpServers.filter((s) => s.id !== server.id))}
                        variant="icon"
                        size="sm"
                        confirmLabel="Remove?"
                        ariaLabel={`Delete ${server.name}`}
                      />
                    </div>
                  </div>

                  {/* Expandable Tools List */}
                  <AnimatePresence initial={false}>
                    {isToolsOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden border-t border-border"
                      >
                        <div className="p-3.5 sm:p-4 bg-muted/20 space-y-2">
                          {serverTools.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                              No tools discovered yet. Click the refresh icon to connect and fetch tools from this server.
                            </p>
                          ) : (
                            serverTools.map((tool) => (
                              <MCPToolRow
                                key={tool.id || tool.command}
                                server={server}
                                tool={tool}
                                onToggle={onToggleMcpTool ? () => onToggleMcpTool(server.id, tool.command) : undefined}
                                onCallTool={onCallMcpTool ? (args) => onCallMcpTool(server.id, tool.command, args) : undefined}
                              />
                            ))
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}

        {/* Add New MCP Server Form */}
        <form onSubmit={handleAddSubmit} className="pt-4 border-t border-border space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h5 className="text-sm font-semibold text-foreground">Add MCP Server</h5>
            <button
              type="button"
              onClick={() => setShowAuthInput((v) => !v)}
              className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
            >
              <KeyRoundIcon className="w-3.5 h-3.5" />
              <span>{showAuthInput ? 'Hide Auth Header' : 'Add Auth Token (Optional)'}</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newMcpName}
              onChange={(e) => setNewMcpName(e.target.value)}
              placeholder="Server Name (e.g., DeepWiki MCP)"
              className="w-full min-h-[42px] bg-input border border-border rounded-lg px-3 py-2 text-base sm:text-sm focus:border-primary focus:outline-none"
            />
            <input
              type="text"
              value={newMcpUrl}
              onChange={(e) => setNewMcpUrl(e.target.value)}
              placeholder="https://mcp.example.com/mcp or builtin://nexus-mcp"
              className="w-full min-h-[42px] bg-input border border-border rounded-lg px-3 py-2 text-base sm:text-sm focus:border-primary focus:outline-none"
            />
          </div>
          {showAuthInput && (
            <input
              type="text"
              value={newMcpAuth}
              onChange={(e) => setNewMcpAuth(e.target.value)}
              placeholder="Optional Authorization header (e.g., Bearer sk-...)"
              aria-label="MCP Authorization header"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="w-full min-h-[42px] bg-input border border-border rounded-lg px-3 py-2 text-base sm:text-sm font-mono focus:border-primary focus:outline-none"
            />
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <p className="text-xs text-muted-foreground">
              Supports MCP Streamable HTTP (JSON-RPC 2.0) and legacy registry endpoints. Enabled tools are automatically exposed to the AI agent in chat and via <code className="font-mono text-foreground">/tool</code> commands.
            </p>
            <button
              type="submit"
              disabled={isAdding || !newMcpName.trim() || !newMcpUrl.trim()}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap flex-shrink-0"
            >
              {isAdding ? <RefreshCwIcon className="w-4 h-4 animate-spin" /> : <PlusIcon className="w-4 h-4" />}
              <span>{isAdding ? 'Connecting...' : 'Connect & Discover Tools'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const ConnectionsSettings: React.FC<SettingsPanelProps> = (props) => {
  const providers = [
    { id: 'api-key-openai', name: 'OpenAI', icon: <OpenAIIcon className="w-6 h-6" />, description: 'Connect to GPT-5, o4-mini, and GPT-4.1 models.', apiKeyName: 'openAI', placeholder: 'sk-...', category: 'AI Models' },
    { id: 'api-key-anthropic', name: 'Anthropic', icon: <AnthropicIcon className="w-6 h-6" />, description: 'Integrate Claude 4 and Claude 3.7 models for reasoning and coding.', apiKeyName: 'anthropic', placeholder: 'sk-ant-...', category: 'AI Models' },
    { id: 'api-key-openrouter', name: 'OpenRouter', icon: <OpenRouterIcon className="w-6 h-6" />, description: 'Access hundreds of frontier and open-weight models via a single API.', apiKeyName: 'openRouter', placeholder: 'sk-or-...', category: 'Model Routers' },
    { id: 'api-key-ollama', name: 'Ollama', icon: <OllamaIcon className="w-6 h-6" />, description: 'Connect to open-source models running on your local machine.', apiKeyName: 'ollamaUrl', placeholder: 'http://localhost:11434', category: 'Local Models' },
    { id: 'piston', name: 'Piston', icon: <WrenchIcon className="w-6 h-6 text-muted-foreground" />, description: 'Enables Python code execution in the chat.', apiKeyName: 'pistonApiKey', placeholder: 'Optional: Enter your key', category: 'Tools & Services' },
    { id: 'tavily', name: 'Tavily', icon: <SearchIcon className="w-6 h-6 text-muted-foreground" />, description: 'Advanced search API for RAG workflows.', apiKeyName: 'tavilyApiKey', placeholder: 'tvly-...', category: 'Tools & Services' },
    { id: 'brave', name: 'Brave Search', icon: <SearchIcon className="w-6 h-6 text-muted-foreground" />, description: 'Privacy-preserving search API for web results.', apiKeyName: 'braveApiKey', placeholder: 'Enter your Brave API key', category: 'Tools & Services' },
    { id: 'serper', name: 'Serper', icon: <SearchIcon className="w-6 h-6 text-muted-foreground" />, description: 'Google Search API for real-time results.', apiKeyName: 'serperApiKey', placeholder: 'Enter your Serper API key', category: 'Tools & Services' },
  ];

  const groupedProviders = providers.reduce((acc: Record<string, typeof providers>, provider) => {
    if (!acc[provider.category]) acc[provider.category] = [];
    acc[provider.category].push(provider);
    return acc;
  }, {});

  const categoryOrder = ['Agent Services', 'AI Models', 'Model Routers', 'Local Models', 'Tools & Services'];

  return (
    <div className="space-y-8">
      {categoryOrder.map((category) => (
        <div key={category}>
          <h3 className="text-lg sm:text-xl font-semibold text-foreground mb-4">{category}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
            {category === 'Agent Services' && <MCPAgentToolsCard {...props} />}
            {groupedProviders[category]?.map((provider) => (
              <ProviderCard key={provider.id} provider={provider} {...props} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

const DataSettings: React.FC<Pick<SettingsPanelProps, 'onExportData' | 'onImportData' | 'onClearAllData'>> = ({ onExportData, onImportData, onClearAllData }) => {
  const importRef = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-6">
      <SettingsCard title="Data Management" description="Export your workspace backup or restore conversations from JSON.">
        <input
          type="file"
          accept=".json,application/json"
          ref={importRef}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onImportData(file);
              e.target.value = '';
            }
          }}
        />
        <SettingRow label="Import Backup" description="Restore conversations and folders from a Nexus JSON backup file.">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => importRef.current?.click()}
            className="h-9"
          >
            <UploadIcon className="w-4 h-4" /> Import JSON
          </Button>
        </SettingRow>
        <SettingRow label="Export Workspace" description="Download all conversations, folders, and settings as a JSON file.">
          <Button
            type="button"
            size="sm"
            onClick={onExportData}
            className="h-9"
          >
            <DownloadIcon className="w-4 h-4" /> Export JSON
          </Button>
        </SettingRow>
      </SettingsCard>
      <SettingsCard title="Danger Zone" description="Permanent workspace actions — protected by two-step confirmation.">
        <SettingRow label="Clear All Conversations" description="Permanently delete all conversations and folders from local storage.">
          <DeleteButton
            onConfirm={onClearAllData}
            variant="solid"
            size="md"
            label="Clear All Data"
            confirmLabel="Confirm Clear"
            ariaLabel="Clear all conversations"
          />
        </SettingRow>
      </SettingsCard>
    </div>
  );
};

const AboutSettings: React.FC = () => (
  <SettingsCard title="About Nexus AI" description="Editorial multi-model conversational workspace">
    <SettingRow label="Version"><span className="text-sm font-mono text-foreground">2.1.0</span></SettingRow>
    <SettingRow label="Stack"><span className="text-sm text-muted-foreground">React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Animate UI, MCP Streamable HTTP</span></SettingRow>
  </SettingsCard>
);

export const SettingsPanel: React.FC<SettingsPanelProps> = (props) => {
  const { activeTab, setActiveTab } = props;

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'appearance', label: 'Appearance', icon: <PaletteIcon className="w-4 h-4" /> },
    { id: 'chat', label: 'Chat', icon: <MessageCircleIcon className="w-4 h-4" /> },
    { id: 'connections', label: 'Connections', icon: <PlugZapIcon className="w-4 h-4" /> },
    { id: 'data', label: 'Data', icon: <DatabaseIcon className="w-4 h-4" /> },
    { id: 'about', label: 'About', icon: <InfoIcon className="w-4 h-4" /> },
  ];

  const renderContent = () => {
    switch (activeTab) {
      case 'chat': return <ChatSettings {...props} />;
      case 'connections': return <ConnectionsSettings {...props} />;
      case 'data': return <DataSettings {...props} />;
      case 'about': return <AboutSettings />;
      case 'appearance':
      default:
        return <AppearanceSettings {...props} />;
    }
  };

  return (
    <div className="flex-1 min-h-0 h-full w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 bg-background overflow-y-auto scroll-pane overscroll-contain pb-safe">
      <div className="max-w-5xl w-full mx-auto pb-8">
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage appearance, chat behavior, model connections, and local data.</p>
        </div>

        <div className="border-b border-border mb-6 overflow-x-auto hide-scrollbar">
          <nav className="-mb-px flex space-x-5 sm:space-x-6 min-w-max" aria-label="Settings tabs">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative whitespace-nowrap min-h-[44px] pb-3 pt-1 px-1 font-medium text-sm inline-flex items-center gap-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="settings-active-tab-bar"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-foreground"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="animate-fade-in">
          {renderContent()}
        </div>
      </div>
    </div>
  );
};