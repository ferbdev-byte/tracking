import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Image, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RefreshCw, CalendarCheck, CalendarDays, FileText, ChevronRight, ChevronDown, ChevronUp, Search, Phone, WifiOff, Clock, CameraOff, Wifi } from 'lucide-react-native';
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
import EmployeeDetail, { callPhone } from '../components/team/EmployeeDetail';
import {
  Attention, cardLine, dialable, filterTeam, GROUP_LABEL, GROUP_ORDER, groupByUnit, onLeaveToday, teamAttention,
  TeamFilter, TeamGroup, teamGroup, teamSummary,
} from '../utils/teamToday';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';

interface EmployeeItem {
  id: string;
  name: string;
  username: string;
  fullName?: string;
  avatarUrl?: string;
  department?: string;
  team?: string;
  phone?: string | null;
  status: string;
  trackingStatus: string;
  trackingStatusLabel: string;
  isLocationStale: boolean;
  secondsSinceLastGps: number | null;
  lastSeen?: string;
  checkinCountToday?: number;
  lastCheckinTime?: string | null;
  attendanceMode?: string | null;
  allowTrackingWithoutShift?: boolean;
  shift?: { status?: string | null; startTime?: string | null; endTime?: string | null } | null;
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

const c = theme.colors;
/** Ý 1: one colour per status group (theme tokens only). */
export const GROUP_COLOR: Record<TeamGroup, string> = {
  live: c.successText, stale: c.warningText, lost: c.dangerText, hidden: theme.brand.blue, ended: c.inkSubtle, none: c.line,
};
const unitOf = (emp: EmployeeItem) => `${emp.department || 'Chưa gán phòng'}${emp.team ? ` • ${emp.team}` : ''}`;
const PRIVACY_NOTE = 'Vị trí bị ẩn trước 07:30, trong 11:30–13:00 và sau 17:30 (trừ ca tăng ca tới 22:00). Danh sách không hiện vị trí; lộ trình trong chi tiết chỉ gồm điểm GPS ghi trong giờ được phép.';

/** Ý 4: status stripe, one summary line, call button. */
export function EmployeeCard({ emp, onPress, onCall }: { emp: EmployeeItem; onPress: () => void; onCall?: () => void }) {
  const chip = employeeStatusChip(emp);
  const name = emp.fullName || emp.name || emp.username;
  const last = formatVnTime(emp.lastCheckinTime);
  const line = `${cardLine(emp)} · gần nhất ${last}`;
  const phone = dialable(emp.phone);
  const showCall = !!(phone && onCall);
  // The call button sits beside the card (not inside its touchable) so TalkBack reaches it on its own.
  return (
    <View>
      <Card onPress={onPress} style={[styles.empCard, { borderLeftColor: GROUP_COLOR[teamGroup(emp)] }]} accessibilityLabel={`${name}, ${chip.label}, ${line}`} accessibilityHint="Mở chi tiết nhân viên">
        <View style={[styles.empHeader, showCall && { paddingRight: 52 }]}>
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
        </View>
        <View style={styles.empFooter}>
          <Chip label={chip.label} tone={chip.tone} style={styles.empChip} />
          <Text style={styles.empData}>{line}</Text>
        </View>
      </Card>
      {showCall ? (
        <TouchableOpacity onPress={onCall} style={styles.callBtn} accessibilityRole="button" accessibilityLabel={`Gọi ${name}`}>
          <Phone size={18} color={c.navy} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const ATTENTION_ICON = { lost: WifiOff, stale: Wifi, late: Clock, nocheckin: CameraOff };
const ATTENTION_COLOR = { lost: c.dangerText, stale: c.warningText, late: c.warningText, nocheckin: c.warningText };

/** Ý 2: who needs the manager now (most urgent first), each with a call button, plus the leave queue. */
export function AttentionCard({ items, pendingLeaves, onCall, onOpen, onAll, onLeaves }: {
  items: Attention[]; pendingLeaves: number | null; onCall: (a: Attention) => void; onOpen: (id: string) => void; onAll: () => void; onLeaves: () => void;
}) {
  const total = items.length + (pendingLeaves ? 1 : 0);
  if (!total) return null;
  return (
    <Card style={styles.attention}>
      <View style={styles.rowBetween}>
        <Text style={styles.cardTitle} accessibilityRole="header">Cần để ý ({items.length + (pendingLeaves || 0)})</Text>
        {items.length > 4 ? <TouchableOpacity onPress={onAll} accessibilityRole="button" style={styles.linkBtn}><Text style={styles.link}>Xem tất cả</Text></TouchableOpacity> : null}
      </View>
      {items.slice(0, 4).map(a => {
        const Icon = ATTENTION_ICON[a.kind];
        return (
          <View key={`${a.id}-${a.kind}`} style={styles.attRow}>
            <Icon size={18} color={ATTENTION_COLOR[a.kind]} />
            <TouchableOpacity style={{ flex: 1 }} onPress={() => onOpen(a.id)} accessibilityRole="button" accessibilityLabel={`${a.name}, ${a.text}`} accessibilityHint="Mở chi tiết nhân viên">
              <Text style={styles.empName}>{a.name}</Text>
              <Text style={styles.empDept}>{a.text}</Text>
            </TouchableOpacity>
            {dialable(a.phone) ? (
              <TouchableOpacity onPress={() => onCall(a)} style={styles.callPill} accessibilityRole="button" accessibilityLabel={`Gọi ${a.name}`}>
                <Phone size={16} color={c.navy} /><Text style={styles.callText}>Gọi</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        );
      })}
      {pendingLeaves ? (
        <TouchableOpacity style={styles.attRow} onPress={onLeaves} accessibilityRole="button" accessibilityLabel={`${pendingLeaves} đơn nghỉ phép chờ duyệt`}>
          <CalendarCheck size={18} color={c.navy} />
          <Text style={[styles.empName, { flex: 1 }]}>{pendingLeaves} đơn nghỉ phép chờ duyệt</Text>
          <ChevronRight size={18} color={c.inkSubtle} />
        </TouchableOpacity>
      ) : null}
    </Card>
  );
}

/** Ý 1: "14/18 đang trong ca", one stacked bar, tappable legend (filters the list). */
export function TeamPulse({ list, filter, onFilter }: { list: EmployeeItem[]; filter: TeamFilter; onFilter: (f: TeamFilter) => void }) {
  const sum = teamSummary(list);
  const shown = GROUP_ORDER.filter(g => sum.counts[g] > 0);
  const label = `${sum.working} trên ${sum.total} người đang trong ca. ${shown.map(g => `${GROUP_LABEL[g]} ${sum.counts[g]}`).join(', ')}`;
  return (
    <Card style={{ gap: theme.spacing.s3 }}>
      <View style={[styles.rowBetween, { flexWrap: 'wrap' }]} accessible accessibilityLabel={label}>
        <Text style={[styles.cardTitle, { flexShrink: 0 }]}>Đội lúc này</Text>
        <Text style={{ flexShrink: 1, textAlign: 'right' }}><Text style={styles.bigNum}>{sum.working}</Text><Text style={styles.empDept}>/{sum.total} đang trong ca</Text></Text>
      </View>
      <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {sum.total ? shown.map(g => <View key={g} style={{ flex: sum.counts[g], backgroundColor: GROUP_COLOR[g] }} />) : <View style={{ flex: 1, backgroundColor: c.surfaceSunken }} />}
      </View>
      <View style={styles.legend}>
        {shown.map(g => {
          const on = filter === `g:${g}`;
          return (
            <TouchableOpacity key={g} onPress={() => onFilter(on ? 'all' : `g:${g}`)} style={[styles.legendItem, on && styles.legendOn]}
              accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Lọc ${GROUP_LABEL[g]}, ${sum.counts[g]} người`}>
              <View style={[styles.legendDot, { backgroundColor: GROUP_COLOR[g] }]} />
              <Text style={styles.legendText}>{GROUP_LABEL[g]} {sum.counts[g]}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <Text style={styles.hint}>Check-in hôm nay {sum.checkins} lượt{sum.counts.hidden ? ' · "Vị trí đang ẩn" là người đang trong ca nhưng ngoài giờ ghi GPS' : ''}</Text>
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
  const [leaveIds, setLeaveIds] = useState<Set<string>>(new Set());
  const [segment, setSegment] = useState<'monitor' | 'directory'>('monitor');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TeamFilter>('all');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<EmployeeItem | null>(null);
  const [now, setNow] = useState(Date.now());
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
      setNow(Date.now());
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
  // The same list tells who is on approved leave today, so they are not flagged "chưa vào ca".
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
      const leaves = res.data?.data || [];
      setPendingLeaves(approvalQueue(leaves, meRef.current).length);
      setLeaveIds(onLeaveToday(leaves));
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
  const attention = teamAttention(employees, now, leaveIds);
  const shown = filterTeam(filterEmployees(employees, query), filter, attention);
  const units = groupByUnit(shown, attention);
  const call = (phone?: string | null) => { hapticFeedback.action(); callPhone(phone); };
  const openId = (id: string) => { const e = employees.find(x => x.id === id); if (e) setDetail(e); };
  const toggleUnit = (key: string) => setCollapsed(prev => { const next = new Set(prev); next.has(key) ? next.delete(key) : next.add(key); return next; });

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

  // Shortcuts sit under the list on Giám sát (the live status leads), and stay on top of Danh bạ.
  const shortcuts = (
    <Card padding="xs">
      {shortcut('Duyệt nghỉ phép', pendingLeaves === null ? null : `${pendingLeaves} chờ duyệt`, CalendarCheck, () => go('LeaveScreen', { tab: 'approve' }))}
      {shortcut('Nghỉ phép của tôi', null, CalendarDays, () => go('LeaveScreen', { tab: 'mine' }))}
      {shortcut('Báo cáo ngày', null, FileText, () => go('ReportScreen'))}
    </Card>
  );
  const top = (
    <View style={{ gap: theme.spacing.s3 }}>
      {segment === 'directory' ? shortcuts : null}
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

  // Ý 3: quick filters with counts.
  const chips: [TeamFilter, string, number][] = [
    ['all', 'Tất cả', employees.length],
    ['working', 'Đang trong ca', filterTeam(employees, 'working').length],
    ['attention', 'Cần để ý', attention.length],
    ['none', 'Chưa vào ca', filterTeam(employees, 'none').length],
    ['ended', 'Đã kết thúc', filterTeam(employees, 'ended').length],
  ];
  const legendFilter = filter.startsWith('g:') ? GROUP_LABEL[filter.slice(2) as TeamGroup] : null;
  const card = (emp: EmployeeItem) => <EmployeeCard key={emp.id} emp={emp} onPress={() => setDetail(emp)} onCall={() => call(emp.phone)} />;

  const goHome = () => navigation.navigate('HomeTab');

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['left', 'right']}>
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
              {loading && employees.length === 0 && !stats ? (
                <StateView kind="loading" title="Đang tải số liệu…" />
              ) : (
                <TeamPulse list={employees} filter={filter} onFilter={f => { hapticFeedback.selection(); setFilter(f); }} />
              )}
              <AttentionCard
                items={attention}
                pendingLeaves={pendingLeaves}
                onCall={a => call(a.phone)}
                onOpen={openId}
                onAll={() => { hapticFeedback.selection(); setFilter('attention'); }}
                onLeaves={() => go('LeaveScreen', { tab: 'approve' })}
              />
              <Text style={styles.hint}>{PRIVACY_NOTE}</Text>

              <View style={styles.sectionHeaderWrap}>
                <Text style={styles.sectionHeader} accessibilityRole="header">Danh sách nhân viên ({employees.length})</Text>
                {privacyCount ? <Text style={styles.hint}>{privacyCount} đang ẩn vị trí</Text> : null}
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
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityRole="tablist">
                {chips.map(([key, label, count]) => {
                  const on = filter === key;
                  return (
                    <TouchableOpacity key={key} onPress={() => { hapticFeedback.selection(); setFilter(key); }} style={[styles.filterChip, on && styles.filterChipOn]}
                      accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} accessibilityLabel={`${label}, ${count} người`}>
                      <Text style={[styles.filterText, on && styles.filterTextOn]}>{label} {count}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              {legendFilter ? (
                <TouchableOpacity onPress={() => setFilter('all')} accessibilityRole="button" style={styles.linkBtn}>
                  <Text style={styles.link}>Đang lọc: {legendFilter} · Bỏ lọc</Text>
                </TouchableOpacity>
              ) : null}

              {loading && employees.length === 0 ? (
                <View style={{ gap: theme.spacing.s3 }} accessibilityLabel="Đang tải danh sách nhân viên…" accessibilityState={{ busy: true }}>
                  {[1, 2, 3].map(k => <Skeleton key={k} height={96} borderRadius={theme.radius.card} />)}
                </View>
              ) : employees.length === 0 && !errorMessage ? (
                <StateView kind="empty" title="Chưa có nhân viên" message="Dữ liệu danh sách nhân sự hiện chưa có hoặc chưa được gán vào chi nhánh của bạn." />
              ) : shown.length === 0 && query.trim() ? (
                <StateView kind="empty" title={`Không có nhân viên khớp "${query.trim()}"`} action={{ label: 'Xóa tìm kiếm', onPress: () => setQuery('') }} />
              ) : shown.length === 0 ? (
                <StateView kind="empty" title="Không có ai trong nhóm này" action={{ label: 'Xem tất cả', onPress: () => setFilter('all') }} />
              ) : units.length > 1 ? (
                <View style={styles.employeeList}>
                  {units.map(u => {
                    const open = !collapsed.has(u.key);
                    return (
                      <View key={u.key} style={{ gap: theme.spacing.s3 }}>
                        <TouchableOpacity onPress={() => toggleUnit(u.key)} style={styles.unitHead} accessibilityRole="button" accessibilityState={{ expanded: open }}
                          accessibilityLabel={`${u.label}, ${u.working} trên ${u.total} đang trong ca`}>
                          <Text style={[styles.unitText, { flex: 1 }]}>{u.label}</Text>
                          <Text style={styles.hint}>{u.working}/{u.total} đang trong ca</Text>
                          {open ? <ChevronUp size={18} color={c.inkSubtle} /> : <ChevronDown size={18} color={c.inkSubtle} />}
                        </TouchableOpacity>
                        {open ? u.people.map(card) : null}
                      </View>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.employeeList}>{shown.map(card)}</View>
              )}
            </>
          ) : null}
          <Text style={styles.sectionHeader} accessibilityRole="header">Lối tắt</Text>
          {shortcuts}
          {!denied ? <Text style={styles.hint}>Kéo xuống để làm mới.</Text> : null}
        </ScrollView>
      )}

      <Sheet visible={!!detail} onClose={() => setDetail(null)} title={detail ? (detail.fullName || detail.name || detail.username) : undefined}>
        {detail ? <EmployeeDetail emp={detail} chip={employeeStatusChip(detail)} hidden={isPrivacyHidden(detail)} /> : null}
      </Sheet>
    </SafeAreaView></ScreenReveal>
  );
}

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
  rowBetween: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: theme.spacing.sm },
  cardTitle: { ...theme.typography.sectionTitle, color: c.ink },
  bigNum: { ...theme.typography.figureLg, color: c.ink },
  bar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: theme.spacing.sm, borderRadius: theme.radius.full, borderWidth: 1, borderColor: 'transparent' },
  legendOn: { borderColor: c.navy, backgroundColor: c.navyTint },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { ...theme.typography.caption, color: c.inkMuted },
  attention: { gap: theme.spacing.s3, borderColor: c.warningText },
  attRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 44 },
  callPill: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: theme.spacing.s3, borderRadius: theme.radius.full, borderWidth: 1, borderColor: c.line },
  callText: { ...theme.typography.captionBold, color: c.navy },
  linkBtn: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  link: { ...theme.typography.captionBold, color: c.navy },
  sectionHeaderWrap: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: theme.spacing.sm },
  sectionHeader: { ...theme.typography.sectionTitle, color: c.ink },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, minHeight: 48 },
  searchInput: { flex: 1, ...theme.typography.body, color: c.ink, paddingVertical: theme.spacing.sm },
  chips: { gap: theme.spacing.xs, paddingVertical: 2 },
  filterChip: { minHeight: 36, justifyContent: 'center', paddingHorizontal: theme.spacing.s3, borderRadius: theme.radius.full, borderWidth: 1, borderColor: c.borderControl, backgroundColor: c.surface },
  filterChipOn: { backgroundColor: c.navy, borderColor: c.navy },
  filterText: { ...theme.typography.captionBold, color: c.ink },
  filterTextOn: { color: c.onNavy },
  unitHead: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, minHeight: 40, marginTop: theme.spacing.xs },
  unitText: { ...theme.typography.bodyStrong, color: c.inkMuted },
  employeeList: { gap: theme.spacing.s3 },
  empCard: { borderLeftWidth: 4 },
  empHeader: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, marginBottom: theme.spacing.s3 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { ...theme.typography.bodyStrong, color: c.navy },
  empMeta: { flex: 1 },
  empChip: { maxWidth: '100%' },
  callBtn: { position: 'absolute', top: theme.spacing.md, right: theme.spacing.md, width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  empName: { ...theme.typography.bodyStrong, color: c.ink },
  empDept: { ...theme.typography.caption, color: c.inkMuted },
  empFooter: { gap: theme.spacing.xs, borderTopWidth: 1, borderTopColor: c.line, paddingTop: theme.spacing.s3 },
  empData: { ...theme.typography.caption, color: c.inkMuted },
});
