import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Image, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RefreshCw, CalendarCheck, CalendarDays, FileText, ChevronRight, Search } from 'lucide-react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { getAuthToken } from '../services/TokenStorage';
import { theme, TAB_BAR_HEIGHT } from '../theme';
import { Card, Chip, ChipTone, ScreenHeader, Sheet, StateView, Skeleton, errorStatus } from '../components/ui';
import { formatVnTime } from '../components/DatePickerModal';
import { StaffDirectory } from './StaffScreen';
import { approvalQueue } from './LeaveScreen';
import { hapticFeedback } from '../utils/haptics';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';

interface EmployeeItem {
  id: string;
  name: string;
  username: string;
  fullName?: string;
  avatarUrl?: string;
  department?: string;
  team?: string;
  status: string;
  trackingStatus: string;
  trackingStatusLabel: string;
  isLocationStale: boolean;
  secondsSinceLastGps: number | null;
  lastSeen?: string;
  checkinCountToday?: number;
  lastCheckinTime?: string | null;
}

// Server statuses (packages/shared-types status.ts + tracking-history.controller privacy states).
// Privacy / afternoon-confirmation states are their own group — never folded into "Chưa vào ca".
export const PRIVACY_STATUSES = ['PRIVACY_PAUSED', 'AFTERNOON_PENDING', 'GPS_PENDING'];
const STATUS_VIEW: Record<string, { label: string; tone: ChipTone }> = {
  LIVE: { label: 'Trực tuyến', tone: 'ok' },
  RECENT: { label: 'Vừa cập nhật', tone: 'ok' },
  GPS_STALE_HEARTBEAT_RECENT: { label: 'Thiết bị vẫn gửi tín hiệu', tone: 'warn' },
  STALE: { label: 'Tín hiệu cũ', tone: 'warn' },
  OFFLINE: { label: 'Mất tín hiệu', tone: 'danger' },
  NOT_TRACKING: { label: 'Chưa có tín hiệu GPS', tone: 'warn' },
  GPS_PENDING: { label: 'Chờ điểm GPS mới', tone: 'info' },
  PRIVACY_PAUSED: { label: 'Tạm dừng để bảo vệ riêng tư', tone: 'info' },
  AFTERNOON_PENDING: { label: 'Chưa xác nhận làm việc', tone: 'info' },
  NOT_STARTED: { label: 'Chưa bắt đầu ca', tone: 'mute' },
};

/** Chip for an employee: the server's own Vietnamese label, tone by status group. */
export function employeeStatusChip(emp: Pick<EmployeeItem, 'trackingStatus' | 'trackingStatusLabel' | 'isLocationStale'>): { label: string; tone: ChipTone } {
  const known = STATUS_VIEW[emp.trackingStatus];
  const label = emp.trackingStatusLabel || known?.label || 'Chưa bắt đầu ca';
  // "OFFLINE" is also "Đã kết thúc ca" (shift ended) — neutral, not an alarm.
  if (emp.trackingStatus === 'OFFLINE' && label === 'Đã kết thúc ca') return { label, tone: 'mute' };
  return { label, tone: known?.tone || (emp.isLocationStale ? 'warn' : 'mute') };
}

export const isPrivacyHidden = (emp: Pick<EmployeeItem, 'trackingStatus'>) => PRIVACY_STATUSES.includes(emp.trackingStatus);

export function filterEmployees(list: EmployeeItem[], query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter(e => [e.fullName, e.name, e.username, e.department, e.team].some(v => v && String(v).toLowerCase().includes(q)));
}

const unitOf = (emp: EmployeeItem) => `${emp.department || 'Chưa phân ban'}${emp.team ? ` • ${emp.team}` : ''}`;
const PRIVACY_NOTE = 'Vị trí bị ẩn trước 07:30, trong 11:30–13:00 và sau 17:30 (trừ ca tăng ca tới 22:00). Màn này không hiện vị trí.';

