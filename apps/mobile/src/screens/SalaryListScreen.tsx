import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useEffect, useState } from 'react';
import SalaryAdvanceList from '../components/SalaryAdvanceList';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FileImage, FileText, Receipt } from 'lucide-react-native';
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
import { theme } from '../theme';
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

/**
 * M-PAY "Lương": tab `PayTab` (staff) and route `SalaryList` (Tôi › Phiếu lương, Hôm nay, push).
 * Two sub-tabs, Phiếu lương · Bảng công, both kept mounted so each carries its own "MỚI".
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

  const tabs: { key: PayTabKey; label: string }[] = [{ key: 'salary', label: 'Phiếu lương' }, { key: 'payroll', label: 'Bảng công' }, { key: 'advance', label: 'Ứng lương' }];

  return (
    <ScreenReveal><SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <ScreenHeader
        title="Lương"
        subtitle="Chỉ phiếu của bạn, đã phát hành"
        onBack={isTabRoot ? undefined : () => { hapticFeedback.touch(); navigation.goBack(); }}
      />
      <View style={styles.tabs} accessibilityRole="tablist">
        {tabs.map(({ key, label }) => {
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
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: c.canvas },
  // App v2: a pill segmented control; the chosen part is navy with white text.
  tabs: { flexDirection: 'row', marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, padding: 4, borderRadius: theme.radius.pill, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line },
  tab: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, borderRadius: theme.radius.pill, paddingHorizontal: 6 },
  tabSelected: { backgroundColor: c.navy },
  tabText: { ...theme.typography.body, fontSize: 15, fontWeight: '600', color: c.inkMuted },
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
