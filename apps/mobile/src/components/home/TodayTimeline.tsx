import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card } from '../ui';
import { TimelineItem, TimelineKind, vnTime } from '../../utils/homeToday';
import { theme } from '../../theme';

const MAX = 6;
/** "Hôm nay của bạn": vào ca, check-in, tạm rời, tăng ca, kết thúc — from this phone, oldest first. */
export default function TodayTimeline({ items, onHistory }: { items: TimelineItem[] | null; onHistory: () => void }) {
  const shown = items ? items.slice(-MAX) : [];
  return <View style={s.section}>
    <View style={s.row}>
      <Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Hôm nay của bạn</Text>
      <Button title="Lịch sử" variant="ghost" size="sm" onPress={onHistory} accessibilityLabel="Xem lịch sử check-in và ca" />
    </View>
    <Card>
      {items === null ? <Text style={s.sub}>Đang đọc hoạt động trên máy…</Text>
        : !items.length ? <View style={{ gap: 2 }}><Text style={s.bodyStrong}>Chưa có hoạt động hôm nay</Text><Text style={s.sub}>Vào ca, check-in và tạm rời ca sẽ hiện ở đây theo giờ.</Text></View>
        : <View>
          {items.length > MAX && <Text style={[s.note, { marginBottom: 6 }]}>{items.length - MAX} hoạt động trước đó trong Lịch sử</Text>}
          {shown.map((item, i) => <View key={`${item.kind}-${item.at}-${i}`} style={s.item} accessible accessibilityLabel={`${vnTime(item.at)}, ${item.title}${item.sub ? `, ${item.sub}` : ''}`}>
            <Text style={s.time}>{vnTime(item.at)}</Text>
            <View style={s.rail}>
              <View style={[s.dot, { backgroundColor: DOT[item.kind] }]} />
              {i < shown.length - 1 && <View style={s.line} />}
            </View>
            <View style={s.body}>
              <Text style={s.bodyStrong}>{item.title}</Text>
              {item.sub ? <Text style={s.note}>{item.sub}</Text> : null}
            </View>
          </View>)}
        </View>}
    </Card>
  </View>;
}
const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Status colours only where the row is a state (in shift, on a break); everything else navy or grey.
const DOT: Record<TimelineKind, string> = { start: c.successText, resume: c.successText, checkin: c.navy, break: c.warningText, overtime: c.navy, end: c.inkSubtle };
const s = StyleSheet.create({
  section: { gap: sp.s3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  h2: { ...t.sectionTitle, color: c.ink },
  sub: { ...t.dense, color: c.inkMuted }, note: { ...t.caption, color: c.inkMuted }, bodyStrong: { ...t.bodyStrong, color: c.ink },
  item: { flexDirection: 'row', alignItems: 'stretch', minHeight: 44 },
  time: { width: 48, ...t.captionBold, color: c.inkMuted, paddingTop: 1, fontVariant: ['tabular-nums'] },
  rail: { width: 20, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  line: { flex: 1, width: 1, marginVertical: 2, backgroundColor: c.line },
  body: { flex: 1, minWidth: 0, paddingBottom: sp.s3 },
});
