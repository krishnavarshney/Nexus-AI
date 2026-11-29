'use client';
import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';

interface TextShimmerProps {
  children: React.ReactNode;
  as?: 'p' | 'span' | 'div' | 'h1' | 'h2' | 'h3';
  className?: string;
  duration?: number;
  spread?: number;
}

export function TextShimmer({
  children,
  as = 'span',
  className,
  duration = 2.6,
  spread = 2,
}: TextShimmerProps) {
  const dynamicSpread = useMemo(() => {
    const textContent = React.Children.toArray(children).join('');
    return Math.max(24, textContent.length * spread);
  }, [children, spread]);

  const MotionTag = motion[as];

  return (
    <MotionTag
      className={cn(
        'relative inline-block bg-[length:250%_100%,auto] bg-clip-text text-transparent',
        '[--base-color:hsl(var(--muted-foreground))] [--base-gradient-color:hsl(var(--foreground))]',
        '[--bg:linear-gradient(90deg,#0000_calc(50%-var(--spread)),var(--base-gradient-color),#0000_calc(50%+var(--spread)))] [background-repeat:no-repeat,padding-box]',
        className
      )}
      initial={{ backgroundPosition: '100% center' }}
      animate={{ backgroundPosition: '0% center' }}
      transition={{
        repeat: Infinity,
        duration,
        ease: 'linear',
      }}
      style={
        {
          '--spread': `${dynamicSpread}px`,
          backgroundImage: `var(--bg), linear-gradient(var(--base-color), var(--base-color))`,
        } as Record<string, string>
      }
    >
      {children}
    </MotionTag>
  );
}