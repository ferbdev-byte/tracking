import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import SalaryAdvanceList from '../components/SalaryAdvanceList';
import { Animated, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CalendarCheck, ChevronRight, Eye, EyeOff, HandCoins, Receipt } from 'lucide-react-native';
import {
  getMySalarySlips,
  SalarySlipSummary,
  formatVND,
  periodLine,
  salaryFileKind,
  SALARY_FILE_LABEL,
  LAST_SEEN_SALARY_SLIP_KEY,
} from '../api/payroll';
import { Card, ScreenHeader } from '../components/ui';
import { theme, motionSpec, fresh } from '../theme';
import { useReduceMotion } from '../theme/motion';
import type { HubTint } from '../accounting/hub';
import { PAY_TINTS } from '../accounting/payTints';
import { hapticFeedback } from '../utils/haptics';
import { PayrollSection, SlipList, SlipListCopy, SlipTarget, fmtDate } from './PayrollListScreen';

export { LAST_SEEN_SALARY_SLIP_KEY };

const c = theme.colors;

const workDays = (item: SalarySlipSummary) =>
  item.actualWorkDays != null ? `${item.actualWorkDays}${item.standardWorkDays ? `/${item.standardWorkDays}` : ''} công` : null;

/**
 * Direction B (Claude Design canvas B-Luong): the newest slip is the teal card — amount hidden until the eye is pressed,
 * work days and status, one white "Xem chi tiết phiếu" button; older months are short white rows under "Các tháng trước".
 */
export function SalaryCard({ item, isNew, onPress, index = 0 }: { item: SalarySlipSummary; isNew: boolean; onPress: () => void; index?: number }) {
  if (index > 0) return <SalaryMonthRow item={item} onPress={onPress} heading={index === 1} />;
  return <SalaryHero item={item} isNew={isNew} onPress={onPress} />;
}

function SalaryHero({ item, isNew, onPress }: { item: SalarySlipSummary; isNew: boolean; onPress: () => void }) {
  const [shown, setShown] = useState(false);
  const label = SALARY_FILE_LABEL[salaryFileKind(item)];
  const title = `Phiếu lương tháng ${item.month}/${item.year}`;
  const net = formatVND(item.netSalary);
  const days = workDays(item);
  // the soft mint circle drifts 6 px up and back (4 s), at rest under Reduce Motion
  const reduceMotion = useReduceMotion();
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) { drift.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(drift, { toValue: 1, duration: 2000, useNativeDriver: true, isInteraction: false }),
      Animated.timing(drift, { toValue: 0, duration: 2000, useNativeDriver: true, isInteraction: false }),
    ]));
    loop.start(); return () => loop.stop();
  }, [reduceMotion, drift]);
  return (
    <View style={styles.hero} accessibilityLabel={`${title}, thực lĩnh ${shown ? net : 'đang ẩn'}, ${label}${isNew ? ', mới' : ''}`}>
      <Animated.View pointerEvents="none" style={[styles.heroBlob, { transform: [{ translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }] }]} />
      <View style={styles.heroHead}>
        <View style={styles.headText}>
          <Text style={styles.heroTitle} numberOfLines={1}>{`Lương tháng ${item.month}/${item.year}`}</Text>
          <Text style={styles.heroCaption} numberOfLines={1}>{item.salaryPublishedAt ? `Phát hành: ${fmtDate(item.salaryPublishedAt)}` : periodLine(item.periodName)}</Text>
        </View>
        {isNew ? <Text style={styles.heroNew}>MỚI</Text> : null}
      </View>
      <View style={styles.heroAmountRow}>
        <View style={styles.headText}>
          <Text style={styles.heroCaption}>Thực lĩnh</Text>
          <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit>{shown ? net : '•••••• ₫'}</Text>
        </View>
        <TouchableOpacity style={styles.eye} onPress={() => { hapticFeedback.selection(); setShown(v => !v); }}
          accessibilityRole="button" accessibilityLabel={shown ? 'Ẩn số tiền' : 'Hiện số tiền'} hitSlop={6}>
          {shown ? <EyeOff size={20} color={fresh.onTeal} /> : <Eye size={20} color={fresh.onTeal} />}
        </TouchableOpacity>
      </View>
      <View style={styles.heroCells}>
        <View style={styles.heroCell}><Text style={styles.heroCellLabel}>Công thực tế</Text><Text style={styles.heroCellValue} numberOfLines={1}>{days ?? '--'}</Text></View>
        <View style={styles.heroCell}><Text style={styles.heroCellLabel}>Trạng thái</Text><Text style={styles.heroCellValue} numberOfLines={1}>Đã phát hành</Text></View>
      </View>
      <TouchableOpacity style={styles.heroButton} onPress={onPress} activeOpacity={0.85}
        accessibilityRole="button" accessibilityLabel={`Xem chi tiết ${title.toLowerCase()}`} accessibilityHint="Mở chi tiết phiếu lương">
        <Text style={styles.heroButtonText}>Xem chi tiết phiếu</Text>
        <ChevronRight size={18} color={fresh.teal} strokeWidth={2.4} />
      </TouchableOpacity>
    </View>
  );
}

