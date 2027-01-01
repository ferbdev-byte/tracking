import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight } from 'lucide-react-native';
import { theme, slab, holdTones, stateBlocks, UI_KIEU } from '../../theme';
import { useReduceMotion } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';

const HOLD_MS = 900;
// Kiểu D · Vòng Ngọc (B270): the hold is the pearl button — a pill with the round pearl at its left end, in one of the two
// tones of theme holdTones: `ink` on the lime block (start the shift), `lime` on the forest block (end it). Disabled, it is
// a quiet inset on the mist block.
const PEARL = UI_KIEU === 'd';
const OFF = PEARL ? stateBlocks.ended : null;
const toneStyle = (h: { plate: string; sweep: string; pearl: string; label: string; sub: string }) => StyleSheet.create({
  plate: { backgroundColor: h.plate }, sweep: { backgroundColor: h.sweep }, mark: { backgroundColor: h.pearl }, label: { color: h.label }, sub: { color: h.sub },
});
const TONE = PEARL ? { ink: toneStyle(holdTones.ink), lime: toneStyle(holdTones.lime) } : null;

/**
 * "Giữ để vào ca" (đề xuất B240c kiểu C · Bảng hiệu ngoài trời): the gold plate on the forest slab. Held down, a deeper gold
 * sweeps across it from the left in 0.9 s while the plate sinks a little; at the end the shift starts. Let go early and the
 * sweep drains back, so a pocket tap never clocks anyone in (the rule of SlideToStart and MorphStart). Screen readers get one
 * button whose activate action starts the shift. Under Reduce Motion the plate does not sink; the sweep still shows the hold.
 */
export default function HoldPlate({ label, sub, onComplete, onActivate, disabled = false, accessibilityLabel, accessibilityHint, tone = 'ink' }: {
  label: string; sub?: string; onComplete: () => void; onActivate?: () => void; disabled?: boolean; accessibilityLabel: string; accessibilityHint?: string;
  /** Kiểu D: the block it lies on — `ink` on the lime block, `lime` on the forest block (theme holdTones). */
  tone?: 'ink' | 'lime';
}) {
  const d = TONE?.[tone];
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
      <Animated.View style={[s.plate, d?.plate, disabled && s.plateOff, { transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }] }]}>
        {!disabled && <Animated.View pointerEvents="none" style={[s.sweep, d?.sweep, { transform: [{ scaleX: hold }] }]} />}
        <View style={[s.mark, d?.mark, disabled && s.markOff]}><ArrowRight size={24} color={disabled ? (OFF ? OFF.onMuted : slab.onMuted) : PEARL ? holdTones[tone].onPearl : slab.plate} strokeWidth={2.8} /></View>
        <View style={s.words}>
          <Text style={[s.label, d?.label, disabled && s.wordsOff]} numberOfLines={2}>{label}</Text>
          {sub ? <Text style={[s.sub, d?.sub, disabled && s.wordsOff]} numberOfLines={2}>{sub}</Text> : null}
        </View>
      </Animated.View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  plate: { minHeight: 68, borderRadius: PEARL ? 34 : 18, backgroundColor: slab.plate, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: PEARL ? 8 : 12, paddingVertical: PEARL ? 8 : 10, overflow: 'hidden' },
  // forest words hold 5.5:1 on the deeper gold of the sweep (tests/mobile-design.test.ts)
  sweep: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: slab.plateDeep, transformOrigin: 'left' },
  mark: { width: PEARL ? 52 : 44, height: PEARL ? 52 : 44, borderRadius: PEARL ? 26 : 14, backgroundColor: slab.onPlate, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 1, paddingRight: PEARL ? 14 : 0 },
  label: { ...theme.typography.bodyStrong, fontSize: 19, lineHeight: 24, color: slab.onPlate },
  sub: { ...theme.typography.dense, fontSize: 15, lineHeight: 20, color: slab.onPlate },
  // outside the start window: a quiet inset on the slab, sage words (7.6:1 on forest), no gold
  // D: on the mist block, muted words at 4.5:1 on the inset (tests/ui-kieu.test.cjs)
  plateOff: { backgroundColor: OFF ? OFF.soft : 'rgba(255, 255, 255, 0.1)' },
  markOff: { backgroundColor: OFF ? OFF.track : 'rgba(255, 255, 255, 0.12)' },
  wordsOff: { color: OFF ? OFF.onMuted : slab.onMuted },
});
