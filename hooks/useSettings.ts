import { useState, useEffect, useCallback, useMemo } from 'react';
import { type Theme, type TypingSpeed, type AnimationStyle, type ApiKeys, type FontSize, type MCPServer, type PythonTool, UIFont, ModelIconStyle } from '../types';

export const useSettings = () => {
    // --- Settings State ---
    const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('theme') as Theme) || 'nexus');
    const [typingSpeed, setTypingSpeed] = useState<TypingSpeed>(() => (localStorage.getItem('typingSpeed') as TypingSpeed) || 'normal');
    const [animationStyle, setAnimationStyle] = useState<AnimationStyle>(() => (localStorage.getItem('animationStyle') as AnimationStyle) || 'fade');
    const [fontSize, setFontSize] = useState<FontSize>(() => (localStorage.getItem('fontSize') as FontSize) || 'base');
    const [enterToSend, setEnterToSend] = useState<boolean>(() => localStorage.getItem('enterToSend') === 'true');
    const [userName, setUserName] = useState<string>(() => localStorage.getItem('userName') || 'User');
    const [userAvatar, setUserAvatar] = useState<string>(() => localStorage.getItem('userAvatar') || 'U');
    const [apiKeys, setApiKeys] = useState<ApiKeys>({});
    const [mcpServers, setMcpServers] = useState<MCPServer[]>([]);
    const [openRouterModels, setOpenRouterModels] = useState<string>(() => localStorage.getItem('openRouterModels') || 'meta-llama/llama-4-maverick:free, deepseek/deepseek-r1:free, qwen/qwen3-235b-a22b:free, google/gemma-3-27b-it:free, mistralai/mistral-small-3.2-24b-instruct:free');
    
    // New Appearance Settings
    const [uiFont, setUiFont] = useState<UIFont>(() => (localStorage.getItem('uiFont') as UIFont) || 'sans');
    const [modelIconStyle, setModelIconStyle] = useState<ModelIconStyle>(() => (localStorage.getItem('modelIconStyle') as ModelIconStyle) || 'glow');
    
    // New Chat Experience Settings
    const [autoScrollLock, setAutoScrollLock] = useState<boolean>(() => localStorage.getItem('autoScrollLock') === 'true');
    const [showSuggestionCards, setShowSuggestionCards] = useState<boolean>(() => localStorage.getItem('showSuggestionCards') !== 'false');
    const [showThinkingAnimation, setShowThinkingAnimation] = useState<boolean>(() => localStorage.getItem('showThinkingAnimation') !== 'false');


    // --- Effects for Settings ---
    useEffect(() => {
        const root = document.documentElement;
        const body = document.body;

        // Robustly clean up old theme classes from both html and body
        const cleanup = (element: HTMLElement) => {
            const classesToRemove = Array.from(element.classList).filter(cls => cls.startsWith('theme-'));
            if (classesToRemove.length > 0) {
                element.classList.remove(...classesToRemove);
            }
        };
        cleanup(root);
        cleanup(body);

        // Add the new theme class to the body element for direct application of styles.
        body.classList.add(`theme-${theme}`);
        localStorage.setItem('theme', theme);
    }, [theme]);

    useEffect(() => {
        const sizeMap = { sm: '14px', base: '16px', lg: '18px' };
        document.documentElement.style.fontSize = sizeMap[fontSize];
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

    useEffect(() => { localStorage.setItem('typingSpeed', typingSpeed); }, [typingSpeed]);
    useEffect(() => { localStorage.setItem('animationStyle', animationStyle); }, [animationStyle]);
    useEffect(() => { localStorage.setItem('enterToSend', String(enterToSend)); }, [enterToSend]);
    useEffect(() => { localStorage.setItem('userName', userName); }, [userName]);
    useEffect(() => { localStorage.setItem('userAvatar', userAvatar); }, [userAvatar]);
    useEffect(() => { localStorage.setItem('autoScrollLock', String(autoScrollLock)); }, [autoScrollLock]);
    useEffect(() => { localStorage.setItem('showSuggestionCards', String(showSuggestionCards)); }, [showSuggestionCards]);
    useEffect(() => { localStorage.setItem('showThinkingAnimation', String(showThinkingAnimation)); }, [showThinkingAnimation]);
    useEffect(() => { localStorage.setItem('openRouterModels', openRouterModels); }, [openRouterModels]);


    useEffect(() => {
        try {
            const savedKeys = localStorage.getItem('apiKeys');
            if (savedKeys) setApiKeys(JSON.parse(savedKeys));
            const savedMcpServers = localStorage.getItem('mcpServers');
            if (savedMcpServers) setMcpServers(JSON.parse(savedMcpServers));
        } catch (error) {
            console.error("Failed to parse settings from localStorage", error);
        }
    }, []);

    const handleSetApiKeys = (newKeys: Partial<ApiKeys>) => {
        const updatedKeys = { ...apiKeys, ...newKeys };
        setApiKeys(updatedKeys);
        localStorage.setItem('apiKeys', JSON.stringify(updatedKeys));
    };

    const handleSetMcpServers = (servers: MCPServer[]) => {
        setMcpServers(servers);
        localStorage.setItem('mcpServers', JSON.stringify(servers));
    };

    return {
        theme, setTheme,
        typingSpeed, setTypingSpeed,
        animationStyle, setAnimationStyle,
        fontSize, setFontSize,
        enterToSend, setEnterToSend,
        userName, setUserName,
        userAvatar, setUserAvatar,
        apiKeys, setApiKeys: handleSetApiKeys,
        mcpServers, setMcpServers: handleSetMcpServers,
        uiFont, setUiFont,
        modelIconStyle, setModelIconStyle,
        autoScrollLock, setAutoScrollLock,
        showSuggestionCards, setShowSuggestionCards,
        showThinkingAnimation, setShowThinkingAnimation,
        openRouterModels, setOpenRouterModels,
    };
};