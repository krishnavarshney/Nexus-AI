import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Check, Layers, BrainCircuit, SlidersHorizontal, ArrowRight } from 'lucide-react';
import { useSettingsContext } from '../../contexts/AppContexts';
import { StepPlayer, ThemeSelector, FluidOrb } from '../ui/rare';
import { type Theme, type UIFont } from '../../types';

interface OnboardingModalProps {
  onComplete: () => void;
  userName: string;
}

const STEP_LABELS = ['Appearance', 'Capabilities', 'Profile Ready'];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ onComplete, userName }) => {
  const [step, setStep] = useState(0);
  const { theme, setTheme, uiFont, setUiFont, setUserName } = useSettingsContext();
  const [draftName, setDraftName] = useState(userName === 'User' ? '' : userName);

  const isDarkMode =
    theme === 'auto'
      ? typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
      : theme === 'nexus' || theme.endsWith('-dark');

  const handleToggleMode = () => {
    setTheme(isDarkMode ? 'solaris' : 'nexus');
  };

  const handleFinish = () => {
    if (draftName.trim()) {
      setUserName(draftName.trim());
    }
    onComplete();
  };

  return (
    <motion.div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[101] flex items-center justify-center p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      aria-modal="true"
      role="dialog"
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 12 }}
        transition={{ duration: 0.22 }}
        className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-lg flex flex-col max-h-[90dvh] overflow-hidden"
      >
        <header className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FluidOrb size={28} color={isDarkMode ? '#71717A' : '#18181B'} />
            <div>
              <h2 className="text-sm font-semibold text-foreground leading-tight">Workspace Setup</h2>
              <p className="text-[11px] text-muted-foreground">Personalize Nexus AI before you begin</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleFinish}
            className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors inline-flex items-center gap-1"
          >
            <span>Skip</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          <AnimatePresence mode="wait">
            {step === 0 && (
              <motion.div
                key="step-0"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.18 }}
                className="space-y-5"
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg border border-border bg-muted/50 flex items-center justify-center flex-shrink-0">
                    <SlidersHorizontal className="w-4 h-4 text-foreground" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">Choose your surface & type</h3>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      Switch between editorial light and dark modes or adjust your preferred interface typeface anytime.
                    </p>
                  </div>
                </div>

                <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-foreground">Color Mode</p>
                      <p className="text-[11px] text-muted-foreground">High-contrast monochrome palette</p>
                    </div>
                    <ThemeSelector isDarkMode={isDarkMode} onToggle={handleToggleMode} />
                  </div>

                  <div className="pt-3 border-t border-border/70 flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <p className="text-xs font-semibold text-foreground">Typography</p>
                      <p className="text-[11px] text-muted-foreground">Primary reading typeface</p>
                    </div>
                    <div className="inline-flex p-0.5 rounded-lg border border-border bg-background">
                      {(['sans', 'serif', 'mono'] as UIFont[]).map((font) => (
                        <button
                          key={font}
                          type="button"
                          onClick={() => setUiFont(font)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                            uiFont === font
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {font}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg border border-border bg-muted/50 flex items-center justify-center flex-shrink-0">
                    <BrainCircuit className="w-4 h-4 text-foreground" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">Built for structured AI workflows</h3>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      Every conversation combines live reasoning traces, grounded documents, and a collaborative canvas.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {[
                    {
                      title: 'Reasoning & Live MCP Tools',
                      desc: 'Toggle Reasoning or connect Streamable HTTP MCP servers in Settings → Connections.',
                    },
                    {
                      title: 'Conversation Graph & Canvas',
                      desc: 'Inspect branching turns visually or send any response straight to an exportable Markdown canvas.',
                    },
                    {
                      title: 'Slash Commands & Context Inspector',
                      desc: 'Type / for tools, # for documents, @ for pinned memory, or inspect exact token counts live.',
                    },
                  ].map((item) => (
                    <div key={item.title} className="p-3.5 rounded-xl border border-border bg-muted/20 flex items-start gap-3">
                      <Check className="w-4 h-4 text-emerald-500 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-foreground">{item.title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg border border-border bg-muted/50 flex items-center justify-center flex-shrink-0">
                    <Layers className="w-4 h-4 text-foreground" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">Confirm your display name</h3>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      Used to personalize greetings and system context across your workspace.
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <label htmlFor="onboarding-name" className="block text-xs font-medium text-foreground">
                    Display Name
                  </label>
                  <input
                    id="onboarding-name"
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="Your name"
                    className="w-full min-h-[42px] rounded-lg border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <footer className="p-4 border-t border-border bg-muted/20 space-y-3">
          <StepPlayer
            totalSteps={STEP_LABELS.length}
            currentStep={step}
            onStepChange={setStep}
            stepLabels={STEP_LABELS}
            allowAutoPlay={false}
          />
          <div className="flex items-center justify-end gap-2">
            {step < STEP_LABELS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s + 1)}
                className="min-h-[40px] px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors inline-flex items-center gap-1.5"
              >
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="min-h-[40px] px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors inline-flex items-center gap-1.5"
              >
                <span>Enter Workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </footer>
      </motion.div>
    </motion.div>
  );
};
