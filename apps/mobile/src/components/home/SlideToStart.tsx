import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, PanResponder, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { ArrowRight } from 'lucide-react-native';
import { useReduceMotion } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';
import { theme, fresh } from '../../theme';

const KNOB = 52, PAD = 6;

/**
 * "Trượt để vào ca" (direction "B · Bạc hà tươi", Claude Design canvas): the shift starts only when the knob is dragged to the
 * end, so a pocket tap never clocks anyone in. The knob nudges right and the words breathe while it waits; released early it
 * springs back. Screen readers get one button ("Bắt đầu ca") whose activate action starts the shift. Disabled: pale and still.
 */
export default function SlideToStart({ label, onComplete, disabled = false, accessibilityLabel, accessibilityHint }: {
  label: string; onComplete: () => void; disabled?: boolean; accessibilityLabel: string; accessibilityHint?: string;
}) {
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
    style={[s.track, disabled && s.trackOff]} accessible accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint}
    accessibilityState={{ disabled }} aria-disabled={disabled} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => { if (!disabled) onComplete(); }}>
    <Animated.Text style={[s.label, disabled && s.labelOff, { opacity: idle.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] }) }]} numberOfLines={1}>{label}</Animated.Text>
    <Animated.View style={[s.knob, disabled && s.knobOff, { transform: [{ translateX: x }] }]}>
      <ArrowRight size={24} color={disabled ? fresh.inkMuted : fresh.onTeal} strokeWidth={2.4} />
    </Animated.View>
  </View>;
}

const s = StyleSheet.create({
  track: { height: KNOB + PAD * 2, borderRadius: (KNOB + PAD * 2) / 2, backgroundColor: fresh.tealSoft, padding: PAD, justifyContent: 'center', alignSelf: 'stretch' },
  trackOff: { backgroundColor: fresh.sunken },
  label: { ...theme.typography.bodyStrong, fontSize: 17, color: fresh.teal, textAlign: 'center', paddingLeft: KNOB },
  labelOff: { color: fresh.inkMuted },
  knob: { position: 'absolute', left: PAD, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: fresh.teal, alignItems: 'center', justifyContent: 'center', ...theme.shadows.elevated },
  knobOff: { backgroundColor: fresh.line, ...theme.shadows.none },
});