export function EmployeeCard({ emp, onPress }: { emp: EmployeeItem; onPress: () => void }) {
  const chip = employeeStatusChip(emp);
  const name = emp.fullName || emp.name || emp.username;
  const last = formatVnTime(emp.lastCheckinTime);
  return (
    <Card onPress={onPress} accessibilityLabel={`${name}, ${chip.label}, check-in hôm nay ${emp.checkinCountToday || 0}, gần nhất ${last}`} accessibilityHint="Mở chi tiết nhân viên">
      <View style={styles.empHeader}>
        <View style={styles.avatar}>
          {emp.avatarUrl ? (
            <Image key={emp.avatarUrl} source={{ uri: emp.avatarUrl }} style={styles.avatarImg} />
          ) : (
            <Text style={styles.avatarText}>{(emp.fullName || emp.username || '?').charAt(0).toUpperCase()}</Text>
          )}
        </View>
        <View style={styles.empMeta}>
          <Text style={styles.empName}>{name}</Text>
          <Text style={styles.empDept}>{unitOf(emp)}</Text>
        </View>
        <Chip label={chip.label} tone={chip.tone} style={styles.empChip} />
      </View>
      <View style={styles.empFooter}>
        <Text style={styles.empData}>Check-in hôm nay: <Text style={styles.empDataVal}>{emp.checkinCountToday || 0}</Text></Text>
        <Text style={styles.empData}>Gần nhất: <Text style={styles.empDataVal}>{last}</Text></Text>
      </View>
    </Card>
  );
}

