import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, PanResponder, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { ArrowRight } from 'lucide-react-native';
import { useReduceMotion } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';
import { theme, fresh } from '../../theme';

const KNOB = 52, PAD = 6;

/**
 * "Trượt để vào ca" (direction "C · Giấy & Mực": a glass track on the ink attendance card, a lime knob with an ink arrow): the shift starts only when the knob is dragged to the
 * end, so a pocket tap never clocks anyone in. The knob nudges right and the words breathe while it waits; released early it
 * springs back. Screen readers get one button ("Bắt đầu ca") whose activate action starts the shift. Disabled: pale and still.
 */
export default function SlideToStart({ label, onComplete, onActivate, disabled = false, ground = 'ink', accessibilityLabel, accessibilityHint }: {
  label: string; onComplete: () => void; disabled?: boolean; accessibilityLabel: string; accessibilityHint?: string;
  /** What a screen reader's activate does when it must differ from the slide (Kết thúc ca asks first); defaults to onComplete. */
  onActivate?: () => void;
  /** What the track lies on: the ink attendance card, or the cobalt action stub (đề xuất B240), where the resting colours differ.
   * 'solid' (đề xuất B240b kiểu B): the track itself is solid cobalt, because the stub under it is light glass. */
  ground?: 'ink' | 'cobalt' | 'solid';
}) {
  const cobalt = ground !== 'ink';
  const reduceMotion = useReduceMotion();
  const focused = useIsFocused();
  const [open, setOpen] = useState(AppState.currentState === 'active');
  const [width, setWidth] = useState(0);
  const max = Math.max(0, width - KNOB - PAD * 2);
  const drag = useRef(new Animated.Value(0)).current;
  const idle = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setOpen(state === 'active'));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (disabled || reduceMotion || !focused || !open) { idle.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(idle, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.cubic), useNativeDriver: true, isInteraction: false }),
      Animated.timing(idle, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.cubic), useNativeDriver: true, isInteraction: false }),
    ]));
    loop.start(); return () => loop.stop();
  }, [disabled, reduceMotion, focused, open, idle]);
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !disabled,
    onMoveShouldSetPanResponder: (_, g) => !disabled && Math.abs(g.dx) > 4,
    onPanResponderGrant: () => { idle.stopAnimation(); idle.setValue(0); hapticFeedback.touch(); },
    onPanResponderMove: (_, g) => drag.setValue(Math.max(0, Math.min(max, g.dx))),
    onPanResponderRelease: (_, g) => {
      if (max > 0 && g.dx >= max * 0.85) {
        Animated.timing(drag, { toValue: max, duration: 120, useNativeDriver: true }).start(() => {
          hapticFeedback.action();
          onComplete();
          Animated.timing(drag, { toValue: 0, duration: 260, delay: 400, useNativeDriver: true }).start();
        });
      } else Animated.spring(drag, { toValue: 0, useNativeDriver: true, speed: 14, bounciness: 10 }).start();
    },
    onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start(),
  }), [disabled, max, drag, idle, onComplete]);
  const x = Animated.add(drag, idle.interpolate({ inputRange: [0, 1], outputRange: [0, 10] }));
  return <View onLayout={e => setWidth(e.nativeEvent.layout.width)} {...pan.panHandlers}
    style={[s.track, disabled && s.trackOff, ground === 'solid' && s.trackSolid]} accessible accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint}
    accessibilityState={{ disabled }} aria-disabled={disabled} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => { if (!disabled) (onActivate ?? onComplete)(); }}>
    {/* the words breathe no fainter than 4.5:1 on their ground: 0.55 on ink (5.1:1), 0.8 on cobalt (4.6:1; 0.55 there is 3:1) */}
    <Animated.Text style={[s.label, disabled && (cobalt ? s.labelOffCobalt : s.labelOff), { opacity: idle.interpolate({ inputRange: [0, 1], outputRange: [1, cobalt ? 0.8 : 0.55] }) }]} numberOfLines={1}>{label}</Animated.Text>
    <Animated.View style={[s.knob, disabled && (cobalt ? s.knobOffCobalt : s.knobOff), { transform: [{ translateX: x }] }]}>
      <ArrowRight size={24} color={disabled ? (cobalt ? fresh.onTealMuted : fresh.onDockMuted) : fresh.ink} strokeWidth={2.6} />
    </Animated.View>
  </View>;
}

const s = StyleSheet.create({
  track: { height: KNOB + PAD * 2, borderRadius: 18, backgroundColor: 'rgba(255, 253, 248, 0.12)', borderWidth: 1, borderColor: 'rgba(255, 253, 248, 0.22)', padding: PAD, justifyContent: 'center', alignSelf: 'stretch' },
  trackOff: { backgroundColor: 'rgba(255, 253, 248, 0.06)', borderColor: 'rgba(255, 253, 248, 0.1)' },
  // kiểu B: solid cobalt whether enabled or not (a disabled one says so by its pale words and knob)
  trackSolid: { backgroundColor: fresh.teal, borderColor: fresh.teal },
  label: { ...theme.typography.bodyStrong, fontSize: 17, color: fresh.onDock, textAlign: 'center', paddingLeft: KNOB },
  labelOff: { color: fresh.onDockMuted },
  knob: { position: 'absolute', left: PAD, width: KNOB, height: KNOB, borderRadius: 13, backgroundColor: fresh.glow, alignItems: 'center', justifyContent: 'center' },
  knobOff: { backgroundColor: '#3A352C' },
  labelOffCobalt: { color: fresh.onTealMuted },
  knobOffCobalt: { backgroundColor: fresh.glassDark },
});
