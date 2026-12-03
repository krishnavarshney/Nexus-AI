import * as React from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            'group toast bg-card/95 text-card-foreground border border-border/80 shadow-xl backdrop-blur-md rounded-xl',
          title: 'text-[13px] font-medium text-foreground',
          description: 'text-xs text-muted-foreground',
          actionButton:
            'bg-primary text-primary-foreground text-xs font-medium rounded-md px-2.5 py-1 hover:bg-primary/90',
          cancelButton:
            'bg-muted text-muted-foreground text-xs font-medium rounded-md px-2.5 py-1',
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
