import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { RefreshCw } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import { ChipTone, LivePulse } from '../ui';
import { SHIFT_HOURS, SHIFT_TIMES, privacyDay } from '../../services/ShiftPrivacy';
import { useReduceMotion } from '../../theme/motion';
import { theme, fresh } from '../../theme';

/** Two rings that spread from the card's corner while the shift is running (canvas B-CaLam), still on a break. */
function Radar({ live }: { live: boolean }) {
  const reduceMotion = useReduceMotion();
  const focused = useIsFocused();
  const [open, setOpen] = useState(AppState.currentState === 'active');
  const rings = [useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current];
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setOpen(state === 'active'));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!live || reduceMotion || !focused || !open) { rings.forEach(r => r.setValue(0)); return; }
    const loops = rings.map((r, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 1200),
      Animated.timing(r, { toValue: 1, duration: 2400, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false }),
      Animated.timing(r, { toValue: 0, duration: 0, useNativeDriver: true, isInteraction: false }),
      Animated.delay(1200 - i * 1200),
    ])));
    loops.forEach(l => l.start());
    return () => loops.forEach(l => l.stop());
  }, [live, reduceMotion, focused, open]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{rings.map((r, i) => <Animated.View key={i} pointerEvents="none" style={[s.radar, {
    opacity: r.interpolate({ inputRange: [0, 1], outputRange: live ? [0.7, 0] : [0.35, 0.35] }),
    transform: [{ scale: r.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.6] }) }],
  }]} />)}</>;
}

/** The working day 07:30 → 17:30 (22:00 in overtime) as a bar that grows to now when the card opens; lunch is a lighter gap. */
function DayBar({ status }: { status: string }) {
  const reduceMotion = useReduceMotion();
  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) { grow.setValue(1); return; }
    const animation = Animated.timing(grow, { toValue: 1, duration: 1200, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [reduceMotion, grow]);
  const T = SHIFT_TIMES, now = Date.now(), overtime = status === 'OVERTIME';
  const span = (overtime ? T.overtimeEnd : T.end) - T.start;
  const at = (offset: number) => Math.max(0, Math.min(100, ((offset - T.start) / span) * 100));
  const pct = at(now - privacyDay(now));
  const endLabel = overtime ? SHIFT_HOURS.overtimeEnd : SHIFT_HOURS.end;
  return <View style={s.day} accessible accessibilityLabel={`Ngày làm việc ${SHIFT_HOURS.start} tới ${endLabel}, nghỉ trưa ${SHIFT_HOURS.lunch}, đã qua ${Math.round(pct)}%`}>
    <View style={s.track}>
      <View style={[s.lunch, { left: `${at(T.lunch)}%`, width: `${at(T.afternoon) - at(T.lunch)}%` }]} />
      <Animated.View style={[s.fill, { width: `${pct}%`, transformOrigin: 'left', transform: [{ scaleX: grow }] }]} />
    </View>
    <View style={s.dayLabels}><Text style={s.k}>{SHIFT_HOURS.start}</Text><Text style={s.k}>nghỉ trưa {SHIFT_HOURS.lunch}</Text><Text style={s.k}>{endLabel}</Text></View>
  </View>;
}

/**
 * Chỉ hiển thị: không bật/tắt ghi vị trí. `collecting` = canCollectLocation() hiện tại.
 * The open shift (direction "B · Bạc hà tươi", Claude Design canvas artboard B-CaLam): a deep teal card, radar rings spreading
 * from its corner while the shift runs, the running clock largest in white, the day bar, the GPS signal and the fix's accuracy as cells,
 * the last fix and the network below. Words sit on a darker glass so they hold 4.5:1 (tested).
 */
