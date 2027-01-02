import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import SalaryAdvanceList from '../components/SalaryAdvanceList';
import { Animated, Easing, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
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
import { Button, Card, HeroFigure, ScreenHeader } from '../components/ui';
import { theme, motionSpec, fresh, UI_KIEU } from '../theme';
import { useReduceMotion } from '../theme/motion';
import type { HubTint } from '../accounting/hub';
import { PAY_TINTS } from '../accounting/payTints';
import { hapticFeedback } from '../utils/haptics';
import { T } from '../components/look/bloom';
import { BigKey } from '../components/look/parts';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';
import { PayrollSection, SlipList, SlipListCopy, SlipTarget, fmtDate } from './PayrollListScreen';
import { salaryBreakdown } from './SalaryDetailScreen';

export { LAST_SEEN_SALARY_SLIP_KEY };

const c = theme.colors;
const KIEU_A = UI_KIEU === 'a', KIEU_B = UI_KIEU === 'b', KIEU_C = UI_KIEU === 'c', KIEU_D = UI_KIEU === 'd';
const BLOOM = KIEU_D && UI_HUONG === 'h';
// D: each weight is its own font file, so a weight stacked on a type role is drawn as a fake bold; the other looks keep theirs
const W = (w: '700' | '800') => (KIEU_D ? null : { fontWeight: w });
// B240b kiểu B: the newest slip is a solid white card (reads in sun) with cobalt marks; the other looks keep the cobalt card.
// B240c kiểu C: the forest card keeps the figure; its one action and the "MỚI" tag are dragon gold (gold only on forest).
// B270 kiểu D: the newest slip is the forest band (theme.hero, the same forest in the light and in the dark); its one action
// is ui/Button's pearl on the band (`button`/`onButton` are not drawn in D); "MỚI" is dragon gold, which D keeps for the
// dragon and for pay day.
const H = KIEU_B
  ? { bg: c.surface, on: c.ink, muted: c.inkMuted, cell: c.surfaceSunken, eye: fresh.tealTint, eyeIcon: fresh.teal, chip: fresh.tealTint, button: fresh.teal, onButton: fresh.onTeal }
  : KIEU_D
  ? { bg: theme.hero.ground, on: theme.hero.ink, muted: theme.hero.inkMuted, cell: theme.hero.chip, eye: theme.hero.chip, eyeIcon: theme.hero.ink, chip: fresh.sun, button: c.glow, onButton: c.onGlow }
  : { bg: fresh.teal, on: fresh.onTeal, muted: fresh.onTealMuted, cell: fresh.glassDark, eye: fresh.glassDark, eyeIcon: fresh.onTeal, chip: KIEU_C ? fresh.glow : fresh.onTealMuted,
    button: KIEU_C ? fresh.glow : fresh.onTeal, onButton: fresh.teal };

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
    if (reduceMotion || KIEU_D) { drift.setValue(0); return; } // D draws no circle
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(drift, { toValue: 1, duration: 2000, useNativeDriver: true, isInteraction: false }),
      Animated.timing(drift, { toValue: 0, duration: 2000, useNativeDriver: true, isInteraction: false }),
    ]));
    loop.start(); return () => loop.stop();
  }, [reduceMotion, drift]);
  return (
    <View style={styles.hero} accessibilityLabel={`${title}, thực lĩnh ${shown ? net : 'đang ẩn'}, ${label}${isNew ? ', mới' : ''}`}>
      {!KIEU_C && !KIEU_D && <Animated.View pointerEvents="none" style={[styles.heroBlob, { transform: [{ translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }] }]} />}
      <View style={styles.heroHead}>
        <View style={styles.headText}>
          <Text style={styles.heroTitle} numberOfLines={BLOOM ? 2 : 1}>{`Lương tháng ${item.month}/${item.year}`}</Text>
          <Text style={styles.heroCaption} numberOfLines={1}>{item.salaryPublishedAt ? `Phát hành: ${fmtDate(item.salaryPublishedAt)}` : periodLine(item.periodName)}</Text>
        </View>
        {isNew ? <Text style={styles.heroNew}>{KIEU_D ? 'Mới' : 'MỚI'}</Text> : null}
      </View>
      <View style={styles.heroAmountRow}>
        <View style={styles.headText}>
          <Text style={styles.heroCaption}>Thực lĩnh</Text>
          {/* Đề xuất B240: the month's pay is the screen's one big figure (one line, shrinks to fit, hidden until the eye) */}
          <HeroFigure value={shown ? net : '•••••• ₫'} color={H.on} />
        </View>
        <TouchableOpacity style={styles.eye} onPress={() => { hapticFeedback.selection(); setShown(v => !v); }}
          accessibilityRole="button" accessibilityLabel={shown ? 'Ẩn số tiền' : 'Hiện số tiền'} hitSlop={6}>
          {shown ? <EyeOff size={20} color={H.eyeIcon} /> : <Eye size={20} color={H.eyeIcon} />}
        </TouchableOpacity>
      </View>
      {KIEU_B ? <PayBars item={item} shown={shown} /> : null}
      <View style={styles.heroCells}>
        <View style={styles.heroCell}><Text style={styles.heroCellLabel}>Công thực tế</Text><Text style={styles.heroCellValue} numberOfLines={1}>{days ?? '--'}</Text></View>
        <View style={styles.heroCell}><Text style={styles.heroCellLabel}>Trạng thái</Text><Text style={styles.heroCellValue} numberOfLines={1}>Đã phát hành</Text></View>
      </View>
      {BLOOM ? (
        // H (ít màu): a glass key on the violet block, lime stays for the shift only
        <BigKey tone="plain" label="Xem chi tiết phiếu" onPress={onPress} a11y={`Xem chi tiết ${title.toLowerCase()}`} hint="Mở chi tiết phiếu lương" />
      ) : KIEU_D ? (
        // D: the tab's one pearl button, the lime pill with an ink pearl that ui/Button draws on the forest block
        <Button pearl variant="inverse" title="Xem chi tiết phiếu" onPress={onPress}
          accessibilityLabel={`Xem chi tiết ${title.toLowerCase()}`} accessibilityHint="Mở chi tiết phiếu lương" />
      ) : (
        <TouchableOpacity style={styles.heroButton} onPress={onPress} activeOpacity={0.85}
          accessibilityRole="button" accessibilityLabel={`Xem chi tiết ${title.toLowerCase()}`} accessibilityHint="Mở chi tiết phiếu lương">
          <Text style={styles.heroButtonText}>Xem chi tiết phiếu</Text>
          <ChevronRight size={18} color={H.onButton} strokeWidth={2.4} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const BAR_FILLS = [0, 1, 2, 3];
/**
 * B240b kiểu B: the slip as bars across the whole card (income, other, deductions, take-home), each measured against the
 * largest. While the amount is hidden the tracks stay empty (no proportions shown); shown, they fill one after another
 * (at once under Reduce Motion).
 */
function PayBars({ item, shown }: { item: SalarySlipSummary; shown: boolean }) {
  const b = salaryBreakdown(item);
  const rows = [
    { label: 'Thu nhập', value: b.totalIncome, color: fresh.teal },
    ...(b.totalOther ? [{ label: 'Phụ cấp khác', value: b.totalOther, color: c.successText }] : []),
    { label: 'Khấu trừ', value: b.totalDeduction, color: c.dangerText },
    { label: 'Thực lĩnh', value: b.net, color: c.ink },
  ];
  const max = Math.max(1, ...rows.map(r => Math.abs(r.value)));
  const reduceMotion = useReduceMotion();
  const fill = useRef(BAR_FILLS.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (!shown || reduceMotion) { fill.forEach(v => v.setValue(shown ? 1 : 0)); return; }
    const run = Animated.stagger(90, fill.map(v => Animated.timing(v, { toValue: 1, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver: false })));
    run.start(); return () => run.stop();
  }, [shown, reduceMotion, fill]);
  return (
    <View style={styles.bars} accessible testID="pay-bars"
      accessibilityLabel={shown ? rows.map(r => `${r.label} ${formatVND(r.value)}`).join(', ') : 'Biểu đồ lương, số tiền đang ẩn'}>
      {rows.map((r, i) => (
        <View key={r.label} style={styles.bar}>
          <View style={styles.barHead}>
            <Text style={styles.barLabel} numberOfLines={1}>{r.label}</Text>
            <Text style={styles.barValue} numberOfLines={1}>{shown ? formatVND(r.value) : '•••'}</Text>
          </View>
          <View style={styles.barTrack}>
            <Animated.View style={[styles.barFill, { backgroundColor: r.color,
              width: fill[i].interpolate({ inputRange: [0, 1], outputRange: ['0%', `${Math.round((Math.abs(r.value) / max) * 100)}%`] }) }]} />
          </View>
        </View>
      ))}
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
              <Text style={[styles.tabText, selected && styles.tabTextSelected]} numberOfLines={BLOOM ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
              {/* App v2: a red dot, not a chip, so the label keeps its room in the pill (the label above says it in words). */}
              {unread[key] ? <View style={[styles.newDot, selected && styles.newDotOn]} /> : null}
            </TouchableOpacity>
          );
        })}
      </View>
      <Animated.View style={[styles.pane, { opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [motionSpec.revealOffset, 0] }) }] }]}>
      <View style={styles.purpose} testID="pay-purpose">
        <View style={[styles.purposeIcon, { backgroundColor: BLOOM ? B.tint : active.tint.bg }]}><ActiveIcon size={16} color={BLOOM ? B.key.bg : active.tint.fg} strokeWidth={2} /></View>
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
  safeArea: { flex: 1, backgroundColor: c.screenGround },
  // Direction B (canvas B-Luong): a white pill segmented control; the chosen part filled teal with white text, the others ink.
  tabs: { flexDirection: 'row', gap: 4, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, padding: 4, borderRadius: theme.radius.pill, backgroundColor: c.surface, ...theme.shadows.card },
  tab: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, borderRadius: theme.radius.pill, paddingHorizontal: 6 },
  tabSelected: { backgroundColor: fresh.teal },
  // flexShrink lets adjustsFontSizeToFit shrink a long name (large text, 360 dp) instead of running into the next tab
  tabText: KIEU_D ? { ...theme.typography.captionBold, color: c.ink, flexShrink: 1 } : { ...theme.typography.body, fontSize: 14, fontWeight: '700', color: c.ink, flexShrink: 1 },
  // what the open part is for: one quiet line with the part's small icon, no box
  purpose: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.xs },
  purposeIcon: { width: 28, height: 28, borderRadius: KIEU_D ? 14 : 10, alignItems: 'center', justifyContent: 'center' },
  purposeText: { ...theme.typography.dense, flex: 1, minWidth: 0, color: c.inkMuted },
  tabTextSelected: { ...W('800'), color: fresh.onTeal },
  newDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.dangerText },
  newDotOn: { backgroundColor: c.onNavy },
  pane: { flex: 1 },
  hidden: { display: 'none' },
  headText: { flex: 1, minWidth: 0 },
  caption: { ...theme.typography.caption, color: c.inkMuted },
  // the newest slip: teal card 28, glass cells, white button, a soft mint circle drifting in the corner
  // B240b: kiểu A rounds the card to 32 with more room, kiểu B makes it a solid white card with a soft shadow
  // kiểu C: no blob and no shadow (it lies on the ground), a gold plate button like the one on Hôm nay's slab
  // kiểu D: the screen's main block, 36 px corners, flat on the white ground, no circle (it showed through behind the pearl button)
  hero: { borderRadius: KIEU_A || KIEU_D ? theme.radius.xl : KIEU_B || KIEU_C ? theme.radius.card : 20, backgroundColor: H.bg, padding: KIEU_A || KIEU_D ? 24 : 20, gap: KIEU_A || KIEU_D ? 16 : 14, overflow: 'hidden',
    ...(KIEU_B || KIEU_C || KIEU_D ? theme.shadows.card : theme.shadows.elevated) },
  heroBlob: { position: 'absolute', right: -30, bottom: -40, width: 150, height: 150, borderRadius: 75, backgroundColor: fresh.glowSoft },
  heroHead: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm },
  heroTitle: { ...theme.typography.bodyStrong, ...W('800'), color: H.on },
  heroCaption: { ...theme.typography.caption, color: H.muted },
  heroNew: { ...theme.typography.captionBold, ...W('800'), overflow: 'hidden', paddingHorizontal: KIEU_D ? 12 : 10, paddingVertical: KIEU_D ? 4 : 3, borderRadius: KIEU_D ? theme.radius.full : 8, backgroundColor: H.chip, color: fresh.tealDeep },
  heroAmountRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  eye: { width: 44, height: 44, borderRadius: KIEU_A || KIEU_D ? 22 : 16, backgroundColor: H.eye, alignItems: 'center', justifyContent: 'center' },
  heroCells: { flexDirection: 'row', gap: 8 },
  heroCell: { flex: 1, minWidth: 0, borderRadius: KIEU_A || KIEU_D ? 20 : 12, backgroundColor: H.cell, paddingHorizontal: KIEU_D ? 14 : 12, paddingVertical: 10, gap: 2 },
  heroCellLabel: { ...theme.typography.caption, color: H.muted },
  heroCellValue: { ...theme.typography.bodyStrong, ...W('800'), color: H.on },
  heroButton: { height: KIEU_A ? 56 : KIEU_C ? 56 : 50, borderRadius: KIEU_A ? 28 : KIEU_C ? theme.radius.control : 25, backgroundColor: H.button, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  heroButtonText: { ...theme.typography.bodyStrong, fontWeight: '800', color: H.onButton },
  // kiểu B's bars: label and amount over a full-width track
  bars: { gap: 12 },
  bar: { gap: 6 },
  barHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  barLabel: { ...theme.typography.body, color: c.inkMuted, flexShrink: 1 },
  barValue: { ...theme.typography.bodyStrong, color: c.ink, fontVariant: ['tabular-nums'] },
  barTrack: { height: 12, borderRadius: 6, backgroundColor: c.surfaceSunken, overflow: 'hidden' },
  barFill: { height: 12, borderRadius: 6 },
  // older months: short white rows with a month badge
  rowWrap: { gap: theme.spacing.s3 },
  olderTitle: { ...theme.typography.sectionTitle, color: c.ink, marginTop: theme.spacing.sm },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  monthBadge: { width: 44, height: 44, borderRadius: KIEU_D ? 22 : 15, backgroundColor: fresh.tealTint, alignItems: 'center', justifyContent: 'center' },
  // D: the badge's two lines are set in the type scale's bold files (a bare size is drawn in the system font)
  monthBadgeTop: { ...(KIEU_D ? theme.typography.captionBold : null), fontSize: 13, lineHeight: 15, ...W('800'), color: fresh.teal },
  monthBadgeNum: { ...(KIEU_D ? theme.typography.bodyStrong : null), fontSize: 16, lineHeight: 18, ...W('800'), color: fresh.teal },
  monthTitle: { ...theme.typography.bodyStrong, ...W('800'), color: c.ink },
  // hướng H (B270-2o): the same blocks round and heavy (look/bloom): the newest slip a violet field 44, its cells 28, the parts
  // switch a round plate with the action key, the older months on quiet blocks with a sky month disc; no word under 15
  ...(BLOOM ? {
    tabs: { flexDirection: 'row', gap: 6, marginHorizontal: 16, marginBottom: 10, padding: 6, borderRadius: 36, backgroundColor: B.hue.plain.bg, ...B.glass },
    // each tab as wide as its words so "Phiếu lương" is not cut on a 390 phone
    tab: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 28, paddingHorizontal: 4 },
    tabSelected: { backgroundColor: B.key.bg },
    tabText: { ...T.strong, color: B.ink, flexShrink: 1 },
    newDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: B.key.bg },
    newDotOn: { backgroundColor: B.key.on },
    tabTextSelected: { color: B.key.on },
    purposeIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    purposeText: { ...T.small, flex: 1, minWidth: 0, color: B.mute },
    caption: { ...T.small, color: B.mute },
    hero: { borderRadius: 44, backgroundColor: H.bg, padding: 24, gap: 14, overflow: 'hidden' },
    heroTitle: { ...T.title, color: H.on },
    heroCaption: { ...T.small, color: H.muted },
    heroNew: { ...T.small, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, backgroundColor: B.hue.violet.mute, color: B.hue.violet.bg },
    eye: { width: 56, height: 56, borderRadius: 28, backgroundColor: H.eye, alignItems: 'center', justifyContent: 'center' },
    heroCell: { flex: 1, minWidth: 0, borderRadius: 28, backgroundColor: H.cell, paddingHorizontal: 16, paddingVertical: 12, gap: 2 },
    heroCellLabel: { ...T.small, color: H.muted },
    heroCellValue: { ...T.strong, color: H.on },
    olderTitle: { ...T.title, color: B.ink, marginTop: 8 },
    monthBadge: { width: 60, height: 60, borderRadius: 30, backgroundColor: B.tint, alignItems: 'center', justifyContent: 'center' },
    monthBadgeTop: { ...T.small, color: B.mute },
    monthBadgeNum: { ...T.title, color: B.ink },
    monthTitle: { ...T.strong, color: B.ink },
  } as const : {}),
});