function SalaryMonthRow({ item, onPress, heading }: { item: SalarySlipSummary; onPress: () => void; heading: boolean }) {
  const label = SALARY_FILE_LABEL[salaryFileKind(item)];
  const title = `Phiếu lương tháng ${item.month}/${item.year}`;
  const days = workDays(item);
  return (
    <View style={styles.rowWrap}>
      {heading ? <Text style={styles.olderTitle} accessibilityRole="header">Các tháng trước</Text> : null}
      <Card onPress={onPress} padding="s3" accessibilityLabel={`${title}${days ? `, ${days}` : ''}, ${label}`} accessibilityHint="Mở chi tiết phiếu lương">
        <View style={styles.monthRow}>
          <View style={styles.monthBadge}><Text style={styles.monthBadgeTop}>TH</Text><Text style={styles.monthBadgeNum}>{item.month}</Text></View>
          <View style={styles.headText}>
            <Text style={styles.monthTitle} numberOfLines={1}>{`Tháng ${item.month}/${item.year}`}</Text>
            <Text style={styles.caption} numberOfLines={1}>{[days, 'đã phát hành'].filter(Boolean).join(' · ')}</Text>
          </View>
          <ChevronRight size={18} color={c.inkMuted} />
        </View>
      </Card>
    </View>
  );
}

const SALARY_COPY: SlipListCopy = {
  loading: 'Đang tải danh sách phiếu lương...',
  emptyTitle: 'Chưa có phiếu lương',
  emptyBody: 'Phiếu lương hàng tháng sẽ xuất hiện tại đây ngay khi kế toán phát hành.',
  errorTitle: 'Không tải được danh sách phiếu lương',
  refreshLabel: 'Làm mới danh sách phiếu lương',
};

type PayTabKey = 'salary' | 'payroll' | 'advance';
/** `advanceId`: the salary advance a notification is about (highlighted on the "Ứng lương" tab). */
export type SalaryListParams = SlipTarget & { tab?: PayTabKey; advanceId?: string };

type Glyph = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
/** The three parts of Lương, each in its web colour (accounting/payTints.ts) with one line saying what it is for. */
export const PAY_TABS: { key: PayTabKey; label: string; purpose: string; Icon: Glyph; tint: HubTint }[] = [
  { key: 'salary', label: 'Phiếu lương', purpose: 'Số tiền thực lĩnh của bạn mỗi tháng', Icon: Receipt, tint: PAY_TINTS.salary },
  { key: 'payroll', label: 'Bảng công', purpose: 'Ngày công, ngày nghỉ, tăng ca mỗi kỳ lương', Icon: CalendarCheck, tint: PAY_TINTS.payroll },
  { key: 'advance', label: 'Ứng lương', purpose: 'Khoản bạn ứng trước, sẽ trừ vào phiếu lương', Icon: HandCoins, tint: PAY_TINTS.advance },
];

