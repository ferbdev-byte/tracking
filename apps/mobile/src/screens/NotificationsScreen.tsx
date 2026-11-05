import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, DeviceEventEmitter } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Bell, CalendarCheck, CheckCircle2, ClipboardCheck, Receipt } from 'lucide-react-native';
import { theme } from '../theme';
import { Card, ScreenHeader, StateView, Skeleton } from '../components/ui';
import { hapticFeedback } from '../utils/haptics';
import { AppNotification, getMyNotifications, markAllNotificationsRead, markNotificationRead } from '../api/payroll';
import { groupInbox, inboxDestination, inboxKind, InboxKind, inboxWhen } from '../utils/inbox';

const c = theme.colors;
// Calm: one icon look for every kind (navy line icon in a hairline square); the icon shape tells the kinds apart.
const KIND: Record<InboxKind, { Icon: any; bg: string; fg: string }> = {
  pay: { Icon: Receipt, bg: c.surface, fg: c.navy },
  task: { Icon: ClipboardCheck, bg: c.surface, fg: c.navy },
  leave: { Icon: CalendarCheck, bg: c.surface, fg: c.navy },
  sys: { Icon: Bell, bg: c.surface, fg: c.inkMuted },
};
export const INBOX_CHANGED = 'inbox-changed';

export function InboxRow({ n, now, onPress, first }: { n: AppNotification; now: number; onPress: () => void; first: boolean }) {
  const k = KIND[inboxKind(n.type)];
  const when = inboxWhen(n.timestamp, now);
  return (
    <TouchableOpacity onPress={onPress} style={[s.item, !first && s.itemLine]} accessibilityRole="button"
      accessibilityLabel={`${n.isRead ? '' : 'Chưa đọc. '}${n.title}. ${n.body}. ${when}`}>
      <View style={[s.ic, { backgroundColor: k.bg }]}><k.Icon size={20} color={k.fg} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[s.title, !n.isRead && s.titleUnread]}>{n.title}</Text>
        {n.body ? <Text style={s.body} numberOfLines={3}>{n.body}</Text> : null}
        <Text style={s.hint}>{when}</Text>
      </View>
      {!n.isRead ? <View style={s.dot} /> : null}
    </TouchableOpacity>
  );
}

export default function NotificationsScreen({ navigation }: any) {
  const [list, setList] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    setNow(Date.now());
    try { setList(await getMyNotifications()); setError(null); } catch (e) { setError(e); setList(prev => prev || []); } finally { setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const changed = () => DeviceEventEmitter.emit(INBOX_CHANGED);
  const open = (n: AppNotification) => {
    hapticFeedback.touch();
    if (!n.isRead) { setList(l => l?.map(x => (x.id === n.id ? { ...x, isRead: true } : x)) || l); markNotificationRead(n.id).then(changed, () => {}); }
    const d = inboxDestination(n.type, (n as any).resourceId);
    if (d) navigation.navigate(d.screen, d.params);
  };
  const readAll = () => {
    hapticFeedback.selection();
    setList(l => l?.map(x => ({ ...x, isRead: true })) || l);
    markAllNotificationsRead().then(changed, () => load());
  };

  const unread = list?.filter(n => !n.isRead).length || 0;
  const groups = list ? groupInbox(list, unreadOnly, now) : [];
  const readAllBtn = unread ? (
    <TouchableOpacity onPress={readAll} style={s.readAll} accessibilityRole="button" accessibilityLabel={`Đánh dấu đã đọc ${unread} thông báo`}>
      <Text style={s.readAllText}>Đọc hết</Text>
    </TouchableOpacity>
  ) : undefined;

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader title="Thông báo" subtitle={unread ? `${unread} chưa đọc` : 'Đã đọc hết'} onBack={() => navigation.goBack()} right={readAllBtn} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={c.navy} />}>
        <View style={s.seg} accessibilityRole="tablist">
          {([[false, 'Tất cả'], [true, unread ? `Chưa đọc · ${unread}` : 'Chưa đọc']] as const).map(([v, l]) => (
            <TouchableOpacity key={String(v)} onPress={() => setUnreadOnly(v)} style={[s.segItem, unreadOnly === v && s.segOn]} accessibilityRole="tab" accessibilityState={{ selected: unreadOnly === v }} aria-selected={unreadOnly === v}>
              <Text style={[s.segText, unreadOnly === v && s.segTextOn]}>{l}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {list === null ? [1, 2, 3].map(k => <Skeleton key={k} height={72} borderRadius={theme.radius.card} />)
          : error && !list.length ? <StateView kind="error" error={error} title="Không tải được thông báo" onRetry={load} />
          : groups.length === 0 ? (
            <View style={s.empty}>
              <CheckCircle2 size={36} color={c.successText} />
              <Text style={s.emptyTitle}>{unreadOnly ? 'Bạn đã đọc hết thông báo' : 'Chưa có thông báo'}</Text>
              <Text style={[s.hint, { textAlign: 'center' }]}>Thông báo về lương, nghỉ phép và công việc sẽ hiện ở đây.</Text>
            </View>
          ) : groups.map(g => (
            <View key={g.key} style={{ gap: theme.spacing.sm }}>
              <Text style={s.group} accessibilityRole="header">{g.label}</Text>
              <Card padding="xs">{g.items.map((n, i) => <InboxRow key={n.id} n={n} now={now} first={i === 0} onPress={() => open(n)} />)}</Card>
            </View>
          ))}
        <Text style={[s.hint, { textAlign: 'center' }]}>Giữ 50 thông báo gần nhất.</Text>
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  content: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: 120, gap: theme.spacing.s3 },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  readAll: { minHeight: 44, paddingHorizontal: theme.spacing.s3, justifyContent: 'center', borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface },
  readAllText: { ...theme.typography.bodyStrong, color: c.navy },
  seg: { flexDirection: 'row', backgroundColor: c.surfaceSunken, borderRadius: theme.radius.control, padding: theme.spacing.xxs },
  segItem: { flex: 1, minHeight: 44, borderRadius: theme.radius.control, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line },
  segText: { ...theme.typography.bodyStrong, color: c.inkMuted },
  segTextOn: { color: c.navy },
  group: { ...theme.typography.captionBold, color: c.inkMuted },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.s3, padding: theme.spacing.s3, minHeight: 64 },
  itemLine: { borderTopWidth: 1, borderTopColor: c.line },
  ic: { width: 40, height: 40, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' },
  title: { ...theme.typography.body, color: c.ink },
  titleUnread: { fontWeight: '600' },
  body: { ...theme.typography.caption, color: c.ink },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.navy, marginTop: 8 },
  empty: { alignItems: 'center', gap: theme.spacing.sm, padding: theme.spacing.lg, backgroundColor: c.surface, borderRadius: theme.radius.card },
  emptyTitle: { ...theme.typography.sectionTitle, color: c.ink },
});
