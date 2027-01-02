import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAllCheckins } from '../services/CheckinQueue';
import { getAttendanceTimeline } from '../services/AttendanceQueue';
import { privacyDay } from '../services/ShiftPrivacy';
import { theme, UI_KIEU } from '../theme';
import { Card, Chip, ChipTone, ScreenHeader, Sheet, StateView } from '../components/ui';
import { T } from '../components/look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';

const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270)
const BLOOM = KIEU_D && UI_HUONG === 'h';

type Row = { id: string | number; eventId?: string; latitude?: number | null; longitude?: number | null; accuracy?: number | null; locationUnavailable?: number | null; deviceTime: string; imageUri?: string | null; synced?: number; type?: string };

/** Check-in có toạ độ thật (không phải "Vẫn gửi (Không GPS)", không null, không 0,0). */
export function hasGps(item: Row) {
  const lat = Number(item.latitude), lng = Number(item.longitude);
  return item.locationUnavailable !== 1 && item.latitude != null && item.longitude != null && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
}
export const positionLabel = (item: Row) => hasGps(item) ? `${Number(item.latitude).toFixed(5)}, ${Number(item.longitude).toFixed(5)}` : 'Không có vị trí GPS';
export function syncState(synced?: number): [string, ChipTone] {
  return synced === 1 ? ['Đã đồng bộ', 'ok'] : synced === -1 ? ['Lỗi đồng bộ', 'danger'] : ['Chờ đồng bộ', 'warn'];
}
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

/** Nhóm theo ngày giờ Việt Nam, mới nhất trước; kèm tóm tắt vào/kết thúc ca ghi trên máy này. */
export function groupHistory(checkins: Row[], timeline: { type: string; deviceTime: string }[], now = Date.now()) {
  const days = new Map<number, { checkins: Row[]; start?: string; end?: string }>();
  const day = (iso: string) => { const key = privacyDay(Date.parse(iso)); if (!days.has(key)) days.set(key, { checkins: [] }); return days.get(key)!; };
  for (const item of checkins) if (Number.isFinite(Date.parse(item.deviceTime))) day(item.deviceTime).checkins.push(item);
  for (const event of timeline) {
    if (!Number.isFinite(Date.parse(event.deviceTime))) continue;
    const entry = day(event.deviceTime);
    if (event.type === 'START' && !entry.start) entry.start = event.deviceTime;
    if (event.type === 'END') entry.end = event.deviceTime;
  }
  return [...days.entries()].sort((a, b) => b[0] - a[0]).map(([key, entry]) => {
    const label = new Date(key + 43200000).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
    let shift: { text: string; chip: string; tone: ChipTone } | null = null;
    if (entry.start) shift = entry.end ? { text: `Vào ${timeOf(entry.start)} · Kết thúc ${timeOf(entry.end)}`, chip: 'Đã kết thúc', tone: 'mute' }
      : key === privacyDay(now) ? { text: `Vào ${timeOf(entry.start)} · đang trong ca`, chip: 'Trong ca', tone: 'ok' }
      : { text: `Vào ${timeOf(entry.start)} · máy này chưa ghi nhận kết thúc`, chip: 'Chưa rõ kết thúc', tone: 'mute' };
    return { key, label, shift, checkins: [...entry.checkins].sort((a, b) => Date.parse(b.deviceTime) - Date.parse(a.deviceTime)) };
  });
}

// D: a day's check-ins are one mist panel with no inner margin; the ground shows between the rows (3 px)
const Rows = ({ children }: { children: React.ReactNode }) => KIEU_D ? <View style={styles.panel}>{children}</View> : <Card padding="xs">{children}</Card>;

