import React from 'react';
import { type Theme } from '../../types';
import { SunIcon, MoonIcon, CheckIcon, LaptopIcon } from '../Icons';
import { motion, AnimatePresence } from 'framer-motion';

const THEME_FAMILIES = [
    { name: 'Nexus', id: 'nexus', lightId: 'solaris', darkId: 'nexus' },
    { name: 'Nordic', id: 'nordic', lightId: 'nordic-light', darkId: 'nordic-dark' },
    { name: 'Forest', id: 'forest', lightId: 'forest-light', darkId: 'forest-dark' },
    { name: 'Retro', id: 'retro', lightId: 'retro-light', darkId: 'retro-dark' },
    { name: 'Cyberpunk', id: 'cyberpunk', lightId: 'cyberpunk-light', darkId: 'cyberpunk-dark' },
    { name: 'Solar Flare', id: 'solar-flare', lightId: 'solar-flare-light', darkId: 'solar-flare-dark' },
];

const THEME_DETAILS: Record<Theme, { bg: string, primary: string, text: string }> = {
    'auto': { bg: 'transparent', primary: '', text: '' }, // Placeholder
    'nexus': { bg: 'hsl(224, 71%, 4%)', primary: 'hsl(210, 90%, 55%)', text: 'hsl(210, 40%, 98%)' },
    'solaris': { bg: 'hsl(0, 0%, 100%)', primary: 'hsl(222.2, 47.4%, 11.2%)', text: 'hsl(222.2, 84%, 4.9%)' },
    'nordic-dark': { bg: 'hsl(220, 15%, 10%)', primary: 'hsl(210, 30%, 75%)', text: 'hsl(215, 20%, 85%)' },
    'nordic-light': { bg: 'hsl(0, 0%, 100%)', primary: 'hsl(220, 25%, 35%)', text: 'hsl(220, 10%, 15%)' },
    'forest-dark': { bg: 'hsl(120, 10%, 8%)', primary: 'hsl(90, 30%, 55%)', text: 'hsl(100, 10%, 80%)' },
    'forest-light': { bg: 'hsl(80, 20%, 96%)', primary: 'hsl(110, 25%, 35%)', text: 'hsl(110, 20%, 15%)' },
    'retro-dark': { bg: 'hsl(25, 20%, 12%)', primary: 'hsl(25, 80%, 60%)', text: 'hsl(30, 20%, 88%)' },
    'retro-light': { bg: 'hsl(35, 40%, 94%)', primary: 'hsl(15, 80%, 55%)', text: 'hsl(25, 30%, 20%)' },
    'cyberpunk-dark': { bg: 'hsl(260, 20%, 5%)', primary: 'hsl(180, 90%, 50%)', text: 'hsl(180, 100%, 85%)' },
    'cyberpunk-light': { bg: 'hsl(210, 25%, 98%)', primary: 'hsl(330, 80%, 50%)', text: 'hsl(240, 10%, 10%)' },
    'solar-flare-dark': { bg: 'hsl(265, 30%, 8%)', primary: 'hsl(325, 90%, 60%)', text: 'hsl(270, 25%, 90%)' },
    'solar-flare-light': { bg: 'hsl(270, 50%, 98%)', primary: 'hsl(310, 80%, 55%)', text: 'hsl(265, 20%, 15%)' },
};

interface ThemeTogglerProps {
  currentTheme: Theme;
  setTheme: (theme: Theme) => void;
}

