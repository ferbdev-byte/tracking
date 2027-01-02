import React, { useEffect, useState } from 'react';
import { AppState, StyleProp, Text, TextStyle } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import HeroFigure from '../ui/HeroFigure';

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
export default function LiveClock({ style, secondsStyle, start = Date.now(), hero }: {
  style?: StyleProp<TextStyle>; secondsStyle?: StyleProp<TextStyle>; start?: number;
  /** Đề xuất B240: the clock as the screen's big figure (ui/HeroFigure), the seconds trailing small. */
  hero?: { color: string; tailColor: string; size?: 'xl' | 'lg' | 'sm' };
}) {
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
  if (hero) return <HeroFigure value={`${hh}:${mm}`} tail={`:${ss}`} size={hero.size} color={hero.color} tailColor={hero.tailColor} accessibilityLabel={`Bây giờ là ${hh} giờ ${mm}`} />;
  return <Text style={style} accessibilityRole="text" accessibilityLabel={`Bây giờ là ${hh} giờ ${mm}`}>{hh}:{mm}<Text style={secondsStyle}>:{ss}</Text></Text>;
}
