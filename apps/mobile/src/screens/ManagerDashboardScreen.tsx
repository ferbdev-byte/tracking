import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RefreshCw, CalendarCheck, CalendarDays, FileText, ChevronRight, ChevronDown, ChevronUp, Phone, CheckCircle2, Map as MapIcon } from 'lucide-react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { getAuthToken } from '../services/TokenStorage';
import { theme, TAB_BAR_HEIGHT, UI_KIEU } from '../theme';
import { Card, ChipTone, ScreenHeader, Sheet, StateView, Skeleton, errorStatus } from '../components/ui';
import { formatVnTime } from '../components/DatePickerModal';
import { StaffDirectory } from './StaffScreen';
import { approvalQueue } from './LeaveScreen';
import { hapticFeedback } from '../utils/haptics';
import { bloomLook as B } from '../theme/bloom';
import { T } from '../components/look/bloom';
import { DESK_H, Field, Tile, type DeskHue } from '../components/look/bloomDesk';
import EmployeeDetail, { callPhone } from '../components/team/EmployeeDetail';
import {
  Attention, cardLine, dialable, GROUP_LABEL, onLeaveToday, SECTION_LABEL, SECTION_ORDER, teamAttention,
  TeamGroup, teamGroup, TeamSection, teamSections, teamSummary,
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
// Kiểu D · Vòng Ngọc (B270-3): groups are mist cards with no outline, the people inside are cut by a strip of the ground,
// the refresh button is round and "Gọi" is a pale lime pill. A screen to look at: no pearl button.
const KIEU_D = UI_KIEU === 'd';
/** Ý 1: one colour per status group (theme tokens only). */
export const GROUP_COLOR: Record<TeamGroup, string> = {
  live: c.successText, stale: c.warningText, lost: c.dangerText, hidden: theme.brand.blue, ended: c.inkSubtle, none: c.line,
};
const unitOf = (emp: EmployeeItem) => `${emp.department || 'Chưa gán phòng'}${emp.team ? ` • ${emp.team}` : ''}`;
const PRIVACY_NOTE = 'Danh sách không hiện vị trí. GPS tạm ẩn trước 07:30, 11:30–13:00 và sau 17:30 (tăng ca: tới 22:00).';

const KIND_COLOR = { lost: c.dangerText, stale: c.warningText, late: c.warningText, nocheckin: c.warningText };
const SECTION_COLOR: Record<TeamSection, string> = { working: c.successText, none: c.line, ended: c.inkSubtle };
// anh Cường 02:44: one main colour; lime is kept only for who is in shift now (Đang làm)
const SECTION_HUE: Record<TeamSection, 'lime' | 'plain'> = { working: 'lime', none: 'plain', ended: 'plain' };
const SHOW_CALLS = 5;

/** Hướng B, top: who to call now (most urgent first) with a Gọi button each, and the one-line team summary. */
export function NeedsCall({ items, list, onCall, onOpen }: {
  items: Attention[]; list: EmployeeItem[]; onCall: (a: Attention) => void; onOpen: (id: string) => void;
}) {
  const [all, setAll] = useState(false);
  const sum = teamSummary(list);
  const shown = all ? items : items.slice(0, SHOW_CALLS);
  const summary = `${sum.working}/${sum.total} đang trong ca · ${sum.checkins} lượt check-in`;
  // H: the same list on a field of colour, coral while someone needs a call, mint when nobody does; Gọi is the ink key
  if (DESK_H) {
    const k = B.hue[items.length ? 'violet' : 'plain'];
    return (
      <Field hue={items.length ? 'violet' : 'plain'}>
        {items.length ? <Text style={[T.big, { color: k.on }]} accessibilityRole="header">{items.length} người cần gọi</Text> : (
          <View style={styles.okRow}>
            <CheckCircle2 size={26} color={k.on} />
            <Text style={[T.title, { flex: 1, color: k.on }]} accessibilityRole="header">Không có ai cần gọi</Text>
          </View>
        )}
        {shown.map(a => (
          <View key={`${a.id}-${a.kind}`} style={styles.callRow}>
            <TouchableOpacity style={{ flex: 1 }} onPress={() => onOpen(a.id)} accessibilityRole="button" accessibilityLabel={`${a.name}, ${a.text}`} accessibilityHint="Mở chi tiết nhân viên">
              <Text style={[T.strong, hs.name, { color: k.on }]}>{a.name}</Text>
              <Text style={[T.body, { color: k.on }]}>{a.text}</Text>
            </TouchableOpacity>
            {dialable(a.phone) ? (
              <TouchableOpacity onPress={() => onCall(a)} style={hs.call} accessibilityRole="button" accessibilityLabel={`Gọi ${a.name}`}>
                <Phone size={20} color={B.inkKey.on} /><Text style={[T.key, { color: B.inkKey.on }]}>Gọi</Text>
              </TouchableOpacity>
            ) : <Text style={[T.body, { color: k.mute }]}>Chưa có số</Text>}
          </View>
        ))}
        {items.length > SHOW_CALLS ? (
          <TouchableOpacity onPress={() => setAll(v => !v)} accessibilityRole="button" style={styles.linkBtn}>
            <Text style={[T.strong, { color: k.on }]}>{all ? 'Thu gọn' : `Xem thêm ${items.length - SHOW_CALLS} người`}</Text>
          </TouchableOpacity>
        ) : null}
        <Text style={[T.strong, hs.sum, { color: k.on, borderTopColor: k.shape }]}>{summary}</Text>
      </Field>
    );
  }
  return (
    <Card style={[styles.calls, items.length ? { borderColor: c.dangerText } : null]}>
      {items.length ? (
        <Text style={styles.cardTitle} accessibilityRole="header">{items.length} người cần gọi</Text>
      ) : (
        <View style={styles.okRow}>
          <CheckCircle2 size={20} color={c.successText} />
          <Text style={[styles.cardTitle, { flex: 1 }]} accessibilityRole="header">Không có ai cần gọi</Text>
        </View>
      )}
      {shown.map(a => (
        <View key={`${a.id}-${a.kind}`} style={styles.callRow}>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => onOpen(a.id)} accessibilityRole="button" accessibilityLabel={`${a.name}, ${a.text}`} accessibilityHint="Mở chi tiết nhân viên">
            <Text style={styles.empName}>{a.name}</Text>
            <Text style={[styles.reason, { color: KIND_COLOR[a.kind] }]}>{a.text}</Text>
          </TouchableOpacity>
          {dialable(a.phone) ? (
            <TouchableOpacity onPress={() => onCall(a)} style={styles.callPill} accessibilityRole="button" accessibilityLabel={`Gọi ${a.name}`}>
              <Phone size={16} color={c.navy} /><Text style={styles.callText}>Gọi</Text>
            </TouchableOpacity>
          ) : <Text style={styles.hint}>Chưa có số</Text>}
        </View>
      ))}
      {items.length > SHOW_CALLS ? (
        <TouchableOpacity onPress={() => setAll(v => !v)} accessibilityRole="button" style={styles.linkBtn}>
          <Text style={styles.link}>{all ? 'Thu gọn' : `Xem thêm ${items.length - SHOW_CALLS} người`}</Text>
        </TouchableOpacity>
      ) : null}
      <Text style={[styles.hint, items.length ? styles.callsFoot : null]}>{summary}</Text>
    </Card>
  );
}

