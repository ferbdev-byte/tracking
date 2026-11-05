import WeatherCard from './WeatherCard';
import ShiftRing from './ShiftRing';
import TodayTimeline from './TodayTimeline';
import RouteWeek from './RouteWeek';
import { homeAction, homeNudge, ringModel, weekModel, RouteModel, TimelineItem } from '../../utils/homeToday';
import FieldPulseLogo from '../FieldPulseLogo';
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, ShieldCheck, Cloud, CloudOff, Banknote, FileSpreadsheet, CalendarDays, CalendarCheck, PenLine, Users, MapPinOff, FileText, ListChecks, Bell, Clock, Camera, ChevronDown, ChevronUp } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import { Button, Card, ChipTone, Skeleton, StateView } from '../ui';
import ScreenReveal from '../ui/ScreenReveal';
import { SHIFT_HOURS, SHIFT_TIMES, privacyDay, trackingWindowOpen } from '../../services/ShiftPrivacy';
import { theme } from '../../theme';

interface Notice { id: string; title: string; body?: string; kind?: string; onPress: () => void }
export interface Todo { key: string; count: number; tone: ChipTone; title: string; sub: string; route: string }
export interface TeamToday { total: number; checkedIn: number; notCheckedIn: number; stale: number }
export interface FinanceToday { tasks: number; missing: number; adjustments: number | null; route: string }
export interface HomeDashboardProps {
  ownerId?: string; name: string; avatarUrl?: string; status: string; elapsed: string;
  online: boolean; pending: number; locationPermission: boolean; loading: boolean;
  /** Khung vào ca đang mở (07:30–08:15) hoặc vai trò IT. */
  canStart: boolean;
  salaryUnread: boolean; payrollUnread: boolean; showStaff: boolean;
  notices: Notice[]; noticeError?: unknown; onRetryNotices?: () => void;
  /** null = đang tải; todoError = mọi nguồn đều lỗi (không che lỗi thành trống). */
  todos: Todo[] | null; todoError?: boolean; onRetryTodos?: () => void;
  onStart: () => void; onRefresh: () => void; onNavigate: (route: string) => void;
  // Direction A (owner, 04/11/2026): extra facts the app already holds, shown on Hôm nay.
  now?: number; unreadCount?: number;
  shiftStart?: number | null; breakMinutes?: number; overtimeStart?: number | null; shiftless?: boolean;
  /** Điểm vị trí ghi trên máy hôm nay; null = chưa đọc được. */
  pointsToday?: number | null;
  /** undefined = đang tải, null = chưa có phiếu. */
  salary?: { month: number; year: number; net?: number | null } | null;
  timesheet?: { month: number; year: number; actual?: number | null; standard?: number | null } | null;
  /** Không tải được phiếu lương/bảng công: hiện lỗi, không hiện "Chưa có". */
  payError?: boolean;
  /** Quản lý/admin: số liệu bảng điều khiển (null = không hiện, ví dụ 403). */
  team?: TeamToday | null; teamError?: boolean; onRetryTeam?: () => void;
  /** Kế toán / SUPER_ADMIN (Giai đoạn 3): undefined = không hiện; null = đang tải. adjustments: chỉ SUPER_ADMIN. */
  finance?: FinanceToday | null; financeError?: boolean; onRetryFinance?: () => void;
  // Ideas 1–4 (owner 04/11/2026): check-in from Hôm nay, today's timeline, mini route, week strip.
  onCheckin?: () => void;
  /** null = still reading the phone's database. */
  timeline?: TimelineItem[] | null;
  route?: RouteModel | null; routeCheckins?: number;
  /** START times this week (from the phone). */
  weekStarts?: number[];
}

