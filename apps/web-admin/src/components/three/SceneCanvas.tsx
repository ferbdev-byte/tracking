'use client';

import React, { useRef, useState, useEffect, ReactNode, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { useGfxQuality } from './hooks/useGfxQuality';

export interface SceneCanvasProps {
  children: ReactNode;
  fallback?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  interactive?: boolean; // Nếu true: pointer-events: auto, mặc định: none
  camera?: any;
  shadows?: boolean;
  enableFallbackGradient?: boolean;
}


/**
 * Fallback mặc định khi tắt 3D hoặc WebGL không hỗ trợ
 * Nền gradient kỹ thuật số tối với điểm phát sáng tinh tế, nhẹ tuyệt đối
 */
function DefaultFallback() {
  return (
    <div 
      className="absolute inset-0 pointer-events-none overflow-hidden"
      style={{
        background: 'radial-gradient(circle at 75% 30%, rgba(249, 115, 22, 0.08) 0%, transparent 50%), radial-gradient(circle at 20% 80%, rgba(30, 41, 59, 0.4) 0%, transparent 60%)'
      }}
    >
      <div className="absolute inset-0 opacity-[0.03] bg-[linear-gradient(to_right,#f97316_1px,transparent_1px),linear-gradient(to_bottom,#f97316_1px,transparent_1px)] bg-[size:4rem_4rem]" />
    </div>
  );
}

export default function SceneCanvas({
  children,
  fallback,
  className = '',
  style,
  interactive = false,
  camera = { position: [0, 0, 5], fov: 45 },
  shadows = false,
  enableFallbackGradient = true,
}: SceneCanvasProps) {

  const containerRef = useRef<HTMLDivElement>(null);
  const { isEnabled, state } = useGfxQuality();
  const [isVisible, setIsVisible] = useState(true);
  const [isTabActive, setIsTabActive] = useState(true);

  // 1. IntersectionObserver: Tạm dừng khi canvas ngoài tầm nhìn
  useEffect(() => {
    if (!containerRef.current) return;
    try {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            setIsVisible(entry.isIntersecting);
          });
        },
        { threshold: 0.05 }
      );
      observer.observe(containerRef.current);
      return () => observer.disconnect();
    } catch {
      // Bỏ qua nếu môi trường không hỗ trợ
    }
  }, []);

  // 2. Page Visibility API: Tạm dừng khi tab bị ẩn
  useEffect(() => {
    const handleVisibility = () => {
      setIsTabActive(!document.hidden);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // Nếu tắt 3D hoặc không hỗ trợ WebGL
  if (!isEnabled) {
    return (
      <div 
        ref={containerRef}
        className={`relative w-full h-full ${className}`}
        style={{ pointerEvents: interactive ? 'auto' : 'none', ...style }}
      >
        {fallback || (enableFallbackGradient ? <DefaultFallback /> : null)}
      </div>
    );
  }


  // Tạm dừng vòng lặp render khi tab ẩn hoặc ngoài viewport
  const shouldRender = isVisible && isTabActive;

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden ${className}`}
      style={{
        pointerEvents: interactive ? 'auto' : 'none',
        ...style,
      }}
    >
      <Canvas
        camera={camera}
        dpr={state.dpr}
        shadows={shadows && state.tier === 'high'}
        frameloop={shouldRender ? 'always' : 'never'}
        gl={{
          antialias: state.tier === 'high',
          alpha: true,
          powerPreference: state.tier === 'high' ? 'high-performance' : 'default',
          depth: true,
          stencil: false,
        }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0); // Trong suốt tuyệt đối
        }}
      >
        <Suspense fallback={null}>
          {shouldRender ? children : null}
        </Suspense>
      </Canvas>
    </div>
  );
}
