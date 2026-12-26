import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { ArrowRight } from 'lucide-react-native';
import { theme, fresh } from '../../theme';
import { useReduceMotion } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';

const SIZE = 80, RING = 8, CANVAS = SIZE + RING * 2 + 4, HOLD_MS = 900, LOBES = 9, POINTS = 108;
const RING_R = SIZE / 2 + RING, CIRC = 2 * Math.PI * RING_R;
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** A closed outline of `points` corners around (c, c): `wave` 0 is a circle of radius `size / 2`, above 0 a cookie with `lobes`
 *  rounded lobes that stays inside the circle. Same commands for any wave, so two outlines interpolate number by number. */
export function cookiePath(size: number, wave: number, c = size / 2, lobes = LOBES, points = POINTS) {
  const r = (size / 2) * (1 - wave);
  return Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2, k = r * (1 + wave * Math.cos(lobes * a));
    return `${i ? 'L' : 'M'}${(c + k * Math.cos(a)).toFixed(2)} ${(c + k * Math.sin(a)).toFixed(2)}`;
  }).join(' ') + ' Z';
}

/**
 * "Giữ để vào ca" (đề xuất B240b kiểu A, Material 3 Expressive): a big lime cookie that the person holds down. While held it
 * swells, turns and morphs into a full circle as a ring fills around it; at the end the shift starts. Let go early and it
 * springs back, so a pocket tap never clocks anyone in (same rule as SlideToStart). Screen readers get one button whose
 * activate action starts the shift. Under Reduce Motion the shape stays still and only the ring shows the hold.
 */
export default function MorphStart({ label, sub, onComplete, onActivate, disabled = false, accessibilityLabel, accessibilityHint }: {
  label: string; sub?: string; onComplete: () => void; onActivate?: () => void; disabled?: boolean; accessibilityLabel: string; accessibilityHint?: string;
}) {
  const reduceMotion = useReduceMotion();
  const hold = useRef(new Animated.Value(0)).current, press = useRef(new Animated.Value(0)).current;
  const run = useRef<Animated.CompositeAnimation | null>(null), done = useRef(false);
  const shapes = useMemo(() => [cookiePath(SIZE, 0.09, CANVAS / 2), cookiePath(SIZE, 0, CANVAS / 2)], []);
  useEffect(() => () => run.current?.stop(), []);
  const begin = () => {
    if (disabled) return;
    done.current = false;
    hapticFeedback.touch();
    if (!reduceMotion) Animated.spring(press, { toValue: 1, ...theme.motion.spring.spatialFast, useNativeDriver: false }).start();
    run.current = Animated.timing(hold, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: false });
    run.current.start(({ finished }) => {
      if (!finished) return;
      done.current = true;
      hapticFeedback.action();
      onComplete();
      Animated.parallel([
        Animated.timing(hold, { toValue: 0, duration: 260, delay: 500, useNativeDriver: false }),
        Animated.spring(press, { toValue: 0, ...theme.motion.spring.spatial, useNativeDriver: false }),
      ]).start();
    });
  };
  const release = () => {
    if (done.current) return;
    run.current?.stop();
    if (reduceMotion) { hold.setValue(0); press.setValue(0); return; }
    Animated.parallel([
      Animated.spring(hold, { toValue: 0, speed: 14, bounciness: 12, useNativeDriver: false }),
      Animated.spring(press, { toValue: 0, speed: 14, bounciness: 12, useNativeDriver: false }),
    ]).start();
  };
  const d = reduceMotion ? shapes[0] : hold.interpolate({ inputRange: [0, 1], outputRange: shapes });
  const turn = reduceMotion ? '0deg' : hold.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '80deg'] });
  const grow = reduceMotion ? 1 : Animated.add(hold.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }), press.interpolate({ inputRange: [0, 1], outputRange: [0, -0.06] }));
  return (
    <Pressable onPressIn={begin} onPressOut={release} disabled={disabled} style={s.row}
      accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint} accessibilityState={{ disabled }} aria-disabled={disabled}
      accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => { if (!disabled) (onActivate ?? onComplete)(); }}>
      <View style={s.canvas}>
        <Svg width={CANVAS} height={CANVAS} style={StyleSheet.absoluteFill}>
          <Circle cx={CANVAS / 2} cy={CANVAS / 2} r={RING_R} stroke={fresh.onDock} strokeOpacity={0.16} strokeWidth={4} fill="none" />
          <AnimatedCircle cx={CANVAS / 2} cy={CANVAS / 2} r={RING_R} stroke={fresh.glow} strokeWidth={4} fill="none" strokeLinecap="round"
            strokeDasharray={`${CIRC} ${CIRC}`} strokeDashoffset={hold.interpolate({ inputRange: [0, 1], outputRange: [CIRC, 0] })}
            transform={`rotate(-90 ${CANVAS / 2} ${CANVAS / 2})`} />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, s.center, { transform: [{ rotate: turn }, { scale: grow }] }]}>
          <Svg width={CANVAS} height={CANVAS} style={StyleSheet.absoluteFill}>
            <AnimatedPath d={d} fill={disabled ? fresh.onDockMuted : fresh.glow} fillOpacity={disabled ? 0.3 : 1} />
          </Svg>
          {/* a View so the arrow paints over the absolute shape on web too (a bare svg there is not positioned) */}
          <View><ArrowRight size={30} color={disabled ? fresh.onDockMuted : fresh.ink} strokeWidth={2.8} /></View>
        </Animated.View>
      </View>
      <View style={s.words}>
        <Text style={[s.label, disabled && s.off]} numberOfLines={2}>{label}</Text>
        {sub ? <Text style={s.sub} numberOfLines={2}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, alignSelf: 'stretch' },
  canvas: { width: CANVAS, height: CANVAS },
  center: { alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  label: { ...theme.typography.bodyStrong, fontSize: 19, lineHeight: 26, color: fresh.onDock },
  sub: { ...theme.typography.dense, color: fresh.onDockMuted },
  off: { color: fresh.onDockMuted },
});
