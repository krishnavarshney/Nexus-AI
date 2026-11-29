import React from 'react';
import { cn } from '../../lib/utils';

interface ShinyButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
}

export const ShinyButton: React.FC<ShinyButtonProps> = ({ children, className, ...props }) => {
  return (
    <button
      className={cn(
        'relative inline-flex w-full items-center justify-center overflow-hidden rounded-lg p-px font-medium text-primary-foreground transition-all duration-300 hover:shadow-lg hover:shadow-primary/30',
        className,
      )}
      {...props}
    >
      <span className="absolute inset-[-1000%] animate-[spin_3s_linear_infinite] bg-[conic-gradient(from_90deg_at_50%_50%,hsl(var(--primary))_0%,hsl(var(--accent))_50%,hsl(var(--primary))_100%)] opacity-70" />
      <span className="relative z-10 flex h-full w-full cursor-pointer items-center justify-center rounded-[7px] bg-primary px-4 py-2 text-sm transition-colors duration-200 group-hover:bg-primary/90">
        {children}
      </span>
    </button>
  );
};
