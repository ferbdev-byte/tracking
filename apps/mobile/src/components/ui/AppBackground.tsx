import React, { useEffect, useRef, useState, useCallback, memo } from 'react';
import {
  StyleSheet,
  View,
  useWindowDimensions,
  Platform,
  AppState,
  AppStateStatus,
  StyleProp,
  ViewStyle,
} from 'react-native';
import {
  Canvas,
  Rect,
  LinearGradient,
  vec,
  Path,
  BlurMask,
  Skia,
  SkPath,
} from '@shopify/react-native-skia';
import { useSharedValue, useFrameCallback } from 'react-native-reanimated';
import { useReduceMotion } from '../../theme/motion';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isAccent: boolean;
}

export interface AppBackgroundProps {
  style?: StyleProp<ViewStyle>;
}

const MAX_DISTANCE = 85;
const MAX_DISTANCE_SQ = MAX_DISTANCE * MAX_DISTANCE;
const CLOSE_DISTANCE_SQ = 42 * 42;

function AppBackgroundComponent({ style }: AppBackgroundProps) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const [, setIsReady] = useState(false);

  // Very lightweight particle count: 16 on Android, 22 on iOS
  const particleCount = Platform.OS === 'android' ? 16 : 22;

  const linesClosePathVal = useSharedValue<SkPath>(Skia.Path.Make());
  const linesFarPathVal = useSharedValue<SkPath>(Skia.Path.Make());
  const particlesPathVal = useSharedValue<SkPath>(Skia.Path.Make());
  const accentParticlesPathVal = useSharedValue<SkPath>(Skia.Path.Make());

  const particlesRef = useRef<Particle[]>([]);

  // Init gentle particles
  const initParticles = useCallback(() => {
    if (width <= 0 || height <= 0) return;
    const list: Particle[] = [];
    for (let i = 0; i < particleCount; i++) {
      const isAccent = i % 7 === 0;
      const angle = Math.random() * Math.PI * 2;
      // Gentle, slow drift (half the speed of login screen)
      const speed = 0.12 + Math.random() * 0.22;
      list.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: isAccent ? 2.6 : 1.5 + Math.random() * 0.6,
        isAccent,
      });
    }
    particlesRef.current = list;
    setIsReady(true);
  }, [width, height, particleCount]);

  useEffect(() => {
    initParticles();
  }, [initParticles]);

  // Frame callback running on UI thread
  const frameCallback = useFrameCallback((frameInfo) => {
    'worklet';
    if (reduceMotion || width <= 0 || height <= 0) return;

    const dt = frameInfo.timeSincePreviousFrame
      ? Math.min(frameInfo.timeSincePreviousFrame / 16.6, 2.0)
      : 1;

    const pPath = Skia.Path.Make();
    const aPath = Skia.Path.Make();
    const lClose = Skia.Path.Make();
    const lFar = Skia.Path.Make();

    const particles = particlesRef.current;
    const len = particles.length;
    if (len === 0) return;

    // Update positions gently
    for (let i = 0; i < len; i++) {
      const p = particles[i];

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Wrap edges
      if (p.x < -12) p.x = width + 12;
      else if (p.x > width + 12) p.x = -12;
      if (p.y < -12) p.y = height + 12;
      else if (p.y > height + 12) p.y = -12;

      if (p.isAccent) {
        aPath.addCircle(p.x, p.y, p.radius);
      } else {
        pPath.addCircle(p.x, p.y, p.radius);
      }
    }

    // Connect pairs with low threshold
    for (let i = 0; i < len; i++) {
      const p1 = particles[i];
      for (let j = i + 1; j < len; j++) {
        const p2 = particles[j];
        const dx = p1.x - p2.x;
        const dy = p1.y - p2.y;
        const d2 = dx * dx + dy * dy;

        if (d2 < MAX_DISTANCE_SQ) {
          if (d2 < CLOSE_DISTANCE_SQ) {
            lClose.moveTo(p1.x, p1.y);
            lClose.lineTo(p2.x, p2.y);
          } else {
            lFar.moveTo(p1.x, p1.y);
            lFar.lineTo(p2.x, p2.y);
          }
        }
      }
    }

    particlesPathVal.value = pPath;
    accentParticlesPathVal.value = aPath;
    linesClosePathVal.value = lClose;
    linesFarPathVal.value = lFar;
  }, true);

  // Pause when app goes to background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') {
        frameCallback.setActive(!reduceMotion);
      } else {
        frameCallback.setActive(false);
      }
    });
    return () => {
      sub.remove();
      frameCallback.setActive(false);
    };
  }, [frameCallback, reduceMotion]);

  return (
    <View style={[StyleSheet.absoluteFill, styles.container, style]} pointerEvents="none">
      <Canvas style={StyleSheet.absoluteFill}>
        {/* Deep Tech Dark Gradient */}
        <Rect x={0} y={0} width={width} height={height}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(width, height)}
            colors={['#09090b', '#0c1322', '#020617']}
          />
        </Rect>

        {!reduceMotion && (
          <>
            {/* Very subtle far lines */}
            <Path
              path={linesFarPathVal}
              color="rgba(56, 189, 248, 0.05)"
              style="stroke"
              strokeWidth={0.6}
            />

            {/* Subtle close lines */}
            <Path
              path={linesClosePathVal}
              color="rgba(56, 189, 248, 0.12)"
              style="stroke"
              strokeWidth={0.9}
            />

            {/* Low-contrast ambient particles */}
            <Path
              path={particlesPathVal}
              color="rgba(224, 242, 254, 0.35)"
              style="fill"
            />

            {/* Ambient accent particles with subtle glow */}
            <Path
              path={accentParticlesPathVal}
              color="rgba(250, 93, 25, 0.55)"
              style="fill"
            >
              <BlurMask blur={3.0} style="solid" />
            </Path>
          </>
        )}
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    zIndex: -1,
  },
});

export const AppBackground = memo(AppBackgroundComponent);
export default AppBackground;
