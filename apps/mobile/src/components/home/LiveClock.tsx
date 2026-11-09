import React, { useEffect, useState } from 'react';
import { AppState, StyleProp, Text, TextStyle } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

const pad = (n: number) => String(n).padStart(2, '0');
/** HH, MM, SS in Vietnam time (UTC+7), whatever the phone's own zone. */
export function vnClock(ms: number) {
  const v = new Date(ms + 25200000);
  return { hh: pad(v.getUTCHours()), mm: pad(v.getUTCMinutes()), ss: pad(v.getUTCSeconds()) };
}

/**
 * The attendance clock (owner 09/11/2026: an attendance app, young and alive): the time now, the seconds ticking. It ticks
 * only while its screen is in front and the app is open, and it is plain text (no motion), so Reduce Motion keeps it.
 */
export default function LiveClock({ style, secondsStyle, start = Date.now() }: { style: StyleProp<TextStyle>; secondsStyle: StyleProp<TextStyle>; start?: number }) {
  const focused = useIsFocused();
  const [now, setNow] = useState(start);
  const [open, setOpen] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setOpen(state === 'active'));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!focused || !open) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [focused, open]);
  const { hh, mm, ss } = vnClock(now);
  return <Text style={style} accessibilityRole="text" accessibilityLabel={`Bây giờ là ${hh} giờ ${mm}`}>{hh}:{mm}<Text style={secondsStyle}>:{ss}</Text></Text>;
}
