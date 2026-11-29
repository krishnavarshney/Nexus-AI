import React from 'react';

interface BlurTextProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

export const BlurText: React.FC<BlurTextProps> = ({ children, className, delay = 0 }) => {
  return (
    <p
      className={`animate-blur-in ${className}`}
      style={{ animationDelay: `${delay}s`, opacity: 0 }}
    >
      {children}
    </p>
  );
};