export default function ManagerDashboardScreen({ navigation }: any) {
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [me, setMe] = useState<{ id: string | null; role: string | null }>({ id: null, role: null });
  const [pendingLeaves, setPendingLeaves] = useState<number | null>(null);
  const [segment, setSegment] = useState<'monitor' | 'directory'>('monitor');
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<EmployeeItem | null>(null);
  const meRef = useRef<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setErrorMessage(null);
      setDenied(false);
      const token = await getAuthToken();
      if (!token) return;

      const [empRes, dashRes] = await Promise.all([
        axios.get(`${API_URL}/api/v1/admin/employees`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`${API_URL}/api/v1/admin/dashboard`, { headers: { Authorization: `Bearer ${token}` } })
      ]);

      setEmployees(Array.isArray(empRes.data) ? empRes.data : []);
      setStats(dashRes.data || {});
      setUpdatedAt(formatVnTime(Date.now()));
    } catch (err: any) {
      if (err.response?.status === 403) { setDenied(true); setErrorMessage('Không có quyền truy cập dữ liệu quản lý.'); }
      else if (!err.response) setErrorMessage('Không thể kết nối đến máy chủ.');
      else if (err.response?.status === 429) setErrorMessage('Máy chủ đang bận, vui lòng thử lại sau ít phút.');
      else setErrorMessage('Đã xảy ra sự cố khi tải dữ liệu đội ngũ.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Count for the "Duyệt nghỉ phép" shortcut (same GET /leaves the leave screen uses); refreshed on focus.
  const fetchPendingLeaves = useCallback(async () => {
    try {
      if (!meRef.current) {
        const raw = await AsyncStorage.getItem('user');
        const u = raw ? JSON.parse(raw) : null;
        meRef.current = u?.id || null;
        setMe({ id: u?.id || null, role: u?.role ? String(u.role).toUpperCase() : null });
      }
      const token = await getAuthToken();
      if (!token) return;
      const res = await axios.get(`${API_URL}/api/v1/leaves`, { headers: { Authorization: `Bearer ${token}` }, timeout: 60000 });
      setPendingLeaves(approvalQueue(res.data?.data || [], meRef.current).length);
    } catch (e) {
      setPendingLeaves(errorStatus(e) === 403 ? 0 : null);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);
  useFocusEffect(useCallback(() => { fetchPendingLeaves(); }, [fetchPendingLeaves]));

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
    fetchPendingLeaves();
  };

  const go = (route: string, params?: object) => { hapticFeedback.touch(); navigation.navigate(route, params); };
  const scopeText = me.role === 'MANAGER' ? 'phòng/đội được gán' : 'toàn tổ chức';
  const privacyCount = employees.filter(isPrivacyHidden).length;
  const shown = filterEmployees(employees, query);

  const refreshButton = (
    <TouchableOpacity onPress={onRefresh} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Làm mới dữ liệu giám sát">
      <RefreshCw size={20} color={theme.colors.ink} />
    </TouchableOpacity>
  );

  const shortcut = (label: string, sub: string | null, Icon: any, onPress: () => void) => (
    <TouchableOpacity key={label} style={styles.shortcut} onPress={onPress} accessibilityRole="button" accessibilityLabel={sub ? `${label}, ${sub}` : label}>
      <Icon size={20} color={theme.colors.navy} />
      <View style={{ flex: 1 }}>
        <Text style={styles.shortcutText}>{label}</Text>
        {sub ? <Text style={styles.hint}>{sub}</Text> : null}
      </View>
      <ChevronRight size={18} color={theme.colors.inkSubtle} />
    </TouchableOpacity>
  );

  const top = (
    <View style={{ gap: theme.spacing.s3 }}>
      <Card padding="xs">
        {shortcut('Duyệt nghỉ phép', pendingLeaves === null ? null : `${pendingLeaves} chờ duyệt`, CalendarCheck, () => go('LeaveScreen', { tab: 'approve' }))}
        {shortcut('Nghỉ phép của tôi', null, CalendarDays, () => go('LeaveScreen', { tab: 'mine' }))}
        {shortcut('Báo cáo ngày', null, FileText, () => go('ReportScreen'))}
      </Card>
      <View style={styles.seg} accessibilityRole="tablist">
        {([['monitor', 'Giám sát'], ['directory', 'Danh bạ']] as const).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.segItem, segment === key && styles.segItemOn]}
            onPress={() => { hapticFeedback.selection(); setSegment(key); }}
            accessibilityRole="tab"
            accessibilityState={{ selected: segment === key }}
            aria-selected={segment === key}
          >
            <Text style={[styles.segText, segment === key && styles.segTextOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const metric = (label: string, value: number, note?: string) => (
    <View key={label} style={styles.metricCard} accessible accessibilityLabel={`${label}: ${value}${note ? `. ${note}` : ''}`}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
      {note ? <Text style={styles.metricNote}>{note}</Text> : null}
    </View>
  );

  const goHome = () => navigation.navigate('HomeTab');

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScreenHeader title="Đội" subtitle={`Giám sát đội ngũ · ${scopeText}`} right={segment === 'monitor' ? refreshButton : undefined} />

      {segment === 'directory' ? (
        <StaffDirectory header={top} onLeave={goHome} leaveLabel="Quay lại Hôm nay" />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.navy} />}
        >
          {top}

          {denied ? (
            <StateView kind="noPermission" message={errorMessage || undefined} action={{ label: 'Quay lại Hôm nay', onPress: goHome }} />
          ) : errorMessage ? (
            <StateView
              kind="error"
              title="Không tải được dữ liệu đội ngũ"
              message={`${errorMessage}${employees.length ? ' Đang hiện số liệu lần tải trước.' : ''}`}
              onRetry={onRefresh}
            />
          ) : null}

          {!denied ? (
            <>
              <View style={styles.sectionHeaderWrap}>
                <Text style={styles.sectionHeader} accessibilityRole="header">Hôm nay</Text>
                {updatedAt ? <Text style={styles.hint}>Cập nhật {updatedAt} (giờ VN)</Text> : null}
              </View>
              {loading && !stats ? (
                <StateView kind="loading" title="Đang tải số liệu…" />
              ) : (
                <View style={styles.metricGrid}>
                  {metric('Tổng nhân sự', stats?.totalEmployees || employees.length)}
                  {metric('Đã vào ca', stats?.checkedIn || stats?.working || 0)}
                  {metric('Tín hiệu cũ', stats?.staleCount || stats?.idle || 0)}
                  {metric('Chưa vào ca', stats?.notCheckedIn || stats?.offline || 0)}
                  {metric('Vị trí đang ẩn', privacyCount, 'Riêng tư hoặc chờ xác nhận chiều — không tính là "Chưa vào ca"')}
                </View>
              )}
              <Text style={styles.hint}>{PRIVACY_NOTE}</Text>

              <View style={styles.sectionHeaderWrap}>
                <Text style={styles.sectionHeader} accessibilityRole="header">Danh sách nhân viên ({employees.length})</Text>
              </View>
              <View style={styles.searchBar}>
                <Search size={18} color={theme.colors.inkMuted} />
                <TextInput
                  style={styles.searchInput}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Tìm trong đội"
                  placeholderTextColor={theme.colors.inkSubtle}
                  accessibilityLabel="Tìm trong đội theo tên, phòng ban, đội"
                />
              </View>

              {loading && employees.length === 0 ? (
                <View style={{ gap: theme.spacing.s3 }} accessibilityLabel="Đang tải danh sách nhân viên…" accessibilityState={{ busy: true }}>
                  {[1, 2, 3].map(k => <Skeleton key={k} height={96} borderRadius={theme.radius.card} />)}
                </View>
              ) : employees.length === 0 && !errorMessage ? (
                <StateView kind="empty" title="Chưa có nhân viên" message="Dữ liệu danh sách nhân sự hiện chưa có hoặc chưa được gán vào chi nhánh của bạn." />
              ) : shown.length === 0 && query.trim() ? (
                <StateView kind="empty" title={`Không có nhân viên khớp "${query.trim()}"`} action={{ label: 'Xóa tìm kiếm', onPress: () => setQuery('') }} />
              ) : (
                <View style={styles.employeeList}>
                  {shown.map(emp => <EmployeeCard key={emp.id} emp={emp} onPress={() => setDetail(emp)} />)}
                </View>
              )}
              <Text style={styles.hint}>Kéo xuống để làm mới.</Text>
            </>
          ) : null}
        </ScrollView>
      )}

      <Sheet visible={!!detail} onClose={() => setDetail(null)} title={detail ? (detail.fullName || detail.name || detail.username) : undefined}>
        {detail ? (
          <View style={{ gap: theme.spacing.s3, paddingBottom: theme.spacing.md }}>
            <Text style={styles.hint}>{unitOf(detail)}</Text>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Trạng thái</Text>
              <Chip label={employeeStatusChip(detail).label} tone={employeeStatusChip(detail).tone} />
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Check-in hôm nay</Text>
              <Text style={styles.detailValue}>{detail.checkinCountToday || 0}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Gần nhất</Text>
              <Text style={styles.detailValue}>{formatVnTime(detail.lastCheckinTime)} (giờ VN)</Text>
            </View>
            {isPrivacyHidden(detail) ? <Text style={styles.hint}>Vị trí đang ẩn để bảo vệ riêng tư.</Text> : null}
          </View>
        ) : null}
      </Sheet>
    </SafeAreaView></ScreenReveal>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  iconBtn: { width: 44, height: 44, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: TAB_BAR_HEIGHT + 24, gap: theme.spacing.s3 },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  shortcut: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 48, paddingHorizontal: theme.spacing.s3, paddingVertical: theme.spacing.sm },
  shortcutText: { ...theme.typography.bodyStrong, color: c.ink },
  seg: { flexDirection: 'row', backgroundColor: c.surfaceSunken, borderRadius: theme.radius.control, padding: theme.spacing.xxs },
  segItem: { flex: 1, minHeight: 44, borderRadius: theme.radius.control, alignItems: 'center', justifyContent: 'center' },
  segItemOn: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line },
  segText: { ...theme.typography.bodyStrong, color: c.inkMuted },
  segTextOn: { color: c.navy },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: theme.spacing.s3 },
  metricCard: { width: '47%', flexGrow: 1, backgroundColor: c.surface, padding: theme.spacing.md, borderRadius: theme.radius.card, borderWidth: 1, borderColor: c.line },
  metricValue: { ...theme.typography.figureLg, color: c.ink },
  metricLabel: { ...theme.typography.caption, color: c.inkMuted },
  metricNote: { ...theme.typography.caption, color: c.inkSubtle, marginTop: theme.spacing.xs },
  sectionHeaderWrap: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: theme.spacing.sm },
  sectionHeader: { ...theme.typography.sectionTitle, color: c.ink },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, minHeight: 48 },
  searchInput: { flex: 1, ...theme.typography.body, color: c.ink, paddingVertical: theme.spacing.sm },
  employeeList: { gap: theme.spacing.s3 },
  empHeader: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, marginBottom: theme.spacing.s3 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { ...theme.typography.bodyStrong, color: c.navy },
  empMeta: { flex: 1 },
  empChip: { maxWidth: '45%' },
  empName: { ...theme.typography.bodyStrong, color: c.ink },
  empDept: { ...theme.typography.caption, color: c.inkMuted },
  empFooter: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: c.line, paddingTop: theme.spacing.s3 },
  empData: { ...theme.typography.caption, color: c.inkMuted },
  empDataVal: { ...theme.typography.bodyStrong, color: c.ink },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing.sm },
  detailLabel: { ...theme.typography.body, color: c.inkMuted },
  detailValue: { ...theme.typography.bodyStrong, color: c.ink },
});
