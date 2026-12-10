import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  elevated?: boolean;
  interactive?: boolean;
  ornamental?: boolean;
  variant?: 'default' | 'elevated' | 'emerald' | 'ivory' | 'glass' | 'obsidian' | 'subtle' | 'editorial' | string;
}

export const Card: React.FC<CardProps> = ({
  children,
  elevated = false,
  interactive = false,
  ornamental = false,
  variant = 'default',
  className = '',
  ...props
}) => {
  const isEmerald = variant === 'emerald' || variant === 'obsidian';
  const isBridge = variant === 'bridge';
  const isGlass = variant === 'glass';
  const isSubtle = variant === 'subtle';
  const isEditorial = variant === 'editorial';

  const surfaceStyles = isEmerald
    ? 'az-iqra-hero text-[#F7F4EC]'
    : isBridge
    ? 'az-bridge-card text-[#091813] dark:text-[#F5F2EA]'
    : isEditorial
    ? 'az-editorial-sheet text-[#091813] dark:text-[#F5F2EA]'
    : isGlass
    ? 'az-liquid-glass-elevated text-[#091813] dark:text-[#F5F2EA]'
    : isSubtle
    ? 'az-surface-subtle text-[#091813] dark:text-[#F5F2EA]'
    : elevated || variant === 'elevated'
    ? 'az-leafora-panel text-[#091813] dark:text-[#F5F2EA]'
    : 'az-leafora-panel text-[#091813] dark:text-[#F5F2EA]';

  return (
    <div
      className={`az-container relative rounded-[22px] transition-[transform,border-color,box-shadow,background-color] duration-200 overflow-hidden ${surfaceStyles} ${
        interactive
          ? 'hover:border-[#064E3B]/28 dark:hover:border-emerald-400/32 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-14px_rgba(6,78,59,0.16)] dark:hover:shadow-[0_22px_48px_-16px_rgba(0,0,0,0.82)] active:translate-y-0 active:scale-[0.995] cursor-pointer'
          : ''
      } ${className}`}
      {...props}
    >
      {/* Subtle champagne top hairline */}
      {ornamental && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[#C8A85E]/65 to-transparent"
        />
      )}
      {children}
    </div>
  );
};