/**
 * M-PAY "Lương": tab `PayTab` (staff) and route `SalaryList` (Tôi › Phiếu lương, Hôm nay, push).
 * Three sub-tabs, Phiếu lương · Bảng công · Ứng lương; the first two stay mounted so each carries its own "MỚI".
 * Optional params `{ tab, slipId | month+year, notificationId }` open that slip once the list loads.
 */
export default function SalaryListScreen({ navigation, route }: any) {
  const params: SalaryListParams = route?.params || {};
  const isTabRoot = route?.name === 'PayTab';
  const [tab, setTab] = useState<PayTabKey>(params.tab === 'payroll' ? 'payroll' : params.tab === 'advance' ? 'advance' : 'salary');
  // a notification opened while this screen is already mounted brings its tab forward
  useEffect(() => { if (params.tab) setTab(params.tab); }, [params.tab, params.advanceId]);
  const [unread, setUnread] = useState<Record<PayTabKey, boolean>>({ salary: false, payroll: false, advance: false });
  const onSalaryNew = useCallback((v: boolean) => setUnread(u => (u.salary === v ? u : { ...u, salary: v })), []);
  const onPayrollNew = useCallback((v: boolean) => setUnread(u => (u.payroll === v ? u : { ...u, payroll: v })), []);
  const target = params.tab === 'payroll' ? 'payroll' : 'salary';
  const active = PAY_TABS.find(p => p.key === tab) ?? PAY_TABS[0];
  const ActiveIcon = active.Icon;

  // Switching part plays the same short rise as opening the screen (ScreenReveal plays the first one); none under reduced motion.
  const reduceMotion = useReduceMotion();
  const rise = useRef(new Animated.Value(1)).current;
  const firstTab = useRef(true);
  useEffect(() => {
    if (firstTab.current) { firstTab.current = false; return; }
    if (reduceMotion) { rise.setValue(1); return; }
    rise.setValue(0);
    const animation = Animated.timing(rise, { toValue: 1, duration: motionSpec.revealDuration, useNativeDriver: true, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [tab, reduceMotion, rise]);

  return (
    <ScreenReveal><SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <ScreenHeader guide="SalaryList"
        title="Lương"
        subtitle="Chỉ phiếu của bạn, đã phát hành"
        onBack={isTabRoot ? undefined : () => { hapticFeedback.touch(); navigation.goBack(); }}
      />
      <View style={styles.tabs} accessibilityRole="tablist">
        {PAY_TABS.map(({ key, label }) => {
          const selected = tab === key;
          return (
            <TouchableOpacity
              key={key}
              style={[styles.tab, selected && styles.tabSelected]}
              onPress={() => { if (!selected) { hapticFeedback.selection(); setTab(key); } }}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              aria-selected={selected}
              accessibilityLabel={label + (unread[key] ? ', có phiếu mới chưa xem' : '')}
            >
              <Text style={[styles.tabText, selected && styles.tabTextSelected]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
              {/* App v2: a red dot, not a chip, so the label keeps its room in the pill (the label above says it in words). */}
              {unread[key] ? <View style={[styles.newDot, selected && styles.newDotOn]} /> : null}
            </TouchableOpacity>
          );
        })}
      </View>
      <Animated.View style={[styles.pane, { opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [motionSpec.revealOffset, 0] }) }] }]}>
      <View style={styles.purpose} testID="pay-purpose">
        <View style={[styles.purposeIcon, { backgroundColor: active.tint.bg }]}><ActiveIcon size={16} color={active.tint.fg} strokeWidth={2} /></View>
        <Text style={styles.purposeText} accessibilityLiveRegion="polite">{active.purpose}</Text>
      </View>
      <View style={[styles.pane, tab !== 'salary' && styles.hidden]}>
        <SlipList<SalarySlipSummary>
          load={getMySalarySlips}
          seenKey={LAST_SEEN_SALARY_SLIP_KEY}
          detailRoute="SalaryDetail"
          navigation={navigation}
          params={target === 'salary' ? params : null}
          copy={SALARY_COPY}
          onNewChange={onSalaryNew}
          renderCard={(item, isNew, onPress, index) => <SalaryCard item={item} isNew={isNew} onPress={onPress} index={index} />}
        />
      </View>
      <View style={[styles.pane, tab !== 'payroll' && styles.hidden]}>
        <PayrollSection navigation={navigation} params={target === 'payroll' ? params : null} title="Bảng công của tôi" onNewChange={onPayrollNew} />
      </View>
      <View style={[styles.pane, tab !== 'advance' && styles.hidden]}>
        {tab === 'advance' ? <SalaryAdvanceList focusId={params.advanceId ?? null} /> : null}
      </View>
      </Animated.View>
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: c.canvas },
  // Direction B (canvas B-Luong): a white pill segmented control; the chosen part filled teal with white text, the others ink.
  tabs: { flexDirection: 'row', gap: 4, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, padding: 4, borderRadius: theme.radius.pill, backgroundColor: c.surface, ...theme.shadows.card },
  tab: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, borderRadius: theme.radius.pill, paddingHorizontal: 6 },
  tabSelected: { backgroundColor: fresh.teal },
  // flexShrink lets adjustsFontSizeToFit shrink a long name (large text, 360 dp) instead of running into the next tab
  tabText: { ...theme.typography.body, fontSize: 14, fontWeight: '700', color: c.ink, flexShrink: 1 },
  // what the open part is for: one quiet line with the part's small icon, no box
  purpose: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.xs },
  purposeIcon: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  purposeText: { ...theme.typography.dense, flex: 1, minWidth: 0, color: c.inkMuted },
  tabTextSelected: { fontWeight: '800', color: fresh.onTeal },
  newDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.dangerText },
  newDotOn: { backgroundColor: c.onNavy },
  pane: { flex: 1 },
  hidden: { display: 'none' },
  headText: { flex: 1, minWidth: 0 },
  caption: { ...theme.typography.caption, color: c.inkMuted },
  // the newest slip: teal card 28, glass cells, white button, a soft mint circle drifting in the corner
  hero: { borderRadius: 20, backgroundColor: fresh.teal, padding: 20, gap: 14, overflow: 'hidden', ...theme.shadows.elevated },
  heroBlob: { position: 'absolute', right: -30, bottom: -40, width: 150, height: 150, borderRadius: 75, backgroundColor: fresh.glowSoft },
  heroHead: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm },
  heroTitle: { ...theme.typography.bodyStrong, fontWeight: '800', color: fresh.onTeal },
  heroCaption: { ...theme.typography.caption, color: fresh.onTealMuted },
  heroNew: { ...theme.typography.captionBold, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8, backgroundColor: fresh.onTealMuted, color: fresh.tealDeep },
  heroAmountRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  heroAmount: { ...theme.typography.figureLg, fontSize: 32, lineHeight: 40, color: fresh.onTeal, fontVariant: ['tabular-nums'] },
  eye: { width: 44, height: 44, borderRadius: 16, backgroundColor: fresh.glassDark, alignItems: 'center', justifyContent: 'center' },
  heroCells: { flexDirection: 'row', gap: 8 },
  heroCell: { flex: 1, minWidth: 0, borderRadius: 12, backgroundColor: fresh.glassDark, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  heroCellLabel: { ...theme.typography.caption, color: fresh.onTealMuted },
  heroCellValue: { ...theme.typography.bodyStrong, fontWeight: '800', color: fresh.onTeal },
  heroButton: { height: 50, borderRadius: 25, backgroundColor: fresh.onTeal, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  heroButtonText: { ...theme.typography.bodyStrong, fontWeight: '800', color: fresh.teal },
  // older months: short white rows with a month badge
  rowWrap: { gap: theme.spacing.s3 },
  olderTitle: { ...theme.typography.sectionTitle, color: c.ink, marginTop: theme.spacing.sm },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  monthBadge: { width: 44, height: 44, borderRadius: 15, backgroundColor: fresh.tealTint, alignItems: 'center', justifyContent: 'center' },
  monthBadgeTop: { fontSize: 13, lineHeight: 15, fontWeight: '800', color: fresh.teal },
  monthBadgeNum: { fontSize: 16, lineHeight: 18, fontWeight: '800', color: fresh.teal },
  monthTitle: { ...theme.typography.bodyStrong, fontWeight: '800', color: c.ink },
});
