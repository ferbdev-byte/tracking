'use client';

import { useState, useRef, useCallback } from 'react';
import { useReducedMotion } from '../three/hooks/useReducedMotion';

interface TiltState {
  rotateX: number;
  rotateY: number;
  glareX: number;
  glareY: number;
  isHovered: boolean;
}

export function use3DTilt(maxTilt = 6) {
  const prefersReduced = useReducedMotion();
  const [tilt, setTilt] = useState<TiltState>({
    rotateX: 0,
    rotateY: 0,
    glareX: 50,
    glareY: 50,
    isHovered: false,
  });

  const cardRef = useRef<HTMLElement | null>(null);

  const onMouseMove = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (prefersReduced) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width; // 0 to 1
      const y = (e.clientY - rect.top) / rect.height; // 0 to 1

      const rotateX = -(y - 0.5) * maxTilt * 2;
      const rotateY = (x - 0.5) * maxTilt * 2;

      setTilt({
        rotateX,
        rotateY,
        glareX: x * 100,
        glareY: y * 100,
        isHovered: true,
      });
    },
    [maxTilt, prefersReduced]
  );

  const onMouseLeave = useCallback(() => {
    setTilt((prev) => ({
      ...prev,
      rotateX: 0,
      rotateY: 0,
      isHovered: false,
    }));
  }, []);

  const tiltStyle: React.CSSProperties = prefersReduced
    ? {}
    : {
        transform: tilt.isHovered
          ? `perspective(800px) rotateX(${tilt.rotateX.toFixed(2)}deg) rotateY(${tilt.rotateY.toFixed(2)}deg) scale3d(1.015, 1.015, 1.015)`
          : 'perspective(800px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)',
        transition: tilt.isHovered ? 'transform 0.08s ease-out' : 'transform 0.35s ease-out',
        transformStyle: 'preserve-3d',
      };

  const glareStyle: React.CSSProperties = {
    background: tilt.isHovered
      ? `radial-gradient(circle at ${tilt.glareX}% ${tilt.glareY}%, rgba(255,255,255,0.08) 0%, transparent 60%)`
      : 'none',
    pointerEvents: 'none',
  };

  return {
    cardRef,
    onMouseMove,
    onMouseLeave,
    tiltStyle,
    glareStyle,
    isHovered: tilt.isHovered,
  };
}
