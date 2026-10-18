'use client';

import React from 'react';
import SceneCanvas from './SceneCanvas';
import CommandCenterGlobe from './scenes/CommandCenterGlobe';

interface CommandCenterGlobeCanvasProps {
  isPasswordFocused?: boolean;
  isSuccess?: boolean;
  isError?: boolean;
  mousePos?: { x: number; y: number };
  className?: string;
}

export default function CommandCenterGlobeCanvas({
  isPasswordFocused,
  isSuccess,
  isError,
  mousePos,
  className = '',
}: CommandCenterGlobeCanvasProps) {
  return (
    <div className={`relative w-full h-full ${className}`}>
      <SceneCanvas
        camera={{ position: [0, 0, 6.2], fov: 40, near: 0.1, far: 100 }}
        className="w-full h-full"
        enableFallbackGradient

      >
        <CommandCenterGlobe
          isPasswordFocused={isPasswordFocused}
          isSuccess={isSuccess}
          isError={isError}
          mousePos={mousePos}
        />
      </SceneCanvas>
    </div>
  );
}
