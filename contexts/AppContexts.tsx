import React, { useState, useEffect, useCallback, createContext, useContext, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  type ToastMessage,
  type Theme,
  type TypingSpeed,
  type AnimationStyle,
  type FontSize,
  type ApiKeys,
  type MCPServer,
  type UIFont,
  type ModelIconStyle,
} from '../types';
import { CheckCircle2, InfoIcon, XCircle, XIcon } from '../components/Icons';
import { formatErrorMessage } from '../lib/utils';

const simpleUuid = () => `id-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

// ===============================================
// 1. Toast Context
// ===============================================

const TOAST_DURATION = 4800;

const Toast: React.FC<{ message: ToastMessage; onDismiss: (id: string) => void }> = ({
  message,
  onDismiss,
}) => {
  const [isPaused, setIsPaused] = useState(false);
  const dismiss = useCallback(() => onDismiss(message.id), [message.id, onDismiss]);

  useEffect(() => {
    if (isPaused) return;
    const timer = setTimeout(() => dismiss(), TOAST_DURATION);
    return () => clearTimeout(timer);
  }, [dismiss, isPaused]);

  const icons: Record<ToastMessage['type'], ReactNode> = {
    success: <CheckCircle2 className="w-4 h-4 text-emerald-500" />,
    info: <InfoIcon className="w-4 h-4 text-foreground" />,
    warning: <InfoIcon className="w-4 h-4 text-amber-500" />,
    error: <XCircle className="w-4 h-4 text-red-500" />,
  };

  const borderAccent: Record<ToastMessage['type'], string> = {
    success: 'border-emerald-500/25',
    info: 'border-border',
    warning: 'border-amber-500/30',
    error: 'border-red-500/35',
  };

  const cleanMessage =
    message.type === 'error' ? formatErrorMessage(message.message) : message.message;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className={`pointer-events-auto relative flex items-start gap-2.5 w-full sm:w-[360px] max-w-full bg-card/95 backdrop-blur-md text-card-foreground border ${borderAccent[message.type]} rounded-xl shadow-xl px-3.5 py-3 overflow-hidden`}
      role={message.type === 'error' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <div className="flex-shrink-0 mt-0.5">{message.icon || icons[message.type]}</div>
      <div className="flex-1 min-w-0 pr-5">
        <p className="text-xs sm:text-[13px] font-medium leading-snug break-words">{cleanMessage}</p>
        {message.onClick && (
          <button
            type="button"
            onClick={() => {
              message.onClick?.();
              dismiss();
            }}
            className="mt-1.5 inline-flex items-center text-xs font-semibold text-foreground underline underline-offset-2 hover:opacity-80"
          >
            {message.actionLabel || 'Undo'}
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          dismiss();
        }}
        className="absolute top-2 right-2 w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        aria-label="Dismiss notification"
      >
        <XIcon className="w-3.5 h-3.5" />
      </button>
      <div
        className="absolute bottom-0 left-0 h-[2px] bg-foreground/25"
        style={{
          animation: `toast-progress ${TOAST_DURATION}ms linear forwards`,
          animationPlayState: isPaused ? 'paused' : 'running',
        }}
      />
    </motion.div>
  );
};

const ToastContainer: React.FC<{ toasts: ToastMessage[]; onDismiss: (id: string) => void }> = ({
  toasts,
  onDismiss,
}) => (
  <div className="fixed top-3 inset-x-3 sm:inset-x-auto sm:top-4 sm:right-4 z-[100] flex flex-col items-center sm:items-end space-y-2 pointer-events-none pt-safe">
    <AnimatePresence>
      {toasts.map((toast) => (
        <Toast key={toast.id} message={toast} onDismiss={onDismiss} />
      ))}
    </AnimatePresence>
  </div>
);

export interface ToastContextType {
  showToast: (options: Omit<ToastMessage, 'id'>) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const showToast = useCallback((options: Omit<ToastMessage, 'id'>) => {
    setToasts((prev) => [...prev.slice(-3), { id: simpleUuid(), ...options }]);
  }, []);
  const dismissToast = useCallback(
    (id: string) => setToasts((prev) => prev.filter((t) => t.id !== id)),
    []
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextType => {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within a ToastProvider');
  return context;
};

// ===============================================
// 2. Settings Context
// ===============================================

export interface SettingsContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  typingSpeed: TypingSpeed;
  setTypingSpeed: (speed: TypingSpeed) => void;
  animationStyle: AnimationStyle;
  setAnimationStyle: (style: AnimationStyle) => void;
  fontSize: FontSize;
  setFontSize: (size: FontSize) => void;
  enterToSend: boolean;
  setEnterToSend: (enabled: boolean) => void;
  userName: string;
  setUserName: (name: string) => void;
  userAvatar: string;
  setUserAvatar: (avatar: string) => void;
  userEmail: string;
  setUserEmail: (email: string) => void;
  userBio: string;
  setUserBio: (bio: string) => void;
  apiKeys: ApiKeys;
  setApiKeys: (keys: Partial<ApiKeys>) => void;
  mcpServers: MCPServer[];
  setMcpServers: (servers: MCPServer[]) => void;
  openRouterModels: string;
  setOpenRouterModels: (models: string) => void;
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
  reasoningParsePdfAsImage: boolean;
  setReasoningParsePdfAsImage: (enabled: boolean) => void;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('theme') as Theme) || 'auto');
  const [typingSpeed, setTypingSpeed] = useState<TypingSpeed>(
    () => (localStorage.getItem('typingSpeed') as TypingSpeed) || 'normal'
  );
  const [animationStyle, setAnimationStyle] = useState<AnimationStyle>(
    () => (localStorage.getItem('animationStyle') as AnimationStyle) || 'fade'
  );
  const [fontSize, setFontSize] = useState<FontSize>(
    () => (localStorage.getItem('fontSize') as FontSize) || 'base'
  );
  const [enterToSend, setEnterToSend] = useState<boolean>(
    () => localStorage.getItem('enterToSend') !== 'false'
  );
  const [userName, setUserName] = useState<string>(() => localStorage.getItem('userName') || 'User');
  const [userAvatar, setUserAvatar] = useState<string>(
    () => localStorage.getItem('userAvatar') || 'U'
  );
  const [userEmail, setUserEmail] = useState<string>(
    () => localStorage.getItem('userEmail') || 'workspace@nexus.local'
  );
  const [userBio, setUserBio] = useState<string>(() => localStorage.getItem('userBio') || '');
  const [apiKeys, setApiKeysState] = useState<ApiKeys>({});
  const [mcpServers, setMcpServersState] = useState<MCPServer[]>([]);
  const [openRouterModels, setOpenRouterModels] = useState<string>(
    () =>
      localStorage.getItem('openRouterModels') ??
      'meta-llama/llama-4-maverick:free, deepseek/deepseek-r1:free, qwen/qwen3-235b-a22b:free, google/gemma-3-27b-it:free, mistralai/mistral-small-3.2-24b-instruct:free, moonshotai/kimi-k2:free'
  );
  const [uiFont, setUiFont] = useState<UIFont>(
    () => (localStorage.getItem('uiFont') as UIFont) || 'sans'
  );
  const [modelIconStyle, setModelIconStyle] = useState<ModelIconStyle>(
    () => (localStorage.getItem('modelIconStyle') as ModelIconStyle) || 'plain'
  );
  const [autoScrollLock, setAutoScrollLock] = useState<boolean>(
    () => localStorage.getItem('autoScrollLock') === 'true'
  );
  const [showSuggestionCards, setShowSuggestionCards] = useState<boolean>(
    () => localStorage.getItem('showSuggestionCards') !== 'false'
  );
  const [showThinkingAnimation, setShowThinkingAnimation] = useState<boolean>(
    () => localStorage.getItem('showThinkingAnimation') !== 'false'
  );
  const [reasoningParsePdfAsImage, setReasoningParsePdfAsImage] = useState<boolean>(
    () => localStorage.getItem('reasoningParsePdfAsImage') === 'true'
  );

  useEffect(() => {
    const body = document.body;
    const applyTheme = (t: Theme) => {
      const classesToRemove = Array.from(body.classList).filter((cls) => cls.startsWith('theme-'));
      if (classesToRemove.length > 0) body.classList.remove(...classesToRemove);
      body.classList.add(`theme-${t}`);
      const isDark = !t.endsWith('-light') && t !== 'solaris';
      document.documentElement.classList.toggle('dark', isDark);
    };

    if (theme === 'auto') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleSystemThemeChange = (e: MediaQueryListEvent) => {
        applyTheme(e.matches ? 'nexus' : 'solaris');
      };
      applyTheme(mediaQuery.matches ? 'nexus' : 'solaris');
      mediaQuery.addEventListener('change', handleSystemThemeChange);
      localStorage.setItem('theme', 'auto');
      return () => mediaQuery.removeEventListener('change', handleSystemThemeChange);
    } else {
      applyTheme(theme);
      localStorage.setItem('theme', theme);
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.fontSize = { sm: '14px', base: '16px', lg: '18px' }[fontSize];
    localStorage.setItem('fontSize', fontSize);
  }, [fontSize]);

  useEffect(() => {
    document.body.dataset.uiFont = uiFont;
    localStorage.setItem('uiFont', uiFont);
  }, [uiFont]);
  useEffect(() => {
    document.body.dataset.modelIconStyle = modelIconStyle;
    localStorage.setItem('modelIconStyle', modelIconStyle);
  }, [modelIconStyle]);
  useEffect(() => {
    localStorage.setItem('typingSpeed', typingSpeed);
  }, [typingSpeed]);
  useEffect(() => {
    localStorage.setItem('animationStyle', animationStyle);
  }, [animationStyle]);
  useEffect(() => {
    localStorage.setItem('enterToSend', String(enterToSend));
  }, [enterToSend]);
  useEffect(() => {
    localStorage.setItem('userName', userName);
  }, [userName]);
  useEffect(() => {
    localStorage.setItem('userAvatar', userAvatar);
  }, [userAvatar]);
  useEffect(() => {
    localStorage.setItem('userEmail', userEmail);
  }, [userEmail]);
  useEffect(() => {
    localStorage.setItem('userBio', userBio);
  }, [userBio]);
  useEffect(() => {
    localStorage.setItem('autoScrollLock', String(autoScrollLock));
  }, [autoScrollLock]);
  useEffect(() => {
    localStorage.setItem('showSuggestionCards', String(showSuggestionCards));
  }, [showSuggestionCards]);
  useEffect(() => {
    localStorage.setItem('showThinkingAnimation', String(showThinkingAnimation));
  }, [showThinkingAnimation]);
  useEffect(() => {
    localStorage.setItem('openRouterModels', openRouterModels);
  }, [openRouterModels]);
  useEffect(() => {
    localStorage.setItem('reasoningParsePdfAsImage', String(reasoningParsePdfAsImage));
  }, [reasoningParsePdfAsImage]);

  useEffect(() => {
    try {
      const savedKeys = localStorage.getItem('apiKeys');
      if (savedKeys) setApiKeysState(JSON.parse(savedKeys));
      const savedMcpServers = localStorage.getItem('mcpServers');
      if (savedMcpServers) setMcpServersState(JSON.parse(savedMcpServers));
    } catch (error) {
      console.error('Failed to parse settings from localStorage', error);
    }
  }, []);

  const setApiKeys = useCallback((newKeys: Partial<ApiKeys>) => {
    setApiKeysState((prev) => {
      const updatedKeys = { ...prev, ...newKeys };
      localStorage.setItem('apiKeys', JSON.stringify(updatedKeys));
      return updatedKeys;
    });
  }, []);

  const setMcpServers = useCallback((servers: MCPServer[]) => {
    setMcpServersState(servers);
    localStorage.setItem('mcpServers', JSON.stringify(servers));
  }, []);

  const value: SettingsContextType = {
    theme,
    setTheme,
    typingSpeed,
    setTypingSpeed,
    animationStyle,
    setAnimationStyle,
    fontSize,
    setFontSize,
    enterToSend,
    setEnterToSend,
    userName,
    setUserName,
    userAvatar,
    setUserAvatar,
    userEmail,
    setUserEmail,
    userBio,
    setUserBio,
    apiKeys,
    setApiKeys,
    mcpServers,
    setMcpServers,
    openRouterModels,
    setOpenRouterModels,
    uiFont,
    setUiFont,
    modelIconStyle,
    setModelIconStyle,
    autoScrollLock,
    setAutoScrollLock,
    showSuggestionCards,
    setShowSuggestionCards,
    showThinkingAnimation,
    setShowThinkingAnimation,
    reasoningParsePdfAsImage,
    setReasoningParsePdfAsImage,
  };

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export const useSettingsContext = (): SettingsContextType => {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettingsContext must be used within a SettingsProvider');
  }
  return context;
};
