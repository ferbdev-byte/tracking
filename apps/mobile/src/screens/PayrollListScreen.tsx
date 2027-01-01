import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight, RefreshCw } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { useFocusEffect } from '@react-navigation/native';
import {
  getMyPayrollSlips,
  PayrollSlipSummary,
  LAST_SEEN_PAYROLL_SLIP_KEY,
  periodLine,
  serverErrorText,
} from '../api/payroll';
import { Card, Chip, StateView, ScreenHeader, errorStatus } from '../components/ui';
import type { StateKind } from '../components/ui';
import { theme, TAB_BAR_HEIGHT, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { T } from '../components/look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';

// M-PAY building blocks shared by the four pay screens (Bảng công here; Lương shell, slip and
// timesheet details import from this file). Artboards: MobilePay, MobilePayDetail.

const c = theme.colors;
const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270)
const BLOOM = KIEU_D && UI_HUONG === 'h';

export const PAY_OFFLINE = {
  title: 'Cần mạng để xem lương',
  message: 'Phiếu lương và bảng công không được lưu trên máy (bảo mật), nên khi mất mạng không hiển thị được. Kết nối mạng rồi thử lại.',
};

function isNetworkError(error: unknown) {
  const e = error as { isAxiosError?: boolean; message?: unknown; code?: unknown } | undefined;
  return !!e && (e.isAxiosError === true || e.message === 'Network Error' || e.code === 'ECONNABORTED');
}

/** MP-017/040/029/052: a failed load is an error (network · 429 · server), offline is its own state — never "empty". */
export function payErrorState(error: unknown, offline: boolean, fallbackTitle: string): { kind: StateKind; title: string; message?: string } {
  if (offline) return { kind: 'offline', ...PAY_OFFLINE };
  const status = errorStatus(error);
  const server = serverErrorText(error);
  if (status === 429) return { kind: 'rateLimited', title: 'Tạm thời không xem được', message: server ?? 'Bạn đã xem phiếu lương quá nhiều lần. Vui lòng thử lại sau 15 phút.' };
  if (status === 403) return { kind: 'noPermission', title: 'Bạn không có quyền xem mục này', message: server };
  if (status === 404) return { kind: 'error', title: server ?? 'Không tìm thấy phiếu lương', message: 'Phiếu này không thuộc về bạn, chưa phát hành hoặc đã thu hồi.' };
  if (status == null && isNetworkError(error)) return { kind: 'error', title: 'Không kết nối được máy chủ', message: 'Kiểm tra mạng rồi thử lại. Phiếu lương không lưu trên máy nên cần mạng để xem.' };
  if (status != null && status >= 500) return { kind: 'error', title: 'Máy chủ đang gặp sự cố', message: server ?? `${fallbackTitle}. Vui lòng thử lại sau ít phút.` };
  return { kind: 'error', title: server ?? fallbackTitle };
}

/** True when the device reports no connection (used to pick the offline state after a failure). */
export async function isOffline(): Promise<boolean> {
  const state = await NetInfo.fetch().catch(() => null);
  return state?.isConnected === false;
}

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
export const days = (value: number | null | undefined) => (value != null ? `${value} công` : '--');

export function StatusChip({ isNew }: { isNew: boolean }) {
  // H (ít màu): one quiet tint label for both words, no green chip
  if (BLOOM) return <Text style={styles.hChip} numberOfLines={1}>{isNew ? 'Mới' : 'Đã phát hành'}</Text>;
  // D sets no line in capitals: the same words in sentence case
  return isNew ? <Chip label={KIEU_D ? 'Mới' : 'MỚI'} tone="info" style={styles.newChip} /> : <Chip label="Đã phát hành" tone="ok" />;
}

export function Kv({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'warn' }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.kvLabel}>{label}</Text>
      <Text style={[styles.kvValue, !BLOOM && tone === 'warn' && { color: c.warningText }, !BLOOM && tone === 'ok' && { color: c.successText }]}>{value}</Text>
    </View>
  );
}

/** A titled block of a pay detail. Kiểu D: the title stands on the white ground above its mist card; the other looks keep it inside the card. */
export function PayBlock({ title, children }: { title: string; children: React.ReactNode }) {
  const head = <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>;
  if (!KIEU_D) return <Card><View style={styles.cardBody}>{head}{children}</View></Card>;
  return <View style={styles.block}>{head}<Card style={BLOOM ? styles.hCard : undefined} padding={BLOOM ? 'xl' : undefined}><View style={styles.cardBody}>{children}</View></Card></View>;
}