export default function TrackingInstrument({ elapsed, status, location, collecting, online, onSync, syncNote }: {
  elapsed: string; status: string; location: { latitude: number; longitude: number; accuracy: number } | null;
  collecting: boolean; online: boolean; motion?: boolean; onSync: () => void; syncNote?: { text: string; tone: ChipTone } | null;
}) {
  const paused = status === 'ON_BREAK' || !collecting;
  const signal = paused ? 'Tạm dừng ghi vị trí' : location ? 'Có tín hiệu vị trí' : 'Đang chờ tín hiệu';
  const [hms, secs] = [elapsed.slice(0, -3), elapsed.slice(-3)];
  return <View style={s.card}>
    <Radar live={status !== 'ON_BREAK'} />
    <View style={s.row}>
      <View style={{ flex: 1 }}><Text style={s.note}>Ca làm của bạn</Text><Text style={s.h2} accessibilityRole="header">{status === 'ON_BREAK' ? 'Đang tạm nghỉ' : status === 'OVERTIME' ? 'Ca tăng ca của bạn' : 'Đang trong ca'}</Text></View>
      <AnimatedButton onPress={onSync} style={s.sync} accessibilityRole="button" accessibilityLabel="Đồng bộ dữ liệu"><RefreshCw size={20} color={fresh.onTeal} /></AnimatedButton>
    </View>
    {syncNote && <Text style={[s.alert, syncNote.tone === 'warn' && s.alertWarn]} accessibilityRole="alert">{syncNote.text}</Text>}
    <View accessible accessibilityLabel={`Thời gian làm việc ${elapsed}`}><Text style={s.k}>Thời gian làm việc</Text>
      <Text style={s.elapsed} numberOfLines={1} adjustsFontSizeToFit>{hms}<Text style={s.seconds}>{secs}</Text></Text></View>
    <DayBar status={status} />
    <View style={s.cells}>
      <View style={s.cell}><Text style={s.k}>GPS</Text>
        {/* The one live sign here: GPS is really sending (collecting with a fix). Paused or waiting is a still dot. */}
        <View style={s.signalRow} accessibilityRole="text"><LivePulse live={!paused && !!location} color={paused ? fresh.onTealMuted : location ? fresh.glow : fresh.sun} /><Text style={s.cellVal} numberOfLines={2}>{signal}</Text></View></View>
      <View style={s.cell}><Text style={s.k}>Độ chính xác</Text><Text style={s.cellVal}>{location && Number.isFinite(location.accuracy) ? `± ${Math.round(location.accuracy)} m` : '—'}</Text></View>
    </View>
    <View style={s.row}><Text style={[s.k, { flex: 1 }]}>Vị trí gần nhất</Text><Text style={s.fix}>{location ? `${location.latitude.toFixed(5)}°, ${location.longitude.toFixed(5)}°` : 'Chưa ghi nhận'}</Text></View>
    <View style={s.row}><Text style={[s.k, { flex: 1 }]}>{online ? 'Kết nối mạng' : 'Đang ngoại tuyến'}</Text>
      <View style={s.netPill}><View style={[s.netDot, !online && { backgroundColor: fresh.sun }]} /><Text style={s.netText}>{online ? 'Trực tuyến' : 'Ngoại tuyến'}</Text></View></View>
    <Text style={s.note}>Đồng hồ chạy mỗi giây; chặn ở {SHIFT_HOURS.end} (tăng ca: {SHIFT_HOURS.overtimeEnd}), trừ thời gian tạm rời. Khối này chỉ hiển thị, không bật/tắt ghi vị trí.</Text>
  </View>;
}
const c = theme.colors, t = theme.typography, sp = theme.spacing;
const s = StyleSheet.create({
  card: { backgroundColor: fresh.teal, borderRadius: 28, padding: 20, gap: sp.s3, overflow: 'hidden', ...theme.shadows.elevated },
  radar: { position: 'absolute', right: -40, top: -40, width: 180, height: 180, borderRadius: 90, borderWidth: 2, borderColor: fresh.glassLine },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  note: { ...t.caption, color: fresh.onTealMuted }, h2: { ...t.sectionTitle, fontSize: 22, lineHeight: 28, color: fresh.onTeal }, k: { ...t.caption, color: fresh.onTealMuted },
  sync: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: fresh.glassDark },
  alert: { ...t.dense, color: c.ink, padding: sp.s3, borderRadius: 16, backgroundColor: c.surface },
  alertWarn: { color: c.warningText, backgroundColor: c.warningTint },
  elapsed: { ...t.display, fontSize: 52, lineHeight: 60, color: fresh.onTeal },
  seconds: { fontSize: 28, color: fresh.onTealMuted },
  day: { gap: 6 },
  track: { height: 10, borderRadius: 5, backgroundColor: fresh.glassDark, overflow: 'hidden' },
  lunch: { position: 'absolute', top: 0, bottom: 0, backgroundColor: fresh.glassLine },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 5, backgroundColor: fresh.glow },
  dayLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  cells: { flexDirection: 'row', gap: 8 },
  cell: { flex: 1, minWidth: 0, borderRadius: 16, backgroundColor: fresh.glassDark, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  signalRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 2 },
  cellVal: { ...t.bodyStrong, color: fresh.onTeal, flexShrink: 1 },
  fix: { ...t.captionBold, color: fresh.onTeal, fontVariant: ['tabular-nums'] },
  netPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 13, backgroundColor: fresh.glassDark },
  netDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: fresh.glow },
  netText: { ...t.captionBold, color: fresh.onTeal },
});
