import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, DeviceEventEmitter } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Bell, CalendarCheck, CheckCircle2, ClipboardCheck, Receipt } from 'lucide-react-native';
import { theme, UI_KIEU } from '../theme';
import { Card, ScreenHeader, StateView, Skeleton } from '../components/ui';
import { hapticFeedback } from '../utils/haptics';
import { AppNotification, getMyNotifications, markAllNotificationsRead, markNotificationRead } from '../api/payroll';
import { groupInbox, inboxDestination, inboxKind, InboxKind, inboxWhen } from '../utils/inbox';
import { T } from '../components/look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';

const c = theme.colors;
const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270)
// Calm: one icon look for every kind (navy line icon in a hairline square); the icon shape tells the kinds apart.
// D: a round disc in the tint of its meaning (theme.tints): pay gold, work river blue, leave plum, the rest slate.
// H: one family of colour (owner 02/01 02:44): every kind on a disc of the ground with a violet icon; the shape tells them apart
const BLOOM = KIEU_D && UI_HUONG === 'h';
const disc = (name: 'amber' | 'blue' | 'violet' | 'slate', fg: string) => BLOOM ? { bg: B.glass.borderColor, fg: B.key.bg }
  : KIEU_D ? { bg: theme.tints[name].bg, fg: theme.tints[name].fg } : { bg: c.surface, fg };
const KIND: Record<InboxKind, { Icon: any; bg: string; fg: string }> = {
  pay: { Icon: Receipt, ...disc('amber', c.navy) },
  task: { Icon: ClipboardCheck, ...disc('blue', c.navy) },
  leave: { Icon: CalendarCheck, ...disc('violet', c.navy) },
  sys: { Icon: Bell, ...disc('slate', c.inkMuted) },
};
export const INBOX_CHANGED = 'inbox-changed';

export function InboxRow({ n, now, onPress, first }: { n: AppNotification; now: number; onPress: () => void; first: boolean }) {
  const k = KIND[inboxKind(n.type)];
  const when = inboxWhen(n.timestamp, now);
  return (
    <TouchableOpacity onPress={onPress} style={[s.item, !first && s.itemLine, !n.isRead && s.itemUnread]} accessibilityRole="button"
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
  const row = (n: AppNotification, i: number) => <InboxRow key={n.id} n={n} now={now} first={i === 0} onPress={() => open(n)} />;
  const readAllBtn = unread ? (
    <TouchableOpacity onPress={readAll} style={s.readAll} accessibilityRole="button" accessibilityLabel={`Đánh dấu đã đọc ${unread} thông báo`}>
      <Text style={s.readAllText}>Đọc hết</Text>
    </TouchableOpacity>
  ) : undefined;

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="Notifications" title="Thông báo" subtitle={unread ? `${unread} chưa đọc` : 'Đã đọc hết'} onBack={() => navigation.goBack()} right={readAllBtn} />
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
              {KIEU_D ? <View style={s.panel}>{g.items.map(row)}</View> : <Card padding="xs">{g.items.map(row)}</Card>}
            </View>
          ))}
        <Text style={[s.hint, { textAlign: 'center' }]}>Giữ 50 thông báo gần nhất.</Text>
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: 120, gap: theme.spacing.s3 },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  // D: a pale lime pill with ink words, as the look's secondary button (ui/Button)
  readAll: KIEU_D
    ? { minHeight: 48, paddingHorizontal: theme.spacing.md, justifyContent: 'center', borderRadius: theme.radius.pill, backgroundColor: c.navyTint }
    : { minHeight: 44, paddingHorizontal: theme.spacing.s3, justifyContent: 'center', borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface },
  readAllText: { ...theme.typography.bodyStrong, color: KIEU_D ? c.ink : c.navy },
  seg: { flexDirection: 'row', backgroundColor: c.surface, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, borderRadius: theme.radius.pill, padding: 4 },
  segItem: { flex: 1, minHeight: KIEU_D ? 48 : 44, borderRadius: theme.radius.pill, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: c.navy },
  segText: { ...theme.typography.bodyStrong, color: c.inkMuted },
  segTextOn: { color: c.onNavy },
  group: { ...theme.typography.captionBold, color: c.inkMuted },
  // D: the rows of a group are one mist panel with no inner margin, so an unread row's tint runs edge to edge
  panel: { backgroundColor: c.surface, borderRadius: theme.radius.card, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.s3, padding: KIEU_D ? theme.spacing.md : theme.spacing.s3, minHeight: 64 },
  // Đề xuất B240: rows cut from one sheet (3 px paper strip, as ListRow); an unread row sits on the cobalt tint
  itemLine: { borderTopWidth: 3, borderTopColor: c.canvas },
  itemUnread: { backgroundColor: c.navyTint },
  ic: KIEU_D
    ? { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }
    : { width: 40, height: 40, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' },
  title: { ...theme.typography.body, color: c.ink },
  titleUnread: { ...theme.typography.bodyStrong },
  body: { ...theme.typography.caption, color: c.ink },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.navy, marginTop: 7 },
  empty: { alignItems: 'center', gap: theme.spacing.sm, padding: theme.spacing.lg, backgroundColor: c.surface, borderRadius: theme.radius.card },
  emptyTitle: { ...theme.typography.sectionTitle, color: c.ink },
  // hướng H (B270-2o): a group one block round 36 cut by strips of the ground, the kind on a disc of its colour, the switch a
  // round plate with the action key, "Đọc hết" a lime pill; no word under 15
  ...(BLOOM ? {
    content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 120, gap: 16 },
    hint: { ...T.small, color: B.mute },
    readAll: { minHeight: 56, paddingHorizontal: 20, justifyContent: 'center', borderRadius: 28, backgroundColor: B.tint },
    readAllText: { ...T.key, color: B.ink },
    seg: { flexDirection: 'row', gap: 6, backgroundColor: B.hue.plain.bg, borderRadius: 36, padding: 6, ...B.glass },
    segItem: { flex: 1, minHeight: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
    segOn: { backgroundColor: B.key.bg },
    segText: { ...T.key, color: B.ink },
    segTextOn: { color: B.key.on },
    group: { ...T.strong, color: B.mute },
    panel: { backgroundColor: B.hue.plain.bg, borderRadius: 36, overflow: 'hidden', ...B.glass },
    item: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 18, minHeight: 72 },
    // the glass edge's white (day 95 %, night 14 %): the ground's colour drew black discs and lines at night
    itemLine: { borderTopWidth: 4, borderTopColor: B.glass.borderColor },
    itemUnread: { backgroundColor: B.tint },
    ic: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
    title: { ...T.body, color: B.ink },
    titleUnread: { ...T.strong },
    body: { ...T.small, color: B.ink },
    dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: B.key.bg, marginTop: 8 },
    empty: { alignItems: 'center', gap: 10, padding: 24, backgroundColor: B.hue.plain.bg, borderRadius: 36, ...B.glass },
    emptyTitle: { ...T.title, color: B.ink, textAlign: 'center' },
  } as const : {}),
});
