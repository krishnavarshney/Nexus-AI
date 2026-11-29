import React, { useEffect, useState } from 'react';
import { cn } from '../../../lib/utils';

/**
 * ScrollProgress — adapted from RareUI (swamimalode07/rare-ui/scroll-progress)
 * 2px hairline reading progress bar bound to a scrollable container ref.
 */
interface ScrollProgressProps {
  containerRef: React.RefObject<HTMLElement | null>;
  className?: string;
}

export const ScrollProgress: React.FC<ScrollProgressProps> = ({
  containerRef,
  className,
}) => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const max = el.scrollHeight - el.clientHeight;
      if (max <= 24) {
        setProgress(0);
        return;
      }
      setProgress(Math.min(1, Math.max(0, el.scrollTop / max)));
    };

    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [containerRef]);

  if (progress <= 0.01) return null;

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none sticky top-0 left-0 right-0 h-[2px] z-20 bg-transparent overflow-hidden',
        className
      )}
    >
      <div
        className="h-full bg-foreground/60 transition-[width] duration-75 ease-out"
        style={{ width: `${Math.round(progress * 100)}%` }}
      />
    </div>
  );
};
