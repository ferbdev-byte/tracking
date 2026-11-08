import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import SalaryAdvanceList from '../components/SalaryAdvanceList';
import { Animated, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CalendarCheck, FileImage, FileText, HandCoins, Receipt } from 'lucide-react-native';
import {
  getMySalarySlips,
  SalarySlipSummary,
  formatVND,
  periodLine,
  salaryFileKind,
  SALARY_FILE_LABEL,
  LAST_SEEN_SALARY_SLIP_KEY,
} from '../api/payroll';
import { Card, Chip, ScreenHeader, chipColors } from '../components/ui';
import { theme, motionSpec } from '../theme';
import { useReduceMotion } from '../theme/motion';
import type { HubTint } from '../accounting/hub';
import { PAY_TINTS } from '../accounting/payTints';
import { hapticFeedback } from '../utils/haptics';
import { CardFooter, PayrollSection, SlipList, SlipListCopy, SlipTarget, StatusChip, fmtDate } from './PayrollListScreen';

export { LAST_SEEN_SALARY_SLIP_KEY };

const c = theme.colors;

export function SalaryCard({ item, isNew, onPress }: { item: SalarySlipSummary; isNew: boolean; onPress: () => void }) {
  const kind = salaryFileKind(item);
  const label = SALARY_FILE_LABEL[kind];
  const tone = kind === 'pdf' ? 'info' : 'mute';
  const Icon = kind === 'pdf' ? FileText : kind === 'image' ? FileImage : Receipt;
  const title = `Phiếu lương tháng ${item.month}/${item.year}`;
  const net = formatVND(item.netSalary);
  return (
    <Card variant={isNew ? 'outlined' : 'surface'} onPress={onPress} accessibilityLabel={`${title}, thực lĩnh ${net}, ${label}${isNew ? ', mới' : ''}`} accessibilityHint="Mở chi tiết phiếu lương">
      <View style={styles.body}>
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.title} numberOfLines={1}>{title}</Text>
            <Text style={styles.caption} numberOfLines={1}>{periodLine(item.periodName)}</Text>
          </View>
          <StatusChip isNew={isNew} />
        </View>
        <View style={styles.netRow}>
          <View style={styles.netText}>
            <Text style={styles.caption}>Thực lĩnh</Text>
            <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>{net}</Text>
          </View>
          <View style={styles.meta}>
            <Chip label={label} tone={tone} icon={<Icon size={12} color={chipColors[tone].fg} />} />
            {item.actualWorkDays != null ? (
              <Text style={styles.caption}>{item.actualWorkDays}{item.standardWorkDays ? `/${item.standardWorkDays}` : ''} công</Text>
            ) : null}
          </View>
        </View>
        <CardFooter left={item.salaryPublishedAt ? `Phát hành: ${fmtDate(item.salaryPublishedAt)}` : `Tháng ${item.month}/${item.year}`} />
      </View>
    </Card>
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
      <ScreenHeader
        title="Lương"
        subtitle="Chỉ phiếu của bạn, đã phát hành"
        onBack={isTabRoot ? undefined : () => { hapticFeedback.touch(); navigation.goBack(); }}
      />
      <View style={styles.tabs} accessibilityRole="tablist">
        {PAY_TABS.map(({ key, label, tint: t }) => {
          const selected = tab === key;
          return (
            <TouchableOpacity
              key={key}
              style={[styles.tab, selected && { backgroundColor: t.fg }]}
              onPress={() => { if (!selected) { hapticFeedback.selection(); setTab(key); } }}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              aria-selected={selected}
              accessibilityLabel={label + (unread[key] ? ', có phiếu mới chưa xem' : '')}
            >
              <Text style={[styles.tabText, { color: t.fg }, selected && styles.tabTextSelected]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
              {/* App v2: a red dot, not a chip, so the label keeps its room in the pill (the label above says it in words). */}
              {unread[key] ? <View style={[styles.newDot, selected && styles.newDotOn]} /> : null}
            </TouchableOpacity>
          );
        })}
      </View>
      <Animated.View style={[styles.pane, { opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [motionSpec.revealOffset, 0] }) }] }]}>
      <View style={[styles.purpose, { backgroundColor: active.tint.tile, borderColor: active.tint.border }]} testID="pay-purpose">
        <View style={[styles.purposeIcon, { backgroundColor: active.tint.bg }]}><ActiveIcon size={18} color={active.tint.fg} strokeWidth={2} /></View>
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
          renderCard={(item, isNew, onPress) => <SalaryCard item={item} isNew={isNew} onPress={onPress} />}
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
  // A pill segmented control: each part's name in its colour; the chosen part is filled with that colour, white text.
  tabs: { flexDirection: 'row', marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, padding: 4, borderRadius: theme.radius.pill, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line },
  tab: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, borderRadius: theme.radius.pill, paddingHorizontal: 6 },
  // flexShrink lets adjustsFontSizeToFit shrink a long name (large text, 360 dp) instead of running into the next tab
  tabText: { ...theme.typography.body, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  purpose: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, paddingVertical: theme.spacing.sm, paddingHorizontal: theme.spacing.s3, borderRadius: theme.radius.md, borderWidth: 1 },
  purposeIcon: { width: 32, height: 32, borderRadius: theme.radius.sm, alignItems: 'center', justifyContent: 'center' },
  purposeText: { ...theme.typography.dense, flex: 1, minWidth: 0, color: c.ink },
  tabTextSelected: { fontWeight: '700', color: c.onNavy },
  newDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.dangerText },
  newDotOn: { backgroundColor: c.onNavy },
  pane: { flex: 1 },
  hidden: { display: 'none' },
  body: { gap: theme.spacing.s3 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm },
  headText: { flex: 1, minWidth: 0 },
  title: { ...theme.typography.bodyStrong, color: c.ink },
  caption: { ...theme.typography.caption, color: c.inkMuted },
  netRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: theme.spacing.sm },
  netText: { flex: 1, minWidth: 0 },
  amount: { ...theme.typography.figure, color: c.ink },
  meta: { alignItems: 'flex-end', gap: theme.spacing.xs },
});