/** One person inside a group: status dot, name, one summary line. Tap → detail sheet. */
export function PersonRow({ emp, onPress }: { emp: EmployeeItem; onPress: () => void }) {
  const name = emp.fullName || emp.name || emp.username;
  const g = teamGroup(emp);
  const line = [cardLine(emp), g === 'hidden' ? 'Vị trí tạm ẩn' : '', emp.department || emp.team ? unitOf(emp) : ''].filter(Boolean).join(' · ');
  return (
    <TouchableOpacity onPress={onPress} style={styles.person} accessibilityRole="button" accessibilityLabel={`${name}, ${GROUP_LABEL[g]}, ${line}`} accessibilityHint="Mở chi tiết nhân viên">
      <View style={[styles.dot, { backgroundColor: GROUP_COLOR[g] }]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.empName} numberOfLines={1}>{name}</Text>
        <Text style={styles.empDept} numberOfLines={2}>{line}</Text>
      </View>
      <ChevronRight size={18} color={c.inkSubtle} />
    </TouchableOpacity>
  );
}

/** Collapsible group row ("Đang làm 5 ⌄"); opened, it lists the people. */
export function TeamGroupRow({ section, people, open, onToggle, onOpen }: {
  section: TeamSection; people: EmployeeItem[]; open: boolean; onToggle: () => void; onOpen: (e: EmployeeItem) => void;
}) {
  const label = SECTION_LABEL[section];
  // H: the count leads in a round badge of the group's hue (lime at work now, sky not in yet, plain gone home)
  if (DESK_H) {
    const k = B.hue[SECTION_HUE[section]];
    return (
      <View style={[styles.group, hs.group]}>
        <TouchableOpacity onPress={onToggle} style={[styles.groupHead, hs.head]} accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open} accessibilityLabel={`${label}, ${people.length} người`}>
          <View style={[hs.badge, { backgroundColor: k.bg }]}><Text style={[T.title, hs.figures, { color: k.on }]}>{people.length}</Text></View>
          <Text style={[T.strong, hs.name, { flex: 1, color: B.ink }]}>{label}</Text>
          {open ? <ChevronUp size={24} color={B.ink} /> : <ChevronDown size={24} color={B.ink} />}
        </TouchableOpacity>
        {open ? (people.length ? people.map(e => <PersonRow key={e.id} emp={e} onPress={() => onOpen(e)} />)
          : <Text style={[styles.hint, { padding: theme.spacing.s3 }]}>Không có ai.</Text>) : null}
      </View>
    );
  }
  return (
    <View style={styles.group}>
      <TouchableOpacity onPress={onToggle} style={styles.groupHead} accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open} accessibilityLabel={`${label}, ${people.length} người`}>
        <View style={[styles.dot, { backgroundColor: SECTION_COLOR[section] }]} />
        <Text style={[styles.groupText, { flex: 1 }]}>{label}</Text>
        <Text style={styles.groupCount}>{people.length}</Text>
        {open ? <ChevronUp size={18} color={c.inkSubtle} /> : <ChevronDown size={18} color={c.inkSubtle} />}
      </TouchableOpacity>
      {open ? (people.length ? people.map(e => <PersonRow key={e.id} emp={e} onPress={() => onOpen(e)} />)
        : <Text style={[styles.hint, { padding: theme.spacing.s3 }]}>Không có ai.</Text>) : null}
    </View>
  );
}

