import { useState, useEffect } from 'react';
import { type Tone } from '../types';
import { MessageCircleIcon, BriefcaseIcon, BotIcon, DramaIcon, FeatherIcon } from '../components/Icons';
import React from 'react';

// Default predefined tones
const defaultTones: Tone[] = [
    {
        id: 'neutral',
        name: 'Neutral',
        description: 'Default conversational tone.',
        systemInstruction: '',
        icon: React.createElement(MessageCircleIcon, { className: "w-4 h-4" }),
        isCustom: false,
        iconColor: 'text-muted-foreground',
        hoverBgColor: 'hover:bg-muted'
    },
    {
        id: 'professional',
        name: 'Professional',
        description: 'Concise, formal, and business-oriented.',
        systemInstruction: 'Adopt a professional, concise, and formal tone. Avoid slang and casual language. Focus on clarity and efficiency.',
        icon: React.createElement(BriefcaseIcon, { className: "w-4 h-4" }),
        isCustom: false,
        iconColor: 'text-blue-500',
        hoverBgColor: 'hover:bg-blue-500/10'
    },
    {
        id: 'robot',
        name: 'Robot',
        description: 'Efficient, logical, and technical.',
        systemInstruction: 'Speak like a robotic interface. Be highly efficient, purely logical, and prioritize technical accuracy. Use terminology appropriate for a machine intelligence.',
        icon: React.createElement(BotIcon, { className: "w-4 h-4" }),
        isCustom: false,
        iconColor: 'text-indigo-500',
        hoverBgColor: 'hover:bg-indigo-500/10'
    },
    {
        id: 'creative',
        name: 'Creative',
        description: 'Imaginative and out-of-the-box thinking.',
        systemInstruction: 'Be creative, imaginative, and think outside the box. Use vivid descriptions and explore unconventional ideas.',
        icon: React.createElement(DramaIcon, { className: "w-4 h-4" }),
        isCustom: false,
        iconColor: 'text-purple-500',
        hoverBgColor: 'hover:bg-purple-500/10'
    },
    {
        id: 'poetic',
        name: 'Poetic',
        description: 'Artistic flair with metaphors.',
        systemInstruction: 'Respond with artistic flair, using metaphors, evocative imagery, and poetic language. Focus on the beauty of expression.',
        icon: React.createElement(FeatherIcon, { className: "w-4 h-4" }),
        isCustom: false,
        iconColor: 'text-rose-500',
        hoverBgColor: 'hover:bg-rose-500/10'
    }
];

const simpleUuid = () => `id-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

export const useTones = () => {
    const [customTones, setCustomTones] = useState<Tone[]>([]);

    useEffect(() => {
        try {
            const savedTones = localStorage.getItem('customTones');
            if (savedTones) {
                setCustomTones(JSON.parse(savedTones));
            }
        } catch (e) {
            console.error("Failed to load custom tones", e);
        }
    }, []);

    const saveCustomTones = (tones: Tone[]) => {
        setCustomTones(tones);
        localStorage.setItem('customTones', JSON.stringify(tones));
    };

    const addCustomTone = (name: string, description: string, systemInstruction: string) => {
        const newTone: Tone = {
            id: simpleUuid(),
            name,
            description,
            systemInstruction,
            isCustom: true,
            iconColor: 'text-primary',
            hoverBgColor: 'hover:bg-primary/10'
        };
        saveCustomTones([...customTones, newTone]);
    };

    const deleteCustomTone = (id: string) => {
        saveCustomTones(customTones.filter(t => t.id !== id));
    };

    // Combine default and custom tones
    const allTones = [...defaultTones, ...customTones];

    return {
        tones: allTones,
        addCustomTone,
        deleteCustomTone
    };
};