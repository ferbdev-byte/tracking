'use client';

import React from 'react';
import SceneCanvas from './SceneCanvas';
import CommandCenterGlobe from './scenes/CommandCenterGlobe';

interface CommandCenterGlobeCanvasProps {
  isPasswordFocused?: boolean;
  isSuccess?: boolean;
  isError?: boolean;
  mousePosRef?: React.RefObject<{ x: number; y: number }>;
  className?: string;
}

export default React.memo(function CommandCenterGlobeCanvas({
  isPasswordFocused,
  isSuccess,
  isError,
  mousePosRef,
  className = '',
}: CommandCenterGlobeCanvasProps) {
  return (
    <div className={`relative w-full h-full ${className}`}>
      <SceneCanvas
        camera={{ position: [0, 0, 7.8], fov: 40, near: 0.1, far: 100 }}
        className="w-full h-full"
        enableFallbackGradient
      >
        <CommandCenterGlobe
          isPasswordFocused={isPasswordFocused}
          isSuccess={isSuccess}
          isError={isError}
          mousePosRef={mousePosRef}
        />
      </SceneCanvas>
    </div>
  );
});
