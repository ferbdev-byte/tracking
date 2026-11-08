import WeatherCard from './WeatherCard';
import ShiftRail from './ShiftRail';
import TodayTimeline from './TodayTimeline';
import RouteWeek from './RouteWeek';
import { homeAction, homeNudge, ringModel, weekModel, RouteModel, TimelineItem } from '../../utils/homeToday';
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ShieldCheck, CloudOff, Banknote, FileSpreadsheet, CalendarDays, CalendarCheck, PenLine, Users, MapPinOff, FileText, ListChecks, Bell, Clock, Camera, ChevronDown, ChevronUp, Eye, EyeOff, LogIn, MapPin, RefreshCw, Satellite } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import { Button, Card, Chip, ChipTone, CountUp, FigureTile, ListRow, LivePulse, Skeleton, StateView } from '../ui';
import { chipColors } from '../ui/Chip';
import ScreenReveal from '../ui/ScreenReveal';
import { SHIFT_HOURS, SHIFT_TIMES, privacyDay, trackingWindowOpen } from '../../services/ShiftPrivacy';
import { theme } from '../../theme';
import type { TintName } from '../../theme/designTokens';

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

// Hôm nay as an attendance app, in the web's look (owner 09/11/2026: "app khá là xấu, chưa đúng với web … ngôn ngữ thiết kế
// của app đang không phải là 1 app chấm công"). A white app bar (who, which day, notifications) and then the attendance card
// first and largest, as in any timekeeping app: the shift and its status, the big clock (the time now before the shift, the
// time worked during it), the day rail 07:30 → 17:30, GPS / points / sync, and the one main action as a full-width navy
// button. Below it the web's white blocks with a 1 px line: shortcuts, today's work, the team or accounting counts, the
// month in the web's tinted figure tiles, the timeline and the route. Same data, same actions and words as before.
export default function HomeDashboard(p: HomeDashboardProps) {
  const [showMoney, setShowMoney] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const now = p.now ?? Date.now();
  const active = ['ACTIVE', 'ON_BREAK', 'OVERTIME'].includes(p.status);
  const [label, tone, hint] = SHIFT_CHIP[p.status] || ['Chưa vào ca', 'mute' as ChipTone, 'Chưa bắt đầu ca'];
  // The one live sign on this screen: the shift clock is running (in shift or overtime). A break or no shift is a still dot.
  const live = p.status === 'ACTIVE' || p.status === 'OVERTIME';
  const statusColors = chipColors[tone];
  const first = p.name.trim().split(' ').at(-1) || p.name;
  const today = new Date(now).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  const syncText = !p.online ? `Ngoại tuyến · Dữ liệu được giữ trên thiết bị${p.pending ? ` · ${p.pending} mục đang chờ đồng bộ` : ''}` : p.pending ? `${p.pending} mục đang chờ đồng bộ` : 'Dữ liệu của bạn đã được đồng bộ';
  const overtime = p.status === 'OVERTIME' || p.overtimeStart != null;
  const ring = ringModel(p.status, now, overtime, p.shiftStart);
  const progress = dayProgress(p.status, now, overtime);
  const action = homeAction(p.status, p.canStart);
  const nudge = homeNudge(p.status, now, { canStart: p.canStart, reportDue: !!p.todos?.some(todo => todo.key === 'report') });
  const week = weekModel(p.weekStarts || [], now, p.status);
  const since = active && p.shiftStart ? [`Vào ca ${hhmm(p.shiftStart)}`, p.breakMinutes ? `Tạm rời ${p.breakMinutes} phút` : 'Không tạm rời'] : p.status === 'ENDED' ? ['Ca đã kết thúc'] : [`Vào ca ${SHIFT_HOURS.admission}`];
  const rule = monthRule(now);
  const unread = p.unreadCount || 0;
  const actions: { title: string; route: string; Icon: typeof Banknote; tint: TintName; unread: boolean; unreadLabel: string }[] = [
    { title: 'Phiếu lương', route: 'SalaryList', Icon: Banknote, tint: 'green', unread: p.salaryUnread, unreadLabel: 'có phiếu mới chưa xem' },
    { title: 'Bảng công', route: 'PayrollList', Icon: FileSpreadsheet, tint: 'blue', unread: p.payrollUnread, unreadLabel: 'có bảng công mới chưa xem' },
    { title: 'Xin phép', route: 'LeaveScreen', Icon: CalendarDays, tint: 'violet', unread: false, unreadLabel: '' },
    { title: 'Báo cáo', route: 'ReportScreen', Icon: PenLine, tint: 'amber', unread: false, unreadLabel: '' },
    ...(p.showStaff ? [{ title: 'Nhân sự', route: 'StaffScreen', Icon: Users, tint: 'slate' as TintName, unread: false, unreadLabel: '' }] : []),
  ];
  const todoIcon: Record<string, typeof PenLine> = { report: PenLine, leave: CalendarDays, approve: CalendarCheck, tasks: ListChecks };
  const todoTint: Record<string, TintName> = { report: 'amber', leave: 'violet', approve: 'green', tasks: 'blue' };
  const salaryValue = p.salary === undefined ? (p.payError ? 'Chưa tải được' : '…') : p.salary === null ? 'Chưa có' : showMoney ? money(p.salary.net) : '•••••• ₫';
  const salaryLabel = p.salary ? `Lương T${p.salary.month}` : 'Phiếu lương';
  const salaryAria = p.salary ? (showMoney ? `Lương tháng ${p.salary.month}/${p.salary.year}: ${money(p.salary.net)}, mở phiếu lương` : `Lương tháng ${p.salary.month}/${p.salary.year}, số tiền đang ẩn, mở phiếu lương`) : 'Phiếu lương, mở danh sách';
  const sheetLine = p.timesheet ? `Bảng công ${p.timesheet.actual ?? '—'}/${p.timesheet.standard ?? '—'}` : p.timesheet === undefined ? (p.payError ? 'Kéo xuống để thử lại' : 'Đang tải…') : 'Chưa có bảng công';
  const financeRoute = p.finance?.route || 'Finance';
  const gps = gpsState(p.status, now, p.overtimeStart ?? null, p.shiftless);
  const gpsOn = gps === 'Đang ghi' || gps.startsWith('Tới ');
  let reveal = 0;
  const next = () => (reveal += 1) * 50;

  return <View>
    {/* App bar: who and which day on the left, notifications on the right (white, a 1 px line under it, as the web's header) */}
    <View style={s.appBar}>
      <AnimatedButton onPress={() => p.onNavigate('ProfileTab')} accessibilityRole="button" accessibilityLabel="Mở hồ sơ cá nhân" style={s.avatarRound}>
        {p.avatarUrl ? <Image source={{ uri: p.avatarUrl }} style={s.avatar} /> : <Text style={s.avatarLetter}>{p.name.charAt(0).toUpperCase()}</Text>}
      </AnimatedButton>
      <View style={s.who}>
        <Text style={s.hello} accessibilityRole="header" numberOfLines={1}>Chào {first}</Text>
        <Text style={s.date} numberOfLines={1}>{today}</Text>
      </View>
      <AnimatedButton onPress={() => p.onNavigate('Notifications')} style={s.iconButton} accessibilityRole="button" accessibilityLabel={unread ? `${unread} thông báo chưa đọc, mở hộp thông báo` : 'Không có thông báo chưa đọc, mở hộp thông báo'}>
        <Bell size={20} color={c.ink} strokeWidth={1.9} />
        {unread > 0 && <View style={s.count}><Text style={s.countText}>{unread > 9 ? '9+' : unread}</Text></View>}
      </AnimatedButton>
    </View>
    {!p.online && <View style={s.offline} accessibilityRole="alert"><CloudOff size={18} color={c.warningText} /><Text style={s.offlineText}>Ngoại tuyến{p.pending ? ` · ${p.pending} mục chờ đồng bộ` : ''}. Dữ liệu được giữ trên thiết bị.</Text></View>}

    <View style={s.page}>
      {/* Chấm công: the screen's first and largest answer — how is my shift today, and the one thing to do now */}
      <View style={s.punch}>
        <View style={s.punchHead}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.overline}>Ca hành chính</Text>
            <Text style={s.shiftHours}>{SHIFT_HOURS.morning.split('–')[0]} – {SHIFT_HOURS.end}</Text>
          </View>
          <View style={[s.status, { backgroundColor: statusColors.bg }]}>
            <LivePulse live={live} color={live ? c.successText : statusColors.fg} size={8} />
            <Text style={[s.statusText, { color: statusColors.fg }]}>{label}</Text>
          </View>
        </View>

        <View style={s.clockBlock}>
          {/* As in any timekeeping app: the time now until the shift starts, then the time worked today */}
          {p.loading ? <Skeleton width={180} height={44} borderRadius={8} /> : <Text style={s.clock} numberOfLines={1} adjustsFontSizeToFit>{active ? p.elapsed : hhmm(now)}</Text>}
          <Text style={s.hint}>{active ? 'Giờ làm hôm nay' : 'Giờ hiện tại'} · {hint}</Text>
        </View>

        <ShiftRail model={ring} elapsed={p.elapsed} active={active} live={live} marks={progress.marks} />
        <Text style={s.since}>{since.join(' · ')}</Text>

        <View style={s.facts}>
          <View style={s.fact} accessible accessibilityLabel={`GPS: ${gps}`}>
            <View style={s.factKey}><Satellite size={14} color={c.inkMuted} /><Text style={s.factKeyText}>GPS</Text></View>
            <Text style={[s.factVal, gpsOn && { color: c.successText }]} numberOfLines={1} adjustsFontSizeToFit>{gps}</Text>
          </View>
          <View style={s.factLine} />
          <View style={s.fact} accessible accessibilityLabel={`Điểm vị trí hôm nay: ${p.pointsToday == null ? 'chưa đọc được' : p.pointsToday}`}>
            <View style={s.factKey}><MapPin size={14} color={c.inkMuted} /><Text style={s.factKeyText}>Điểm vị trí</Text></View>
            <Text style={s.factVal} numberOfLines={1}>{p.pointsToday == null ? '—' : p.pointsToday}</Text>
          </View>
          <View style={s.factLine} />
          <View style={s.fact} accessible accessibilityLabel={syncText}>
            <View style={s.factKey}><RefreshCw size={14} color={c.inkMuted} /><Text style={s.factKeyText}>Đồng bộ</Text></View>
            <Text style={[s.factVal, (!p.online || p.pending > 0) && { color: c.warningText }]} numberOfLines={1} adjustsFontSizeToFit>{!p.online ? 'Ngoại tuyến' : p.pending ? `${p.pending} chờ gửi` : 'Đã xong'}</Text>
          </View>
        </View>

        <View style={s.actions}>
          {action === 'checkin' ? <>
              <Button title="Check-in ảnh" size="lg" icon={<Camera size={20} color={c.onNavy} />} onPress={p.onCheckin || (() => p.onNavigate('TrackingTab'))} accessibilityLabel="Check-in ảnh tại điểm" accessibilityHint="Mở Ca làm và bật camera" />
              <Button title="Mở Ca làm" variant="secondary" onPress={() => p.onNavigate('TrackingTab')} accessibilityLabel="Mở Ca làm" />
            </>
            : action === 'resume' ? <Button title="Mở Ca làm để tiếp tục" size="lg" onPress={() => p.onNavigate('TrackingTab')} accessibilityLabel="Mở Ca làm để tiếp tục" />
            : action === 'history' ? <Button title="Xem lịch sử check-in & ca" variant="secondary" onPress={() => p.onNavigate('CheckinHistory')} />
            : <>
              <Button title="Bắt đầu ca" size="lg" icon={<LogIn size={20} color={c.onNavy} />} onPress={p.onStart} disabled={p.loading || !p.canStart} accessibilityHint="Kiểm tra quyền vị trí, lấy GPS, gửi máy chủ rồi mở Ca làm" />
              {!p.canStart && <Text style={s.warn} accessibilityRole="text">Chỉ được bắt đầu ca từ {SHIFT_HOURS.admission.replace('–', ' đến ')}. Trường hợp ngoại lệ cần quản lý đối soát.</Text>}
            </>}
          {nudge && <View style={[s.nudge, nudge.tone === 'warn' && s.nudgeWarn]} accessibilityRole="text">
            <Clock size={16} color={nudge.tone === 'warn' ? c.warningText : c.inkMuted} />
            <Text style={[s.nudgeText, nudge.tone === 'warn' && { color: c.warningText }]}>{nudge.text}</Text>
          </View>}
          {!p.locationPermission && <View style={[s.nudge, s.nudgeWarn]}><MapPinOff size={16} color={c.warningText} /><Text style={[s.nudgeText, { color: c.warningText }]}>Chưa có quyền vị trí. Kiểm tra quyền trước khi vào ca.</Text></View>}
        </View>

        <Pressable onPress={() => setRulesOpen(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: rulesOpen }} accessibilityLabel="Giờ làm và GPS" style={s.rulesToggle}>
          <Text style={s.link}>Giờ làm và GPS</Text>{rulesOpen ? <ChevronUp size={16} color={c.navy} /> : <ChevronDown size={16} color={c.navy} />}
        </Pressable>
        {rulesOpen && <Text style={s.rulesNote}>Vào ca {SHIFT_HOURS.admission} · GPS ghi {SHIFT_HOURS.morning} và {SHIFT_HOURS.afternoon} · ca tự kết thúc {SHIFT_HOURS.end} · tăng ca (đăng ký {SHIFT_HOURS.overtime}) GPS tới {SHIFT_HOURS.overtimeEnd}. Giờ làm tính từ lúc vào ca, chặn ở {SHIFT_HOURS.end} (tăng ca: {SHIFT_HOURS.overtimeEnd}), trừ thời gian tạm rời ca.</Text>}
      </View>

      <ScreenReveal fill={false} delay={next()}><View style={s.section}>
        <Text style={s.h2} accessibilityRole="header">Lối tắt của bạn</Text>
        <View style={s.tiles}>{actions.map(a => <AnimatedButton key={a.route} onPress={() => p.onNavigate(a.route)} style={s.tile} accessibilityRole="button" accessibilityLabel={a.unread ? `${a.title}, ${a.unreadLabel}` : a.title}>
          <View style={[s.tileIcon, { backgroundColor: theme.tints[a.tint].bg }]}><a.Icon size={20} color={theme.tints[a.tint].fg} strokeWidth={2} /></View>
          <Text style={s.tileTitle} numberOfLines={2}>{a.title}</Text>
          {a.unread && <View style={s.unread} />}
        </AnimatedButton>)}</View>
        <Text style={s.note}>Chấm đỏ: có phiếu lương / bảng công mới hơn lần xem gần nhất.</Text>
      </View></ScreenReveal>

      <ScreenReveal fill={false} delay={next()}><View style={s.section}>
        <Text style={s.h2} accessibilityRole="header">Việc hôm nay</Text>
        {p.todos === null ? <StateView kind="loading" skeletonRows={2} title="Đang tải việc hôm nay…" />
          : p.todoError ? <StateView kind="error" title="Chưa tải được việc hôm nay." onRetry={p.onRetryTodos} />
          : !p.todos.length ? <Card><View style={s.doneRow}><View style={[s.doneDot, { backgroundColor: theme.tints.green.bg }]}><ListChecks size={18} color={theme.tints.green.fg} /></View><Text style={[s.sub, { flex: 1 }]}>Không có việc nào đang chờ bạn hôm nay.</Text></View></Card>
          : <View style={s.panel}>{p.todos.map((todo, i) => <ListRow key={todo.key} first={i === 0} icon={todoIcon[todo.key] || ListChecks} tint={todoTint[todo.key]} title={todo.title} subtitle={todo.sub}
              right={<Chip tone={todo.tone} label={String(todo.count)} style={s.countChip} />} chevron={false} onPress={() => p.onNavigate(todo.route)} accessibilityLabel={`${todo.title}, ${todo.count}. ${todo.sub}`} />)}</View>}
      </View></ScreenReveal>

      {(p.team || p.teamError) && <ScreenReveal fill={false} delay={next()}><Card padding="lg"><View style={s.stack}>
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
              <Text><CountUp value={p.team.checkedIn} format={String} style={s.teamNum} /><Text style={s.teamOf}>/{p.team.total} đã vào ca</Text></Text>
              <View style={s.teamBar}>{parts.length ? parts.map(([k, n, color]) => <View key={k} style={{ flex: n, backgroundColor: color }} />) : <View style={{ flex: 1, backgroundColor: c.surfaceSunken }} />}</View>
              <View style={[s.row, { flexWrap: 'wrap', columnGap: sp.s4 }]}>{keys.map(([k, n, color]) =>
                <View key={k} style={s.teamKey}><View style={[s.teamDot, { backgroundColor: color }]} /><Text style={s.note}>{k} {n}</Text></View>)}</View>
            </View>;
          })()}
        <Text style={s.note}>Theo phạm vi phòng/đội bạn được giao, cùng số liệu với tab Đội.</Text>
      </View></Card></ScreenReveal>}

      {/* Counts of work items: plain white tiles, as on the web (counts take no tint). */}
      {p.finance !== undefined && <ScreenReveal fill={false} delay={next()}><View style={s.section}>
        <View style={s.row}>
          <Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Kế toán hôm nay</Text>
          <Button title="Mở Kế toán" variant="ghost" size="sm" onPress={() => p.onNavigate(financeRoute)} />
        </View>
        {p.financeError ? <StateView kind="error" title="Chưa tải được việc kế toán." onRetry={p.onRetryFinance} />
          : !p.finance ? <Skeleton height={96} borderRadius={theme.radius.tile} />
          : <View style={s.tileRow}>
            {([['Việc cần xử lý', p.finance.tasks], ['Thiếu chứng từ', p.finance.missing],
              ...(p.finance.adjustments === null ? [] : [['Điều chỉnh lương chờ duyệt', p.finance.adjustments]])] as [string, number][]).map(([k, n]) =>
              <FigureTile key={k} label={k} value={n} format={String} onPress={() => p.onNavigate(financeRoute)} accessibilityLabel={`${k}: ${n}, mở Kế toán`} style={s.tileCell} />)}
          </View>}
      </View></ScreenReveal>}

      <ScreenReveal fill={false} delay={next()}><View style={s.section}>
        <View style={s.row}>
          <Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Tháng {rule.month} của bạn</Text>
          {p.salary ? <Button title={showMoney ? 'Ẩn số tiền' : 'Hiện số tiền'} variant="ghost" size="sm" icon={showMoney ? <EyeOff size={18} color={c.navy} /> : <Eye size={18} color={c.navy} />} onPress={() => setShowMoney(v => !v)} accessibilityLabel={showMoney ? 'Ẩn số tiền lương' : 'Hiện số tiền lương'} /> : null}
        </View>
        {/* The web's tint for the same meaning (HR cards): work time blue, days off violet. The salary has no web tile: white. */}
        <View style={s.tileRow}>
          <FigureTile tint="blue" label="Công chuẩn" value={rule.standard} format={String} note={`${rule.days} ngày − 4`} onPress={() => p.onNavigate('PayrollList')}
            accessibilityLabel={`Công chuẩn tháng ${rule.month}: ${rule.standard} công, ${rule.days} ngày trừ 4`} style={s.tileCell} />
          <FigureTile tint="violet" label="Ngày nghỉ" value="4 CN" note={rule.sundays.join(' · ')} accessibilityLabel={`Ngày nghỉ: 4 Chủ nhật, ngày ${rule.sundays.join(', ')}`} style={s.tileCell} />
          <FigureTile label={salaryLabel} value={salaryValue} note={sheetLine} onPress={() => p.onNavigate('SalaryList')} accessibilityLabel={`${salaryAria}. ${sheetLine}`} style={s.tileCell} />
        </View>
      </View></ScreenReveal>

      <ScreenReveal fill={false} delay={next()}><TodayTimeline items={p.timeline === undefined ? [] : p.timeline} onHistory={() => p.onNavigate('CheckinHistory')} /></ScreenReveal>
      <ScreenReveal fill={false} delay={next()}><RouteWeek route={p.route ?? null} checkins={p.routeCheckins ?? 0} week={week} /></ScreenReveal>

      <ScreenReveal fill={false} delay={next()}><View style={s.section}>
        <Text style={s.h2} accessibilityRole="header">Nhịp hoạt động</Text>
        {p.noticeError !== undefined && <StateView kind="error" error={p.noticeError} title="Chưa tải được thông báo lương và bảng công." onRetry={p.onRetryNotices} />}
        {p.notices.length > 0 && <View style={s.panel}>{p.notices.map((notice, i) => <ListRow key={notice.id} first={i === 0} icon={FileText} tint="green" title={notice.title}
          subtitle={[notice.kind, notice.body].filter(Boolean).join(' · ') || undefined} onPress={notice.onPress} accessibilityLabel={`${notice.title}, đánh dấu đã đọc và mở`} />)}</View>}
        {!p.notices.length && p.noticeError === undefined && <Card><Text style={s.bodyStrong}>{active ? 'Ca làm của bạn đang mở' : 'Mọi thứ đã sẵn sàng'}</Text><Text style={s.sub}>{p.status === 'ON_BREAK' ? 'Bạn đang tạm nghỉ. Mở ca để xem các thao tác.' : active ? 'Xem trạng thái và thao tác trong mục Ca làm.' : 'Vào ca khi bạn muốn bắt đầu.'}</Text></Card>}
      </View></ScreenReveal>

      <WeatherCard ownerId={p.ownerId} />
      <View style={s.panel}>
        <ListRow first icon={ShieldCheck} title="Công việc có nhịp. Riêng tư có ranh giới." subtitle="Xem trạng thái ca và chính sách ghi nhận vị trí." onPress={() => p.onNavigate('TrackingTab')} accessibilityLabel="Xem ca làm và quyền riêng tư" />
      </View>
      <View style={s.row}>
        <Text style={[s.note, { flex: 1 }]}>Kéo xuống để làm mới · tự làm mới khi quay lại màn và khi có thông báo lương mới</Text>
        <Button title="Làm mới" variant="secondary" size="sm" onPress={p.onRefresh} accessibilityLabel="Làm mới Hôm nay" />
      </View>
    </View>
  </View>;
}
const c = theme.colors, t = theme.typography, sp = theme.spacing;
const s = StyleSheet.create({
  // App bar: white, a 1 px line under it (the web's header)
  appBar: { flexDirection: 'row', alignItems: 'center', gap: sp.s3, paddingHorizontal: sp.s4, paddingTop: sp.s2, paddingBottom: sp.s3, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.line },
  avatarRound: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  avatarLetter: { ...t.bodyStrong, color: c.navy },
  who: { flex: 1, minWidth: 0 },
  hello: { ...t.bodyStrong, color: c.ink },
  date: { ...t.caption, color: c.inkMuted },
  iconButton: { width: 44, height: 44, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.dangerText, borderWidth: 2, borderColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 13, lineHeight: 15, fontWeight: '700', color: c.onNavy, fontVariant: ['tabular-nums'] },
  offline: { flexDirection: 'row', alignItems: 'center', gap: sp.s2, paddingHorizontal: sp.s4, paddingVertical: sp.s3, backgroundColor: c.warningTint, borderBottomWidth: 1, borderBottomColor: c.line },
  offlineText: { ...t.dense, fontWeight: '600', color: c.warningText, flex: 1 },
  page: { paddingHorizontal: sp.s4, paddingTop: sp.s4, gap: 24 },
  // The attendance card: the web's white card (radius 12, 1 px line), roomier inside because it carries the day
  punch: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: theme.radius.card, padding: sp.s4, gap: sp.s3 },
  punchHead: { flexDirection: 'row', alignItems: 'flex-start', gap: sp.s3 },
  overline: { ...t.caption, color: c.inkMuted },
  shiftHours: { ...t.dense, fontWeight: '600', color: c.ink, fontVariant: ['tabular-nums'] },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 4, paddingRight: 10, minHeight: 28, borderRadius: theme.radius.xs },
  statusText: { ...t.captionBold },
  clockBlock: { gap: 2, marginTop: sp.s1 },
  clock: { ...t.display, color: c.ink },
  hint: { ...t.dense, color: c.inkMuted },
  since: { ...t.dense, color: c.inkMuted },
  facts: { flexDirection: 'row', alignItems: 'stretch', paddingVertical: sp.s3, borderRadius: theme.radius.control, backgroundColor: c.canvas, borderWidth: 1, borderColor: c.line },
  fact: { flex: 1, minWidth: 0, paddingHorizontal: sp.s3, gap: 2 },
  factLine: { width: 1, backgroundColor: c.line },
  factKey: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  factKeyText: { ...t.caption, color: c.inkMuted },
  factVal: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: c.ink, fontVariant: ['tabular-nums'] },
  actions: { gap: sp.s2, marginTop: sp.s1 },
  warn: { ...t.dense, color: c.warningText, backgroundColor: c.warningTint, padding: sp.s3, borderRadius: theme.radius.control },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: sp.s2, paddingHorizontal: sp.s3, paddingVertical: 10, borderRadius: theme.radius.control, backgroundColor: c.canvas },
  nudgeWarn: { backgroundColor: c.warningTint },
  nudgeText: { flex: 1, ...t.dense, fontWeight: '500', color: c.ink },
  rulesToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 44 },
  link: { ...t.captionBold, color: c.navy },
  rulesNote: { ...t.caption, color: c.inkMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  stack: { gap: sp.s3 },
  section: { gap: sp.s3 },
  h2: { ...t.sectionTitle, color: c.ink },
  sub: { ...t.dense, color: c.inkMuted }, note: { ...t.caption, color: c.inkMuted }, bodyStrong: { ...t.bodyStrong, color: c.ink },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: sp.s3 },
  doneDot: { width: 36, height: 36, borderRadius: theme.radius.control, alignItems: 'center', justifyContent: 'center' },
  teamNum: { ...t.figureLg, color: c.ink },
  teamOf: { ...t.dense, color: c.inkMuted },
  teamBar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 3 },
  teamKey: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  teamDot: { width: 8, height: 8, borderRadius: 4 },
  // One white panel for lists; figures sit in tiles (ui/FigureTile), tinted only where the web tints the same meaning.
  panel: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: theme.radius.card, overflow: 'hidden' },
  tileRow: { flexDirection: 'row', gap: 10 },
  tileCell: { flex: 1 },
  countChip: { alignSelf: 'center' },
  // Shortcuts: white tiles with a 1 px line (the web's cards), the meaning's tint only on the 36 px icon square
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexBasis: '23%', flexGrow: 1, minHeight: 84, gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: sp.s3, paddingHorizontal: 4, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: theme.radius.card },
  tileIcon: { width: 36, height: 36, borderRadius: theme.radius.control, alignItems: 'center', justifyContent: 'center' },
  unread: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.dangerText, borderWidth: 2, borderColor: c.surface, position: 'absolute', top: 8, right: 8 },
  tileTitle: { ...t.caption, fontWeight: '600', color: c.ink, textAlign: 'center' },
});
