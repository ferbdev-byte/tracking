import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, type TextStyle, type ViewStyle } from 'react-native';
import { ArrowRight } from 'lucide-react-native';
import { theme, slab, holdTones, stateBlocks, UI_KIEU, type StateBlockKey } from '../../theme';
import { useReduceMotion } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';

const HOLD_MS = 900;
// Kiểu D · Vòng Ngọc (B270): the hold is the pearl button — a pill with the round pearl at its left end, in one of the
// tones of theme holdTones: `ink` on the lime block (start the shift), `lime` on the forest block (end it), `band` the quiet
// one on the forest block. Disabled, it is a quiet inset in the tones of the block it lies on (`block`).
const PEARL = UI_KIEU === 'd';
const toneStyle = (h: { plate: string; sweep: string; pearl: string; label: string; sub: string }) => StyleSheet.create({
  plate: { backgroundColor: h.plate }, sweep: { backgroundColor: h.sweep }, mark: { backgroundColor: h.pearl }, label: { color: h.label }, sub: { color: h.sub },
});
const TONE = PEARL ? { ink: toneStyle(holdTones.ink), lime: toneStyle(holdTones.lime), band: toneStyle(holdTones.band) } : null;

/**
 * "Giữ để vào ca" (đề xuất B240c kiểu C · Bảng hiệu ngoài trời): the gold plate on the forest slab. Held down, a deeper gold
 * sweeps across it from the left in 0.9 s while the plate sinks a little; at the end the shift starts. Let go early and the
 * sweep drains back, so a pocket tap never clocks anyone in (the rule of SlideToStart and MorphStart). Screen readers get one
 * button whose activate action starts the shift. Under Reduce Motion the plate does not sink; the sweep still shows the hold.
 */
/** B270, hướng E (components/look/keypad.tsx): the hold drawn as a key — its own plate, sweep and words, no pearl. */
export type HoldSkin = { plate: ViewStyle; sweep: ViewStyle; label: TextStyle; sub: TextStyle; off: { plate: ViewStyle; label: TextStyle } };

export default function HoldPlate({ label, sub, onComplete, onActivate, disabled = false, accessibilityLabel, accessibilityHint, tone = 'ink', block = 'ended', skin }: {
  skin?: HoldSkin;
  label: string; sub?: string; onComplete: () => void; onActivate?: () => void; disabled?: boolean; accessibilityLabel: string; accessibilityHint?: string;
  /** Kiểu D: `ink` on the lime block, `lime` on the forest block, `band` the quiet hold on the forest block (theme holdTones). */
  tone?: keyof typeof holdTones;
  /** Kiểu D: the state block it lies on while disabled (the mist block unless said); its inset, mark and muted words. */
  block?: StateBlockKey;
}) {
  const d = skin ? null : TONE?.[tone], off = !skin && PEARL && disabled ? stateBlocks[block] : null;
  const skinOff = skin && disabled ? skin.off : null;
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
      <Animated.View style={[s.plate, d?.plate, disabled && s.plateOff, off && { backgroundColor: off.soft }, skin?.plate, skinOff?.plate, { transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }] }]}>
        {!disabled && <Animated.View pointerEvents="none" style={[s.sweep, d?.sweep, skin?.sweep, { transform: [{ scaleX: hold }] }]} />}
        {skin ? null : <View style={[s.mark, d?.mark, disabled && s.markOff, off && { backgroundColor: off.track }]}><ArrowRight size={24} color={off ? off.onMuted : disabled ? slab.onMuted : PEARL ? holdTones[tone].onPearl : slab.plate} strokeWidth={2.8} /></View>}
        <View style={[s.words, skin && s.wordsSkin]}>
          <Text style={[s.label, d?.label, disabled && s.wordsOff, off && { color: off.onMuted }, skin?.label, skinOff?.label]} numberOfLines={2}>{label}</Text>
          {sub ? <Text style={[s.sub, d?.sub, disabled && s.wordsOff, off && { color: off.onMuted }, skin?.sub, skinOff?.label]} numberOfLines={2}>{sub}</Text> : null}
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
  wordsSkin: { alignItems: 'center', paddingRight: 0 },
  label: { ...theme.typography.bodyStrong, fontSize: 19, lineHeight: 24, color: slab.onPlate },
  sub: { ...theme.typography.dense, fontSize: 15, lineHeight: 20, color: slab.onPlate },
  // outside the start window: a quiet inset on the slab, sage words (7.6:1 on forest), no gold
  // D: the inset, the mark and the words take the tones of its block instead (`off`); 4.5:1 on each (tests/ui-kieu.test.cjs)
  plateOff: { backgroundColor: 'rgba(255, 255, 255, 0.1)' },
  markOff: { backgroundColor: 'rgba(255, 255, 255, 0.12)' },
  wordsOff: { color: slab.onMuted },
});