export function CardFooter({ left }: { left: string }) {
  return (
    <View style={styles.footer}>
      <Text style={styles.caption}>{left}</Text>
      <View style={styles.footerLink}>
        <Text style={styles.footerLinkText}>Xem chi tiết</Text>
        <ChevronRight size={14} color={c.navy} />
      </View>
    </View>
  );
}

export function PayIconButton({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.iconButton} accessibilityRole="button" accessibilityLabel={label}>
      {icon}
    </TouchableOpacity>
  );
}

type SlipLike = { id: string; month: number; year: number };
export interface SlipTarget { slipId?: string; month?: number | string; year?: number | string; notificationId?: string }

/** Deep-link target (Hôm nay notice / push): by slip id, else by month + year. -1 when absent. */
export function findSlip(items: SlipLike[], target?: SlipTarget | null): number {
  if (!target) return -1;
  if (target.slipId) return items.findIndex(item => item.id === target.slipId);
  if (target.month && target.year) return items.findIndex(item => item.month === Number(target.month) && item.year === Number(target.year));
  return -1;
}

export interface SlipListCopy { loading: string; emptyTitle: string; emptyBody: string; errorTitle: string; refreshLabel: string }

export interface SlipListViewProps<T extends SlipLike> {
  items: T[];
  lastSeenId: string | null;
  status: 'loading' | 'ready' | 'error';
  error?: unknown;
  offline?: boolean;
  refreshing: boolean;
  updatedAt?: Date | null;
  title?: string;
  copy: SlipListCopy;
  renderItem: (item: T, isNew: boolean, index: number) => React.ReactElement;
  onRefresh: () => void;
  onRetry: () => void;
}

