import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight } from 'lucide-react-native';
import { theme, slab } from '../../theme';
import { useReduceMotion } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';

const HOLD_MS = 900;

/**
 * "Giữ để vào ca" (đề xuất B240c kiểu C · Bảng hiệu ngoài trời): the gold plate on the forest slab. Held down, a deeper gold
 * sweeps across it from the left in 0.9 s while the plate sinks a little; at the end the shift starts. Let go early and the
 * sweep drains back, so a pocket tap never clocks anyone in (the rule of SlideToStart and MorphStart). Screen readers get one
 * button whose activate action starts the shift. Under Reduce Motion the plate does not sink; the sweep still shows the hold.
 */
export default function HoldPlate({ label, sub, onComplete, onActivate, disabled = false, accessibilityLabel, accessibilityHint }: {
  label: string; sub?: string; onComplete: () => void; onActivate?: () => void; disabled?: boolean; accessibilityLabel: string; accessibilityHint?: string;
}) {
  const reduceMotion = useReduceMotion();
  const hold = useRef(new Animated.Value(0)).current, press = useRef(new Animated.Value(0)).current;
  const run = useRef<Animated.CompositeAnimation | null>(null), done = useRef(false);
  useEffect(() => () => run.current?.stop(), []);
  const begin = () => {
    if (disabled) return;
    done.current = false;
    hapticFeedback.touch();
    if (!reduceMotion) Animated.spring(press, { toValue: 1, ...theme.motion.spring.press, useNativeDriver: true }).start();
    run.current = Animated.timing(hold, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: true });
    run.current.start(({ finished }) => {
      if (!finished) return;
      done.current = true;
      hapticFeedback.action();
      onComplete();
      Animated.parallel([
        Animated.timing(hold, { toValue: 0, duration: 260, delay: 500, useNativeDriver: true }),
        Animated.spring(press, { toValue: 0, ...theme.motion.spring.release, useNativeDriver: true }),
      ]).start();
    });
  };
  const release = () => {
    if (done.current) return;
    run.current?.stop();
    if (reduceMotion) { hold.setValue(0); press.setValue(0); return; }
    Animated.parallel([
      Animated.timing(hold, { toValue: 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(press, { toValue: 0, ...theme.motion.spring.release, useNativeDriver: true }),
    ]).start();
  };
  return (
    <Pressable onPressIn={begin} onPressOut={release} disabled={disabled}
      accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint} accessibilityState={{ disabled }} aria-disabled={disabled}
      accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => { if (!disabled) (onActivate ?? onComplete)(); }}>
      <Animated.View style={[s.plate, disabled && s.plateOff, { transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }] }]}>
        {!disabled && <Animated.View pointerEvents="none" style={[s.sweep, { transform: [{ scaleX: hold }] }]} />}
        <View style={[s.mark, disabled && s.markOff]}><ArrowRight size={24} color={disabled ? slab.onMuted : slab.plate} strokeWidth={2.8} /></View>
        <View style={s.words}>
          <Text style={[s.label, disabled && s.wordsOff]} numberOfLines={2}>{label}</Text>
          {sub ? <Text style={[s.sub, disabled && s.wordsOff]} numberOfLines={2}>{sub}</Text> : null}
        </View>
      </Animated.View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  plate: { minHeight: 68, borderRadius: 18, backgroundColor: slab.plate, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12, paddingVertical: 10, overflow: 'hidden' },
  // forest words hold 5.5:1 on the deeper gold of the sweep (tests/mobile-design.test.ts)
  sweep: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: slab.plateDeep, transformOrigin: 'left' },
  mark: { width: 44, height: 44, borderRadius: 14, backgroundColor: slab.onPlate, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 1 },
  label: { ...theme.typography.bodyStrong, fontSize: 19, lineHeight: 24, color: slab.onPlate },
  sub: { ...theme.typography.dense, fontSize: 15, lineHeight: 20, color: slab.onPlate },
  // outside the start window: a quiet inset on the slab, sage words (7.6:1 on forest), no gold
  plateOff: { backgroundColor: 'rgba(255, 255, 255, 0.1)' },
  markOff: { backgroundColor: 'rgba(255, 255, 255, 0.12)' },
  wordsOff: { color: slab.onMuted },
});
