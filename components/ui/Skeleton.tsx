
import React from 'react';

interface SkeletonProps {
  className?: string;
  width?: string | number;
  height?: string | number;
  variant?: 'text' | 'circular' | 'rectangular' | 'rounded';
}

export const Skeleton: React.FC<SkeletonProps> = ({ 
  className = '', 
  width, 
  height, 
  variant = 'text' 
}) => {
  const styles: React.CSSProperties = {
    width,
    height,
  };

  const variantClasses = {
    text: 'rounded-md',
    circular: 'rounded-full',
    rectangular: 'rounded-none',
    rounded: 'rounded-lg',
  };

  return (
    <div
      aria-hidden="true"
      className={`motion-safe:animate-pulse bg-muted/70 ${variantClasses[variant]} ${className}`}
      style={styles}
    />
  );
};