/** List body: header row (title, "Kéo xuống để làm mới", Làm mới) + cards, or one StateView. Pull-to-refresh in every state. */
export function SlipListView<T extends SlipLike>({ items, lastSeenId, status, error, offline, refreshing, updatedAt, title, copy, renderItem, onRefresh, onRetry }: SlipListViewProps<T>) {
  const stamp = status === 'ready' && updatedAt ? ` · Cập nhật lúc ${updatedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : '';
  const empty =
    status === 'loading' ? <StateView kind="loading" title={copy.loading} skeletonRows={4} />
    : status === 'error' ? <StateView {...payErrorState(error, !!offline, copy.errorTitle)} onRetry={onRetry} />
    : <StateView kind="empty" title={copy.emptyTitle} message={copy.emptyBody} action={{ label: 'Làm mới', onPress: onRefresh, accessibilityLabel: copy.refreshLabel }} />;
  return (
    <FlatList
      data={status === 'ready' ? items : []}
      keyExtractor={item => item.id}
      renderItem={({ item, index }) => renderItem(item, index === 0 && lastSeenId !== item.id, index)}
      ItemSeparatorComponent={Separator}
      ListHeaderComponent={
        <View style={styles.listHead}>
          <View style={styles.listHeadText}>
            {title ? <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text> : null}
            <Text style={styles.caption}>{`Kéo xuống để làm mới${stamp}`}</Text>
          </View>
          <PayIconButton icon={<RefreshCw size={20} color={c.ink} />} label={copy.refreshLabel} onPress={onRefresh} />
        </View>
      }
      ListEmptyComponent={empty}
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.navy} colors={[c.navy]} />}
    />
  );
}
const Separator = () => <View style={styles.separator} />;

export interface SlipListProps<T extends SlipLike> {
  load: () => Promise<T[]>;
  seenKey: string;
  detailRoute: 'PayrollDetail' | 'SalaryDetail';
  navigation: any;
  params?: SlipTarget | null;
  title?: string;
  copy: SlipListCopy;
  renderCard: (item: T, isNew: boolean, onPress: () => void, index: number) => React.ReactElement;
  onNewChange?: (isNew: boolean) => void;
}

/** Loads on focus, keeps the "MỚI" rule (newest slip vs. last opened, same AsyncStorage key) and opens a deep-link target. */
export function SlipList<T extends SlipLike>({ load, seenKey, detailRoute, navigation, params, title, copy, renderCard, onNewChange }: SlipListProps<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [lastSeenId, setLastSeenId] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [failure, setFailure] = useState<{ error: unknown; offline: boolean } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const latest = useRef({ load, seenKey, detailRoute, navigation, params });
  latest.current = { load, seenKey, detailRoute, navigation, params };

  const open = useCallback(async (item: T, index: number, notificationId?: string) => {
    const { seenKey: key, detailRoute: route, navigation: nav } = latest.current;
    hapticFeedback.action();
    if (index === 0) {
      await AsyncStorage.setItem(key, item.id).catch(() => {});
      setLastSeenId(item.id);
    }
    nav.navigate(route, { slipId: item.id, latest: index === 0, ...(notificationId ? { notificationId } : {}) });
  }, []);

  const fetchList = useCallback(async () => {
    const { load: fetcher, seenKey: key, navigation: nav, params: target } = latest.current;
    try {
      const [data, seen] = await Promise.all([fetcher(), AsyncStorage.getItem(key).catch(() => null)]);
      const list = Array.isArray(data) ? data : [];
      setItems(list);
      setLastSeenId(seen);
      setFailure(null);
      setStatus('ready');
      setUpdatedAt(new Date());
      if (target && (target.slipId || (target.month && target.year))) {
        nav.setParams?.({ slipId: undefined, month: undefined, year: undefined, notificationId: undefined });
        const index = findSlip(list, target);
        if (index >= 0) void open(list[index], index, target.notificationId);
      }
    } catch (error) {
      if (__DEV__) console.warn('[Pay] list failed:', error);
      setFailure({ error, offline: await isOffline() });
      setStatus('error');
    } finally {
      setRefreshing(false);
    }
  }, [open]);

  useFocusEffect(useCallback(() => { void fetchList(); }, [fetchList]));

  const hasNew = status === 'ready' && items.length > 0 && items[0].id !== lastSeenId;
  const notify = useRef(onNewChange);
  notify.current = onNewChange;
  useEffect(() => { notify.current?.(hasNew); }, [hasNew]);

  return (
    <SlipListView
      items={items}
      lastSeenId={lastSeenId}
      status={status}
      error={failure?.error}
      offline={failure?.offline}
      refreshing={refreshing}
      updatedAt={updatedAt}
      title={title}
      copy={copy}
      renderItem={(item, isNew, index) => renderCard(item, isNew, () => void open(item, index), index)}
      onRefresh={() => { hapticFeedback.touch(); setRefreshing(true); void fetchList(); }}
      onRetry={() => { setStatus('loading'); void fetchList(); }}
    />
  );
}

export function PayrollCard({ item, isNew, onPress }: { item: PayrollSlipSummary; isNew: boolean; onPress: () => void }) {
  const title = `Bảng công tháng ${item.month}/${item.year}`;
  const paid = item.effectiveWorkDays != null ? String(item.effectiveWorkDays) : '--';
  return (
    <Card variant={isNew ? 'outlined' : 'surface'} style={BLOOM ? styles.hCard : undefined} padding={BLOOM ? 'xl' : undefined} onPress={onPress} accessibilityLabel={`${title}, công tính ${paid} công${isNew ? ', mới' : ''}`} accessibilityHint="Mở chi tiết bảng công">
      <View style={styles.cardBody}>
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.cardTitle} numberOfLines={KIEU_D ? 2 : 1}>{title}</Text>
            <Text style={styles.caption} numberOfLines={1}>{periodLine(item.periodName)}</Text>
          </View>
          <StatusChip isNew={isNew} />
        </View>
        <View style={styles.figureRow}>
          <View>
            <Text style={styles.overline}>{KIEU_D ? 'Công tính' : 'CÔNG TÍNH'}</Text>
            <Text style={styles.caption}>min(thực tế, chuẩn)</Text>
          </View>
          <Text style={styles.figure}>{paid}<Text style={styles.unit}> công</Text></Text>
        </View>
        <View style={styles.kvGrid}>
          <Kv label="Công chuẩn" value={days(item.standardWorkDays)} />
          <Kv label="Công thực tế" value={days(item.actualWorkDays)} />
          <Kv label="Nghỉ" value={`${item.leaveDays ?? 0} ngày (${item.leaveHours ?? 0}h)`} tone="warn" />
          <Kv label="Tăng ca" value={`${item.overtimeHours ?? 0}h`} tone="ok" />
        </View>
        <CardFooter left={item.publishedAt ? `Phát hành: ${fmtDate(item.publishedAt)}` : 'Đã hoàn tất'} />
      </View>
    </Card>
  );
}

const PAYROLL_COPY: SlipListCopy = {
  loading: 'Đang tải bảng công...',
  emptyTitle: 'Chưa có bảng công',
  emptyBody: 'Khi kỳ công được phát hành, bảng công của bạn sẽ xuất hiện tại đây kèm thông báo chi tiết.',
  errorTitle: 'Không tải được bảng công',
  refreshLabel: 'Làm mới danh sách bảng công',
};

export function PayrollSection({ navigation, params, title, onNewChange }: { navigation: any; params?: SlipTarget | null; title?: string; onNewChange?: (isNew: boolean) => void }) {
  return (
    <SlipList<PayrollSlipSummary>
      load={getMyPayrollSlips}
      seenKey={LAST_SEEN_PAYROLL_SLIP_KEY}
      detailRoute="PayrollDetail"
      navigation={navigation}
      params={params}
      title={title}
      copy={PAYROLL_COPY}
      onNewChange={onNewChange}
      renderCard={(item, isNew, onPress) => <PayrollCard item={item} isNew={isNew} onPress={onPress} />}
    />
  );
}

/** Route `PayrollList` (Hôm nay shortcut, Tôi › "Bảng công của tôi", push without a slip id). */
export default function PayrollListScreen({ navigation, route }: any) {
  return (
    <ScreenReveal><SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <ScreenHeader guide="PayrollList"
        title="Bảng công của tôi"
        subtitle="Chỉ bảng công của bạn, đã phát hành"
        onBack={() => { hapticFeedback.touch(); navigation.goBack(); }}
      />
      <PayrollSection navigation={navigation} params={route?.params} />
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: c.screenGround },
  // Room for the floating tab bar when this list is the Lương tab.
  listContent: { paddingHorizontal: theme.spacing.md, paddingBottom: TAB_BAR_HEIGHT + theme.spacing.md, flexGrow: 1 },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingVertical: theme.spacing.sm },
  listHeadText: { flex: 1, minWidth: 0, gap: 2 },
  sectionTitle: { ...theme.typography.sectionTitle, color: c.ink },
  separator: { height: theme.spacing.s3 },
  iconButton: { width: 44, height: 44, borderRadius: KIEU_D ? theme.radius.full : theme.radius.control, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  cardBody: { gap: theme.spacing.s3 },
  block: { gap: theme.spacing.s3, marginTop: theme.spacing.xs },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm },
  headText: { flex: 1, minWidth: 0 },
  cardTitle: { ...theme.typography.bodyStrong, color: c.ink },
  caption: { ...theme.typography.caption, color: c.inkMuted },
  overline: { ...theme.typography.overline, color: c.inkMuted },
  // D: chips are tonal pills without an outline
  newChip: KIEU_D ? {} : { borderWidth: 1, borderColor: c.navy },
  figureRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  figure: { ...theme.typography.figureLg, color: c.ink },
  unit: { ...theme.typography.body, color: c.inkMuted },
  kvGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  // D: a cell is the white ground showing through the mist card
  kv: KIEU_D ? { flexGrow: 1, flexBasis: '45%', backgroundColor: c.canvas, borderRadius: theme.radius.sm, paddingVertical: 10, paddingHorizontal: 14, gap: 2 }
    : { flexGrow: 1, flexBasis: '45%', backgroundColor: c.surfaceSunken, borderRadius: theme.radius.sm, paddingVertical: theme.spacing.sm, paddingHorizontal: 10, gap: 2 },
  kvLabel: { ...theme.typography.caption, color: c.inkMuted },
  kvValue: { ...theme.typography.bodyStrong, color: c.ink, fontVariant: ['tabular-nums'] },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm },
  footerLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  footerLinkText: { ...theme.typography.captionBold, color: c.navy },
  hCard: {},
  hChip: {},
  // hướng H (B270-2o): the same card a quiet block round 36 (the new one keeps its action-colour outline), the count big,
  // the cells the ground showing through, round 24; no word under 15
  ...(BLOOM ? {
    // the state label sits above the title so the month never gets cut beside it
    head: { flexDirection: 'column-reverse', alignItems: 'flex-start', gap: 10 },
    headText: { alignSelf: 'stretch', minWidth: 0 },
    hChip: { ...T.small, color: B.ink, backgroundColor: B.tint, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6, overflow: 'hidden' },
    sectionTitle: { ...T.title, color: B.ink },
    iconButton: { width: 56, height: 56, borderRadius: 28, backgroundColor: B.hue.plain.bg, ...B.glass, alignItems: 'center', justifyContent: 'center' },
    hCard: { borderRadius: 36, backgroundColor: B.hue.plain.bg, ...B.glass },
    cardBody: { gap: 14 },
    cardTitle: { ...T.strong, color: B.ink },
    caption: { ...T.small, color: B.mute },
    overline: { ...T.body, color: B.mute },
    figure: { ...T.money, color: B.ink },
    unit: { ...T.body, color: B.mute },
    kv: { flexGrow: 1, flexBasis: '45%', backgroundColor: B.ground, borderRadius: 24, paddingVertical: 12, paddingHorizontal: 16, gap: 2 },
    kvLabel: { ...T.small, color: B.mute },
    kvValue: { ...T.strong, color: B.ink, fontVariant: ['tabular-nums'] },
    footerLinkText: { ...T.small, color: B.key.bg },
  } as const : {}),
});
