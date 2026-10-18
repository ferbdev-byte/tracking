'use client';

import React from 'react';
import { use3DTilt } from './use3DTilt';

interface TiltCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  maxTilt?: number;
  className?: string;
  glowColor?: string;
}

export default function TiltCard({
  children,
  maxTilt = 6,
  className = '',
  glowColor,
  style = {},
  ...props
}: TiltCardProps) {
  const { onMouseMove, onMouseLeave, tiltStyle, glareStyle } = use3DTilt(maxTilt);

  return (
    <div
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      style={{
        ...tiltStyle,
        ...style,
      }}
      className={`relative overflow-hidden ${className}`}
      {...props}
    >
      {/* Glare layer */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-20 pointer-events-none transition-opacity duration-300"
        style={glareStyle}
      />

      {/* Optional Glow border */}
      {glowColor && (
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-[inherit] pointer-events-none z-10"
          style={{
            boxShadow: `inset 0 0 14px ${glowColor}`,
          }}
        />
      )}

      {/* Children content */}
      <div className="relative z-10 w-full h-full">{children}</div>
    </div>
  );
}