const SHIFT_CHIP: Record<string, [string, ChipTone, string]> = {
  ACTIVE: ['Trong ca', 'ok', 'Ca làm đang mở'],
  ON_BREAK: ['Tạm nghỉ', 'warn', 'Đang tạm nghỉ · mở ca để tiếp tục'],
  OVERTIME: ['Tăng ca', 'info', `Đang tăng ca · GPS ghi tới ${SHIFT_HOURS.overtimeEnd}`],
  ENDED: ['Đã kết thúc', 'mute', 'Ca gần nhất đã kết thúc'],
};
const T = SHIFT_TIMES;
const pad = (n: number) => String(n).padStart(2, '0');
/** HH:MM giờ Việt Nam (UTC+7), không phụ thuộc Intl của máy. */
const hhmm = (ms: number) => { const v = new Date(ms + 25200000); return `${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}`; };

/** Công chuẩn tháng = số ngày − 4 và 4 Chủ nhật nghỉ đầu tháng (quyết định 03/11/2026; máy chủ: utils/payrollRun.ts standardWorkDays). */
export function monthRule(now = Date.now()) {
  const vn = new Date(now + 25200000);
  const year = vn.getUTCFullYear(), month = vn.getUTCMonth() + 1;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const firstSunday = 1 + ((7 - firstDow) % 7);
  return { year, month, days, standard: days - 4, sundays: [0, 1, 2, 3].map(i => firstSunday + i * 7) };
}

/** Thanh tiến độ ngày làm: 07:30 → 17:30 (ca có tăng ca: 22:00); mốc nghỉ trưa 11:30–13:00 theo tỷ lệ thật. */
export function dayProgress(status: string, now: number, overtime: boolean) {
  const day = privacyDay(now), end = overtime ? T.overtimeEnd : T.end, span = end - T.start;
  const at = (offset: number) => Math.round(((offset - T.start) / span) * 1000) / 10;
  const pct = status === 'ENDED' ? 100 : ['ACTIVE', 'ON_BREAK', 'OVERTIME'].includes(status) ? Math.max(0, Math.min(100, at(now - day))) : 0;
  const marks = [T.start, T.lunch, T.afternoon, T.end, ...(overtime ? [T.overtimeEnd] : [])].map(offset => ({ label: hhmm(day + offset), at: at(offset) }));
  return { pct, lunchFrom: at(T.lunch), lunchTo: at(T.afternoon), marks };
}

/** Trạng thái GPS trên Hôm nay, cùng khung giờ riêng tư với Ca làm (ShiftPrivacy.trackingWindowOpen). */
export function gpsState(status: string, now: number, overtimeStart: number | null, shiftless = false) {
  if (status === 'ON_BREAK') return 'Tạm dừng';
  if (status === 'ACTIVE' || status === 'OVERTIME') return trackingWindowOpen(now, overtimeStart) ? (overtimeStart != null && now - privacyDay(now) >= T.end ? `Tới ${SHIFT_HOURS.overtimeEnd}` : 'Đang ghi') : 'Ngoài khung giờ';
  if (shiftless && trackingWindowOpen(now)) return 'Đang ghi';
  return status === 'ENDED' ? 'Đã tắt' : 'Chưa bật';
}

const money = (n?: number | null) => n == null ? '—' : `${Math.round(n).toLocaleString('vi-VN')} ₫`;