export const ThemeToggler: React.FC<ThemeTogglerProps> = ({ currentTheme, setTheme }) => {
    return (
        <div className="w-full">
             <div
                className={`p-4 rounded-xl border-2 relative mb-4 transition-colors duration-200 ${
                    currentTheme === 'auto' ? 'border-primary bg-primary/5' : 'border-border'
                }`}
            >
                <motion.button
                    type="button"
                    onClick={() => setTheme('auto')}
                    className="w-full flex items-center justify-between"
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                >
                    <div className="text-left">
                        <h4 className="font-medium text-foreground">Auto</h4>
                        <p className="text-xs text-muted-foreground">Sync with system preference</p>
                    </div>
                    <div className="relative w-16 h-8 flex items-center justify-center rounded-lg border border-border bg-background">
                         <SunIcon className="w-4 h-4 text-yellow-500" />
                         <div className="w-px h-4 bg-border mx-2" />
                         <MoonIcon className="w-4 h-4 text-blue-400" />
                         <AnimatePresence>
                         {currentTheme === 'auto' && (
                            <motion.div
                                initial={{scale: 0.5, opacity: 0}}
                                animate={{scale: 1, opacity: 1}}
                                exit={{scale: 0.5, opacity: 0}}
                                transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                                className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-primary rounded-full flex items-center justify-center"
                            >
                                <CheckIcon className="w-2.5 h-2.5 text-primary-foreground" />
                            </motion.div>
                        )}
                        </AnimatePresence>
                    </div>
                </motion.button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 w-full">
                {THEME_FAMILIES.map(family => {
                    const isFamilyActive = currentTheme === family.lightId || currentTheme === family.darkId;
                    const isLightActive = currentTheme === family.lightId;
                    const isDarkActive = currentTheme === family.darkId;

                    const lightDetails = THEME_DETAILS[family.lightId as Theme];
                    const darkDetails = THEME_DETAILS[family.darkId as Theme];
                    
                    return (
                        <div
                            key={family.id}
                            className={`p-4 rounded-xl border-2 relative transition-colors duration-200 ${
                                isFamilyActive ? 'border-primary bg-primary/5' : 'border-border'
                            }`}
                        >
                            <h4 className="font-medium text-foreground mb-3">{family.name}</h4>
                            <div className="grid grid-cols-2 gap-3">
                                <motion.button
                                    type="button"
                                    onClick={() => setTheme(family.lightId as Theme)}
                                    className={`relative block p-4 rounded-lg border-2 transition-colors duration-200 ${
                                        isLightActive ? 'border-primary' : 'border-border'
                                    }`}
                                    style={{ backgroundColor: lightDetails.bg }}
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                >
                                    <AnimatePresence>
                                    {isLightActive && (
                                        <motion.div
                                            initial={{scale: 0.5, opacity: 0}}
                                            animate={{scale: 1, opacity: 1}}
                                            exit={{scale: 0.5, opacity: 0}}
                                            transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                                            className="absolute top-2 right-2 w-5 h-5 bg-primary rounded-full flex items-center justify-center"
                                        >
                                            <CheckIcon className="w-3.5 h-3.5 text-primary-foreground" />
                                        </motion.div>
                                    )}
                                    </AnimatePresence>
                                    <div className="flex items-center justify-between">
                                        <span style={{ color: lightDetails.text }}>Light</span>
                                        <SunIcon className="w-5 h-5" style={{ color: lightDetails.primary }} />
                                    </div>
                                    <div className="mt-4 h-2 rounded-full w-full" style={{ backgroundColor: lightDetails.primary }}></div>
                                    <div className="mt-2 h-2 rounded-full w-2/3" style={{ backgroundColor: lightDetails.primary, opacity: 0.5 }}></div>
                                </motion.button>

                                <motion.button
                                    type="button"
                                    onClick={() => setTheme(family.darkId as Theme)}
                                    className={`relative block p-4 rounded-lg border-2 transition-colors duration-200 ${
                                        isDarkActive ? 'border-primary' : 'border-border'
                                    }`}
                                    style={{ backgroundColor: darkDetails.bg }}
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                >
                                    <AnimatePresence>
                                    {isDarkActive && (
                                        <motion.div
                                            initial={{scale: 0.5, opacity: 0}}
                                            animate={{scale: 1, opacity: 1}}
                                            exit={{scale: 0.5, opacity: 0}}
                                            transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                                            className="absolute top-2 right-2 w-5 h-5 bg-primary rounded-full flex items-center justify-center"
                                        >
                                            <CheckIcon className="w-3.5 h-3.5 text-primary-foreground" />
                                        </motion.div>
                                    )}
                                    </AnimatePresence>
                                    <div className="flex items-center justify-between">
                                        <span style={{ color: darkDetails.text }}>Dark</span>
                                        <MoonIcon className="w-5 h-5" style={{ color: darkDetails.primary }} />
                                    </div>
                                    <div className="mt-4 h-2 rounded-full w-full" style={{ backgroundColor: darkDetails.primary }}></div>
                                    <div className="mt-2 h-2 rounded-full w-2/3" style={{ backgroundColor: darkDetails.primary, opacity: 0.5 }}></div>
                                </motion.button>
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>
    );
};