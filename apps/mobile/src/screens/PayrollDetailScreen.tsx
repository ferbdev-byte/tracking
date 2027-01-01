import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RefreshCw } from 'lucide-react-native';
import {
  getMyPayrollSlipDetail,
  getMyPayrollSlips,
  markNotificationRead,
  rememberSeenSlip,
  periodLine,
  PayrollSlipDetail,
  LAST_SEEN_PAYROLL_SLIP_KEY,
} from '../api/payroll';
import { Card, ScreenHeader, StateView, errorStatus } from '../components/ui';
import { theme, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { T } from '../components/look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';
import { Kv, PayBlock, PayIconButton, StatusChip, days, fmtDate, isOffline, payErrorState } from './PayrollListScreen';

const c = theme.colors;
const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270)
const BLOOM = KIEU_D && UI_HUONG === 'h';

/** Body of a loaded timesheet (no money: MP-082). */
export function PayrollDetailBody({ slip }: { slip: PayrollSlipDetail }) {
  const paid = slip.effectiveWorkDays != null ? String(slip.effectiveWorkDays) : '--';
  return (
    <View style={styles.stack}>
      <Card style={BLOOM ? styles.hLead : undefined} padding={BLOOM ? 'xl' : undefined}>
        <View style={styles.cardBody}>
          <View style={styles.head}>
            <View style={styles.headText}>
              <Text style={[styles.title, BLOOM && styles.hOn]} numberOfLines={KIEU_D ? 2 : 1}>Bảng công tháng {slip.month}/{slip.year}</Text>
              <Text style={[styles.caption, BLOOM && styles.hMute]} numberOfLines={1}>{periodLine(slip.periodName)}</Text>
            </View>
            <StatusChip isNew={false} />
          </View>
          <View>
            <Text style={[styles.overline, BLOOM && styles.hMute]}>{KIEU_D ? 'Công tính trong tháng' : 'CÔNG TÍNH TRONG THÁNG'}</Text>
            <Text style={[styles.figure, BLOOM && styles.hOn]}>{paid}<Text style={[styles.unit, BLOOM && styles.hMute]}> công</Text></Text>
            <Text style={[styles.caption, BLOOM && styles.hMute]}>min(công thực tế, công chuẩn)</Text>
          </View>
          {slip.publishedAt ? <Text style={[styles.caption, BLOOM && styles.hMute]}>Ngày phát hành: {fmtDate(slip.publishedAt)}</Text> : null}
        </View>
      </Card>

      <PayBlock title="Thông tin công & Giờ làm">
        <View style={styles.grid}>
          <Kv label="Công chuẩn" value={days(slip.standardWorkDays)} />
          <Kv label="Công thực tế" value={days(slip.actualWorkDays)} />
          <Kv label="Công tính" value={days(slip.effectiveWorkDays)} />
          <Kv label="Tăng ca" value={`${slip.overtimeHours ?? 0} giờ`} tone="ok" />
        </View>
        {slip.isOverStandard ? (
          <Text style={styles.note}>Bạn đã hoàn thành đủ công chuẩn. Phần vượt ({slip.overDays} ngày) được ghi nhận vào giờ tăng ca.</Text>
        ) : null}
      </PayBlock>

      <PayBlock title="Thời gian nghỉ trong tháng">
        <View style={styles.grid}>
          <Kv label="Số ngày nghỉ" value={`${slip.leaveDays ?? 0} ngày`} tone="warn" />
          <Kv label="Số giờ nghỉ" value={`${slip.leaveHours ?? 0} giờ`} tone="warn" />
        </View>
        <Text style={styles.caption}>Số ngày và giờ nghỉ theo ghi nhận bảng chấm công trong tháng.</Text>
      </PayBlock>

      {slip.note ? (
        <PayBlock title="Ghi chú từ quản trị">
          <Text style={styles.text}>{slip.note}</Text>
        </PayBlock>
      ) : null}
    </View>
  );
}

/**
 * Route `PayrollDetail` — params `{ slipId, latest?, notificationId? }`. `latest` comes from the list;
 * without it (push / Hôm nay deep link) the newest slip is looked up so only the newest clears "MỚI".
 */
