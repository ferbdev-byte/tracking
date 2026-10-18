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

  // Smart resolution for title & description
  const finalTitle = title || (message && message.length < 35 ? message : 'Không có dữ liệu');
  const finalDescription = description || (message && message.length >= 35 ? message : undefined);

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
      className={`w-full h-full min-h-[220px] py-6 px-4 flex flex-col items-center justify-center text-center select-none ${className}`}
    >
      {/* Visual Container (~130px) - completely outside and above text */}
      <div className="relative w-32 h-32 mb-2 flex items-center justify-center shrink-0 pointer-events-none">
        {canRenderWebGL ? (
          <EmptyPolyhedronCanvas />
        ) : (
          /* High-tech CSS 3D Orbital Wireframe Fallback (0kb three.js bundle) */
          <div className="relative w-24 h-24 flex items-center justify-center">
            {/* Ambient Backlight Glow */}
            <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[var(--fp-accent-orange,#fa5d19)]/15 via-transparent to-sky-400/10 blur-xl animate-pulse" />

            {/* CSS 3D Orbital Ring 1 */}
            <div
              className="absolute inset-1 rounded-full border border-[var(--fp-accent-orange,#fa5d19)]/40 border-dashed animate-spin"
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
            <div className="relative z-10 w-12 h-12 rounded-2xl bg-[var(--fp-bg-elevated)]/90 backdrop-blur-md border border-[var(--fp-border)] shadow-md flex items-center justify-center text-[var(--fp-accent-orange,#fa5d19)]">
              {icon || <Box size={22} className="stroke-[1.75]" />}
            </div>

            {/* Orbiting Tech Sparkles */}
            <span className="absolute top-1 right-2 w-1.5 h-1.5 rounded-full bg-[var(--fp-accent-orange,#fa5d19)] shadow-[0_0_8px_var(--fp-accent-orange,#fa5d19)] animate-ping" />
            <span className="absolute bottom-1 left-2 w-1 h-1 rounded-full bg-sky-400 shadow-[0_0_6px_#38bdf8]" />
          </div>
        )}
      </div>

      {/* Title - clearly situated below canvas */}
      <h4 className="text-sm font-bold text-[var(--fp-text-primary)] mb-1 font-mono tracking-tight">
        {finalTitle}
      </h4>

      {/* Description */}
      {finalDescription && (
        <p className="text-xs text-[var(--fp-text-muted)] max-w-xs leading-relaxed mb-2">
          {finalDescription}
        </p>
      )}

      {/* Action Button */}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

// Alias for universal usage
export { EmptyState3D as EmptyState };
