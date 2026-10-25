'use client';

import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useIllustrationMotion } from '@/hooks/useIllustrationMotion';
import { useGfxQuality } from '../three/hooks/useGfxQuality';
import { Box } from 'lucide-react';

import { getIsBannerCanvasActive, subscribeBannerCanvas } from '../dashboard/NetworkTerrainHero';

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
  illustration?: string | React.ReactNode;
  illustrationSize?: number;
  illustrationHeight?: number;
}

export function EmptyState({
  title,
  description,
  message,
  action,
  icon,
  className = '',
  enable3D = true,
  illustration,
  illustrationSize,
  illustrationHeight = 150,
}: EmptyStateProps) {
  const illustrationScope = useRef<HTMLDivElement>(null);
  useIllustrationMotion(illustrationScope, typeof illustration === 'string' ? illustration : undefined);
  const { tier } = useGfxQuality();
  const [canRenderWebGL, setCanRenderWebGL] = useState(false);

  // Smart resolution for title & description
  const finalTitle = title || (message && message.length < 35 ? message : 'Không có dữ liệu');
  const finalDescription = description || (message && message.length >= 35 ? message : undefined);

  const hasIllustration = Boolean(illustration);

  useEffect(() => {
    // If an illustration is explicitly specified, skip 3D WebGL allocation
    if (hasIllustration || !enable3D || tier === 'off') {
      setCanRenderWebGL(false);
      return;
    }

    const myId = Math.random().toString(36).slice(2);

    const updateCanvasEligibility = () => {
      // If banner 3D canvas is currently mounted & active, empty states must yield to ensure max 1 canvas
      if (getIsBannerCanvasActive()) {
        if (activeWebGLEmptyStateId === myId) {
          activeWebGLEmptyStateId = null;
        }
        setCanRenderWebGL(false);
        return;
      }

      // Claim WebGL canvas slot if available
      if (!activeWebGLEmptyStateId || activeWebGLEmptyStateId === myId) {
        activeWebGLEmptyStateId = myId;
        setCanRenderWebGL(true);
      } else {
        setCanRenderWebGL(false);
      }
    };

    updateCanvasEligibility();
    const unsub = subscribeBannerCanvas(() => {
      updateCanvasEligibility();
    });

    return () => {
      unsub();
      if (activeWebGLEmptyStateId === myId) {
        activeWebGLEmptyStateId = null;
      }
    };
  }, [hasIllustration, enable3D, tier]);

  return (
    <div
      ref={illustrationScope}
      className={`w-full h-full min-h-0 py-4 px-4 flex flex-col items-center justify-center text-center select-none overflow-hidden ${className}`}
    >
      {/* Visual Container */}
      {hasIllustration ? (
        <div className="relative py-2 flex items-center justify-center shrink-0 pointer-events-none overflow-visible">
          {/* Subtle light backdrop disc to keep dark silhouettes/lines distinct in dark mode */}
          <div className="absolute w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[var(--fp-bg-panel,#ffffff)]/80 dark:bg-slate-800/80 border border-[var(--fp-border)]/50 shadow-sm backdrop-blur-sm" />

          {/* Ambient Backlight Glow for Dark/Light balance */}
          <div className="absolute inset-0 max-w-[220px] mx-auto rounded-full bg-gradient-to-tr from-[var(--fp-accent-orange,#fa5d19)]/15 via-transparent to-sky-400/10 blur-xl" />
          
          {typeof illustration === 'string' ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              data-illustration-art
              src={illustration}
              alt=""
              aria-hidden="true"
              className="relative z-10 object-contain drop-shadow-md select-none pointer-events-none"
              style={{
                height: `${illustrationHeight || illustrationSize || 150}px`,
                width: 'auto',
                maxHeight: '160px',
                maxWidth: '100%',
              }}
            />
          ) : (
            <div className="relative z-10 flex items-center justify-center">
              {illustration}
            </div>
          )}
        </div>
      ) : (
        <div className="relative w-[108px] h-[108px] pt-2 flex items-center justify-center shrink-0 pointer-events-none overflow-visible">
          {canRenderWebGL ? (
            <EmptyPolyhedronCanvas />
          ) : (
            /* High-tech CSS 3D Orbital Wireframe Fallback */
            <div className="relative w-20 h-20 flex items-center justify-center">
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
                className="absolute inset-2.5 rounded-full border border-sky-400/30 animate-spin"
                style={{
                  animationDuration: '9s',
                  animationDirection: 'reverse',
                  transform: 'rotateX(25deg) rotateY(65deg)',
                }}
              />

              {/* Center Crystal Core Badge */}
              <div className="relative z-10 w-10 h-10 rounded-xl bg-[var(--fp-bg-elevated)]/90 backdrop-blur-md border border-[var(--fp-border)] shadow-md flex items-center justify-center text-[var(--fp-accent-orange,#fa5d19)]">
                {icon || <Box size={18} className="stroke-[1.75]" />}
              </div>

              {/* Orbiting Tech Sparkles */}
              <span className="absolute top-1 right-2 w-1.5 h-1.5 rounded-full bg-[var(--fp-accent-orange,#fa5d19)] shadow-[0_0_8px_var(--fp-accent-orange,#fa5d19)] animate-ping" />
              <span className="absolute bottom-1 left-2 w-1 h-1 rounded-full bg-sky-400 shadow-[0_0_6px_#38bdf8]" />
            </div>
          )}
        </div>
      )}

      {/* Text Container situated outside canvas, 14px margin-top (within 12-16px) */}
      <div className="mt-3.5 flex flex-col items-center">
        {/* Title: App sans font, weight 600, 14-15px */}
        <h4 className="text-[14px] sm:text-[15px] font-semibold text-[var(--fp-text-primary)] mb-1 leading-snug">
          {finalTitle}
        </h4>

        {/* Description: App sans font, 12-13px secondary text */}
        {finalDescription && (
          <p className="text-[12px] sm:text-[13px] text-[var(--fp-text-muted)] max-w-xs leading-relaxed mb-1">
            {finalDescription}
          </p>
        )}

        {/* Action Button */}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}

// Backwards compatibility alias & default export
export { EmptyState as EmptyState3D };
export default EmptyState;