export default function PayrollDetailScreen({ route, navigation }: any) {
  const { slipId, notificationId, latest } = route?.params || {};
  const [slip, setSlip] = useState<PayrollSlipDetail | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [failure, setFailure] = useState<{ error?: unknown; offline?: boolean; title?: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const marked = useRef(false);

  const fetchDetail = useCallback(async () => {
    if (!slipId) {
      setFailure({ title: 'Thiếu mã bảng công' });
      setStatus('error');
      return;
    }
    try {
      const data = await getMyPayrollSlipDetail(slipId);
      if (!data) {
        setFailure({ title: 'Không tìm thấy bảng công' });
        setStatus('error');
        return;
      }
      setSlip(data);
      setFailure(null);
      setStatus('ready');
      if (!marked.current) {
        marked.current = true;
        const newest = latest === true ? slipId : latest === false ? null : (await getMyPayrollSlips().catch(() => []))[0]?.id;
        await rememberSeenSlip(LAST_SEEN_PAYROLL_SLIP_KEY, slipId, newest);
        if (notificationId) markNotificationRead(notificationId).catch(() => {});
      }
    } catch (error) {
      if (__DEV__) console.warn('[PayrollDetail] Error fetching slip:', error);
      setFailure({ error, offline: await isOffline() });
      setStatus('error');
    } finally {
      setRefreshing(false);
    }
  }, [slipId, notificationId, latest]);

  useEffect(() => { void fetchDetail(); }, [fetchDetail]);

  const refresh = () => { hapticFeedback.touch(); setRefreshing(true); void fetchDetail(); };
  const state = failure?.title ? { kind: 'error' as const, title: failure.title } : payErrorState(failure?.error, !!failure?.offline, 'Không thể tải chi tiết bảng công');

  return (
    <ScreenReveal><SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <ScreenHeader guide="PayrollDetail"
        title="Chi tiết bảng công"
        subtitle={slip ? `Bảng công tháng ${slip.month}/${slip.year}` : undefined}
        onBack={() => { hapticFeedback.touch(); navigation.goBack(); }}
        right={<PayIconButton icon={<RefreshCw size={20} color={c.ink} />} label="Làm mới chi tiết bảng công" onPress={refresh} />}
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.navy} colors={[c.navy]} />}
      >
        <Text style={styles.caption}>Kéo xuống để làm mới</Text>
        {status === 'loading' ? (
          <StateView kind="loading" title="Đang tải chi tiết bảng công..." skeletonRows={5} />
        ) : status === 'error' || !slip ? (
          <StateView
            {...state}
            onRetry={() => { setStatus('loading'); void fetchDetail(); }}
            action={errorStatus(failure?.error) === 404 ? { label: 'Về danh sách bảng công', onPress: () => navigation.navigate('PayrollList') } : undefined}
          />
        ) : (
          <PayrollDetailBody slip={slip} />
        )}
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: c.screenGround },
  scroll: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.xxl, gap: theme.spacing.s3 },
  stack: { gap: KIEU_D ? theme.spacing.md : theme.spacing.s3 },
  cardBody: { gap: theme.spacing.s3 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm },
  headText: { flex: 1, minWidth: 0 },
  title: { ...theme.typography.bodyStrong, color: c.ink },
  text: { ...theme.typography.body, color: c.ink },
  caption: { ...theme.typography.caption, color: c.inkMuted },
  overline: { ...theme.typography.overline, color: c.inkMuted },
  figure: { ...theme.typography.figureLg, color: c.ink },
  unit: { ...theme.typography.body, color: c.inkMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  note: { ...theme.typography.body, color: c.ink, backgroundColor: c.navyTint, borderRadius: theme.radius.sm, padding: KIEU_D ? theme.spacing.s3 : theme.spacing.sm },
  hLead: {},
  hOn: {},
  hMute: {},
  // hướng H (B270-2o): the month's count on a violet field round 44, the count huge; the blocks under it quiet (PayBlock);
  // the over-standard note a sun block; no word under 15
  ...(BLOOM ? {
    stack: { gap: 16 },
    cardBody: { gap: 14 },
    // the state label above the month so the title is not cut beside it
    head: { flexDirection: 'column-reverse', alignItems: 'flex-start', gap: 10 },
    headText: { alignSelf: 'stretch', minWidth: 0 },
    title: { ...T.title, color: B.ink },
    text: { ...T.body, color: B.ink },
    caption: { ...T.small, color: B.mute },
    overline: { ...T.body, color: B.mute },
    figure: { ...T.huge, color: B.ink },
    unit: { ...T.title, color: B.mute },
    note: { ...T.body, color: B.ink, backgroundColor: B.tint, borderRadius: 24, padding: 16, overflow: 'hidden' },
    hLead: { borderRadius: 44, backgroundColor: B.hue.violet.bg },
    hOn: { color: B.hue.violet.on },
    hMute: { color: B.hue.violet.mute },
  } as const : {}),
});
