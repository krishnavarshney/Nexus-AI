import React, { useState, useEffect, useCallback, useMemo, useRef, createContext, useContext, ReactNode, Suspense } from 'react';
import ReactDOM from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { type Conversation, type Message, Role, type ViewMode, type ModelId, type ReasoningMode, type ToastMessage, type Command, type CanvasBlock, type CanvasBlockType, type MemoryItem, type MemoryType, type RAGDocument, type RAGStatus, ResponseVersion, type ModelConfig, ApiKeys, type PromptContext, type Folder, AgenticTrace, Theme, SettingsTab, FontSize, UIFont, ModelIconStyle, TypingSpeed, AnimationStyle, type MCPServer, type Tone } from './types';
import { CommandPalette } from './components/CommandPalette';
import { ModelSettingsModal } from './components/ModelSettingsModal';
import { ModelSelectorModal } from './components/ModelSelectorModal';
import { SearchResultsPanel } from './components/SearchResultsPanel';
import { ContextViewer } from './components/ContextViewer';
import { UserProfileModal } from './components/UserProfileModal';
import { CheckCircle2, InfoIcon, LaptopIcon, MoonIcon, PlusIcon, PlugZapIcon, SettingsIcon, SunIcon, TrashIcon, XCircle, SmileIcon, XIcon, PaletteIcon, MessageCircleIcon, DatabaseIcon, BrainCircuitIcon, CanvasIcon, ChatIcon, FileUpIcon, TuneIcon, EditIcon, PanelLeftOpen, CaseSensitiveIcon, DownloadIcon, UploadIcon, GitForkIcon, ZapIcon, MenuIcon, FocusIcon, MessageSquareIcon, BotIcon } from './components/Icons';
import { useTools } from './hooks/useTools';
import { useConversations } from './hooks/useConversations';
import { useAutomations } from './hooks/useAutomations';
import { useAgents } from './hooks/useAgents';
import { composeAgentSystemPrompt } from './data/agentFramework';
import { ResizablePanel } from './components/ResizablePanel';
import { TokenizerPanel } from './components/TokenizerPanel';
import { HtmlPreviewPanel } from './components/HtmlPreviewPanel';
import { useModelCatalog } from './hooks/useModelCatalog';
import { AuthPage } from './components/auth/AuthPage';
import { OnboardingModal } from './components/onboarding/OnboardingModal';
import { toastVariants } from './lib/variants';
import {
  ChatViewSkeleton,
  CanvasViewSkeleton,
  GraphViewSkeleton,
  MemoryPanelSkeleton,
  RAGPanelSkeleton,
  AutomationViewSkeleton,
  ToolsPanelSkeleton,
  PromptEngineeringViewSkeleton,
} from './components/ui/PageSkeletons';
import { SettingsPanel } from './components/SettingsPanel';
import { GraphView } from './components/GraphView';
import { AgentBuilderView } from './components/AgentBuilderView';

const isDynamicImportError = (error: unknown): boolean => {
    const msg = error instanceof Error ? error.message : String(error ?? '');
    return /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Outdated Optimize Dep|Loading chunk/i.test(msg);
};

function lazyWithRetry<T extends React.ComponentType<any>>(
    importer: () => Promise<{ default: T }>,
    moduleKey: string
): React.LazyExoticComponent<T> {
    return React.lazy(async () => {
        const retryDelays = [250, 600, 1200];
        let lastError: unknown;
        for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
            try {
                const mod = await importer();
                try {
                    sessionStorage.removeItem(`lazy_reload_${moduleKey}`);
                } catch {
                    // Ignore storage errors
                }
                return mod;
            } catch (err) {
                lastError = err;
                if (attempt < retryDelays.length) {
                    await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
                }
            }
        }

        // If the browser is holding a stale module/dep hash after a rebuild or server restart,
        // perform a single guarded reload so the user recovers automatically without seeing an error screen.
        if (typeof window !== 'undefined' && isDynamicImportError(lastError)) {
            try {
                const guardKey = `lazy_reload_${moduleKey}`;
                const lastReload = Number(sessionStorage.getItem(guardKey) || '0');
                if (!lastReload || Date.now() - lastReload > 15000) {
                    sessionStorage.setItem(guardKey, String(Date.now()));
                    window.location.reload();
                    return new Promise<{ default: T }>(() => {});
                }
            } catch {
                // Fall through to error boundary if sessionStorage is unavailable
            }
        }

        throw lastError;
    });
}

// Lazy load heavy view components with automatic retry on transient chunk/dev-server errors
const ChatView = lazyWithRetry(() => import('./components/ChatView').then(module => ({ default: module.ChatView })), 'ChatView');
const CanvasView = lazyWithRetry(() => import('./components/CanvasView').then(module => ({ default: module.CanvasView })), 'CanvasView');
const MemoryPanel = lazyWithRetry(() => import('./components/MemoryPanel').then(module => ({ default: module.MemoryPanel })), 'MemoryPanel');
const RAGPanel = lazyWithRetry(() => import('./components/RAGPanel').then(module => ({ default: module.RAGPanel })), 'RAGPanel');
const ToolsPanel = lazyWithRetry(() => import('./components/ToolsPanel').then(module => ({ default: module.ToolsPanel })), 'ToolsPanel');
const AutomationView = lazyWithRetry(() => import('./components/AutomationView').then(module => ({ default: module.AutomationView })), 'AutomationView');
const PromptEngineeringView = lazyWithRetry(() => import('./components/PromptEngineeringView').then(module => ({ default: module.PromptEngineeringView })), 'PromptEngineeringView');

