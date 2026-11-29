import React, { useState, useMemo } from 'react';
import { Eye, EyeOff, Check, Circle } from 'lucide-react';
import { cn } from '../../../lib/utils';

/**
 * PasswordInput — adapted from RareUI (swamimalode07/rare-ui/password-input)
 * Editorial input with show/hide visibility toggle and optional password strength rules.
 */
interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  error?: string;
  showStrength?: boolean;
  containerClassName?: string;
}

const STRENGTH_RULES = [
  { label: '8+ chars', test: (v: string) => v.length >= 8 },
  { label: 'Letter', test: (v: string) => /[a-zA-Z]/.test(v) },
  { label: 'Number or symbol', test: (v: string) => /[0-9!@#$%^&*(),.?":{}|<>]/.test(v) },
];

export const PasswordInput: React.FC<PasswordInputProps> = ({
  label,
  error,
  showStrength = false,
  className,
  containerClassName,
  value = '',
  id,
  ...props
}) => {
  const [visible, setVisible] = useState(false);
  const strValue = typeof value === 'string' ? value : String(value ?? '');

  const passedCount = useMemo(
    () => STRENGTH_RULES.filter((r) => r.test(strValue)).length,
    [strValue]
  );

  const strengthLabel =
    passedCount === 0 ? '' : passedCount === 1 ? 'Weak' : passedCount === 2 ? 'Fair' : 'Strong';

  return (
    <div className={cn('space-y-1.5', containerClassName)}>
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-foreground">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          aria-invalid={!!error}
          className={cn(
            'w-full min-h-[42px] rounded-lg border bg-background px-3.5 pr-11 py-2 text-sm text-foreground placeholder:text-muted-foreground transition-colors',
            'focus:outline-none focus:ring-2 focus:ring-ring/40 focus:border-foreground/50',
            error ? 'border-red-500/80 focus:ring-red-500/30' : 'border-border',
            className
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-1.5 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>

      {error && <p className="text-xs text-red-500 font-medium">{error}</p>}

      {showStrength && strValue.length > 0 && (
        <div className="pt-1 space-y-1.5">
          <div className="flex items-center gap-1.5">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className={cn(
                  'h-1 flex-1 rounded-full transition-colors duration-200',
                  idx < passedCount
                    ? passedCount === 3
                      ? 'bg-emerald-500'
                      : passedCount === 2
                      ? 'bg-amber-500'
                      : 'bg-red-500'
                    : 'bg-muted'
                )}
              />
            ))}
            <span className="text-[11px] font-medium text-muted-foreground ml-1 tabular-nums">
              {strengthLabel}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {STRENGTH_RULES.map((rule) => {
              const ok = rule.test(strValue);
              return (
                <span
                  key={rule.label}
                  className={cn(
                    'inline-flex items-center gap-1 text-[11px] transition-colors',
                    ok ? 'text-foreground font-medium' : 'text-muted-foreground'
                  )}
                >
                  {ok ? <Check className="w-3 h-3 text-emerald-500" /> : <Circle className="w-2.5 h-2.5 opacity-50" />}
                  {rule.label}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
