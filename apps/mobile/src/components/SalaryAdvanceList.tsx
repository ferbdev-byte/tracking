import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Card, Chip, StateView } from './ui';
import { theme, TAB_BAR_HEIGHT, UI_KIEU } from '../theme';
import { getMySalaryAdvances, advanceStateText, formatDong, dayLabel, MySalaryAdvance } from '../api/salaryAdvance';

const c = theme.colors;
const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270)

/**
 * "Ứng lương" on the phone: the employee's own salary advances (amount, date, state, payroll period), newest first.
 * Opened from the Lương tab or from a notification, which passes `focusId` to highlight the advance it is about.
 */
export default function SalaryAdvanceList({ focusId }: { focusId?: string | null }) {
  const [list, setList] = useState<MySalaryAdvance[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    try { setList(await getMySalaryAdvances()); setError(null); } catch (e) { setError(e); setList((l) => l || []); } finally { setRefreshing(false); }
  }, []);
  useEffect(() => { void load(); }, [load, focusId]);

  if (list === null) return <StateView kind="loading" title="Đang tải ứng lương…" style={styles.state} />;
  if (error && !list.length) return <StateView kind="error" error={error} onRetry={() => { setList(null); void load(); }} style={styles.state} />;
  if (!list.length) return <StateView kind="empty" title="Chưa có khoản ứng lương" message="Khi kế toán ghi nhận ứng lương cho bạn, khoản đó hiện ở đây và bạn nhận thông báo." style={styles.state} />;
  return (
    <ScrollView contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
      {list.map((a) => {
        const st = advanceStateText(a.state);
        const focused = a.id === focusId;
        // D: the wide figure and the state chip fill the row, so the date line takes the card's full width under them
        const meta = <Text style={styles.caption}>Ngày ứng {dayLabel(a.advanceDate)}{a.payrollPeriodName ? ` · ${a.payrollPeriodName}` : ''}</Text>;
        return (
          <Card key={a.id} variant={focused ? 'outlined' : 'surface'} accessibilityLabel={`Ứng lương ${formatDong(a.amount)}, ngày ${dayLabel(a.advanceDate)}, ${st.label}`}>
            <View style={styles.row}>
              <View style={styles.text}>
                <Text style={styles.amount}>{formatDong(a.amount)}</Text>
                {KIEU_D ? null : meta}
              </View>
              <Chip label={st.label} tone={st.tone} />
            </View>
            {KIEU_D ? meta : null}
            <Text style={styles.detail}>{st.detail}</Text>
          </Card>
        );
      })}
      <Text style={styles.note}>Khoản đã ghi chuyển khoản được trừ vào phiếu lương của tháng, mỗi khoản chỉ trừ một lần.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // the same side margins as the cards and the Lương purpose line above (it touched the screen edges)
  state: { margin: theme.spacing.md, marginTop: 0 },
  list:{ padding: theme.spacing.md, paddingBottom: TAB_BAR_HEIGHT + theme.spacing.md, gap: theme.spacing.s3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3 },
  text: { flex: 1, minWidth: 0 },
  // kiểu D (B270): money in a card is the figure role, its digits in even columns from card to card
  amount: { ...(KIEU_D ? theme.typography.figure : theme.typography.sectionTitle), color: c.ink },
  caption: { ...theme.typography.caption, color: c.inkMuted, ...(KIEU_D ? { marginTop: theme.spacing.xs } : null) },
  detail: { ...theme.typography.caption, color: c.inkMuted, marginTop: theme.spacing.xs },
  note: { ...theme.typography.caption, color: c.inkSubtle, textAlign: 'center', marginTop: theme.spacing.s3 },
});