// A simple UUID generator since we cannot add external libraries.
const simpleUuid = () => `id-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

import { formatErrorMessage } from './lib/utils';
import { SettingsProvider, ToastProvider, useSettingsContext, useToast } from './contexts/AppContexts';
export { SettingsProvider, ToastProvider, useSettingsContext, useToast };


const TooltipRenderer: React.FC = () => {
    const [data, setData] = useState<{ content: React.ReactNode; triggerEl: HTMLElement | null; side: 'top' | 'bottom' | 'left' | 'right'; sideOffset: number; } | null>(null);
    const [visible, setVisible] = useState(false);
    const tooltipRef = useRef<HTMLDivElement>(null);
    const hideTimeoutRef = useRef<number | null>(null);

    useEffect(() => {
        const handleShow = (e: CustomEvent) => {
            if (typeof window !== 'undefined' && !window.matchMedia('(hover: hover)').matches) {
                return;
            }
            if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
            hideTimeoutRef.current = null;
            setData(e.detail);
            setVisible(true);
        };
        const handleHide = () => {
            hideTimeoutRef.current = window.setTimeout(() => setVisible(false), 100);
        };
        window.addEventListener('show-tooltip', handleShow as EventListener);
        window.addEventListener('hide-tooltip', handleHide as EventListener);
        return () => {
             window.removeEventListener('show-tooltip', handleShow as EventListener);
             window.removeEventListener('hide-tooltip', handleHide as EventListener);
             if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
        };
    }, []);

    useEffect(() => {
        if (visible && data?.triggerEl && tooltipRef.current) {
            const { triggerEl, side, sideOffset } = data;
            const triggerRect = triggerEl.getBoundingClientRect();
            const tooltipNode = tooltipRef.current;
            const { offsetHeight: tooltipHeight, offsetWidth: tooltipWidth } = tooltipNode;
            let top = 0, left = 0;
            switch (side) {
                case 'bottom': top = triggerRect.bottom + sideOffset; left = triggerRect.left + triggerRect.width / 2 - tooltipWidth / 2; break;
                case 'left': top = triggerRect.top + triggerRect.height / 2 - tooltipHeight / 2; left = triggerRect.left - tooltipWidth - sideOffset; break;
                case 'right': top = triggerRect.top + triggerRect.height / 2 - tooltipHeight / 2; left = triggerRect.right + sideOffset; break;
                default: top = triggerRect.top - tooltipHeight - sideOffset; left = triggerRect.left + triggerRect.width / 2 - tooltipWidth / 2; break;
            }
            if (left < 4) left = 4;
            if (left + tooltipWidth > window.innerWidth) left = window.innerWidth - tooltipWidth - 4;
            if (top < 4) top = 4;
            if (top + tooltipHeight > window.innerHeight) top = window.innerHeight - tooltipHeight - 4;
            tooltipNode.style.top = `${top}px`;
            tooltipNode.style.left = `${left}px`;
        }
    }, [visible, data]);
    
    if (!data) return null;
    
    return ReactDOM.createPortal(<div ref={tooltipRef} className={`tooltip ${visible ? 'visible' : ''}`}>{data.content}</div>, document.body);
};


const ConfirmationModal: React.FC<{ title: string; message: string; onConfirm: () => void; onCancel: () => void; }> = ({ title, message, onConfirm, onCancel }) => {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onCancel();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onCancel]);

    return ReactDOM.createPortal(
        <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px] z-[80] flex items-center justify-center p-4" aria-modal="true" role="dialog" onClick={onCancel}>
            <div className="bg-card rounded-xl p-5 sm:p-6 shadow-2xl max-w-sm w-full border border-border" onClick={e => e.stopPropagation()}>
                <h3 className="text-base sm:text-lg font-semibold text-card-foreground">{title}</h3>
                <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{message}</p>
                <div className="flex justify-end gap-2.5 mt-6">
                    <button type="button" onClick={onCancel} className="min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium bg-secondary hover:bg-secondary/80 text-secondary-foreground transition-colors">Cancel</button>
                    <button type="button" onClick={onConfirm} className="min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium bg-red-600 hover:bg-red-500 text-white transition-colors">Delete</button>
                </div>
            </div>
        </div>,
        document.body
    );
};


class ViewErrorBoundary extends React.Component<
    { resetKey: string; onReturnHome: () => void; children: ReactNode },
    { hasError: boolean; message: string }
> {
    constructor(props: { resetKey: string; onReturnHome: () => void; children: ReactNode }) {
        super(props);
        this.state = { hasError: false, message: '' };
    }

    static getDerivedStateFromError(error: unknown) {
        return {
            hasError: true,
            message: error instanceof Error ? error.message : 'Something went wrong while loading this page.',
        };
    }

    componentDidUpdate(prevProps: { resetKey: string }) {
        if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
            this.setState({ hasError: false, message: '' });
        }
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center bg-background">
                    <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 shadow-sm">
                        <h2 className="text-lg font-semibold text-foreground">Unable to load view</h2>
                        <p className="mt-2 text-sm text-muted-foreground break-words">
                            {this.state.message || 'An unexpected error occurred.'}
                        </p>
                        <div className="mt-5 flex items-center justify-center gap-2.5">
                            <button
                                type="button"
                                onClick={() => {
                                    if (isDynamicImportError(this.state.message)) {
                                        window.location.reload();
                                        return;
                                    }
                                    this.setState({ hasError: false, message: '' });
                                }}
                                className="min-h-[40px] px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
                            >
                                Try Again
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    this.setState({ hasError: false, message: '' });
                                    this.props.onReturnHome();
                                }}
                                className="min-h-[40px] px-4 rounded-lg border border-border bg-background text-foreground text-sm font-medium hover:bg-muted transition-colors"
                            >
                                Back to Home
                            </button>
                        </div>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}


const App: React.FC = () => {
    // --- AUTH & ONBOARDING STATE ---
    const [isAuthenticated, setIsAuthenticated] = useState(() => sessionStorage.getItem('nexus_session') === '1');
    const [showOnboarding, setShowOnboarding] = useState(false);

    // Get settings from context to check for onboarding status
    const {
        userName, userAvatar, userEmail, userBio,
        setUserAvatar, setUserName, setUserEmail, setUserBio,
        apiKeys, openRouterModels, theme, setTheme,
    } = useSettingsContext();

    const applyAuthProfile = (payload?: { name?: string; email: string }) => {
        if (payload?.name && payload.name.trim()) {
            const cleanName = payload.name.trim();
            setUserName(cleanName);
            const initials = cleanName
                .split(/\s+/)
                .map(part => part[0])
                .slice(0, 2)
                .join('')
                .toUpperCase();
            if (initials) setUserAvatar(initials);
        }
        if (payload?.email) {
            setUserEmail(payload.email.trim());
        }
    };

    const handleLogin = (payload?: { name?: string; email: string }) => {
        applyAuthProfile(payload);
        sessionStorage.setItem('nexus_session', '1');
        setIsAuthenticated(true);
    };
    const handleSignup = (payload?: { name?: string; email: string }) => {
        applyAuthProfile(payload);
        sessionStorage.setItem('nexus_session', '1');
        setIsAuthenticated(true);
        if (localStorage.getItem('hasBeenOnboarded') !== 'true') {
            setShowOnboarding(true);
        }
    };
    const handleLogout = () => {
        setIsProfileModalOpen(false);
        sessionStorage.removeItem('nexus_session');
        setIsAuthenticated(false);
    };
    const handleOnboardingComplete = () => {
        setShowOnboarding(false);
        localStorage.setItem('hasBeenOnboarded', 'true');
    };

    // --- EXISTING APP STATE ---
    const { showToast } = useToast();
    const settingsContext = useSettingsContext();
    const tools = useTools();
    const automations = useAutomations();
    const agentStore = useAgents();
    const modelCatalog = useModelCatalog(tools.ollamaModels, openRouterModels, apiKeys);
    const allModels = modelCatalog.allModels;
    const modelNameMap = useMemo(() => {
        const map: Record<string, string> = {};
        for (const m of allModels) {
            map[m.id] = m.name;
        }
        return map;
    }, [allModels]);
    const convos = useConversations({
        workflows: automations.workflows,
        mcpTools: tools.activeMcpToolsPayload,
        activeOrchestrator: agentStore.activeOrchestrator,
        orchestratorSkills: agentStore.skills,
        modelNameMap,
    });

    const [isHistoryPanelCollapsed, setIsHistoryPanelCollapsed] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isFocusMode, setIsFocusMode] = useState(false);
    const [viewMode, setViewMode] = useState<ViewMode>('chat');
    const [activeSettingsTab, setActiveSettingsTab] = useState<SettingsTab>('appearance');
    const [activeModels, setActiveModels] = useState<ModelId[]>(() => {
        try {
            const raw = localStorage.getItem('nexus_active_models');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    const cleaned = parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
                    if (cleaned.length > 0) return cleaned;
                }
            }
        } catch {
            // ignore corrupted storage
        }
        return ['gemini-4-hydrogen'];
    });
    const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
    const [isModelSettingsOpen, setIsModelSettingsOpen] = useState(false);
    const [isModelSelectorOpen, setIsModelSelectorOpen] = useState(false);
    const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
    
    const [defaultChatSettings, setDefaultChatSettings] = useState<{ useRAG: boolean; reasoningMode: ReasoningMode }>({ useRAG: false, reasoningMode: 'direct' });
    const [defaultModelConfig, setDefaultModelConfig] = useState<ModelConfig>(convos.getDefaultModelConfig());

    const [searchResultsPanel, setSearchResultsPanel] = useState<{ isOpen: boolean; sources: ResponseVersion['sources'] }>({ isOpen: false, sources: [] });
    const [contextViewerData, setContextViewerData] = useState<{ context: PromptContext; sources?: ResponseVersion['sources'] } | null>(null);
    const [tokenizerPanel, setTokenizerPanel] = useState<{ isOpen: boolean; text: string; }>({ isOpen: false, text: '' });
    const [htmlPreview, setHtmlPreview] = useState<{ isOpen: boolean; content: string }>({ isOpen: false, content: '' });
    const [isMobile, setIsMobile] = useState(false);
    const [settingToHighlight, setSettingToHighlight] = useState<string | null>(null);
    const [deleteRequest, setDeleteRequest] = useState<{ id: string, title: string } | null>(null);

    const handleSyncModels = useCallback(async () => {
        const result = await modelCatalog.refreshModels(true);
        if (result) {
            const liveCount = result.models.filter(m => m.source === 'live').length;
            showToast({
                message: liveCount > 0 ? `Synced ${liveCount} live models from providers` : 'Model catalog is up to date',
                type: 'success',
            });
        } else {
            showToast({ message: 'Could not reach live provider registries; showing cached models.', type: 'info' });
        }
    }, [modelCatalog, showToast]);

    useEffect(() => {
        if (activeModels.length > 0) {
            try {
                localStorage.setItem('nexus_active_models', JSON.stringify(activeModels));
            } catch {
                // ignore storage quota errors
            }
        }
    }, [activeModels]);

    useEffect(() => {
        setActiveModels(prev => (prev.length > 0 ? prev : ['gemini-4-hydrogen']));
    }, [apiKeys]);


    const handleNavigateToSettings = (fieldId: string) => {
        setViewMode('settings');
        setActiveSettingsTab('connections');
        setSettingToHighlight(fieldId);
    };

    useEffect(() => {
        const checkMobile = () => {
            const isCoarsePointer = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
            const mobile = window.innerWidth < 900 || (isCoarsePointer && window.innerWidth < 1024);
            setIsMobile(mobile);
            if (!mobile) setIsMobileMenuOpen(false);
            setIsHistoryPanelCollapsed(window.innerWidth < 1180);
        };
        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);
    
    const handleGoHome = useCallback(() => {
        convos.setActiveConversationId(null);
        setViewMode('chat');
    }, [convos]);

    const handleNewChat = useCallback((folderId?: string) => {
        if (folderId) {
            const newId = convos.handleNewChat(folderId, { ...defaultChatSettings, modelConfig: defaultModelConfig });
            showToast({ message: 'New chat created', type: 'success', icon: <PlusIcon className="w-5 h-5 text-green-500" /> });
            setViewMode('chat');
            return newId;
        }
        convos.setActiveConversationId(null);
        setViewMode('chat');
        return null;
    }, [convos, showToast, defaultChatSettings, defaultModelConfig]);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setIsCommandPaletteOpen(open => !open); }
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === '.') { event.preventDefault(); setIsFocusMode(f => !f); }
            if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'n') { event.preventDefault(); handleNewChat(); }
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') { event.preventDefault(); setIsHistoryPanelCollapsed(c => !c); }
            if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'd') {
                event.preventDefault();
                if (convos.activeConversationId) {
                    const convo = convos.conversations.find(c => c.id === convos.activeConversationId);
                    if (convo) {
                        setDeleteRequest({ id: convo.id, title: convo.title });
                    }
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleNewChat, convos.activeConversationId, convos.conversations]);

    // Preserve crisp editorial monochrome tokens across all models (no jarring blue/orange button overrides)
    useEffect(() => {
        document.documentElement.style.removeProperty('--primary');
        document.documentElement.style.removeProperty('--ring');
    }, [activeModels, theme]);

    const handleUpdateModelConfig = (newConfig: ModelConfig) => {
        if (convos.activeConversationId) {
            convos.handleUpdateConversation(convos.activeConversationId, { modelConfig: newConfig });
        } else {
            setDefaultModelConfig(newConfig);
        }
        setIsModelSettingsOpen(false);
        showToast({ message: 'Model settings updated!', type: 'success' });
    };

    const handleSendMessage = (
        prompt: string,
        attachment?: Message['attachment'],
        tone?: Tone,
        options?: { startNewChat?: boolean }
    ) => {
        const modelsToUse: ModelId[] = activeModels.length > 0 ? activeModels : ['gemini-4-hydrogen'];
        if (activeModels.length === 0) {
            setActiveModels(modelsToUse);
        }
        const currentConvo = options?.startNewChat ? null : convos.activeConversation;
        const reasoningMode = currentConvo?.reasoningMode ?? defaultChatSettings.reasoningMode;
        const useRAG = currentConvo?.useRAG ?? defaultChatSettings.useRAG;

        if (options?.startNewChat && viewMode !== 'chat') {
            setViewMode('chat');
        }

        convos.handleSendMessage(
            prompt,
            attachment,
            modelsToUse,
            reasoningMode,
            useRAG,
            viewMode === 'canvas',
            { ...defaultChatSettings, modelConfig: defaultModelConfig },
            tone,
            options
        );
    };

    const handleStartSuggestedPrompt = (prompt: string) => {
        const hasExistingEmptyNewChat = Boolean(
            convos.activeConversation && convos.activeConversation.messages.length === 0
        );
        handleSendMessage(prompt, undefined, undefined, { startNewChat: !hasExistingEmptyNewChat });
    };
    
    const handleSaveProfile = (name: string, avatar: string, email?: string, bio?: string) => {
        setUserName(name);
        setUserAvatar(avatar);
        if (email !== undefined) setUserEmail(email);
        if (bio !== undefined) setUserBio(bio);
        setIsProfileModalOpen(false);
        showToast({ message: 'Profile saved.', type: 'success' });
    };

    const handleExportData = useCallback(() => {
        try {
            const payload = {
                schemaVersion: 1,
                exportedAt: new Date().toISOString(),
                profile: { userName, userAvatar, userEmail, userBio },
                conversations: convos.conversations,
                folders: convos.folders,
                workflows: automations.workflows,
                pythonTools: tools.pythonTools,
                preferences: {
                    theme: settingsContext.theme,
                    uiFont: settingsContext.uiFont,
                    fontSize: settingsContext.fontSize,
                    enterToSend: settingsContext.enterToSend,
                },
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `nexus-workspace-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast({
                message: `Exported ${convos.conversations.length} conversation${convos.conversations.length === 1 ? '' : 's'} and workspace settings.`,
                type: 'success',
            });
        } catch (err) {
            showToast({ message: `Export failed: ${formatErrorMessage(err)}`, type: 'error' });
        }
    }, [userName, userAvatar, userEmail, userBio, convos.conversations, convos.folders, automations.workflows, tools.pythonTools, settingsContext, showToast]);

    const handleImportData = useCallback(async (file: File) => {
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            if (!parsed || typeof parsed !== 'object') {
                throw new Error('File is not a valid JSON workspace backup.');
            }
            if (Array.isArray(parsed.conversations)) {
                localStorage.setItem('conversations', JSON.stringify(parsed.conversations));
            }
            if (Array.isArray(parsed.folders)) {
                localStorage.setItem('folders', JSON.stringify(parsed.folders));
            }
            if (Array.isArray(parsed.workflows)) {
                localStorage.setItem('automationWorkflows', JSON.stringify(parsed.workflows));
            }
            if (Array.isArray(parsed.pythonTools)) {
                localStorage.setItem('pythonTools', JSON.stringify(parsed.pythonTools));
            }
            if (parsed.profile) {
                if (typeof parsed.profile.userName === 'string') setUserName(parsed.profile.userName);
                if (typeof parsed.profile.userAvatar === 'string') setUserAvatar(parsed.profile.userAvatar);
                if (typeof parsed.profile.userEmail === 'string') setUserEmail(parsed.profile.userEmail);
                if (typeof parsed.profile.userBio === 'string') setUserBio(parsed.profile.userBio);
            }
            showToast({ message: 'Backup imported! Reloading workspace...', type: 'success' });
            window.setTimeout(() => window.location.reload(), 650);
        } catch (err) {
            showToast({ message: `Import failed: ${formatErrorMessage(err)}`, type: 'error' });
        }
    }, [setUserName, setUserAvatar, setUserEmail, setUserBio, showToast]);

    const handleClearAllData = useCallback(() => {
        const keysToRemove = [
            'conversations', 'activeConversationId', 'folders',
            'automationWorkflows', 'pythonTools', 'customTones',
        ];
        keysToRemove.forEach((k) => localStorage.removeItem(k));
        showToast({ message: 'Workspace data cleared. Starting fresh...', type: 'info' });
        window.setTimeout(() => window.location.reload(), 550);
    }, [showToast]);

    const handleResetWorkspace = useCallback(() => {
        localStorage.clear();
        sessionStorage.removeItem('nexus_session');
        showToast({ message: 'Local profile and workspace reset.', type: 'info' });
        window.setTimeout(() => window.location.reload(), 550);
    }, [showToast]);

    const handleOpenTokenizer = (text: string) => setTokenizerPanel({ isOpen: true, text });
    const handleOpenHtmlPreview = (content: string) => setHtmlPreview({ isOpen: true, content });
    const handleCloseHtmlPreview = () => setHtmlPreview({ isOpen: false, content: '' });
    const openContextViewer = (context: PromptContext, sources?: ResponseVersion['sources']) => setContextViewerData({ context, sources });

    const THEMES: { name: string; id: Theme }[] = [
        { name: 'Auto (System)', id: 'auto' },
        { name: 'Nexus (Dark)', id: 'nexus' }, { name: 'Solaris (Light)', id: 'solaris' },
        { name: 'Nordic (Dark)', id: 'nordic-dark' }, { name: 'Nordic (Light)', id: 'nordic-light' },
        { name: 'Forest (Dark)', id: 'forest-dark' }, { name: 'Forest (Light)', id: 'forest-light' },
        { name: 'Retro (Dark)', id: 'retro-dark' }, { name: 'Retro (Light)', id: 'retro-light' },
        { name: 'Cyberpunk (Dark)', id: 'cyberpunk-dark' }, { name: 'Cyberpunk (Light)', id: 'cyberpunk-light' },
        { name: 'Solar Flare (Dark)', id: 'solar-flare-dark' }, { name: 'Solar Flare (Light)', id: 'solar-flare-light' },
    ];
    
    const [effectiveTheme, setEffectiveTheme] = useState(theme);

    useEffect(() => {
        if (theme === 'auto') {
            const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
            setEffectiveTheme(mediaQuery.matches ? 'nexus' : 'solaris');
            const handler = (e: MediaQueryListEvent) => setEffectiveTheme(e.matches ? 'nexus' : 'solaris');
            mediaQuery.addEventListener('change', handler);
            return () => mediaQuery.removeEventListener('change', handler);
        } else {
            setEffectiveTheme(theme);
        }
    }, [theme]);

    const isDarkMode = useMemo(() => {
      return !effectiveTheme.endsWith('-light') && effectiveTheme !== 'solaris';
    }, [effectiveTheme]);
    
    const handleToggleColorScheme = () => {
        let newTheme: Theme;
        if (theme === 'auto') {
             const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
             newTheme = mediaQuery.matches ? 'solaris' : 'nexus';
        } else if (theme.endsWith('-dark')) {
            newTheme = theme.replace('-dark', '-light') as Theme;
        } else if (theme.endsWith('-light')) {
            newTheme = theme.replace('-light', '-dark') as Theme;
        } else if (theme === 'nexus') {
            newTheme = 'solaris';
        } else if (theme === 'solaris') {
            newTheme = 'nexus';
        } else {
            newTheme = isDarkMode ? 'solaris' : 'nexus';
        }
        
        if (THEMES.some(t => t.id === newTheme)) {
            setTheme(newTheme);
        } else {
            setTheme(isDarkMode ? 'solaris' : 'nexus');
        }
    };

    const commands: Command[] = useMemo(() => {
        const viewIcons: Record<ViewMode, React.FC<{ className?: string }>> = {
            chat: ChatIcon, agents: BotIcon, canvas: CanvasIcon, graph: GitForkIcon, memory: BrainCircuitIcon,
            rag: FileUpIcon, 'prompt-engineering': TuneIcon, automation: ZapIcon,
            tools: PlugZapIcon, settings: SettingsIcon
        };

        const navCommands = (Object.keys(viewIcons) as ViewMode[]).map(view => {
            const IconComponent = viewIcons[view];
            return {
                id: `nav-${view}`,
                label: `Go to ${view.charAt(0).toUpperCase() + view.slice(1).replace(/-/g, ' ')}`,
                action: () => setViewMode(view),
                icon: <IconComponent className='w-4 h-4' />,
                section: 'Navigate',
            };
        });

        const conversationCommands = convos.conversations.map(c => ({
            id: `conv-${c.id}`,
            label: c.title,
            action: () => {
                convos.setActiveConversationId(c.id);
                setViewMode('chat');
            },
            icon: <MessageCircleIcon className="w-4 h-4" />,
            section: 'Conversations',
            breadcrumbs: c.folderId ? [convos.folders.find(f => f.id === c.folderId)?.name || ''] : [],
        }));
        
        const themeCommands = THEMES.map(t => ({
            id: `theme-${t.id}`,
            label: `Set theme to ${t.name}`,
            action: () => setTheme(t.id),
            icon: <PaletteIcon className="w-4 h-4" />,
            section: 'Themes',
        }));

        return [
            { id: 'new-chat', label: 'New Chat', subtitle: '⌘+Shift+N', action: () => handleNewChat(), icon: <PlusIcon className="w-4 h-4" />, section: 'Actions' },
            { id: 'toggle-history', label: 'Toggle History Panel', subtitle: '⌘+B', action: () => setIsHistoryPanelCollapsed(c => !c), icon: <PanelLeftOpen className="w-4 h-4" />, section: 'Actions' },
            { id: 'edit-profile', label: 'Edit User Profile', action: () => setIsProfileModalOpen(true), icon: <SmileIcon className="w-4 h-4" />, section: 'Actions' },
            ...navCommands,
            ...conversationCommands,
            ...themeCommands,
        ];
    }, [handleNewChat, isDarkMode, handleToggleColorScheme, setViewMode, convos.conversations, convos.folders, convos.setActiveConversationId, setTheme]);
    
    const isCurrentConversationGenerating = convos.activeConversationId ? convos.generatingConversations.has(convos.activeConversationId) : false;
    const isAnyGenerating = convos.generatingConversations.size > 0;
    const configForModal = convos.activeConversation?.modelConfig || defaultModelConfig;

    const chatViewProps = {
        messages: convos.activeConversation?.messages || [],
        onSendMessage: handleSendMessage,
        onStartSuggestedPrompt: handleStartSuggestedPrompt,
        isGenerating: isCurrentConversationGenerating, 
        isAnyGenerating: isAnyGenerating,
        onStopGeneration: () => convos.stopGenerationRef.current = true, 
        onRegenerate: convos.handleRegenerate, 
        onEditMessage: (id: string, content: string) => convos.handleEditMessage(id, content, activeModels), 
        onDeleteMessage: convos.handleDeleteMessage, 
        onPinMessage: (c: string) => convos.activeConversation && convos.handleAddMemory(c, 'pinned'), 
        onAddToCanvas: (content: string, type: CanvasBlockType) => convos.activeConversation && convos.handleAddToCanvas(content, type), 
        onAiMemorize: (c: string) => convos.activeConversation && convos.handleAiMemorize(c),
        onAddMemory: (content: string, type: MemoryType) => convos.activeConversation && convos.handleAddMemory(content, type),
        onResponseChange: (msgId: string, modelId: ModelId, newIndex: number) => {
            if (!convos.activeConversationId || !convos.activeConversation) return;
            convos.handleUpdateConversation(convos.activeConversationId, {
                messages: convos.activeConversation.messages.map(m =>
                    m.id === msgId
                        ? {
                            ...m,
                            previousModelOutputs: undefined, // Clear diff on manual change
                            modelOutputs: {
                                ...m.modelOutputs,
                                [modelId]: { ...(m.modelOutputs?.[modelId] || { responses: [], activeResponseIndex: 0 }), activeResponseIndex: newIndex }
                            }
                        }
                        : m
                )
            });
        },
        onOpenSearchResults: (s: ResponseVersion['sources']) => setSearchResultsPanel({ isOpen: true, sources: s }), 
        onOpenContextViewer: openContextViewer,
        onOpenTokenizer: handleOpenTokenizer, 
        onOpenHtmlPreview: handleOpenHtmlPreview,
        activeModels: activeModels, 
        reasoningMode: convos.activeConversation?.reasoningMode || defaultChatSettings.reasoningMode, 
        setReasoningMode: (mode: ReasoningMode) => {
            if (convos.activeConversationId) {
                convos.handleSetReasoningMode(mode);
            } else {
                setDefaultChatSettings(prev => ({ ...prev, reasoningMode: mode }));
            }
        },
        useRAG: convos.activeConversation?.useRAG ?? defaultChatSettings.useRAG, 
        setUseRAG: (enabled: boolean) => {
            if (convos.activeConversationId) {
                convos.handleSetUseRAG(enabled);
            } else {
                setDefaultChatSettings(prev => ({ ...prev, useRAG: enabled }));
            }
        },
        ragDocuments: convos.activeConversation?.ragDocuments || [], 
        mcpTools: tools.allTools, 
        activeMcpToolCount: tools.activeMcpToolsPayload.length,
        onOpenMcpSettings: () => handleNavigateToSettings('mcp-servers'),
        activeConversation: convos.activeConversation,
        onOpenModelSelector: () => setIsModelSelectorOpen(true),
        userName: userName,
        onUserVersionChange: convos.handleUserVersionChange,
        allModels,
        orchestrationHarnesses: agentStore.harnesses,
        activeOrchestrator: agentStore.activeOrchestrator,
        onSelectOrchestrator: (harnessId: string | null) => {
            agentStore.setActiveOrchestratorId(harnessId);
            if (harnessId) {
                const chosen = agentStore.harnesses.find((h) => h.id === harnessId);
                if (chosen) {
                    showToast({ message: `Orchestrator active: ${chosen.name}`, type: 'success' });
                }
            } else {
                showToast({ message: 'Orchestrator disabled (single-model mode).', type: 'info' });
            }
        },
        onOpenOrchestratorStudio: () => setViewMode('agents'),
    };

    const renderView = () => {
        const currentConversation = convos.activeConversation;
        
        const renderPlaceholder = (view: ViewMode) => (
            <div className="h-full w-full flex flex-col items-center justify-center text-muted-foreground p-8 text-center bg-muted/30">
                <div className="bg-background/50 p-6 rounded-full border-2 border-dashed border-border mb-6"><GitForkIcon className="w-12 h-12 text-primary/70" /></div>
                <h2 className="text-xl font-semibold text-foreground">This View Requires a Conversation</h2>
                <p className="mt-2 max-w-md">The '{view}' view is context-specific. Please select an existing chat from the history panel or start a new one to continue.</p>
                <button onClick={() => handleNewChat()} className="mt-6 flex items-center justify-center bg-primary text-primary-foreground rounded-lg py-2 px-4 hover:bg-primary/90 text-sm font-medium"><PlusIcon className="w-4 h-4 mr-2" />Start New Chat</button>
            </div>
        );

        switch (viewMode) {
            case 'chat':
                return (
                    <Suspense fallback={<ChatViewSkeleton hasConversation={!!currentConversation} />}>
                        <ChatView {...chatViewProps} />
                    </Suspense>
                );
            case 'agents':
                return (
                    <AgentBuilderView
                        agents={agentStore.agents}
                        skills={agentStore.skills}
                        activeAgentId={agentStore.activeAgentId}
                        harnesses={agentStore.harnesses}
                        activeOrchestratorId={agentStore.activeOrchestratorId}
                        allModels={allModels}
                        mcpServers={settingsContext.mcpServers}
                        testingServerIds={tools.testingServerIds}
                        pythonTools={tools.pythonTools}
                        onCreateAgent={agentStore.createAgent}
                        onUpdateAgent={agentStore.updateAgent}
                        onDuplicateAgent={agentStore.duplicateAgent}
                        onDeleteAgent={agentStore.deleteAgent}
                        onCreateHarness={agentStore.createHarness}
                        onUpdateHarness={agentStore.updateHarness}
                        onDuplicateHarness={agentStore.duplicateHarness}
                        onDeleteHarness={agentStore.deleteHarness}
                        onActivateOrchestratorInChat={(harnessId, launchToChat) => {
                            agentStore.setActiveOrchestratorId(harnessId);
                            if (harnessId) {
                                const chosen = agentStore.harnesses.find((h) => h.id === harnessId);
                                showToast({
                                    message: `Orchestrator "${chosen?.name || 'Harness'}" active in Chat.`,
                                    type: 'success',
                                });
                                if (launchToChat) {
                                    setViewMode('chat');
                                }
                            } else {
                                showToast({ message: 'Orchestrator disabled in Chat.', type: 'info' });
                            }
                        }}
                        onLaunchAgent={(agent, initialPrompt) => {
                            const compiledSystem = composeAgentSystemPrompt(
                                agent,
                                agentStore.skills,
                                settingsContext.mcpServers,
                                tools.pythonTools
                            );
                            const newConfig: ModelConfig = {
                                ...defaultModelConfig,
                                temperature: agent.temperature,
                                systemInstruction: compiledSystem,
                            };
                            const useRAG = agent.connectors.workspaceConnectors.includes('rag-docs');
                            const modelsToUse: ModelId[] = agent.modelId
                                ? [agent.modelId]
                                : activeModels.length > 0
                                    ? activeModels
                                    : ['gemini-4-hydrogen'];
                            agentStore.setActiveAgentId(agent.id);
                            if (agent.modelId) {
                                setActiveModels([agent.modelId]);
                            }
                            setViewMode('chat');
                            showToast({
                                message: `Launched "${agent.name}" with ${agent.skillIds.length} active skills.`,
                                type: 'success',
                            });
                            if (initialPrompt && initialPrompt.trim()) {
                                convos.handleSendMessage(
                                    initialPrompt.trim(),
                                    undefined,
                                    modelsToUse,
                                    agent.reasoningMode,
                                    useRAG,
                                    false,
                                    { modelConfig: newConfig },
                                    undefined,
                                    { startNewChat: true }
                                );
                            } else {
                                const newConvId = convos.handleNewChat(undefined, {
                                    ...defaultChatSettings,
                                    reasoningMode: agent.reasoningMode,
                                    useRAG,
                                    modelConfig: newConfig,
                                });
                                if (newConvId) {
                                    convos.handleUpdateConversation(newConvId, {
                                        title: agent.name,
                                        modelConfig: newConfig,
                                        reasoningMode: agent.reasoningMode,
                                        useRAG,
                                    });
                                }
                            }
                        }}
                        onInvokeSkill={(skill, customPrompt) => {
                            const skillSystem = `${defaultModelConfig.systemInstruction}\n\n---\n# Invoked Skill: ${skill.name} (${skill.command})\nTrigger: ${skill.trigger}\n\n${skill.instructions}\n\nFollow every phase and gate of this skill strictly.`;
                            const newConfig: ModelConfig = {
                                ...defaultModelConfig,
                                systemInstruction: skillSystem,
                            };
                            const modelsToUse: ModelId[] = activeModels.length > 0 ? activeModels : ['gemini-4-hydrogen'];
                            const launchMsg =
                                customPrompt?.trim() ||
                                `Activate skill ${skill.command} (${skill.name}). Confirm you have loaded its instructions and ask how we should begin.`;
                            setViewMode('chat');
                            showToast({
                                message: `Activated skill "${skill.name}" in chat`,
                                type: 'success',
                            });
                            convos.handleSendMessage(
                                launchMsg,
                                undefined,
                                modelsToUse,
                                'agentic',
                                defaultChatSettings.useRAG,
                                false,
                                { modelConfig: newConfig },
                                undefined,
                                { startNewChat: true }
                            );
                        }}
                        onInstallSkills={agentStore.installSkills}
                        onToggleSkill={agentStore.toggleSkillEnabled}
                        onCreateSkill={agentStore.createSkill}
                        onUpdateSkill={agentStore.updateSkill}
                        onDeleteSkill={agentStore.deleteSkill}
                        onImportSkillMarkdown={agentStore.importSkillMarkdown}
                        onAddMcpServer={tools.handleAddMcpServer}
                        onTestMcpServer={tools.handleTestMcpServer}
                        onToggleMcpServer={tools.handleToggleMcpServer}
                        onDeleteMcpServer={tools.handleDeleteMcpServer}
                        onOpenMcpSettings={() => handleNavigateToSettings('mcp-server-url')}
                    />
                );
            case 'canvas': 
                if (!currentConversation) return renderPlaceholder('canvas');
                return (
                    <ResizablePanel 
                        left={
                            <Suspense fallback={<ChatViewSkeleton hasConversation />}>
                                <ChatView {...chatViewProps} />
                            </Suspense>
                        } 
                        right={
                            <Suspense fallback={<CanvasViewSkeleton />}>
                                <CanvasView key={currentConversation.id} initialState={currentConversation.canvasState} onUpdate={convos.handleUpdateCanvas} onAiAction={(p, o) => convos.handleCanvasAiAction(p, o, activeModels)} />
                            </Suspense>
                        } 
                    />
                );
            case 'graph': 
                if (!currentConversation) return renderPlaceholder('graph');
                return (
                    <GraphView
                        key={currentConversation.id}
                        conversation={currentConversation}
                        onBackToChat={() => setViewMode('chat')}
                        onAskFollowUp={(prompt) => {
                            setViewMode('chat');
                            handleSendMessage(prompt);
                        }}
                    />
                );
            case 'memory': 
                if (!currentConversation) return renderPlaceholder('memory');
                return (
                    <Suspense fallback={<MemoryPanelSkeleton />}>
                        <MemoryPanel messages={currentConversation.messages} memories={currentConversation.memories || []} onAddMemory={convos.handleAddMemory} onUpdateMemory={convos.handleUpdateMemory} onDeleteMemory={convos.handleDeleteMemory} longTermSummary={currentConversation.longTermSummary} entities={currentConversation.entities} onGenerate={convos.handleGenerateLongTermMemory} isGenerating={convos.isGeneratingMemory} />
                    </Suspense>
                );
            case 'rag': 
                if (!currentConversation) return renderPlaceholder('rag');
                return (
                    <Suspense fallback={<RAGPanelSkeleton />}>
                        <RAGPanel documents={currentConversation.ragDocuments || []} onUpload={convos.handleUploadDocuments} onDelete={convos.handleDeleteDocument} onReindex={convos.handleReindexDocument} />
                    </Suspense>
                );
            case 'automation': 
                return (
                    <Suspense fallback={<AutomationViewSkeleton />}>
                        <AutomationView />
                    </Suspense>
                );
            case 'tools': 
                return (
                    <Suspense fallback={<ToolsPanelSkeleton />}>
                        <ToolsPanel
                            tools={tools.pythonTools}
                            onAddTool={tools.handleAddPythonTool}
                            onUpdateTool={tools.handleUpdatePythonTool}
                            onDeleteTool={tools.handleDeletePythonTool}
                            conversations={convos.conversations}
                            activeConversationId={convos.activeConversationId}
                            mcpTools={tools.mcpTools}
                            onOpenMcpSettings={() => handleNavigateToSettings('mcp-servers')}
                        />
                    </Suspense>
                );
            case 'settings': 
                return (
                    <SettingsPanel
                        {...settingsContext}
                        onSetMcpServers={settingsContext.setMcpServers}
                        showToast={showToast}
                        isDarkMode={isDarkMode}
                        onToggleColorScheme={handleToggleColorScheme}
                        onAddMcpServer={tools.handleAddMcpServer}
                        onToggleMcpServer={tools.handleToggleMcpServer}
                        onToggleMcpTool={tools.handleToggleMcpTool}
                        onDeleteMcpServer={tools.handleDeleteMcpServer}
                        onTestMcpServer={tools.handleTestMcpServer}
                        onCallMcpTool={tools.handleCallMcpTool}
                        testingMcpServerIds={tools.testingServerIds}
                        onExportData={handleExportData}
                        onImportData={handleImportData}
                        onClearAllData={handleClearAllData}
                        ollamaModels={tools.ollamaModels}
                        isLoadingOllama={tools.isLoadingOllama}
                        ollamaError={tools.ollamaError}
                        onFetchOllama={tools.handleFetchOllama}
                        activeTab={activeSettingsTab}
                        setActiveTab={setActiveSettingsTab}
                        highlightedSetting={settingToHighlight}
                        onHighlightComplete={() => setSettingToHighlight(null)}
                    />
                );
            case 'prompt-engineering': 
                if (!currentConversation) return renderPlaceholder('prompt-engineering');
                return (
                    <Suspense fallback={<PromptEngineeringViewSkeleton />}>
                        <PromptEngineeringView key={currentConversation.id} conversation={currentConversation} onUpdateModelConfig={(c) => convos.handleUpdateConversation(currentConversation.id, {modelConfig: c})} activeModelId={activeModels[0] || 'gemini-4-hydrogen'} apiKeys={apiKeys} showToast={showToast} />
                    </Suspense>
                );
            default: 
                return (
                    <Suspense fallback={<ChatViewSkeleton hasConversation={!!currentConversation} />}>
                        <ChatView {...chatViewProps} />
                    </Suspense>
                );
        }
    };

    if (!isAuthenticated) {
        return <AuthPage onLogin={handleLogin} onSignup={handleSignup} />;
    }

    const sidebarProps = {
        isHistoryPanelCollapsed: isHistoryPanelCollapsed || isFocusMode,
        isMobile: isMobile,
        viewMode: viewMode, 
        setViewMode: setViewMode, 
        conversations: convos.conversations, 
        activeConversationId: convos.activeConversationId || '', 
        setActiveConversationId: (id: string) => {
            convos.setActiveConversationId(id);
            setViewMode('chat');
        }, 
        onNewChat: handleNewChat,
        onGoHome: handleGoHome,
        onRenameConversation: convos.handleRenameConversation, 
        onTogglePinConversation: convos.handleTogglePinConversation,
        onDuplicateConversation: (id: string) => {
            convos.handleDuplicateConversation(id);
            setViewMode('chat');
        },
        onCopyConversationTranscript: convos.handleCopyConversationTranscript,
        onExportConversationMarkdown: convos.handleExportConversationMarkdown,
        onOpenConversationInView: (id: string, targetView: ViewMode) => {
            convos.setActiveConversationId(id);
            setViewMode(targetView);
        },
        onDeleteConversation: (id: string, title: string) => setDeleteRequest({ id, title }),
        onOpenCommandPalette: () => setIsCommandPaletteOpen(true), 
        folders: convos.folders,
        onAddFolder: convos.handleAddFolder,
        onRenameFolder: convos.handleRenameFolder,
        onDeleteFolder: convos.handleDeleteFolder,
        onToggleFolder: convos.handleToggleFolder,
        onMoveConversationToFolder: convos.handleMoveConversationToFolder,
        generatingConversations: convos.generatingConversations,
        onOpenProfile: () => setIsProfileModalOpen(true),
    };
    
    return (
        <div className="flex flex-1 h-full min-h-0 w-full overflow-hidden bg-background">
            <AnimatePresence>
                {showOnboarding && <OnboardingModal onComplete={handleOnboardingComplete} userName={userName} />}
            </AnimatePresence>
            <TooltipRenderer />
            <AnimatePresence>
                {isCommandPaletteOpen && <CommandPalette isOpen={isCommandPaletteOpen} onClose={() => setIsCommandPaletteOpen(false)} commands={commands} onAiSearch={(query) => handleSendMessage(query)} />}
            </AnimatePresence>
            {isModelSettingsOpen && (
                <ModelSettingsModal isOpen={isModelSettingsOpen} onClose={() => setIsModelSettingsOpen(false)} config={configForModal} onSave={handleUpdateModelConfig} />
            )}
            {isModelSelectorOpen && (
                <ModelSelectorModal
                    isOpen={isModelSelectorOpen}
                    onClose={() => setIsModelSelectorOpen(false)}
                    activeModels={activeModels}
                    onSave={setActiveModels}
                    onNavigateToSettings={handleNavigateToSettings}
                    ollamaModels={tools.ollamaModels}
                    openRouterModels={openRouterModels}
                    setOpenRouterModels={settingsContext.setOpenRouterModels}
                    apiKeys={apiKeys}
                    onFetchOllama={tools.handleFetchOllama}
                    allModels={allModels}
                    isSyncing={modelCatalog.isSyncing}
                    lastSyncedAt={modelCatalog.lastSyncedAt}
                    syncSources={modelCatalog.syncSources}
                    onSyncModels={handleSyncModels}
                />
            )}
            <AnimatePresence>
                {isProfileModalOpen && (
                    <UserProfileModal
                        isOpen={isProfileModalOpen}
                        onClose={() => setIsProfileModalOpen(false)}
                        onSave={handleSaveProfile}
                        onLogout={handleLogout}
                        onResetWorkspace={handleResetWorkspace}
                        userName={userName}
                        userAvatar={userAvatar}
                        userEmail={userEmail}
                        userBio={userBio}
                    />
                )}
            </AnimatePresence>
            <AnimatePresence>
                {searchResultsPanel.isOpen && <SearchResultsPanel isOpen={searchResultsPanel.isOpen} onClose={() => setSearchResultsPanel(p => ({ ...p, isOpen: false }))} sources={searchResultsPanel.sources} />}
            </AnimatePresence>
            <AnimatePresence>
                {contextViewerData && <ContextViewer data={contextViewerData?.context ?? null} sources={contextViewerData?.sources} onClose={() => setContextViewerData(null)} />}
            </AnimatePresence>
            <AnimatePresence>
                {tokenizerPanel.isOpen && <TokenizerPanel isOpen={tokenizerPanel.isOpen} onClose={() => setTokenizerPanel({ isOpen: false, text: ''})} text={tokenizerPanel.text} />}
            </AnimatePresence>
            <AnimatePresence>
                {htmlPreview.isOpen && <HtmlPreviewPanel isOpen={htmlPreview.isOpen} onClose={handleCloseHtmlPreview} htmlContent={htmlPreview.content} />}
            </AnimatePresence>
            {deleteRequest && (
                <ConfirmationModal
                    title="Delete Conversation"
                    message={`Are you sure you want to delete "${deleteRequest.title}"? This action cannot be undone.`}
                    onConfirm={() => {
                        convos.handleDeleteConversation(deleteRequest.id);
                        setDeleteRequest(null);
                    }}
                    onCancel={() => setDeleteRequest(null)}
                />
            )}
            
            {!isMobile && <Sidebar {...sidebarProps} />}

            <AnimatePresence>
                {isMobile && isMobileMenuOpen && (
                    <>
                        <motion.div
                            className="fixed inset-0 bg-black/60 backdrop-blur-[2px] z-30"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsMobileMenuOpen(false)}
                        />
                        <motion.div
                            className="fixed inset-y-0 left-0 z-40 flex h-full max-h-[100dvh] max-w-[88vw]"
                            initial={{ x: '-100%' }}
                            animate={{ x: '0%' }}
                            exit={{ x: '-100%' }}
                            transition={{ type: 'spring', stiffness: 420, damping: 42 }}
                        >
                            <Sidebar
                                {...sidebarProps}
                                isHistoryPanelCollapsed={false}
                                onCloseMenu={() => setIsMobileMenuOpen(false)}
                            />
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            <div className="flex flex-col flex-1 min-w-0 min-h-0 h-full overflow-hidden">
                <Header 
                    onNewChat={() => handleNewChat()} 
                    onToggleHistoryPanel={() => setIsHistoryPanelCollapsed(!isHistoryPanelCollapsed)}
                    isHistoryPanelCollapsed={isHistoryPanelCollapsed}
                    activeModels={activeModels}
                    onOpenModelSettings={() => setIsModelSettingsOpen(true)}
                    onOpenModelSelector={() => setIsModelSelectorOpen(true)}
                    isModelSelectorOpen={isModelSelectorOpen}
                    ollamaModels={tools.ollamaModels}
                    openRouterModels={openRouterModels}
                    allModels={allModels}
                    userName={userName}
                    userAvatar={userAvatar}
                    onOpenProfile={() => setIsProfileModalOpen(true)}
                    isFocusMode={isFocusMode}
                    onToggleFocusMode={() => setIsFocusMode(!isFocusMode)}
                    onNavigateToSettings={handleNavigateToSettings}
                    apiKeys={apiKeys}
                    onFetchOllama={tools.handleFetchOllama}
                    isDarkMode={isDarkMode}
                    onToggleColorScheme={handleToggleColorScheme}
                    isMobile={isMobile}
                    onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
                />
                <main className="flex-1 min-h-0 overflow-hidden relative flex flex-col">
                    <div
                        key={viewMode === 'chat' ? `chat-${convos.activeConversationId || 'home'}` : viewMode}
                        className="flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden"
                    >
                        <ViewErrorBoundary
                            resetKey={`${viewMode}-${convos.activeConversationId || 'home'}`}
                            onReturnHome={handleGoHome}
                        >
                            {renderView()}
                        </ViewErrorBoundary>
                    </div>
                </main>
            </div>
        </div>
    );
};

export default App;