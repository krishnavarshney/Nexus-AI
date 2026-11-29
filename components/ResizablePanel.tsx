import React, { useState, useCallback, useRef, useEffect } from 'react';

interface ResizablePanelProps {
  left: React.ReactNode;
  right: React.ReactNode;
  initialLeftWidthPercent?: number;
  leftLabel?: string;
  rightLabel?: string;
}

export const ResizablePanel: React.FC<ResizablePanelProps> = ({
  left,
  right,
  initialLeftWidthPercent = 50,
  leftLabel = 'Chat',
  rightLabel = 'Canvas',
}) => {
  const [leftWidth, setLeftWidth] = useState(initialLeftWidthPercent);
  const [isReady, setIsReady] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [isMobileStack, setIsMobileStack] = useState(false);
  const [mobileTab, setMobileTab] = useState<'left' | 'right'>('left');
  const containerRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobileStack(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const animationFrame = requestAnimationFrame(() => {
      setIsReady(true);
    });
    return () => cancelAnimationFrame(animationFrame);
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    isDragging.current = true;
    setIsResizing(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  const handlePointerUp = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;
    setIsResizing(false);
    document.body.style.cursor = 'auto';
    document.body.style.userSelect = 'auto';
  }, []);

  const handlePointerMove = useCallback((e: PointerEvent) => {
    if (!isDragging.current || !containerRef.current) return;
    const containerRect = containerRef.current.getBoundingClientRect();
    const newLeftWidth = ((e.clientX - containerRect.left) / containerRect.width) * 100;
    if (newLeftWidth > 20 && newLeftWidth < 80) {
      setLeftWidth(newLeftWidth);
    }
  }, []);

  useEffect(() => {
    document.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerup', handlePointerUp);
    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerup', handlePointerUp);
      document.body.style.cursor = 'auto';
      document.body.style.userSelect = 'auto';
    };
  }, [handlePointerMove, handlePointerUp]);

  // Mobile (<768px): Clean full-width segmented switcher instead of squished 50/50 panes
  if (isMobileStack) {
    return (
      <div className="flex flex-col flex-1 min-h-0 h-full w-full overflow-hidden">
        <div className="flex-shrink-0 px-3 py-2 border-b border-border/80 bg-background/90">
          <div className="grid grid-cols-2 bg-muted/70 p-1 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setMobileTab('left')}
              className={`min-h-[44px] text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                mobileTab === 'left'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {leftLabel}
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('right')}
              className={`min-h-[44px] text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                mobileTab === 'right'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {rightLabel}
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 w-full overflow-hidden relative flex flex-col">
          <div className={mobileTab === 'left' ? 'flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden' : 'hidden'}>{left}</div>
          <div className={mobileTab === 'right' ? 'flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden' : 'hidden'}>{right}</div>
        </div>
      </div>
    );
  }

  const transition = isResizing ? 'none' : 'width 0.45s cubic-bezier(0.23, 1, 0.32, 1)';

  return (
    <div ref={containerRef} className="flex h-full w-full overflow-hidden">
      <div
        style={{
          width: isReady ? `${leftWidth}%` : '100%',
          transition,
        }}
        className="h-full overflow-hidden relative flex-shrink-0"
      >
        {left}
      </div>
      <div
        onPointerDown={handlePointerDown}
        className="w-1.5 h-full cursor-col-resize bg-border/50 hover:bg-primary transition-colors duration-200 flex-shrink-0 z-10 touch-none"
        aria-label="Resize panel"
        role="separator"
        aria-orientation="vertical"
      />
      <div
        style={{
          width: isReady ? `${100 - leftWidth}%` : '0%',
          transition,
        }}
        className="h-full overflow-hidden relative flex-1"
      >
        {isReady && right}
      </div>
    </div>
  );
};
