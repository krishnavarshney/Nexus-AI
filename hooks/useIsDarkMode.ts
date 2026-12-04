import { useSyncExternalStore } from 'react';

/**
 * Whether the app is currently in dark mode (the `dark` class on <html>). One shared
 * MutationObserver serves every subscriber, so many code blocks don't mean many observers.
 */
const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    if (!observer && typeof document !== 'undefined') {
        observer = new MutationObserver(() => listeners.forEach((l) => l()));
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && observer) {
            observer.disconnect();
            observer = null;
        }
    };
};

const getSnapshot = () => document.documentElement.classList.contains('dark');

export const useIsDarkMode = (): boolean => useSyncExternalStore(subscribe, getSnapshot, () => false);
