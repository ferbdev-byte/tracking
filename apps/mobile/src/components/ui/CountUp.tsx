import React, { useLayoutEffect, useRef, useState } from 'react';
import { Animated, StyleProp, Text, TextStyle } from 'react-native';
import { theme } from '../../theme';
import { useReduceMotion } from '../../theme/motion';

const dots = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/**
 * A whole-number money figure or count that rolls once to its value (300 ms on the one ease) when it first shows or changes.
 * Presentation only: the spoken label is always the final value, and under reduced motion the value simply shows.
 */
export default function CountUp({ value, format = dots, style, accessibilityLabel, numberOfLines, adjustsFontSizeToFit, minimumFontScale, testID }: {
  value: number; format?: (n: number) => string; style?: StyleProp<TextStyle>; accessibilityLabel?: string; numberOfLines?: number;
  adjustsFontSizeToFit?: boolean; minimumFontScale?: number; testID?: string;
}) {
  const reduceMotion = useReduceMotion();
  const [shown, setShown] = useState(value);
  const last = useRef(0);
  useLayoutEffect(() => {
    const from = last.current;
    last.current = value;
    if (reduceMotion || from === value || !Number.isFinite(value) || !Number.isFinite(from)) { setShown(value); return; }
    const progress = new Animated.Value(0);
    const id = progress.addListener(({ value: t }) => setShown(from + (value - from) * t));
    const run = Animated.timing(progress, { toValue: 1, duration: theme.motion.durations.smooth, easing: theme.motion.easing.taste, useNativeDriver: false, isInteraction: false });
    setShown(from);
    run.start(() => setShown(value));
    return () => { run.stop(); progress.removeListener(id); };
  }, [value, reduceMotion]);
  // Whole numbers only (đồng, counts): a frame caught mid-roll never shows a long decimal.
  return <Text style={style} numberOfLines={numberOfLines} adjustsFontSizeToFit={adjustsFontSizeToFit} minimumFontScale={minimumFontScale} accessibilityLabel={accessibilityLabel ?? format(value)} testID={testID}>{format(Math.round(shown))}</Text>;
}