export default function HomeDashboard(p: HomeDashboardProps) {
  const [showMoney, setShowMoney] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const now = p.now ?? Date.now();
  const active = ['ACTIVE', 'ON_BREAK', 'OVERTIME'].includes(p.status);
  const [label, , hint] = SHIFT_CHIP[p.status] || ['Chưa vào ca', 'mute' as ChipTone, 'Chưa bắt đầu ca'];
  const dot = { ACTIVE: b.dotActive, ON_BREAK: b.dotBreak, OVERTIME: b.dotOvertime }[p.status as 'ACTIVE'] || b.dotIdle;
  const first = p.name.trim().split(' ').at(-1) || p.name;
  const today = new Date(now).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  const syncText = !p.online ? `Ngoại tuyến · Dữ liệu được giữ trên thiết bị${p.pending ? ` · ${p.pending} mục đang chờ đồng bộ` : ''}` : p.pending ? `${p.pending} mục đang chờ đồng bộ` : 'Dữ liệu của bạn đã được đồng bộ';
  const overtime = p.status === 'OVERTIME' || p.overtimeStart != null;
  const ring = ringModel(p.status, now, overtime, p.shiftStart);
  const action = homeAction(p.status, p.canStart);
  const nudge = homeNudge(p.status, now, { canStart: p.canStart, reportDue: !!p.todos?.some(todo => todo.key === 'report') });
  const week = weekModel(p.weekStarts || [], now, p.status);
  const since = active && p.shiftStart ? [`Vào ca ${hhmm(p.shiftStart)}`, p.breakMinutes ? `Tạm rời ${p.breakMinutes} phút` : 'Không tạm rời'] : p.status === 'ENDED' ? ['Ca đã kết thúc'] : [`Vào ca ${SHIFT_HOURS.admission}`];
  const rule = monthRule(now);
  const unread = p.unreadCount || 0;
  const actions = [
    { title: 'Phiếu lương', route: 'SalaryList', Icon: Banknote, unread: p.salaryUnread, unreadLabel: 'có phiếu mới chưa xem', bg: b.blueTint, fg: b.blue },
    { title: 'Bảng công', route: 'PayrollList', Icon: FileSpreadsheet, unread: p.payrollUnread, unreadLabel: 'có bảng công mới chưa xem', bg: b.tealTint, fg: b.teal },
    { title: 'Xin phép', route: 'LeaveScreen', Icon: CalendarDays, unread: false, unreadLabel: '', bg: b.coralTint, fg: b.coralHover },
    { title: 'Báo cáo', route: 'ReportScreen', Icon: PenLine, unread: false, unreadLabel: '', bg: b.violetTint, fg: b.violet },
    ...(p.showStaff ? [{ title: 'Nhân sự', route: 'StaffScreen', Icon: Users, unread: false, unreadLabel: '', bg: c.navyTint, fg: c.navy }] : []),
  ];
  const todoLook: Record<string, [typeof PenLine, string, string]> = {
    report: [PenLine, c.warningTint, c.warningText], leave: [CalendarDays, b.coralTint, b.coralHover],
    approve: [CalendarCheck, b.coralTint, b.coralHover], tasks: [ListChecks, b.blueTint, b.blue],
  };
  const salaryValue = p.salary === undefined ? (p.payError ? 'Chưa tải được' : '…') : p.salary === null ? 'Chưa có' : showMoney ? money(p.salary.net) : '•••••• ₫';
  const salaryLabel = p.salary ? `Lương T${p.salary.month}` : 'Phiếu lương';
  const salaryAria = p.salary ? (showMoney ? `Lương tháng ${p.salary.month}/${p.salary.year}: ${money(p.salary.net)}, mở phiếu lương` : `Lương tháng ${p.salary.month}/${p.salary.year}, số tiền đang ẩn, mở phiếu lương`) : 'Phiếu lương, mở danh sách';
  const sheetLine = p.timesheet ? `Bảng công ${p.timesheet.actual ?? '—'}/${p.timesheet.standard ?? '—'}` : p.timesheet === undefined ? (p.payError ? 'Kéo xuống để thử lại' : 'Đang tải…') : 'Chưa có bảng công';

  return <View>
    {!p.online && <View style={s.offline} accessibilityRole="alert"><CloudOff size={18} color={c.warningText} /><Text style={s.offlineText}>Ngoại tuyến{p.pending ? ` · ${p.pending} mục chờ đồng bộ` : ''}. Dữ liệu được giữ trên thiết bị.</Text></View>}

    {/* ĐẦU MÀN navy: lời chào, thông báo, ca hôm nay */}
    <View style={s.hero}>
      <View style={s.row}>
        <FieldPulseLogo size={28} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.heroSub}>{today}</Text>
          <Text style={s.heroTitle} accessibilityRole="header">Chào {first}, {active ? 'công việc đang vào nhịp.' : 'một ngày mới bắt đầu.'}</Text>
        </View>
        <AnimatedButton onPress={() => p.onNavigate('Notifications')} style={s.round} accessibilityRole="button" accessibilityLabel={unread ? `${unread} thông báo chưa đọc, mở hộp thông báo` : 'Không có thông báo chưa đọc, mở hộp thông báo'}>
          <Bell size={22} color={c.onNavy} />
          {unread > 0 && <View style={s.count}><Text style={s.countText}>{unread > 9 ? '9+' : unread}</Text></View>}
        </AnimatedButton>
        <AnimatedButton onPress={() => p.onNavigate('ProfileTab')} accessibilityRole="button" accessibilityLabel="Mở hồ sơ cá nhân" style={s.round}>
          {p.avatarUrl ? <Image source={{ uri: p.avatarUrl }} style={s.avatar} /> : <Text style={s.avatarLetter}>{p.name.charAt(0).toUpperCase()}</Text>}
        </AnimatedButton>
      </View>

      <ScreenReveal fill={false} delay={40}><View style={s.stack}>
        <View style={s.row}>
          <Text style={[s.heroH2, { flex: 1 }]} accessibilityRole="header">Ca làm hôm nay</Text>
          <View style={s.glassChip}><View style={[s.dot, { backgroundColor: dot }]} /><Text style={s.glassChipText}>{label}</Text></View>
        </View>
        <View style={[s.row, { gap: sp.s4 }]}>
          {p.loading ? <Skeleton width={132} height={132} /> : <ShiftRing model={ring} elapsed={p.elapsed} active={active} />}
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <Text style={s.heroSub}>{hint}</Text>
            {since.map(line => <Text key={line} style={s.fact}>{line}</Text>)}
            <Text style={s.fact}>GPS · <Text style={s.factStrong}>{gpsState(p.status, now, p.overtimeStart ?? null, p.shiftless)}</Text></Text>
            <Text style={s.fact}>Điểm vị trí · <Text style={s.factStrong}>{p.pointsToday == null ? '—' : p.pointsToday}</Text>{p.pending ? <Text> · {p.pending} chờ gửi</Text> : null}</Text>
          </View>
        </View>
        {action === 'checkin' ? <>
            <Button title="Check-in ảnh" size="lg" icon={<Camera size={20} color={c.onNavy} />} onPress={p.onCheckin || (() => p.onNavigate('TrackingTab'))} accessibilityLabel="Check-in ảnh tại điểm" accessibilityHint="Mở Ca làm và bật camera" />
            <Button title="Mở Ca làm" variant="secondary" onPress={() => p.onNavigate('TrackingTab')} accessibilityLabel="Mở Ca làm" />
          </>
          : action === 'resume' ? <Button title="Mở Ca làm để tiếp tục" size="lg" onPress={() => p.onNavigate('TrackingTab')} accessibilityLabel="Mở Ca làm để tiếp tục" />
          : action === 'history' ? <Button title="Xem lịch sử check-in & ca" variant="secondary" onPress={() => p.onNavigate('CheckinHistory')} />
          : <>
            <Button title="Bắt đầu ca" size="lg" onPress={p.onStart} disabled={p.loading || !p.canStart} accessibilityHint="Kiểm tra quyền vị trí, lấy GPS, gửi máy chủ rồi mở Ca làm" />
            {!p.canStart && <Text style={s.warn} accessibilityRole="text">Chỉ được bắt đầu ca từ {SHIFT_HOURS.admission.replace('–', ' đến ')}. Trường hợp ngoại lệ cần quản lý đối soát.</Text>}
          </>}
        {nudge && <View style={[s.nudge, nudge.tone === 'warn' && s.nudgeWarn]} accessibilityRole="text">
          <Clock size={16} color={nudge.tone === 'warn' ? b.dotBreak : b.sky} />
          <Text style={[s.nudgeText, nudge.tone === 'warn' && { color: b.dotBreak }]}>{nudge.text}</Text>
        </View>}
        {!p.locationPermission && <View style={s.warnBox}><MapPinOff size={18} color={c.warningText} /><Text style={[s.warnText, { flex: 1 }]}>Chưa có quyền vị trí. Kiểm tra quyền trước khi vào ca.</Text></View>}
        <View style={s.row} accessibilityRole="text">
          {p.online ? <Cloud size={18} color={b.sky} /> : <CloudOff size={18} color={b.dotBreak} />}
          <Text style={[s.heroSub, { flex: 1 }, !p.online && { color: b.dotBreak }]}>{syncText}</Text>
        </View>
        <Pressable onPress={() => setRulesOpen(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: rulesOpen }} accessibilityLabel="Giờ làm và GPS" style={s.rulesToggle}>
          <Text style={s.heroSub}>Giờ làm và GPS</Text>{rulesOpen ? <ChevronUp size={16} color={b.sky} /> : <ChevronDown size={16} color={b.sky} />}
        </Pressable>
        {rulesOpen && <Text style={s.heroNote}>Vào ca {SHIFT_HOURS.admission} · GPS ghi {SHIFT_HOURS.morning} và {SHIFT_HOURS.afternoon} · ca tự kết thúc {SHIFT_HOURS.end} · tăng ca (đăng ký {SHIFT_HOURS.overtime}) GPS tới {SHIFT_HOURS.overtimeEnd}. Giờ làm tính từ lúc vào ca, chặn ở {SHIFT_HOURS.end} (tăng ca: {SHIFT_HOURS.overtimeEnd}), trừ thời gian tạm rời ca.</Text>}
      </View></ScreenReveal>
    </View>

    <View style={s.page}>
      {(p.team || p.teamError) && <Card><View style={s.stack}>
        <View style={s.row}>
          <Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Đội hôm nay</Text>
          <Button title="Mở tab Đội" variant="ghost" size="sm" onPress={() => p.onNavigate('ManagerDashboardTab')} />
        </View>
        {p.teamError ? <StateView kind="error" title="Chưa tải được số liệu đội." onRetry={p.onRetryTeam} />
          : p.team && (() => {
            // Same stacked bar as the Đội tab: tín hiệu tốt · tín hiệu cũ · chưa vào ca.
            const stale = Math.min(p.team.stale, p.team.checkedIn), good = Math.max(0, p.team.checkedIn - stale);
            const keys = [['Tín hiệu tốt', good, c.successText], ['Tín hiệu cũ', stale, c.warningText], ['Chưa vào ca', p.team.notCheckedIn, c.line]] as const;
            const parts = keys.filter(([, n]) => n > 0);
            return <View style={s.stack} accessible accessibilityLabel={`Đội hôm nay: ${p.team.checkedIn} trên ${p.team.total} đã vào ca, tín hiệu cũ ${p.team.stale}, chưa vào ca ${p.team.notCheckedIn}`}>
              <Text><Text style={s.teamNum}>{p.team.checkedIn}</Text><Text style={s.note}>/{p.team.total} đã vào ca</Text></Text>
              <View style={s.teamBar}>{parts.length ? parts.map(([k, n, color]) => <View key={k} style={{ flex: n, backgroundColor: color }} />) : <View style={{ flex: 1, backgroundColor: c.surfaceSunken }} />}</View>
              <View style={[s.row, { flexWrap: 'wrap' }]}>{keys.map(([k, n, color]) =>
                <View key={k} style={s.teamKey}><View style={[s.teamDot, { backgroundColor: color }]} /><Text style={s.note}>{k} {n}</Text></View>)}</View>
            </View>;
          })()}
        <Text style={s.note}>Theo phạm vi phòng/đội bạn được giao, cùng số liệu với tab Đội.</Text>
      </View></Card>}

      {p.finance !== undefined && <Card><View style={s.stack}>
        <View style={s.row}>
          <Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Kế toán hôm nay</Text>
          <Button title="Mở Kế toán" variant="ghost" size="sm" onPress={() => p.onNavigate(p.finance?.route || 'Finance')} />
        </View>
        {p.financeError ? <StateView kind="error" title="Chưa tải được việc kế toán." onRetry={p.onRetryFinance} />
          : !p.finance ? <Skeleton height={72} />
          : <View style={s.row}>
            {([['Việc cần xử lý', p.finance.tasks, c.warningTint, c.warningText], ['Thiếu chứng từ', p.finance.missing, b.coralTint, b.coralHover],
              ...(p.finance.adjustments === null ? [] : [['Điều chỉnh lương chờ duyệt', p.finance.adjustments, b.violetTint, b.violet]])] as [string, number, string, string][]).map(([k, n, bg, fg]) =>
              <AnimatedButton key={k} onPress={() => p.onNavigate(p.finance?.route || 'Finance')} accessibilityRole="button" accessibilityLabel={`${k}: ${n}, mở Kế toán`} style={[s.stat, { minHeight: 72, backgroundColor: bg }]}>
                <Text style={[s.statKey, { color: fg }]}>{k}</Text><Text style={s.statVal}>{n}</Text>
              </AnimatedButton>)}
          </View>}
      </View></Card>}

      <TodayTimeline items={p.timeline === undefined ? [] : p.timeline} onHistory={() => p.onNavigate('CheckinHistory')} />
      <RouteWeek route={p.route ?? null} checkins={p.routeCheckins ?? 0} week={week} />
      <View style={s.section}>
        <View style={s.row}>
          <Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Tháng {rule.month} của bạn</Text>
          {p.salary ? <Button title={showMoney ? 'Ẩn số tiền' : 'Hiện số tiền'} variant="ghost" size="sm" onPress={() => setShowMoney(v => !v)} accessibilityLabel={showMoney ? 'Ẩn số tiền lương' : 'Hiện số tiền lương'} /> : null}
        </View>
        <View style={s.row}>
          <AnimatedButton onPress={() => p.onNavigate('PayrollList')} accessibilityRole="button" accessibilityLabel={`Công chuẩn tháng ${rule.month}: ${rule.standard} công, ${rule.days} ngày trừ 4`} style={[s.stat, { backgroundColor: b.tealTint }]}>
            <Text style={[s.statKey, { color: b.teal }]}>Công chuẩn</Text><Text style={s.statVal}>{rule.standard}</Text><Text style={s.note}>{rule.days} ngày − 4</Text>
          </AnimatedButton>
          <View style={[s.stat, { backgroundColor: b.blueTint }]} accessible accessibilityLabel={`Ngày nghỉ: 4 Chủ nhật, ngày ${rule.sundays.join(', ')}`}>
            <Text style={[s.statKey, { color: b.blue }]}>Ngày nghỉ</Text><Text style={s.statVal}>4 CN</Text><Text style={s.note}>{rule.sundays.join(' · ')}</Text>
          </View>
          <AnimatedButton onPress={() => p.onNavigate('SalaryList')} accessibilityRole="button" accessibilityLabel={`${salaryAria}. ${sheetLine}`} style={[s.stat, { backgroundColor: b.violetTint }]}>
            <Text style={[s.statKey, { color: b.violet }]}>{salaryLabel}</Text><Text style={[s.statVal, { fontSize: 16, lineHeight: 22 }]} numberOfLines={1} adjustsFontSizeToFit>{salaryValue}</Text><Text style={s.note}>{sheetLine}</Text>
          </AnimatedButton>
        </View>
      </View>

      <View style={s.section}>
        <Text style={s.h2} accessibilityRole="header">Việc hôm nay</Text>
        {p.todos === null ? <StateView kind="loading" skeletonRows={2} title="Đang tải việc hôm nay…" />
          : p.todoError ? <StateView kind="error" title="Chưa tải được việc hôm nay." onRetry={p.onRetryTodos} />
          : !p.todos.length ? <Card><Text style={s.sub}>Không có việc nào đang chờ bạn hôm nay.</Text></Card>
          : <Card padding="xs">{p.todos.map(todo => {
            const [Icon, bg, fg] = todoLook[todo.key] || [ListChecks, c.navyTint, c.navy];
            return <Pressable key={todo.key} onPress={() => p.onNavigate(todo.route)} accessibilityRole="button" accessibilityLabel={`${todo.title}, ${todo.count}. ${todo.sub}`} style={({ pressed }) => [s.listRow, pressed && s.pressed]}>
              <View style={[s.iconTile, { backgroundColor: bg }]}><Icon size={20} color={fg} /></View>
              <View style={{ flex: 1, minWidth: 0 }}><Text style={s.bodyStrong}>{todo.title}</Text><Text style={s.note}>{todo.sub}</Text></View>
              <View style={[s.tag, { backgroundColor: bg }]}><Text style={[s.tagText, { color: fg }]}>{todo.count}</Text></View>
            </Pressable>;
          })}</Card>}
      </View>

      <ScreenReveal fill={false} delay={100}><View style={s.section}>
        <Text style={s.h2} accessibilityRole="header">Lối tắt của bạn</Text>
        <View style={s.grid}>{actions.map(action => <AnimatedButton key={action.route} onPress={() => p.onNavigate(action.route)} style={s.tile} accessibilityRole="button" accessibilityLabel={action.unread ? `${action.title}, ${action.unreadLabel}` : action.title}>
          <View style={[s.tileIcon, { backgroundColor: action.bg }]}><action.Icon size={24} color={action.fg} />{action.unread && <View style={s.unread} />}</View>
          <Text style={s.tileTitle}>{action.title}</Text>
        </AnimatedButton>)}</View>
        <Text style={s.note}>Chấm đỏ: có phiếu lương / bảng công mới hơn lần xem gần nhất.</Text>
      </View></ScreenReveal>

      <ScreenReveal fill={false} delay={160}><View style={s.section}>
        <Text style={s.h2} accessibilityRole="header">Nhịp hoạt động</Text>
        {p.noticeError !== undefined && <StateView kind="error" error={p.noticeError} title="Chưa tải được thông báo lương và bảng công." onRetry={p.onRetryNotices} />}
        {p.notices.length > 0 && <Card padding="xs">{p.notices.map(notice => <Pressable key={notice.id} onPress={notice.onPress} accessibilityRole="button" accessibilityLabel={`${notice.title}, đánh dấu đã đọc và mở`} style={({ pressed }) => [s.listRow, pressed && s.pressed]}>
          <View style={[s.iconTile, { backgroundColor: notice.kind === 'Bảng công' ? b.tealTint : b.blueTint }]}><FileText size={20} color={notice.kind === 'Bảng công' ? b.teal : b.blue} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>{notice.kind ? <Text style={[s.statKey, { color: notice.kind === 'Bảng công' ? b.teal : b.blue }]}>{notice.kind}</Text> : null}<Text style={s.bodyStrong}>{notice.title}</Text>{notice.body ? <Text style={s.sub}>{notice.body}</Text> : null}</View>
          <ChevronRight size={18} color={c.inkSubtle} />
        </Pressable>)}</Card>}
        {!p.notices.length && p.noticeError === undefined && <Card><Text style={s.bodyStrong}>{active ? 'Ca làm của bạn đang mở' : 'Mọi thứ đã sẵn sàng'}</Text><Text style={s.sub}>{p.status === 'ON_BREAK' ? 'Bạn đang tạm nghỉ. Mở ca để xem các thao tác.' : active ? 'Xem trạng thái và thao tác trong mục Ca làm.' : 'Vào ca khi bạn muốn bắt đầu.'}</Text></Card>}
      </View></ScreenReveal>

      <WeatherCard ownerId={p.ownerId} />
      <Card onPress={() => p.onNavigate('TrackingTab')} accessibilityLabel="Xem ca làm và quyền riêng tư">
        <View style={s.row}><View style={[s.iconTile, { backgroundColor: c.navyTint }]}><ShieldCheck size={20} color={c.navy} /></View><View style={{ flex: 1 }}><Text style={s.bodyStrong}>Công việc có nhịp. Riêng tư có ranh giới.</Text><Text style={s.sub}>Xem trạng thái ca và chính sách ghi nhận vị trí.</Text></View><ChevronRight size={18} color={c.inkSubtle} /></View>
      </Card>
      <View style={s.row}>
        <Text style={[s.note, { flex: 1 }]}>Kéo xuống để làm mới · tự làm mới khi quay lại màn và khi có thông báo lương mới</Text>
        <Button title="Làm mới" variant="secondary" size="sm" onPress={p.onRefresh} accessibilityLabel="Làm mới Hôm nay" />
      </View>
    </View>
  </View>;
}
const c = theme.colors, b = theme.brand, t = theme.typography, sp = theme.spacing;
const s = StyleSheet.create({
  offline: { flexDirection: 'row', alignItems: 'center', gap: sp.s2, paddingHorizontal: sp.s4, paddingVertical: sp.s3, backgroundColor: c.warningTint },
  offlineText: { ...t.bodyStrong, color: c.warningText, flex: 1 },
  hero: { backgroundColor: c.navy, paddingHorizontal: sp.s4, paddingTop: sp.s3, paddingBottom: sp.s6, gap: sp.s4, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  heroTitle: { fontSize: 20, lineHeight: 28, fontWeight: '800', color: c.onNavy },
  heroH2: { ...t.sectionTitle, fontWeight: '700', color: c.onNavy },
  heroSub: { ...t.caption, fontSize: 13, lineHeight: 18, color: b.sky },
  heroNote: { ...t.caption, fontSize: 11, lineHeight: 15, color: b.sky },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: b.heroGlass, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: 2, right: 0, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: b.badge, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 11, lineHeight: 14, fontWeight: '700', color: c.onNavy },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  avatarLetter: { ...t.bodyStrong, color: c.onNavy },
  glassChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: b.heroGlass },
  glassChipText: { ...t.captionBold, fontSize: 13, color: c.onNavy },
  dot: { width: 8, height: 8, borderRadius: 4 },
  fact: { fontSize: 13, lineHeight: 18, color: b.sky },
  factStrong: { fontWeight: '700', color: c.onNavy, fontVariant: ['tabular-nums'] },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: sp.s2, paddingHorizontal: sp.s3, paddingVertical: 10, borderRadius: 14, backgroundColor: b.heroGlass },
  nudgeWarn: { borderWidth: 1, borderColor: b.dotBreak },
  nudgeText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600', color: c.onNavy },
  rulesToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 32 },
  page: { padding: sp.s4, gap: sp.s6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  stack: { gap: sp.s3 },
  section: { gap: sp.s3 },
  h2: { ...t.sectionTitle, fontWeight: '700', color: c.ink },
  sub: { ...t.body, color: c.inkMuted }, note: { ...t.caption, color: c.inkSubtle }, bodyStrong: { ...t.bodyStrong, color: c.ink },
  warn: { ...t.body, color: c.warningText, backgroundColor: c.warningTint, padding: sp.s3, borderRadius: theme.radius.control },
  warnBox: { flexDirection: 'row', gap: sp.s2, alignItems: 'flex-start', backgroundColor: c.warningTint, padding: sp.s3, borderRadius: theme.radius.control },
  warnText: { ...t.body, color: c.warningText },
  teamNum: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: c.ink, fontVariant: ['tabular-nums'] },
  teamBar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 2 },
  teamKey: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  teamDot: { width: 10, height: 10, borderRadius: 5 },
  stat: { flex: 1, minWidth: 0, minHeight: 96, padding: sp.s3, borderRadius: theme.radius.card, gap: 4 },
  statKey: { ...t.captionBold },
  statVal: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: c.ink, fontVariant: ['tabular-nums'] },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: sp.s3, minHeight: 60, paddingHorizontal: sp.s3, paddingVertical: sp.s3, borderRadius: theme.radius.control },
  pressed: { backgroundColor: c.surfaceSunken },
  iconTile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  tagText: { ...t.captionBold },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: sp.s3 },
  tile: { width: '25%', minHeight: 84, gap: 6, alignItems: 'center' },
  tileIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  unread: { width: 12, height: 12, borderRadius: 6, backgroundColor: c.dangerText, borderWidth: 2, borderColor: c.canvas, position: 'absolute', top: -2, right: -2 },
  tileTitle: { ...t.caption, fontWeight: '600', color: c.ink, textAlign: 'center' },
});
