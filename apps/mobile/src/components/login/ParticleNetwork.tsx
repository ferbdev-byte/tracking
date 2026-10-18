import React, { useEffect, useRef, useState, useCallback } from 'react';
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
  Circle,
  BlurMask,
  Skia,
  SkPath,
} from '@shopify/react-native-skia';
import {
  useSharedValue,
  useFrameCallback,
  withTiming,
  Easing,
  runOnJS,
} from 'react-native-reanimated';
import { useFocusEffect } from '@react-navigation/native';
import { useReduceMotion } from '../../theme/motion';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isAccent: boolean;
}

export interface ParticleNetworkProps {
  style?: StyleProp<ViewStyle>;
  isSuccess?: boolean;
  onSuccessAnimationDone?: () => void;
}

const MAX_DISTANCE = 90;
const MAX_DISTANCE_SQ = MAX_DISTANCE * MAX_DISTANCE;
const CLOSE_DISTANCE_SQ = 45 * 45;

export default function ParticleNetwork({
  style,
  isSuccess = false,
  onSuccessAnimationDone,
}: ParticleNetworkProps) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const [isReady, setIsReady] = useState(false);

  // Auto scale particle count for performance: Android ~26, iOS ~40
  const particleCount = Platform.OS === 'android' ? 26 : 40;

  // Paths shared values for Skia rendering
  const linesClosePathVal = useSharedValue<SkPath>(Skia.Path.Make());
  const linesFarPathVal = useSharedValue<SkPath>(Skia.Path.Make());
  const particlesPathVal = useSharedValue<SkPath>(Skia.Path.Make());
  const accentParticlesPathVal = useSharedValue<SkPath>(Skia.Path.Make());

  // Touch coordinates for repulsion
  const touchX = useSharedValue(-9999);
  const touchY = useSharedValue(-9999);
  const isTouching = useSharedValue(false);

  // Success animation state
  const successPhase = useSharedValue<number>(0); // 0 = normal, 1 = implosion, 2 = burst
  const successTime = useSharedValue<number>(0);

  // State ref to keep particle array in JS/native memory without React re-renders
  const particlesRef = useRef<Particle[]>([]);

  // Init particles
  const initParticles = useCallback(() => {
    if (width <= 0 || height <= 0) return;
    const list: Particle[] = [];
    for (let i = 0; i < particleCount; i++) {
      const isAccent = i % 8 === 0;
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.25 + Math.random() * 0.45;
      list.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: isAccent ? 3.0 : 1.8 + Math.random() * 0.8,
        isAccent,
      });
    }
    particlesRef.current = list;
    setIsReady(true);
  }, [width, height, particleCount]);

  useEffect(() => {
    initParticles();
  }, [initParticles]);

  // Handle success animation trigger
  useEffect(() => {
    if (isSuccess && successPhase.value === 0) {
      successPhase.value = 1;
      successTime.value = 0;
      // After ~250ms switch to burst, after 650ms call callback
      setTimeout(() => {
        successPhase.value = 2;
      }, 250);
      setTimeout(() => {
        if (onSuccessAnimationDone) {
          onSuccessAnimationDone();
        }
      }, 650);
    }
  }, [isSuccess, onSuccessAnimationDone]);

  // Frame callback on UI thread
  const frameCallback = useFrameCallback((frameInfo) => {
    'worklet';
    // If reduce motion is enabled or dimensions not ready, don't animate
    if (reduceMotion || width <= 0 || height <= 0) return;

    // Throttle / delta time check
    const dt = frameInfo.timeSincePreviousFrame ? Math.min(frameInfo.timeSincePreviousFrame / 16.6, 2.5) : 1;

    // Create fresh paths for this frame
    const pPath = Skia.Path.Make();
    const aPath = Skia.Path.Make();
    const lClose = Skia.Path.Make();
    const lFar = Skia.Path.Make();

    const particles = particlesRef.current;
    const len = particles.length;
    if (len === 0) return;

    const centerX = width / 2;
    const centerY = height / 2;

    const phase = successPhase.value;
    if (phase > 0) {
      successTime.value += dt;
    }

    // 1. Update positions
    for (let i = 0; i < len; i++) {
      const p = particles[i];

      if (phase === 1) {
        // Implosion: pull swiftly toward center
        const dx = centerX - p.x;
        const dy = centerY - p.y;
        p.vx = p.vx * 0.8 + dx * 0.08;
        p.vy = p.vy * 0.8 + dy * 0.08;
      } else if (phase === 2) {
        // Burst: expand outward rapidly
        const dx = p.x - centerX;
        const dy = p.y - centerY;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        p.vx = (dx / dist) * 12;
        p.vy = (dy / dist) * 12;
      } else {
        // Touch repulsion
        if (isTouching.value) {
          const tdx = p.x - touchX.value;
          const tdy = p.y - touchY.value;
          const distSq = tdx * tdx + tdy * tdy;
          if (distSq < 110 * 110 && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / 110) * 2.8;
            p.vx += (tdx / dist) * force;
            p.vy += (tdy / dist) * force;
          }
        }

        // Apply slight drag and keep speed in bounds
        p.vx *= 0.988;
        p.vy *= 0.988;
        const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        if (speed < 0.2) {
          const angle = Math.random() * Math.PI * 2;
          p.vx += Math.cos(angle) * 0.08;
          p.vy += Math.sin(angle) * 0.08;
        } else if (speed > 4.5) {
          p.vx = (p.vx / speed) * 4.5;
          p.vy = (p.vy / speed) * 4.5;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Wrap around borders with margin
      if (p.x < -16) p.x = width + 16;
      else if (p.x > width + 16) p.x = -16;
      if (p.y < -16) p.y = height + 16;
      else if (p.y > height + 16) p.y = -16;

      // Add to particle path
      if (p.isAccent) {
        aPath.addCircle(p.x, p.y, p.radius);
      } else {
        pPath.addCircle(p.x, p.y, p.radius);
      }
    }

    // 2. Connect particles within threshold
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

    // Assign to shared values
    particlesPathVal.value = pPath;
    accentParticlesPathVal.value = aPath;
    linesClosePathVal.value = lClose;
    linesFarPathVal.value = lFar;
  }, true);

  // AppState & Navigation focus management (pause animation when not visible)
  useFocusEffect(
    useCallback(() => {
      frameCallback.setActive(!reduceMotion);
      return () => {
        frameCallback.setActive(false);
      };
    }, [frameCallback, reduceMotion])
  );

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

  // Touch handlers
  const handleTouchStart = (e: any) => {
    const { locationX, locationY } = e.nativeEvent;
    touchX.value = locationX;
    touchY.value = locationY;
    isTouching.value = true;
  };

  const handleTouchMove = (e: any) => {
    const { locationX, locationY } = e.nativeEvent;
    touchX.value = locationX;
    touchY.value = locationY;
  };

  const handleTouchEnd = () => {
    isTouching.value = false;
    touchX.value = -9999;
    touchY.value = -9999;
  };

  return (
    <View
      style={[StyleSheet.absoluteFill, style]}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      <Canvas style={StyleSheet.absoluteFill}>
        {/* Full-screen Dark Gradient Background */}
        <Rect x={0} y={0} width={width} height={height}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(width, height)}
            colors={['#09090b', '#0d1929', '#020617']}
          />
        </Rect>

        {/* Far Connecting Lines (subtle alpha) */}
        <Path
          path={linesFarPathVal}
          color="rgba(56, 189, 248, 0.12)"
          style="stroke"
          strokeWidth={0.7}
        />

        {/* Close Connecting Lines (brighter alpha) */}
        <Path
          path={linesClosePathVal}
          color="rgba(56, 189, 248, 0.32)"
          style="stroke"
          strokeWidth={1.1}
        />

        {/* Standard Particles (Cyan/White) */}
        <Path
          path={particlesPathVal}
          color="rgba(224, 242, 254, 0.85)"
          style="fill"
        />

        {/* Accent Particles (Warm Heat/Orange with Glow) */}
        <Path
          path={accentParticlesPathVal}
          color="#fa5d19"
          style="fill"
        >
          <BlurMask blur={3.5} style="solid" />
        </Path>
      </Canvas>
    </View>
  );
}