export default function CheckinHistoryScreen({ navigation, route }: any) {
  const [history, setHistory] = useState<Row[]>([]);
  const [timeline, setTimeline] = useState<{ type: string; deviceTime: string }[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'signedOut'>('loading');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [detail, setDetail] = useState<Row | null>(null);
  const fromShift = route?.params?.from === 'shift';

  const loadHistory = useCallback(async () => {
    setState('loading');
    try {
      const user = JSON.parse(await AsyncStorage.getItem('user') || 'null');
      if (!user?.id) { setState('signedOut'); return; }
      const [data, events] = await Promise.all([getAllCheckins(user.id), getAttendanceTimeline(user.id).catch(() => [])]);
      setHistory(data as Row[]);
      setTimeline(events);
      setState('ready');
    } catch (e) {
      console.log('Error loading history:', e);
      setState('error');
    }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const days = groupHistory(history, timeline);
  const openShift = () => navigation.navigate('MainTabs', { screen: 'TrackingTab' });

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScreenHeader guide="CheckinHistory" title="Lịch sử check-in & ca" onBack={() => navigation.goBack()} backLabel={fromShift ? 'Quay lại Ca làm' : 'Quay lại'} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.note}>Check-in và ca của bạn trên máy này, theo ngày, mới nhất trước. Bản ghi đã đồng bộ giữ 7 ngày, ảnh đã đồng bộ xoá khỏi máy sau 24 giờ; bản ghi chưa gửi được giữ tới khi gửi xong.</Text>
        {state === 'loading' ? <StateView kind="loading" title="Đang tải lịch sử…" />
          : state === 'error' ? <StateView kind="error" title="Chưa đọc được lịch sử trên máy." message="Cơ sở dữ liệu trên máy đang bận hoặc lỗi. Dữ liệu không bị xoá; thử lại sau giây lát." onRetry={loadHistory} />
          : state === 'signedOut' ? <StateView kind="noPermission" title="Cần đăng nhập lại" message="Lịch sử chỉ hiện bản ghi của tài khoản đang đăng nhập; bản ghi của người khác dùng chung máy không bao giờ hiện ở đây." />
          : days.length === 0 ? <StateView kind="empty" title="Chưa có dữ liệu lịch sử" message="Các lượt check-in chụp ảnh tại điểm hẹn sẽ hiển thị đầy đủ theo dòng thời gian tại đây." action={{ label: 'Mở Ca làm', onPress: openShift }} />
          : days.map(group => (
            <View key={group.key} style={styles.dateGroup} accessibilityLabel={group.label}>
              <View style={styles.dateHeader}>
                <Text style={styles.dateText} accessibilityRole="header">{group.label}</Text>
                <Text style={styles.note}>{group.checkins.length} check-in</Text>
              </View>
              {group.shift && <Card padding={BLOOM ? 'md' : 's3'} style={BLOOM ? styles.hCard : undefined}><View style={styles.row}><Text style={[styles.body, { flex: 1 }]}>{group.shift.text}</Text><Chip label={group.shift.chip} tone={group.shift.tone} /></View></Card>}
              {group.checkins.length > 0 && <Rows>
                {group.checkins.map((item: Row) => {
                  const timeStr = timeOf(item.deviceTime);
                  const [syncLabel, syncTone] = syncState(item.synced);
                  const kind = item.type === 'OVERTIME' ? 'Check-in tăng ca' : 'Check-in';
                  return (
                    <Pressable key={item.id} onPress={() => setDetail(item)} style={({ pressed }) => [styles.item, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`${kind} ${timeStr}, ${positionLabel(item)}, ${syncLabel}. Mở chi tiết`}>
                      {item.imageUri && !failedImages[item.id] ? (
                        <View style={styles.thumbWrap}>
                          <Image source={{ uri: item.imageUri }} style={styles.thumb} resizeMode="cover" onError={() => setFailedImages(prev => ({ ...prev, [item.id]: true }))} />
                          <View style={styles.watermark}><Text style={styles.watermarkText}>{timeStr}</Text><Text style={styles.watermarkText}>{hasGps(item) ? Number(item.latitude).toFixed(4) : 'không GPS'}</Text></View>
                        </View>
                      ) : <View style={[styles.thumbWrap, styles.thumbGone]}><Text style={styles.goneText}>Ảnh đã xoá khỏi máy</Text></View>}
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <View style={styles.row}><Text style={[styles.kind, { flex: 1 }]}>{kind}</Text><Text style={styles.amount}>{timeStr}</Text></View>
                        <Text style={[styles.amount, !hasGps(item) && { color: theme.colors.warningText }]}>{positionLabel(item)}</Text>
                        <Chip label={syncLabel} tone={syncTone} />
                      </View>
                    </Pressable>
                  );
                })}
              </Rows>}
            </View>
          ))}
        {state === 'ready' && days.length > 0 && <Text style={styles.note}>Chạm một dòng để xem ảnh lớn và chi tiết. Dòng không có GPS (đã chọn "Vẫn gửi (Không GPS)") vẫn hiện với nhãn "Không có vị trí GPS".</Text>}
      </ScrollView>
      <Sheet visible={!!detail} onClose={() => setDetail(null)} title={detail ? `${detail.type === 'OVERTIME' ? 'Check-in tăng ca' : 'Check-in'} ${timeOf(detail.deviceTime)}` : ''}>
        {detail && <View style={{ gap: theme.spacing.s3 }}>
          {detail.imageUri && !failedImages[detail.id] ? <View><Image source={{ uri: detail.imageUri }} style={styles.photo} resizeMode="cover" accessibilityLabel="Ảnh check-in" onError={() => setFailedImages(prev => ({ ...prev, [detail.id]: true }))} />
            <View style={[styles.watermark, styles.photoMark]}><Text style={styles.watermarkText}>{new Date(detail.deviceTime).toLocaleString('vi-VN')} · {hasGps(detail) ? positionLabel(detail) : 'không có GPS'}</Text></View></View>
            : <View style={[styles.photo, styles.thumbGone]}><Text style={styles.goneText}>Ảnh đã xoá khỏi máy (ảnh đã đồng bộ được xoá sau 24 giờ)</Text></View>}
          <Text style={styles.body}>Thời gian: {new Date(detail.deviceTime).toLocaleString('vi-VN')}</Text>
          <Text style={styles.body}>Vị trí: {hasGps(detail) ? positionLabel(detail) : 'Không có vị trí GPS (gửi không kèm vị trí)'}</Text>
          <Text style={styles.body}>Độ chính xác: {hasGps(detail) && Number.isFinite(Number(detail.accuracy)) && detail.accuracy != null ? `± ${Math.round(Number(detail.accuracy))} m` : '—'}</Text>
          <Chip label={syncState(detail.synced)[0]} tone={syncState(detail.synced)[1]} />
        </View>}
      </Sheet>
    </SafeAreaView></ScreenReveal>
  );
}

const c = theme.colors, t = theme.typography, sp = theme.spacing;
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  scrollContent: { padding: sp.s4, paddingBottom: 110, gap: sp.s4 },
  note: { ...t.caption, color: c.inkSubtle },
  body: { ...t.body, color: c.inkMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  dateGroup: { gap: sp.s2 },
  dateHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: sp.s2 },
  dateText: { ...t.sectionTitle, color: c.ink, flexShrink: 1 },
  panel: { borderRadius: theme.radius.card, overflow: 'hidden', gap: 3, backgroundColor: c.canvas },
  item: { flexDirection: 'row', gap: sp.s3, padding: sp.s3, minHeight: 72, borderRadius: KIEU_D ? 0 : theme.radius.control, backgroundColor: KIEU_D ? c.surface : undefined },
  pressed: { backgroundColor: c.surfaceSunken },
  kind: { ...t.bodyStrong, color: c.ink },
  amount: { ...t.amount, color: c.inkMuted },
  // D: a larger picture, so its mark can be 13 px (nothing smaller in this look); a picture that is gone is a white tile
  thumbWrap: { width: KIEU_D ? 88 : 72, height: KIEU_D ? 88 : 72, borderRadius: theme.radius.control, overflow: 'hidden', backgroundColor: KIEU_D ? c.canvas : c.surfaceSunken },
  thumb: { width: '100%', height: '100%' },
  thumbGone: { alignItems: 'center', justifyContent: 'center', padding: sp.s1, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line },
  goneText: { ...t.caption, color: c.inkMuted, textAlign: 'center' },
  watermark: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.overlay, paddingHorizontal: sp.s1, paddingVertical: 2 },
  // D: the mark lies on the dark veil in the light and in the dark, so its words are the band's white (`onNavy` is ink in the dark)
  watermarkText: KIEU_D ? { ...t.caption, fontSize: 13, lineHeight: 16, color: theme.hero.ink } : { ...t.caption, fontSize: 10, color: c.onNavy },
  photoMark: { borderBottomLeftRadius: theme.radius.card, borderBottomRightRadius: theme.radius.card, padding: sp.s2 },
  photo: { width: '100%', height: 240, borderRadius: theme.radius.card, backgroundColor: KIEU_D ? c.surface : c.surfaceSunken },
  hCard: {},
  // hướng H (B270-2o): a day's check-ins one block round 36 cut by strips of the ground, the pictures round 24 and larger,
  // the shift line a quiet block round 28; no word under 15 (the time on a picture too)
  ...(BLOOM ? {
    scrollContent: { padding: 16, paddingBottom: 110, gap: 16 },
    note: { ...T.small, color: B.mute },
    body: { ...T.body, color: B.ink },
    dateText: { ...T.title, color: B.ink, flexShrink: 1 },
    // Liquid Glass (owner 02/01 02:49): one pane for the day, its rows frosted over it; the gaps let the ground through
    panel: { borderRadius: 36, overflow: 'hidden', gap: 3, ...B.glass, backgroundColor: 'transparent' },
    item: { flexDirection: 'row', gap: 14, padding: 14, minHeight: 88, backgroundColor: B.hue.plain.bg },
    pressed: { backgroundColor: B.tint },
    kind: { ...T.strong, color: B.ink },
    amount: { ...T.body, color: B.mute, fontVariant: ['tabular-nums'] },
    thumbWrap: { width: 96, height: 96, borderRadius: 24, overflow: 'hidden', backgroundColor: B.ground },
    goneText: { ...T.small, color: B.mute, textAlign: 'center' },
    watermarkText: { ...T.small, color: theme.hero.ink },
    photoMark: { borderBottomLeftRadius: 28, borderBottomRightRadius: 28, padding: 10 },
    photo: { width: '100%', height: 240, borderRadius: 28, backgroundColor: B.hue.plain.bg },
    hCard: { borderRadius: 28, backgroundColor: B.hue.plain.bg, ...B.glass },
  } as const : {}),
});
