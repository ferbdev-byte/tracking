import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { theme, UI_KIEU } from '../theme';
import { Sheet, StateView } from '../components/ui';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
// Kiểu D · Vòng Ngọc (B270-3): the sheet's ground is white, so days are mist tiles with no outline and the month arrows are round
const KIEU_D = UI_KIEU === 'd';

interface ExemptDaysModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const dmy = (iso: string) => iso.split('-').reverse().join('/');

// MS-105…111: view-only. From 11/2026 the days off are the first 4 Sundays of the month;
// choosing or removing days is closed (decision #12), so there is no action here.
export default function ExemptDaysModal({ visible, onClose }: ExemptDaysModalProps) {
  const getInitialMonth = () => {
    const d = new Date();
    const vnTime = new Date(d.getTime() + (7 * 60 + d.getTimezoneOffset()) * 60000);
    return `${vnTime.getFullYear()}-${String(vnTime.getMonth() + 1).padStart(2, '0')}`;
  };

  const [month, setMonth] = useState(getInitialMonth);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const request = useRef(0);

  const fetchExemptDays = useCallback(async (targetMonth: string) => {
    const current = ++request.current;
    setLoading(true); setError(null); setData(null);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await axios.get(`${API_URL}/api/v1/exempt-days/my?month=${targetMonth}`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 10000
      });
      if (current === request.current) setData(res.data);
    } catch (err) {
      if (current === request.current) setError(err);
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) fetchExemptDays(month);
  }, [visible, month, fetchExemptDays]);

  const handleChangeMonth = (delta: number) => {
    const [y, m] = month.split('-').map(Number);
    const next = new Date(y, m - 1 + delta, 1);
    setMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  };

  const [yearNum, monthNum] = month.split('-').map(Number);
  const legacy = data?.rule === 'LEGACY_DECLARED';
  const fallbackDates: string[] = data?.fallbackDays || [];
  const declared: any[] = data?.declaredDays || [];

  return (
    <Sheet visible={visible} onClose={onClose} title="Ngày nghỉ" closeLabel="Đóng ngày nghỉ">
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Text style={styles.caption}>Nghỉ 4 Chủ nhật đầu tháng</Text>
        <View style={styles.monthBar}>
          <TouchableOpacity onPress={() => handleChangeMonth(-1)} style={styles.navBtn} accessibilityRole="button" accessibilityLabel="Tháng trước">
            <ChevronLeft size={20} color={theme.colors.ink} />
          </TouchableOpacity>
          <View style={styles.monthCenter}>
            <Text style={styles.monthText} accessibilityLiveRegion="polite">Tháng {monthNum} / {yearNum}</Text>
            {data ? <Text style={styles.caption}>Công chuẩn: {data.standardWorkDays} công</Text> : null}
          </View>
          <TouchableOpacity onPress={() => handleChangeMonth(1)} style={styles.navBtn} accessibilityRole="button" accessibilityLabel="Tháng sau">
            <ChevronRight size={20} color={theme.colors.ink} />
          </TouchableOpacity>
        </View>

        {loading ? <StateView kind="loading" title="Đang tải dữ liệu ngày nghỉ..." skeletonRows={2} /> : null}
        {!loading && error ? <StateView kind="error" error={error} title="Không thể tải danh sách ngày nghỉ" onRetry={() => fetchExemptDays(month)} /> : null}

        {data ? <>
          <View style={styles.rule}>
            <Text style={styles.ruleText}><Text style={styles.ruleStrong}>Quy tắc tháng này: </Text>{legacy ? 'Theo ngày đã chọn (tháng cũ)' : 'Nghỉ 4 Chủ nhật đầu tháng'}</Text>
          </View>

          {declared.length > 0 ? <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Ngày nghỉ đã chọn ({declared.length})</Text>
            {declared.map((item: any) => (
              <View key={item.id} style={styles.item}>
                <Text style={styles.date}>{dmy(item.date)}</Text>
                {item.note ? <Text style={styles.value}>{item.note}</Text> : null}
                <Text style={styles.caption}>Đặt bởi: {item.createdBy?.fullName || 'Hệ thống'} • {new Date(item.createdAt).toLocaleDateString('vi-VN')}</Text>
              </View>
            ))}
          </View> : null}

          {fallbackDates.length > 0 ? <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>{legacy ? 'Ngày nghỉ bù tự động' : 'Chủ nhật nghỉ'} ({fallbackDates.length})</Text>
            <Text style={styles.caption}>{legacy ? 'Do chưa chọn đủ 2 ngày, hệ thống tự động bù bằng Chủ nhật đầu tháng' : 'Từ tháng 11/2026 nghỉ cố định 4 Chủ nhật đầu tháng; không chọn ngày nghỉ.'}</Text>
            <View style={styles.grid}>
              {fallbackDates.map((fDate: string) => (
                <View key={fDate} style={styles.kv} accessible accessibilityLabel={`Chủ nhật ${dmy(fDate)}`}>
                  <Text style={styles.date}>{dmy(fDate)}</Text>
                  <Text style={styles.caption}>Chủ nhật</Text>
                </View>
              ))}
            </View>
          </View> : null}
          <Text style={styles.caption}>Chỉ xem: không chọn hay xoá ngày nghỉ (đã đóng từ 11/2026). Công chuẩn do máy chủ trả = số ngày trong tháng − 4.</Text>
        </> : null}
      </ScrollView>
    </Sheet>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  body: { gap: theme.spacing.s3, paddingBottom: theme.spacing.md },
  caption: { ...theme.typography.caption, color: c.inkMuted },
  monthBar: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  navBtn: KIEU_D ? { width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }
    : { width: 44, height: 44, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' },
  monthCenter: { flex: 1, alignItems: 'center', gap: 2 },
  monthText: { ...theme.typography.bodyStrong, color: c.ink },
  rule: { backgroundColor: c.navyTint, borderRadius: theme.radius.card, paddingVertical: KIEU_D ? theme.spacing.s3 : 10, paddingHorizontal: KIEU_D ? theme.spacing.md : theme.spacing.s3 },
  ruleText: { ...theme.typography.body, color: c.navy },
  // D: the bold face by name, no weight stacked on the regular one
  ruleStrong: KIEU_D ? { fontFamily: theme.typography.bodyStrong.fontFamily } : { fontWeight: '600' },
  section: { gap: theme.spacing.sm },
  sectionTitle: { ...theme.typography.overline, color: c.inkMuted },
  item: KIEU_D ? { gap: 2, padding: theme.spacing.md, borderRadius: theme.radius.card, backgroundColor: c.surface }
    : { gap: 2, padding: theme.spacing.s3, borderRadius: theme.radius.card, borderWidth: 1, borderColor: c.line },
  date: { ...theme.typography.amount, color: c.ink },
  value: { ...theme.typography.body, color: c.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  kv: { width: '48%', flexGrow: 1, gap: 2, padding: KIEU_D ? theme.spacing.s3 : theme.spacing.sm, borderRadius: theme.radius.control, backgroundColor: KIEU_D ? c.surface : c.surfaceSunken },
});
