import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, CheckCircle2, Layers, Cpu, ShieldCheck } from 'lucide-react';
import { NexusAILogo, GoogleIcon, GithubIcon } from '../Icons';
import { useSettingsContext } from '../../contexts/AppContexts';
import { FluidOrb, PasswordInput, ThemeSelector } from '../ui/rare';
import { type Theme } from '../../types';

interface AuthPayload {
  name?: string;
  email: string;
}

interface AuthPageProps {
  onLogin: (payload?: AuthPayload) => void;
  onSignup: (payload?: AuthPayload) => void;
}

const CAPABILITIES = [
  {
    icon: Cpu,
    title: 'Multi-model & MCP orchestration',
    detail: 'Compare frontier models side-by-side and invoke Streamable HTTP MCP tools directly in chat.',
  },
  {
    icon: Layers,
    title: 'Structured canvas & conversation graph',
    detail: 'Branch reasoning paths, inspect tool traces, and synthesize outputs into exportable documents.',
  },
  {
    icon: ShieldCheck,
    title: 'Grounded knowledge & persistent memory',
    detail: 'Attach documents, inspect exact context budgets, and keep long-term workspace memory accurate.',
  },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AuthPage: React.FC<AuthPageProps> = ({ onLogin, onSignup }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { theme, setTheme } = useSettingsContext();

  const getIsDarkMode = (t: Theme): boolean => {
    if (t === 'auto') {
      return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return t === 'nexus' || t.endsWith('-dark');
  };
  const isDarkMode = getIsDarkMode(theme);

  const handleToggleColorScheme = () => {
    setTheme(isDarkMode ? 'solaris' : 'nexus');
  };

  const switchMode = (next: 'login' | 'signup') => {
    setMode(next);
    setErrors({});
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { name?: string; email?: string; password?: string } = {};

    if (mode === 'signup' && name.trim().length < 2) {
      nextErrors.name = 'Enter your name (at least 2 characters).';
    }
    if (!EMAIL_RE.test(email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (mode === 'signup') {
      if (password.length < 8) {
        nextErrors.password = 'Use at least 8 characters for your password.';
      }
    } else if (password.length < 4) {
      nextErrors.password = 'Enter your password to continue.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    const derivedName =
      name.trim() ||
      email
        .trim()
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());

    const payload: AuthPayload = {
      name: derivedName || 'User',
      email: email.trim(),
    };

    window.setTimeout(() => {
      setIsSubmitting(false);
      if (mode === 'login') {
        onLogin(payload);
      } else {
        onSignup(payload);
      }
    }, 180);
  };

  const handleQuickContinue = (provider: 'Google' | 'GitHub' | 'Workspace') => {
    const payload: AuthPayload =
      provider === 'Workspace'
        ? { name: 'Workspace User', email: 'workspace@nexus.local' }
        : { name: `${provider} User`, email: `${provider.toLowerCase()}@nexus.local` };
    if (mode === 'signup') {
      onSignup(payload);
    } else {
      onLogin(payload);
    }
  };

  return (
    <div className="h-full min-h-0 w-full bg-background text-foreground overflow-y-auto scroll-pane overscroll-contain pb-safe">
    <div className="min-h-full w-full flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Editorial Brand Column (Desktop 6 cols, compact top hero on Mobile) */}
      <section className="lg:col-span-6 xl:col-span-7 relative flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-border bg-muted/30 px-6 py-6 sm:px-10 sm:py-8 lg:p-12 xl:p-16">
        {/* Top Brand Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <NexusAILogo className="w-7 h-7" />
            <span className="text-sm font-semibold tracking-tight text-foreground">Nexus AI</span>
            <span className="hidden sm:inline text-xs text-muted-foreground font-mono">· Workspace</span>
          </div>
          <div className="lg:hidden">
            <ThemeSelector isDarkMode={isDarkMode} onToggle={handleToggleColorScheme} compact />
          </div>
        </div>

        {/* Center Hero Composition with RareUI FluidOrb */}
        <div className="my-6 lg:my-auto max-w-xl">
          <div className="flex items-center gap-5 sm:gap-6">
            <FluidOrb
              size={64}
              color={isDarkMode ? '#71717A' : '#18181B'}
              className="sm:hidden"
            />
            <FluidOrb
              size={84}
              color={isDarkMode ? '#71717A' : '#18181B'}
              className="hidden sm:block"
            />
            <div className="min-w-0">
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-muted-foreground mb-1.5">
                Conversational Workspace
              </p>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-foreground leading-[1.15]">
                Precision reasoning, tools, and memory in one studio.
              </h1>
            </div>
          </div>

          <p className="mt-4 lg:mt-6 text-sm sm:text-base text-muted-foreground leading-relaxed">
            Built for researchers, builders, and teams who want verifiable citations, live agent traces, and structured documents instead of noisy chat threads.
          </p>

          {/* Editorial Capability Rows (Desktop & Tablet) */}
          <div className="hidden md:block mt-8 lg:mt-10 pt-8 border-t border-border/80 space-y-5">
            {CAPABILITIES.map(({ icon: Icon, title, detail }) => (
              <div key={title} className="flex items-start gap-3.5">
                <div className="w-8 h-8 rounded-lg border border-border bg-background flex items-center justify-center text-foreground flex-shrink-0 mt-0.5">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-foreground">{title}</h2>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 leading-relaxed">
                    {detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Caption */}
        <div className="hidden lg:flex items-center justify-between text-xs text-muted-foreground pt-6 border-t border-border/60">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            Server-proxied Gemini & live MCP runtime ready
          </span>
          <span className="font-mono">v4.0</span>
        </div>
      </section>

      {/* Right Auth Form Column */}
      <section className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-6 py-8 sm:px-10 lg:p-12 xl:p-16 bg-background flex-1">
        <div className="hidden lg:flex justify-end">
          <ThemeSelector isDarkMode={isDarkMode} onToggle={handleToggleColorScheme} compact />
        </div>

        <div className="w-full max-w-sm mx-auto my-auto py-2">
          <div className="mb-6">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
              {mode === 'login' ? 'Sign in to Nexus' : 'Create your workspace'}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {mode === 'login'
                ? 'Continue where your conversations and canvases left off.'
                : 'Set up your profile to personalize prompts, memory, and tools.'}
            </p>
          </div>

          {/* Segmented Mode Switcher */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 p-1 rounded-lg bg-muted/70 border border-border mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`min-h-[36px] text-xs font-semibold rounded-md transition-all ${
                mode === 'login'
                  ? 'bg-background text-foreground shadow-sm border border-border/60'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => switchMode('signup')}
              className={`min-h-[36px] text-xs font-semibold rounded-md transition-all ${
                mode === 'signup'
                  ? 'bg-background text-foreground shadow-sm border border-border/60'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <AnimatePresence initial={false}>
              {mode === 'signup' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden"
                >
                  <div className="space-y-1.5 pb-0.5">
                    <label htmlFor="auth-name" className="block text-xs font-medium text-foreground">
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                      }}
                      placeholder="Alex Rivera"
                      aria-invalid={!!errors.name}
                      className={`w-full min-h-[42px] rounded-lg border bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus:ring-2 focus:ring-ring/40 focus:border-foreground/50 ${
                        errors.name ? 'border-red-500/80' : 'border-border'
                      }`}
                    />
                    {errors.name && <p className="text-xs text-red-500 font-medium">{errors.name}</p>}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-xs font-medium text-foreground">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="you@company.com"
                aria-invalid={!!errors.email}
                className={`w-full min-h-[42px] rounded-lg border bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus:ring-2 focus:ring-ring/40 focus:border-foreground/50 ${
                  errors.email ? 'border-red-500/80' : 'border-border'
                }`}
              />
              {errors.email && <p className="text-xs text-red-500 font-medium">{errors.email}</p>}
            </div>

            <PasswordInput
              id="auth-password"
              label="Password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
              placeholder={mode === 'login' ? 'Enter your password' : 'Create a strong password'}
              error={errors.password}
              showStrength={mode === 'signup'}
            />

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 active:scale-[0.99] transition-all disabled:opacity-60 shadow-sm"
            >
              <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
              <span className="bg-background px-2.5 text-muted-foreground font-medium">Or continue with</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleQuickContinue('Google')}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-background hover:bg-muted text-foreground text-xs font-medium transition-colors active:scale-[0.98]"
            >
              <GoogleIcon className="w-4 h-4" />
              <span>Google</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickContinue('GitHub')}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-background hover:bg-muted text-foreground text-xs font-medium transition-colors active:scale-[0.98]"
            >
              <GithubIcon className="w-4 h-4" />
              <span>GitHub</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleQuickContinue('Workspace')}
            className="w-full mt-3 min-h-[44px] rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
          >
            Continue directly to local workspace →
          </button>
        </div>

        <p className="text-[11px] text-muted-foreground text-center lg:text-left pt-6 pb-safe">
          Workspace data stays stored locally in your browser unless connected to external providers.
        </p>
      </section>
    </div>
    </div>
  );
};
