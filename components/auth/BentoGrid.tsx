import React from 'react';
import { motion, type MotionProps } from 'framer-motion';

const cn = (...classes: (string | undefined | null | false)[]) => classes.filter(Boolean).join(' ');

export const BentoGrid: React.FC<{ children?: React.ReactNode, className?: string } & MotionProps> = ({
  children,
  className,
  ...rest
}) => {
  return (
    <motion.div
      {...rest}
      className={cn(
        "grid w-full auto-rows-[14rem] grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6",
        className,
      )}
    >
      {children}
    </motion.div>
  );
};

interface BentoGridItemProps {
  className?: string;
  title?: string | React.ReactNode;
  description?: string | React.ReactNode;
  header?: React.ReactNode;
  icon?: React.ReactNode;
  style?: React.CSSProperties;
}


export const BentoGridItem: React.FC<BentoGridItemProps> = ({
  className,
  title,
  description,
  header,
  icon,
  style,
}) => {
  return (
    <div
      style={style}
      className={cn(
        "relative row-span-1 rounded-2xl group/bento transition-all duration-300 p-6 bg-card border border-white/10 flex flex-col justify-start overflow-hidden",
        className,
      )}
    >
      <div 
        className="absolute inset-0 opacity-40 group-hover/bento:opacity-80 transition-opacity duration-300 pointer-events-none"
        style={{
          background: 'radial-gradient(circle at 50% -20%, hsl(var(--primary) / 0.15), transparent 50%)'
        }}
      />
      
      <div className="relative z-10">
        {icon}
      </div>
      <div className="relative z-10 mt-4">
        <div className="font-sans font-bold text-lg text-foreground">
            {title}
        </div>
        <div className="font-sans font-normal text-sm text-muted-foreground mt-2">
            {description}
        </div>
      </div>
    </div>
  );
};