/** A plain navigation row in the same style as the groups (leave queue, shortcuts). */
function LinkRow({ label, value, Icon, onPress, hue = 'plain' }: { label: string; value?: string | null; Icon: any; onPress: () => void; hue?: DeskHue }) {
  // H: a wide tile of colour with the same words and count
  if (DESK_H) return <Tile wide hue={hue} icon={Icon} label={label} value={value} onPress={onPress} a11y={value ? `${label}, ${value}` : label} />;
  return (
    <TouchableOpacity onPress={onPress} style={[styles.group, styles.groupHead]} accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label}>
      <Icon size={18} color={c.navy} />
      <Text style={[styles.groupText, { flex: 1 }]}>{label}</Text>
      {value ? <Text style={styles.groupCount}>{value}</Text> : null}
      <ChevronRight size={18} color={c.inkSubtle} />
    </TouchableOpacity>
  );
}

export default function ManagerDashboardScreen({ navigation, route }: any) {
  // a tab for quản lý; the stack route Team for the owner (opened from Hôm nay), with a back arrow
  const asTab = route?.name !== 'Team';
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
  const [open, setOpen] = useState<Set<TeamSection>>(new Set());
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
  const attention = teamAttention(employees, now, leaveIds);
  const sections = teamSections(employees);
  const call = (phone?: string | null) => { hapticFeedback.action(); callPhone(phone); };
  const openId = (id: string) => { const e = employees.find(x => x.id === id); if (e) setDetail(e); };
  const toggle = (key: TeamSection) => { hapticFeedback.selection(); setOpen(prev => { const next = new Set(prev); next.has(key) ? next.delete(key) : next.add(key); return next; }); };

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

  // Danh bạ keeps the shortcut card on top; Giám sát shows them as rows under the groups.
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


  const goHome = () => (asTab ? navigation.navigate('HomeTab') : navigation.goBack());

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScreenHeader guide="Team" title="Đội" subtitle={`Giám sát đội ngũ · ${scopeText}`} right={segment === 'monitor' ? refreshButton : undefined} onBack={asTab ? undefined : () => navigation.goBack()} />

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
              {loading && employees.length === 0 && !stats ? (
                <View style={{ gap: theme.spacing.s3 }} accessibilityLabel="Đang tải số liệu…" accessibilityState={{ busy: true }}>
                  <Skeleton height={120} borderRadius={theme.radius.card} />
                  {[1, 2, 3].map(k => <Skeleton key={k} height={52} borderRadius={theme.radius.control} />)}
                </View>
              ) : employees.length === 0 && !errorMessage ? (
                <StateView kind="empty" title="Chưa có nhân viên" message="Dữ liệu danh sách nhân sự hiện chưa có hoặc chưa được gán vào chi nhánh của bạn." />
              ) : (
                <>
                  <NeedsCall items={attention} list={employees} onCall={a => call(a.phone)} onOpen={openId} />
                  <LinkRow label="Bản đồ đội" value={String(employees.filter(e => (e as any).lastLocation).length)} Icon={MapIcon} onPress={() => go('TeamMap')} />
                  {SECTION_ORDER.map(key => (
                    <TeamGroupRow key={key} section={key} people={sections[key]} open={open.has(key)} onToggle={() => toggle(key)} onOpen={e => setDetail(e)} />
                  ))}
                </>
              )}
              <LinkRow label="Đơn nghỉ chờ duyệt" hue={pendingLeaves ? 'violet' : 'plain'} value={pendingLeaves === null ? null : String(pendingLeaves)} Icon={CalendarCheck} onPress={() => go('LeaveScreen', { tab: 'approve' })} />
            </>
          ) : null}
          <LinkRow label="Nghỉ phép của tôi" Icon={CalendarDays} onPress={() => go('LeaveScreen', { tab: 'mine' })} />
          <LinkRow label="Báo cáo ngày" Icon={FileText} onPress={() => go('ReportScreen')} />
          {!denied ? <Text style={styles.hint}>{updatedAt ? `Cập nhật ${updatedAt} · ` : ''}{PRIVACY_NOTE}</Text> : null}
        </ScrollView>
      )}

      <Sheet visible={!!detail} onClose={() => setDetail(null)} title={detail ? (detail.fullName || detail.name || detail.username) : undefined}>
        {detail ? <EmployeeDetail emp={detail} chip={employeeStatusChip(detail)} hidden={isPrivacyHidden(detail)} /> : null}
      </Sheet>
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  iconBtn: { width: 44, height: 44, borderRadius: KIEU_D ? 22 : 16, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, backgroundColor: c.surface, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: TAB_BAR_HEIGHT + 24, gap: theme.spacing.s3 },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  shortcut: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 48, paddingHorizontal: theme.spacing.s3, paddingVertical: theme.spacing.sm },
  shortcutText: { ...theme.typography.bodyStrong, color: c.ink },
  seg: { flexDirection: 'row', backgroundColor: c.surface, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, borderRadius: theme.radius.pill, padding: 4 },
  segItem: { flex: 1, minHeight: 44, borderRadius: theme.radius.pill, alignItems: 'center', justifyContent: 'center' },
  segItemOn: { backgroundColor: c.navy },
  segText: { ...theme.typography.bodyStrong, color: c.inkMuted },
  segTextOn: { color: c.onNavy },
  cardTitle: { ...theme.typography.sectionTitle, color: c.ink },
  calls: { gap: theme.spacing.s3 },
  okRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  callRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 48 },
  reason: { ...theme.typography.caption },
  callsFoot: { borderTopWidth: KIEU_D ? 2 : 1, borderTopColor: KIEU_D ? c.canvas : c.line, paddingTop: theme.spacing.s3 },
  callPill: KIEU_D ? { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: theme.spacing.md, borderRadius: theme.radius.full, backgroundColor: c.navyTint }
    : { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40, paddingHorizontal: theme.spacing.md, borderRadius: theme.radius.full, borderWidth: 1, borderColor: c.borderControl, backgroundColor: c.surface },
  callText: { ...theme.typography.captionBold, color: c.navy },
  linkBtn: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  link: { ...theme.typography.captionBold, color: c.navy },
  group: { backgroundColor: c.surface, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, borderRadius: theme.radius.card, overflow: 'hidden' },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 52, paddingHorizontal: theme.spacing.md },
  groupText: { ...theme.typography.bodyStrong, color: c.ink },
  groupCount: { ...theme.typography.bodyStrong, color: c.inkMuted, fontVariant: ['tabular-nums'] },
  dot: { width: 10, height: 10, borderRadius: 5 },
  person: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 56, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, borderTopWidth: KIEU_D ? 3 : 1, borderTopColor: KIEU_D ? c.canvas : c.line },
  empName: { ...theme.typography.bodyStrong, color: c.ink },
  empDept: { ...theme.typography.caption, color: c.inkMuted },
});
// hướng H (B270-3o): a group is a round plain block with its count in a badge; Gọi is the ink key on the field of colour
const hs = StyleSheet.create({
  name: { fontSize: 19, lineHeight: 25 },
  call: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 56, paddingHorizontal: 20, borderRadius: 28, backgroundColor: B.inkKey.bg },
  sum: { borderTopWidth: 2, paddingTop: 12, marginTop: 4 },
  group: { borderRadius: 32, backgroundColor: B.hue.plain.bg },
  head: { minHeight: 76, paddingVertical: 10, gap: 14 },
  badge: { minWidth: 56, height: 56, borderRadius: 28, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  figures: { fontVariant: ['tabular-nums'] },
});
