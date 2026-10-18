'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useGfxQuality } from '../three/hooks/useGfxQuality';
import { Box } from 'lucide-react';

// Dynamic import for R3F canvas (no SSR, lazy loaded)
const EmptyPolyhedronCanvas = dynamic(
  () => import('../three/scenes/EmptyPolyhedronCanvas'),
  { ssr: false }
);

// Global tracker to ensure max 1 WebGL canvas per page across multiple empty states
let activeWebGLEmptyStateId: string | null = null;

export interface EmptyStateProps {
  title?: string;
  description?: string;
  message?: string; // backwards compatibility
  action?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
  enable3D?: boolean;
}

export default function EmptyState3D({
  title,
  description,
  message,
  action,
  icon,
  className = '',
  enable3D = true,
}: EmptyStateProps) {
  const { tier } = useGfxQuality();
  const [canRenderWebGL, setCanRenderWebGL] = useState(false);
  const displayTitle = title || message || 'Không có dữ liệu';

  useEffect(() => {
    if (!enable3D || tier === 'off') {
      setCanRenderWebGL(false);
      return;
    }

    const myId = Math.random().toString(36).slice(2);
    // Claim WebGL canvas slot if available
    if (!activeWebGLEmptyStateId) {
      activeWebGLEmptyStateId = myId;
      setCanRenderWebGL(true);
    }

    return () => {
      if (activeWebGLEmptyStateId === myId) {
        activeWebGLEmptyStateId = null;
      }
    };
  }, [enable3D, tier]);

  return (
    <div
      className={`py-8 px-4 flex flex-col items-center justify-center text-center select-none ${className}`}
    >
      {/* Visual Container (~150px) */}
      <div className="relative w-36 h-36 mb-3 flex items-center justify-center">
        {canRenderWebGL ? (
          <EmptyPolyhedronCanvas />
        ) : (
          /* High-tech CSS 3D Orbital Wireframe Fallback (0kb three.js bundle) */
          <div className="relative w-28 h-28 flex items-center justify-center">
            {/* Ambient Backlight Glow */}
            <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[var(--fp-accent-orange)]/15 via-transparent to-sky-400/10 blur-xl animate-pulse" />

            {/* CSS 3D Orbital Ring 1 */}
            <div
              className="absolute inset-1 rounded-full border border-[var(--fp-accent-orange)]/40 border-dashed animate-spin"
              style={{
                animationDuration: '14s',
                transform: 'rotateX(65deg) rotateY(15deg)',
              }}
            />

            {/* CSS 3D Orbital Ring 2 */}
            <div
              className="absolute inset-3 rounded-full border border-sky-400/30 animate-spin"
              style={{
                animationDuration: '9s',
                animationDirection: 'reverse',
                transform: 'rotateX(25deg) rotateY(65deg)',
              }}
            />

            {/* Center Crystal Core Badge */}
            <div className="relative z-10 w-14 h-14 rounded-2xl bg-[var(--fp-bg-elevated)]/90 backdrop-blur-md border border-[var(--fp-border)] shadow-lg flex items-center justify-center text-[var(--fp-accent-orange)]">
              {icon || <Box size={24} className="stroke-[1.75]" />}
            </div>

            {/* Orbiting Tech Sparkles */}
            <span className="absolute top-1 right-3 w-1.5 h-1.5 rounded-full bg-[var(--fp-accent-orange)] shadow-[0_0_8px_var(--fp-accent-orange)] animate-ping" />
            <span className="absolute bottom-2 left-3 w-1 h-1 rounded-full bg-sky-400 shadow-[0_0_6px_#38bdf8]" />
          </div>
        )}
      </div>

      {/* Title */}
      <h4 className="text-sm font-bold text-[var(--fp-text-primary)] mb-1 font-mono tracking-tight">
        {displayTitle}
      </h4>

      {/* Description */}
      {description && (
        <p className="text-xs text-[var(--fp-text-muted)] max-w-xs leading-relaxed mb-3">
          {description}
        </p>
      )}

      {/* Action Button */}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

// Alias for universal usage
export { EmptyState3D as EmptyState };
