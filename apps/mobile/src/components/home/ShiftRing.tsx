import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import type { RingModel } from '../../utils/homeToday';
import { theme } from '../../theme';

/** Day ring 07:30 → 17:30 (22:00 with overtime): worked span, lunch 11:30–13:00 marked, elapsed time in the centre. */
export default function ShiftRing({ model, elapsed, active, size = 132 }: { model: RingModel; elapsed: string; active: boolean; size?: number }) {
  const stroke = 10, r = (size - stroke) / 2, c = 2 * Math.PI * r, mid = size / 2;
  const arc = (from: number, to: number) => ({ strokeDasharray: `${Math.max(0, ((to - from) / 100) * c)} ${c}`, strokeDashoffset: -((from / 100) * c) });
  const worked = model.to - model.from;
  return <View style={{ width: size, height: size }} accessible accessibilityRole="progressbar"
    accessibilityLabel={`Ca hôm nay: ${active ? `đã làm ${elapsed}, ${model.caption}` : model.caption}. Vòng tính từ 07:30 tới ${model.endLabel}, nghỉ trưa 11:30–13:00.`}>
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <G rotation={-90} origin={`${mid}, ${mid}`}>
        <Circle cx={mid} cy={mid} r={r} fill="none" stroke={ink.line} strokeWidth={stroke} />
        {worked > 0 && <Circle cx={mid} cy={mid} r={r} fill="none" stroke={active ? ink.successText : ink.navy} strokeWidth={stroke} strokeLinecap="round" {...arc(model.from, model.to)} />}
        <Circle cx={mid} cy={mid} r={r} fill="none" stroke={ink.warningText} strokeOpacity={0.45} strokeWidth={stroke} {...arc(model.lunchFrom, model.lunchTo)} />
      </G>
    </Svg>
    <View style={[StyleSheet.absoluteFill, s.centre]} pointerEvents="none">
      <Text style={s.time} numberOfLines={1} adjustsFontSizeToFit>{active ? elapsed : '00h 00m'}</Text>
      <Text style={s.caption} numberOfLines={2}>{model.caption}</Text>
    </View>
  </View>;
}
const ink = theme.colors;
const s = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  time: { fontSize: 22, lineHeight: 28, fontWeight: '600', color: ink.ink, fontVariant: ['tabular-nums'] },
  caption: { fontSize: 13, lineHeight: 16, color: ink.inkMuted, textAlign: 'center' },
});
