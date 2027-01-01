import WeatherCard from './WeatherCard';
import DayRing from './DayRing';
import SlideToStart from './SlideToStart';
import ActionStub, { stubInk, stubMain, stubMainIcon, stubMark, stubSide, stubSlide } from './ActionStub';
import MorphStart from './MorphStart';
import HoldPlate from './HoldPlate';
import { Sign } from '../ui/Chip';
import TodayTimeline from './TodayTimeline';
import RouteWeek from './RouteWeek';
import { homeAction, homeNudge, ringModel, weekModel, RouteModel, TimelineItem } from '../../utils/homeToday';
import React, { Fragment, useState } from 'react';
import { Animated, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { ShieldCheck, CloudOff, Banknote, FileSpreadsheet, CalendarDays, CalendarCheck, PenLine, Users, MapPinOff, FileText, ListChecks, Bell, Clock, Camera, ChevronDown, ChevronUp, Eye, EyeOff } from 'lucide-react-native';
import LiveClock from './LiveClock';
import AnimatedButton from '../AnimatedButton';
import { Button, Card, Chip, ChipTone, CountUp, FigureTile, HeroFigure, ListRow, LivePulse, Skeleton, StateView } from '../ui';
import PearlRing from '../ui/PearlRing';
import ScreenReveal from '../ui/ScreenReveal';
import { SHIFT_HOURS, SHIFT_TIMES, privacyDay, trackingWindowOpen } from '../../services/ShiftPrivacy';
import { clockSkewMessage } from '../../services/ClockSkew';
import { theme, fresh, stateBlocks, blockKey, UI_KIEU } from '../../theme';
import { useReduceMotion } from '../../theme/motion';
import type { StateBlockKey, TintName } from '../../theme/designTokens';
import type { HomeCard } from '../../navigation/roleGroups';
import ScreenPurpose from '../ui/ScreenPurpose';
import { UI_HUONG } from '../../theme/uiHuong';
import { bloomLook as B, type BloomHue } from '../../theme/bloom';
import { BloomKey, Cookie, Spin, T as BT } from '../look/bloom';
import { BLOOM_HOLD } from '../look/bloomShift';
import { Vui } from '../look/bloomVui';

interface Notice { id: string; title: string; body?: string; kind?: string; onPress: () => void }
export interface Todo { key: string; count: number; tone: ChipTone; title: string; sub: string; route: string }
export interface TeamToday { total: number; checkedIn: number; notCheckedIn: number; stale: number }
export interface FinanceToday { tasks: number; missing: number; adjustments: number | null; route: string }
export interface HomeDashboardProps {
  ownerId?: string; name: string; avatarUrl?: string; status: string; elapsed: string;
  /** Hướng H: the shift has just started while Hôm nay is up (look/bloomVui useJustStarted): the mascot cheers by the greeting. */
  justStarted?: boolean;
  online: boolean; pending: number; locationPermission: boolean; loading: boolean;
  /** B192d: the phone's location switch (undefined = not read yet, treated as on); clock gap with the server (ClockSkew). */
  locationServices?: boolean; clockSkewMs?: number | null;
  /** B251 L1: what keeps background GPS off during an open shift (BackgroundTasks.ensureShiftGps); one red card, one fix button. */
  gpsProblem?: 'permission' | 'services' | 'stopped' | null; onFixGps?: () => void;
  /** Khung vào ca đang mở (07:30–08:15) hoặc vai trò IT. */
  canStart: boolean;
  /** B179: người miễn chấm công (attendanceMode EXEMPT): không nhắc vào ca. */
  exempt?: boolean;
  salaryUnread: boolean; payrollUnread: boolean; showStaff: boolean;
  notices: Notice[]; noticeError?: unknown; onRetryNotices?: () => void;
  /** null = đang tải; todoError = mọi nguồn đều lỗi (không che lỗi thành trống). */
  todos: Todo[] | null; todoError?: boolean; onRetryTodos?: () => void;
  onStart: () => void; onRefresh: () => void; onNavigate: (route: string) => void;
  /** Đề xuất B240: Hôm nay pins the action stub in the thumb zone itself (HomeAction); when off, the page draws it in place. */
  pinnedAction?: boolean;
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
  /** B116: order of the work cards (roleGroups.homeCards); route of the Đội screen (a tab, or the stack route Team). */
  cards?: HomeCard[]; teamRoute?: string;
  // Ideas 1–4 (owner 04/11/2026): check-in from Hôm nay, today's timeline, mini route, week strip.
  onCheckin?: () => void;
  /** null = still reading the phone's database. */
  timeline?: TimelineItem[] | null;
  route?: RouteModel | null; routeCheckins?: number;
  /** START times this week (from the phone). */
  weekStarts?: number[];
  /** Đề xuất B240b kiểu B: the page's scroll, for the greeting's light parallax. */
  scrollY?: Animated.Value;
}

// Đề xuất B240b (theme/uiKieu.ts): kiểu A sets the greeting and the attendance card on one full-bleed colour block that
// takes the shift's state; kiểu B lets the greeting drift away faster than the page as it scrolls (a light parallax).
// Đề xuất B240c kiểu C (Bảng hiệu ngoài trời): no block and no card — the greeting, the clock (144 px signage figures) and the
// ruler stand on the page ground in ink, the chips carry sign shapes, and the action is the gold plate on the forest slab.
// Kiểu D · Vòng Ngọc (B270): the greeting stands on the white ground; the attendance card is a quiet mist card with the day
// as a ring beside the clock (ui/PearlRing); the state's colour belongs to the one block in the thumb zone (HomeAction).
const KIEU_A = UI_KIEU === 'a', KIEU_B = UI_KIEU === 'b', KIEU_C = UI_KIEU === 'c', KIEU_D = UI_KIEU === 'd';
// Hướng H · Expressive (chosen 02/01/2027 01:45): BLOOM_CARD and HUE_OF below
const BLOOM = KIEU_D && UI_HUONG === 'h';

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
export function gpsState(status: string, now: number, overtimeStart: number | null, shiftless = false, device: { permission?: boolean; locationOn?: boolean } = {}) {
  // B192d (07/08): when GPS should record but the phone cannot (no permission, location switched off), never say "Đang ghi".
  const recording = (label: string) => device.permission === false || device.locationOn === false ? 'Không ghi được' : label;
  if (status === 'ON_BREAK') return 'Tạm dừng';
  if (status === 'ACTIVE' || status === 'OVERTIME') return trackingWindowOpen(now, overtimeStart) ? recording(overtimeStart != null && now - privacyDay(now) >= T.end ? `Tới ${SHIFT_HOURS.overtimeEnd}` : 'Đang ghi') : 'Ngoài khung giờ';
  if (shiftless && trackingWindowOpen(now)) return recording('Đang ghi');
  return status === 'ENDED' ? 'Đã tắt' : 'Chưa bật';
}

const money = (n?: number | null) => n == null ? '—' : `${Math.round(n).toLocaleString('vi-VN')} ₫`;

type ShiftProps = Pick<HomeDashboardProps, 'status' | 'elapsed' | 'loading' | 'canStart' | 'shiftStart' | 'breakMinutes' | 'onStart' | 'onCheckin' | 'onNavigate'>;
/** What the attendance card and the action stub both say about the shift. */
function shiftFacts(p: ShiftProps) {
  const active = ['ACTIVE', 'ON_BREAK', 'OVERTIME'].includes(p.status);
  const [label, , hint] = SHIFT_CHIP[p.status] || ['Chưa vào ca', 'mute' as ChipTone, 'Chưa bắt đầu ca'];
  // The one live sign on this screen: the shift clock is running (in shift or overtime). A break or no shift is a still dot.
  const live = p.status === 'ACTIVE' || p.status === 'OVERTIME';
  const since = active && p.shiftStart ? [`Vào ca ${hhmm(p.shiftStart)}`, p.breakMinutes ? `Tạm rời ${p.breakMinutes} phút` : 'Không tạm rời'] : p.status === 'ENDED' ? ['Ca đã kết thúc'] : [`Vào ca ${SHIFT_HOURS.admission}`];
  return { active, label, hint, live, since, action: homeAction(p.status, p.canStart) };
}

/**
 * The action stub of Hôm nay (đề xuất B240, 25/12/2026 · "Expressive vẽ bằng Giấy & Mực"): the one thing to do now, as a
 * cobalt ticket stub. HomeScreen pins it in the thumb zone above the dock; the page draws it in place when `pinnedAction`
 * is off. The same actions, labels and conditions as the buttons it replaces on the attendance card.
 */
export function HomeAction(p: ShiftProps & { style?: StyleProp<ViewStyle>; onHeight?: (height: number) => void; onEnd?: () => void; endOpen?: boolean; hours?: string }) {
  const { active, label, live, since, action: shown } = shiftFacts(p);
  // Đề xuất B240f: from the end of the shift the stub holds "Giữ để kết thúc ca" (the hold is the confirmation).
  const ending = !!(p.onEnd && p.endOpen && p.status === 'ACTIVE');
  const action = ending ? 'start' : shown;
  // Kiểu D: the stub is the state's colour block (theme stateBlocks) — lime when it is the person's move, the forest while
  // the shift runs, pale gold on a break, mist when nothing can be done now (ended, loading, outside the start window)
  const key = !active && p.status !== 'ENDED' && (p.loading || !p.canStart) ? 'ended' : blockKey(p.status);
  const tone = KIEU_D ? stateBlocks[key] : null, band = key === 'live';
  const ink = tone ? { color: tone.on } : null, mark = tone ? tone.accent : stubMark;
  const main = tone ? (band ? 'inverse' : 'primary') : stubMain, side = tone ? (band ? 'onDark' : 'outline') : stubSide;
  // D, slimmed Hôm nay: the working day as a ring with the pearl at now (that page has no attendance card to carry it)
  const day = tone && p.hours ? ringModel(p.status, Date.now(), p.status === 'OVERTIME', p.shiftStart) : null;
  // B240f vòng 2: the slimmed Hôm nay has no shift card, so the stub is the card: the hours (a tap opens Ca làm), the state
  const state = active ? `${label} · ${p.elapsed}` : p.status === 'ENDED' ? 'Đã hết ca' : 'Chưa vào ca';
  const head = p.hours ? <Pressable onPress={() => p.onNavigate('TrackingTab')} accessibilityRole="button" accessibilityLabel={`Ca ${p.hours}, ${state}. Mở Ca làm`} style={s.stubHead}>
    {day && tone ? <PearlRing size={56} from={day.from} to={day.to} rest={[day.lunchFrom, day.lunchTo]} track={tone.track} fill={tone.accent} pearl={tone.accent} ground={tone.bg} />
      : active && <LivePulse live={live} color={mark} size={8} />}
    <View style={s.stubWho}><Text style={[s.stubHours, ink]} numberOfLines={1} adjustsFontSizeToFit>{p.hours}</Text><Text style={[s.stubHeadText, ink]}>{state}</Text></View>
  </Pressable> : <View style={s.stubHead}>
    {active && <LivePulse live={live} color={mark} size={8} />}
    <Text style={[s.stubHeadText, ink]} numberOfLines={2}>{active ? `${label} · ${p.elapsed}` : since[0]}</Text>
    {action === 'checkin' && <Button title="Mở Ca làm" variant={side} onPress={() => p.onNavigate('TrackingTab')} accessibilityLabel="Mở Ca làm" style={s.stubSide} />}
  </View>;
  const startHint = 'Kiểm tra quyền vị trí, lấy GPS, gửi máy chủ rồi mở Ca làm';
  // H: the keys stand in the page under the shift block (HomeScreen pins nothing): the attendance card already says the state,
  // and a band over the tab bar covered the list (Claude chat 02/01 01:46). The same actions, words and conditions.
  if (BLOOM) return <View style={s.bloomKeys}>
    {ending ? <HoldPlate skin={BLOOM_HOLD} label="Giữ để kết thúc ca" sub="Giữ nút khoảng 1 giây" onComplete={p.onEnd!} accessibilityLabel="Kết thúc ca" accessibilityHint="Lấy vị trí, gửi máy chủ rồi kết thúc ca" />
      : action === 'checkin' ? <>
        <BloomKey big icon={Camera} label={p.hours ? 'Chụp ảnh check-in' : 'Check-in ảnh'} onPress={p.onCheckin || (() => p.onNavigate('TrackingTab'))} a11y="Check-in ảnh tại điểm" hint="Mở Ca làm và bật camera" />
        <BloomKey tone="plain" label="Mở Ca làm" onPress={() => p.onNavigate('TrackingTab')} />
      </>
      : action === 'resume' ? <BloomKey big label="Mở Ca làm để tiếp tục" onPress={() => p.onNavigate('TrackingTab')} />
      : action === 'history' ? <BloomKey big tone="plain" label="Xem lịch sử check-in & ca" onPress={() => p.onNavigate('CheckinHistory')} />
      : <HoldPlate skin={BLOOM_HOLD} label={p.loading ? 'Đang tải…' : 'Giữ để vào ca'} sub="Giữ nút khoảng 1 giây" onComplete={p.onStart} disabled={p.loading || !p.canStart} accessibilityLabel="Bắt đầu ca" accessibilityHint={startHint} />}
  </View>;
  return <ActionStub shape={action} live={live} head={head} style={p.style} onHeight={p.onHeight} fill={tone?.bg}>
    {ending ? <HoldPlate tone="lime" label="Giữ để kết thúc ca" sub="Giữ nút khoảng 1 giây" onComplete={p.onEnd!} accessibilityLabel="Kết thúc ca" accessibilityHint="Lấy vị trí, gửi máy chủ rồi kết thúc ca" />
      : action === 'checkin' ? <Button title={p.hours ? 'Chụp ảnh check-in' : 'Check-in ảnh'} variant={main} size="lg" pearl={KIEU_D ? Camera : undefined} icon={<Camera size={20} color={stubMainIcon} />} onPress={p.onCheckin || (() => p.onNavigate('TrackingTab'))} accessibilityLabel="Check-in ảnh tại điểm" accessibilityHint="Mở Ca làm và bật camera" />
      : action === 'resume' ? <Button title="Mở Ca làm để tiếp tục" variant={main} size="lg" pearl={KIEU_D} onPress={() => p.onNavigate('TrackingTab')} accessibilityLabel="Mở Ca làm để tiếp tục" />
      : action === 'history' ? <Button title="Xem lịch sử check-in & ca" variant={side} size="lg" onPress={() => p.onNavigate('CheckinHistory')} />
      : KIEU_A ? <MorphStart label={p.loading ? 'Đang tải…' : 'Giữ để vào ca'} sub="Giữ nút khoảng 1 giây" onComplete={p.onStart} disabled={p.loading || !p.canStart} accessibilityLabel="Bắt đầu ca" accessibilityHint={startHint} />
      : KIEU_C || KIEU_D ? <HoldPlate label={p.loading ? 'Đang tải…' : 'Giữ để vào ca'} sub="Giữ nút khoảng 1 giây" onComplete={p.onStart} disabled={p.loading || !p.canStart} accessibilityLabel="Bắt đầu ca" accessibilityHint={startHint} />
      : <SlideToStart ground={stubSlide} label={p.loading ? 'Đang tải…' : 'Trượt để vào ca'} onComplete={p.onStart} disabled={p.loading || !p.canStart} accessibilityLabel="Bắt đầu ca" accessibilityHint={startHint} />}
  </ActionStub>;
}

// Hôm nay, direction "B · Bạc hà tươi" (owner 09/11/2026: "làm lại hoàn toàn toàn bộ giao diện app mobile, thêm animation,
// style trẻ trung hiện đại không cần dựa theo bảng web"; chosen and drawn on the Claude Design canvas
// designs/fieldpulse-app-tre-trung, artboards HuongB and B-TrongCa). A friendly two-line greeting, then the attendance card
// first and largest: the working day as a ring with the clock (or the time worked) in the middle, GPS / points / sync as
// chips, and "Trượt để vào ca" — or Check-in ảnh and Mở Ca làm during the shift. Below: shortcuts as pills, today's work, the
// team or accounting counts, the month, the timeline and the route. Same data, same actions and words as before.
// Đề xuất B240 (25/12/2026, "Expressive vẽ bằng Giấy & Mực", chưa duyệt): the card keeps the state of the shift — the clock or
// the time worked as the screen's big figure, the ruler, the chips, the warnings — and the action leaves it for the stub in
// the thumb zone (HomeAction). Shortcuts are one sheet cut into stubs instead of a sideways scroll.
export default function HomeDashboard(p: HomeDashboardProps) {
  const [showMoney, setShowMoney] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const now = p.now ?? Date.now();
  const { active, label, hint, live, since, action } = shiftFacts(p);
  const gpsCard = gpsCardOf(p.status, p.gpsProblem);
  const first = p.name.trim().split(' ').at(-1) || p.name;
  const today = new Date(now).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' });
  const greeting = p.status === 'ACTIVE' ? ['Đang trong ca,', `làm tốt lắm ${first}!`] : p.status === 'OVERTIME' ? ['Đang tăng ca,', `cố lên ${first}!`]
    : p.status === 'ON_BREAK' ? ['Đang tạm nghỉ,', `nhớ quay lại nhé ${first}.`] : p.status === 'ENDED' ? ['Hết ca rồi,', `nghỉ ngơi nhé ${first}!`] : [`Chào ${first},`, p.exempt ? 'chúc bạn một ngày tốt lành!' : 'sẵn sàng vào ca?'];
  const syncText = !p.online ? `Ngoại tuyến · Dữ liệu được giữ trên thiết bị${p.pending ? ` · ${p.pending} mục đang chờ đồng bộ` : ''}` : p.pending ? `${p.pending} mục đang chờ đồng bộ` : 'Dữ liệu của bạn đã được đồng bộ';
  const overtime = p.status === 'OVERTIME' || p.overtimeStart != null;
  const ring = ringModel(p.status, now, overtime, p.shiftStart, p.exempt);
  const nudge =homeNudge(p.status, now, { canStart: p.canStart, exempt: p.exempt, reportDue: !!p.todos?.some(todo => todo.key === 'report') });
  const week = weekModel(p.weekStarts || [], now, p.status);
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
  const gps = gpsState(p.status, now, p.overtimeStart ?? null, p.shiftless, { permission: p.locationPermission, locationOn: p.locationServices });
  const gpsOn = gps === 'Đang ghi' || gps.startsWith('Tới ');
  const reduceMotion = useReduceMotion();
  const hue = bloomHueOf(p.status);
  const tone = BLOOM ? BLOOM_CARD[hue] : KIEU_C ? GROUND : KIEU_D ? CARD : stateBlocks[blockKey(p.status)], bs = KIEU_A ? BLOCK[blockKey(p.status)] : KIEU_C ? GROUND_STYLE : BLOOM ? BLOOM_STYLE[hue] : KIEU_D ? CARD_STYLE : null;
  // D: the date, the greeting and the bell stand on the white ground (`hs`); `bs` is the attendance card's own tones, and the
  // figure steps down to leave room for the ring beside it
  const hs = KIEU_D ? null : bs, figure = KIEU_D ? 'sm' as const : bs ? 'xl' as const : 'lg' as const;
  // C: what the GPS chip's sign says — round when it records, a triangle when it cannot, a diamond outside the window or on a break
  const gpsSign: ChipTone = gpsOn ? 'ok' : gps === 'Không ghi được' ? 'warn' : gps === 'Ngoài khung giờ' || gps === 'Tạm dừng' ? 'info' : 'mute';
  const syncWarn = !p.online || p.pending > 0;
  const drift = KIEU_B && p.scrollY && !reduceMotion ? {
    opacity: p.scrollY.interpolate({ inputRange: [0, 140], outputRange: [1, 0], extrapolate: 'clamp' }),
    transform: [{ translateY: p.scrollY.interpolate({ inputRange: [-100, 0, 200], outputRange: [30, 0, -70], extrapolate: 'clamp' }) }],
  } : null;
  let reveal = 0;
  const next = () => (reveal += 1) * 50;
  // the three work cards, drawn in the order of p.cards (called while rendering, so the reveal delays follow that order)
  const cardViews: Record<HomeCard, () => React.ReactNode> = {
    todos: () => <ScreenReveal fill={false} delay={next()}><View style={s.section}>
      <Text style={s.h2} accessibilityRole="header">Việc hôm nay</Text>
      {p.todos === null ? <StateView kind="loading" skeletonRows={2} title="Đang tải việc hôm nay…" />
        : p.todoError ? <StateView kind="error" title="Chưa tải được việc hôm nay." onRetry={p.onRetryTodos} />
        : !p.todos.length ? <Card><View style={s.doneRow}><View style={[s.doneDot, { backgroundColor: fresh.tealTint }]}><ListChecks size={18} color={fresh.teal} /></View><Text style={[s.sub, { flex: 1 }]}>Không có việc nào đang chờ bạn hôm nay.</Text></View></Card>
        : <View style={s.panel}>{p.todos.map((todo, i) => <ListRow key={todo.key} first={i === 0} icon={todoIcon[todo.key] || ListChecks} tint={todoTint[todo.key]} title={todo.title} subtitle={todo.sub}
            right={<Chip tone={todo.tone} label={String(todo.count)} style={s.countChip} />} chevron={false} onPress={() => p.onNavigate(todo.route)} accessibilityLabel={`${todo.title}, ${todo.count}. ${todo.sub}`} />)}</View>}
    </View></ScreenReveal>,
    team: () => (p.team || p.teamError) && <ScreenReveal fill={false} delay={next()}><Card padding="lg"><View style={s.stack}>
      <View style={s.row}>
        <Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Đội hôm nay</Text>
        <Button title="Mở Đội" variant="ghost" size="sm" onPress={() => p.onNavigate(p.teamRoute || 'ManagerDashboardTab')} accessibilityLabel="Mở màn Đội" />
      </View>
      {p.teamError ? <StateView kind="error" title="Chưa tải được số liệu đội." onRetry={p.onRetryTeam} />
        : p.team && (() => {
          // Same stacked bar as the Đội tab: tín hiệu tốt · tín hiệu cũ · chưa vào ca.
          const stale = Math.min(p.team.stale, p.team.checkedIn), good = Math.max(0, p.team.checkedIn - stale);
          const keys = [['Tín hiệu tốt', good, fresh.ring], ['Tín hiệu cũ', stale, c.warningText], ['Chưa vào ca', p.team.notCheckedIn, c.line]] as const;
          const parts = keys.filter(([, n]) => n > 0);
          return <View style={s.stack} accessible accessibilityLabel={`Đội hôm nay: ${p.team.checkedIn} trên ${p.team.total} đã vào ca, tín hiệu cũ ${p.team.stale}, chưa vào ca ${p.team.notCheckedIn}`}>
            <Text><CountUp value={p.team.checkedIn} format={String} style={s.teamNum} /><Text style={s.teamOf}>/{p.team.total} đã vào ca</Text></Text>
            <View style={s.teamBar}>{parts.length ? parts.map(([k, n, color]) => <View key={k} style={{ flex: n, backgroundColor: color }} />) : <View style={{ flex: 1, backgroundColor: c.surfaceSunken }} />}</View>
            <View style={[s.row, { flexWrap: 'wrap', columnGap: sp.s4 }]}>{keys.map(([k, n, color]) =>
              <View key={k} style={s.teamKey}><View style={[s.teamDot, { backgroundColor: color }]} /><Text style={s.note}>{k} {n}</Text></View>)}</View>
          </View>;
        })()}
      <Text style={s.note}>Theo phạm vi phòng/đội bạn được giao, cùng số liệu với màn Đội.</Text>
    </View></Card></ScreenReveal>,
    // Counts of work items: plain white tiles (counts take no tint).
    finance: () => p.finance !== undefined && <ScreenReveal fill={false} delay={next()}><View style={s.section}>
      <View style={s.row}>
        <Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Kế toán hôm nay</Text>
        <Button title="Mở Kế toán" variant="ghost" size="sm" onPress={() => p.onNavigate(financeRoute)} />
      </View>
      {/* Chụp hóa đơn (B116 GĐ1): the accountant's biggest job on the phone, one press from Hôm nay */}
      <Button title="Chụp hóa đơn" size="lg" icon={<Camera size={20} color={c.onNavy} />} onPress={() => p.onNavigate('ReceiptCapture')}
        accessibilityLabel="Chụp hóa đơn, máy tự tìm dòng ACB" testID="home-receipt" />
      <Text style={s.receiptHint}>Máy tự đọc số tiền và tìm dòng ACB.</Text>
      {p.financeError ? <StateView kind="error" title="Chưa tải được việc kế toán." onRetry={p.onRetryFinance} />
        : !p.finance ? <Skeleton height={96} borderRadius={theme.radius.tile} />
        : <View style={s.tileRow}>
          {([['Việc cần xử lý', p.finance.tasks], ['Thiếu chứng từ', p.finance.missing],
            ...(p.finance.adjustments === null ? [] : [['Điều chỉnh lương chờ duyệt', p.finance.adjustments]])] as [string, number][]).map(([k, n]) =>
            <FigureTile key={k} label={k} value={n} format={String} onPress={() => p.onNavigate(financeRoute)} accessibilityLabel={`${k}: ${n}, mở Kế toán`} style={s.tileCell} />)}
        </View>}
    </View></ScreenReveal>,
    // Văn phòng (B116 GĐ2): send a paper to the accountant, one press from Hôm nay
    docs: () => <ScreenReveal fill={false} delay={next()}><View style={s.section}>
      <Text style={s.h2} accessibilityRole="header">Giấy tờ cho kế toán</Text>
      <Button title="Gửi giấy tờ" size="lg" icon={<Camera size={20} color={c.onNavy} />} onPress={() => p.onNavigate('SendDocument')}
        accessibilityLabel="Gửi giấy tờ, chụp ảnh rồi gửi cho kế toán" testID="home-send-document" />
      <Text style={s.receiptHint}>Chụp hóa đơn, giấy tờ rồi gửi cho kế toán.</Text>
    </View></ScreenReveal>,
  };

  return <View style={s.page}>
    <View style={KIEU_A && bs ? [s.block, bs.block] : s.head}>
    <Animated.View style={[s.top, drift]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.date, hs?.muted]}>{today}</Text>
        {/* 3 lines: a long name wraps instead of being cut where text cannot shrink (web, very large font scale) */}
        {(() => {
          const words = <Text style={[s.greeting, hs?.greeting]} accessibilityRole="header" numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.7}>{greeting[0]}{'\n'}{KIEU_D ? <Text style={s.greetingSub}>{greeting[1]}</Text> : greeting[1]}</Text>;
          return BLOOM && p.justStarted ? <Vui kind="vao-ca" size={76}>{words}</Vui> : words;
        })()}
      </View>
      <AnimatedButton onPress={() => p.onNavigate('Notifications')} style={[s.iconButton, hs?.chip]} accessibilityRole="button" accessibilityLabel={unread ? `${unread} thông báo chưa đọc, mở hộp thông báo` : 'Không có thông báo chưa đọc, mở hộp thông báo'}>
        <Bell size={20} color={hs ? tone.on : c.ink} strokeWidth={2} />
        {unread > 0 && <View style={[s.count, hs?.count]}><Text style={s.countText}>{unread > 9 ? '9+' : unread}</Text></View>}
      </AnimatedButton>
    </Animated.View>
    {!KIEU_A && <ScreenPurpose guide="Home" style={{ paddingHorizontal: 0, marginTop: -sp.s3, marginBottom: 0 }} />}
    {!p.online && <View style={s.offline} accessibilityRole="alert"><CloudOff size={18} color={c.warningText} /><Text style={s.offlineText}>Ngoại tuyến{p.pending ? ` · ${p.pending} mục chờ đồng bộ` : ''}. Dữ liệu được giữ trên thiết bị.</Text></View>}

    {/* Chấm công: the screen's first and largest answer — how is my shift today, and the one thing to do now */}
    <ScreenReveal fill={false} delay={0}><View style={[s.punch, KIEU_D ? bs?.block : bs && s.punchOnBlock, BLOOM && s.punchBloom]}>
      {BLOOM && <Spin style={s.punchShape}><Cookie size={240} color={tone.track} /></Spin>}
      <DayRing model={ring} elapsed={p.elapsed} active={active} tone={bs ? { tick: tone.track, lunch: tone.soft, worked: tone.accent, text: tone.onMuted, ground: tone.bg } : undefined}>
        {active ? <>
          <View style={s.ringStatus}><LivePulse live={live} color={BLOOM ? B.hue.lime.bg : bs ? tone.accent : fresh.glow} size={8} /><Text style={[s.ringStatusText, bs?.accent]}>{label}</Text></View>
          {p.loading ? <Skeleton width={160} height={64} borderRadius={12} /> : <HeroFigure value={p.elapsed} color={bs ? tone.on : fresh.onDock} size={figure} />}
          <Text style={[s.ringSub, bs?.muted]}>đã làm hôm nay</Text>
        </> : <>
          <Text style={[s.ringSub, bs?.muted]}>{p.status === 'ENDED' ? label : 'Bây giờ'}</Text>
          {/* the time now, ticking, until the shift starts */}
          <LiveClock hero={{ color: bs ? tone.on : fresh.onDock, tailColor: bs ? tone.onMuted : fresh.onDockMuted, size: figure }} start={now} />
          <Text style={[s.ringShift, bs?.accent]}>Ca {SHIFT_HOURS.morning.split('–')[0]} – {SHIFT_HOURS.end}</Text>
        </>}
      </DayRing>
      <Text style={[s.since, bs?.muted]}>{since.join(' · ')}{active ? ` · ${hint}` : ''}</Text>

      <View style={s.chips}>
        <View style={[s.chip, bs?.chip, gpsOn && (bs ? bs.chip : s.chipOn)]} accessible accessibilityLabel={`GPS: ${gps}`}>
          {KIEU_C ? <Sign tone={gpsSign} color={SIGN_COLOR[gpsSign]} /> : gpsOn && <View style={[s.chipDot, bs?.dot]} />}
          <Text style={[s.chipText, bs?.muted, gpsOn && (bs ? bs.on : s.chipTextOn)]}>GPS <Text>{gps}</Text></Text>
        </View>
        <View style={[s.chip, bs?.chip]} accessible accessibilityLabel={`Điểm vị trí hôm nay: ${p.pointsToday == null ? 'chưa đọc được' : p.pointsToday}`}>
          {KIEU_C && <Sign tone="info" color={SIGN_COLOR.info} />}
          {p.pointsToday == null ? <Text style={[s.chipText, bs?.muted]}>—</Text> : <CountUp value={p.pointsToday} format={String} style={[s.chipText, bs?.muted]} />}
          <Text style={[s.chipText, bs?.muted]} numberOfLines={1}>điểm vị trí</Text>
        </View>
        <View style={[s.chip, bs?.chip, (!p.online || p.pending > 0) && !BLOOM ? s.chipWarn : (bs ? bs.chip : s.chipOn)]} accessible accessibilityLabel={syncText}>
          {KIEU_C && <Sign tone={syncWarn ? 'warn' : 'ok'} color={SIGN_COLOR[syncWarn ? 'warn' : 'ok']} />}
          <Text style={[s.chipText, bs?.muted, (!p.online || p.pending > 0) && !BLOOM ? s.chipTextWarn : (bs ? bs.on : s.chipTextOn)]}>{!p.online ? 'Ngoại tuyến' : p.pending ? `${p.pending} chờ gửi` : 'Đã đồng bộ'}</Text>
        </View>
      </View>

      <View style={s.actions}>
        {/* the action itself (slide to start, check-in, resume, history) is the stub in the thumb zone: HomeAction */}
        {action === 'none' && <Text style={s.warn} accessibilityRole="text">Chỉ được bắt đầu ca từ {SHIFT_HOURS.admission.replace('–', ' đến ')}. Trường hợp ngoại lệ cần quản lý đối soát.</Text>}
        {nudge &&<View style={[s.nudge, nudge.tone === 'warn' && s.nudgeWarn]} accessibilityRole="text">
          <Clock size={16} color={nudge.tone === 'warn' ? c.warningText : fresh.teal} />
          <Text style={[s.nudgeText, nudge.tone === 'warn' && { color: c.warningText }]}>{nudge.text}</Text>
        </View>}
        {gpsCard && <GpsProblemCard card={gpsCard} onFix={p.onFixGps} />}
        {!gpsCard && !p.locationPermission && <View style={[s.nudge, s.nudgeWarn]}><MapPinOff size={16} color={c.warningText} /><Text style={[s.nudgeText, { color: c.warningText }]}>Chưa có quyền vị trí nên GPS không ghi được. Vào Cài đặt, cho phép app dùng Vị trí.</Text></View>}
        {!gpsCard && p.locationPermission && p.locationServices === false && <View style={[s.nudge, s.nudgeWarn]}><MapPinOff size={16} color={c.warningText} /><Text style={[s.nudgeText, { color: c.warningText }]}>Vị trí trên máy đang tắt nên GPS không ghi được. Kéo thanh trên cùng xuống, bật Vị trí.</Text></View>}
        {p.clockSkewMs != null && <View style={[s.nudge, s.nudgeWarn]}><Clock size={16} color={c.warningText} /><Text style={[s.nudgeText, { color: c.warningText }]}>{clockSkewMessage(p.clockSkewMs)}</Text></View>}
      </View>

      <Pressable onPress={() => setRulesOpen(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: rulesOpen }} accessibilityLabel="Giờ làm và GPS" style={s.rulesToggle}>
        <Text style={[s.link, bs?.accent]}>Giờ làm và GPS</Text>{rulesOpen ? <ChevronUp size={16} color={bs ? tone.accent : fresh.glow} /> : <ChevronDown size={16} color={bs ? tone.accent : fresh.glow} />}
      </Pressable>
      {rulesOpen && <Text style={[s.rulesNote, bs?.muted]}>Vào ca {SHIFT_HOURS.admission} · GPS ghi {SHIFT_HOURS.morning} và {SHIFT_HOURS.afternoon} · ca tự kết thúc {SHIFT_HOURS.end} · tăng ca (đăng ký {SHIFT_HOURS.overtime}) GPS tới {SHIFT_HOURS.overtimeEnd}. Giờ làm tính từ lúc vào ca, chặn ở {SHIFT_HOURS.end} (tăng ca: {SHIFT_HOURS.overtimeEnd}), trừ thời gian tạm rời ca.</Text>}
    </View></ScreenReveal>
    </View>
    {KIEU_A && <ScreenPurpose guide="Home" style={{ paddingHorizontal: 0, marginBottom: 0 }} />}
    {!p.pinnedAction && <HomeAction {...p} />}

    <View style={s.section}>
      <Text style={s.h2} accessibilityRole="header">Lối tắt của bạn</Text>
      {/* One cream sheet cut into stubs, two across (đề xuất B240, grouping): every shortcut on screen, none hidden behind a sideways scroll */}
      <View style={s.grid}>{actions.map((a, i) => {
        // H: each shortcut is a field of the colour of its meaning, the icon large at the top, the words at the foot
        const h = BLOOM ? B.hue[HUE_OF[a.tint] || 'plain'] : null;
        return <ScreenReveal key={a.route} fill={false} pop delay={120 + i * 70} style={s.gridCell}>
          <AnimatedButton onPress={() => p.onNavigate(a.route)} style={[s.pill, h && [s.pillBloom, { backgroundColor: h.bg }]]} accessibilityRole="button" accessibilityLabel={a.unread ? `${a.title}, ${a.unreadLabel}` : a.title}>
            <View style={[s.pillIcon, h ? s.pillIconBloom : { backgroundColor: theme.tints[a.tint].bg }]}><a.Icon size={h ? 28 : 18} color={h ? h.on : theme.tints[a.tint].fg} strokeWidth={h ? 2.4 : 2.2} /></View>
            <Text style={[s.pillText, h && [s.pillTextBloom, { color: h.on }]]}>{a.title}</Text>
            {a.unread && <View style={s.unread} />}
          </AnimatedButton>
        </ScreenReveal>;
      })}</View>
      <Text style={s.note}>Chấm đỏ: có phiếu lương / bảng công mới hơn lần xem gần nhất.</Text>
    </View>

    {/* B116: the work cards in the person's order (homeCards); a card without data is not drawn */}
    {(p.cards || ['todos', 'team', 'finance']).map(k => <Fragment key={k}>{cardViews[k]()}</Fragment>)}

    <ScreenReveal fill={false} delay={next()}><View style={s.section}>
      <View style={s.row}>
        <Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Tháng {rule.month} của bạn</Text>
        {p.salary ? <Button title={showMoney ? 'Ẩn số tiền' : 'Hiện số tiền'} variant="ghost" size="sm" icon={showMoney ? <EyeOff size={18} color={c.navy} /> : <Eye size={18} color={c.navy} />} onPress={() => setShowMoney(v => !v)} accessibilityLabel={showMoney ? 'Ẩn số tiền lương' : 'Hiện số tiền lương'} /> : null}
      </View>
      {/* Tints by meaning: work time blue, days off violet. The salary is white. */}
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
  </View>;
}
const c = theme.colors, t = theme.typography, sp = theme.spacing;
const s = StyleSheet.create({
  receiptHint: { ...t.bodyLg, color: c.inkMuted },
  page: { paddingHorizontal: 18, paddingTop: sp.s4, gap: 20 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: sp.s3 },
  date: { ...t.caption, color: c.inkMuted },
  // kiểu C: the clock is the sign on Hôm nay, so the greeting steps down to a 30 px title
  // D: the first line is the page title (as "Chào Hà" on the slimmed page), the second a quiet 22 px line under it, so the
  // greeting takes two lines and the attendance card stays above the pinned block
  greeting: { ...(KIEU_C ? t.h1 : KIEU_D ? t.pageTitle : t.pageTitleXl), color: c.ink },
  greetingSub: KIEU_D ? { ...t.h2, color: c.inkMuted } : {},
  iconButton: { width: 46, height: 46, borderRadius: KIEU_D ? 23 : 12, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', ...theme.shadows.card },
  count: { position: 'absolute', top: -5, right: -5, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: fresh.badge, borderWidth: 2, borderColor: c.canvas, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 12, lineHeight: 14, fontWeight: '800', color: c.onNavy, fontVariant: ['tabular-nums'] },
  offline: { flexDirection: 'row', alignItems: 'center', gap: sp.s2, paddingHorizontal: sp.s4, paddingVertical: sp.s3, borderRadius: KIEU_D ? theme.radius.control : 12, backgroundColor: c.warningTint },
  offlineText: { ...t.dense, fontWeight: '700', color: c.warningText, flex: 1 },
  head: { gap: 20 },
  // B240b kiểu A: the state's colour as one full-bleed block under the status bar, its lower corners rounded big
  block: { marginHorizontal: -18, marginTop: -sp.s4, paddingHorizontal: 18, paddingTop: sp.s4, paddingBottom: 28, gap: 20, borderBottomLeftRadius: 40, borderBottomRightRadius: 40 },
  // The attendance card (direction C): an ink ticket on the paper ground — paper-white words, lime for what is live
  // D: a mist card (its colour comes from CARD below), no shadow
  punch: { backgroundColor: fresh.dock, borderRadius: KIEU_D ? theme.radius.card : KIEU_B ? 28 : 20, padding: 20, gap: 14, alignItems: 'stretch', ...(KIEU_D ? null : theme.shadows.elevated) },
  punchOnBlock: { backgroundColor: 'transparent', padding: 0, borderRadius: 0, ...theme.shadows.none },
  ringStatus: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  ringStatusText: { ...t.captionBold, color: fresh.glow },
  ringSub: { ...t.caption, color: fresh.onDockMuted },
  ringShift: { ...t.captionBold, color: fresh.glow },
  since: { ...t.caption, color: fresh.onDockMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: KIEU_C ? 7 : 4, paddingHorizontal: KIEU_C || KIEU_D ? 12 : 10, paddingVertical: KIEU_C || KIEU_D ? 7 : 6, borderRadius: KIEU_C || KIEU_D ? 999 : 8, backgroundColor: 'rgba(255, 253, 248, 0.1)' },
  chipOn: { backgroundColor: fresh.glowSoft },
  chipWarn: { backgroundColor: c.warningTint },
  chipDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: fresh.glow },
  chipText: { ...t.caption, color: fresh.onDockMuted, fontVariant: ['tabular-nums'] },
  chipTextOn: { color: fresh.glow, fontWeight: '700' },
  chipTextWarn: { color: c.warningText, fontWeight: '700' },
  actions: { gap: sp.s2 },
  // The action stub: its head line (white on cobalt, figures in step) and the narrow second action beside it
  stubHead: { flexDirection: 'row', alignItems: 'center', gap: KIEU_D ? 12 : 6, minHeight: 28 },
  stubHeadText: { flex: 1, ...t.bodyStrong, color: stubInk, fontVariant: ['tabular-nums'] },
  stubWho: { flex: 1 },
  stubHours: { ...t.display, fontSize: 34, lineHeight: 40, color: stubInk },
  stubSide: { paddingHorizontal: 14 },
  warn: { ...t.dense, color: c.warningText, backgroundColor: c.warningTint, padding: sp.s3, borderRadius: 12 },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: sp.s2, paddingHorizontal: sp.s3, paddingVertical: 10, borderRadius: 12, backgroundColor: fresh.tealSoft },
  nudgeWarn: { backgroundColor: c.warningTint },
  gpsCard: { gap: sp.s2, padding: sp.s4, borderRadius: 12, backgroundColor: c.dangerTint, borderWidth: 1, borderColor: c.dangerText },
  gpsCardHead: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  gpsCardTitle: { ...t.dense, fontWeight: '700', color: c.dangerText, flex: 1 },
  gpsCardText: { ...t.dense, color: c.dangerText },
  nudgeText: { flex: 1, ...t.dense, fontWeight: '600', color: fresh.onTint },
  rulesToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 44 },
  link: { ...t.captionBold, color: fresh.glow },
  rulesNote: { ...t.caption, color: fresh.onDockMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  stack: { gap: sp.s3 },
  section: { gap: sp.s3 },
  h2: { ...t.sectionTitle, color: c.ink },
  sub: { ...t.dense, color: c.inkMuted }, note: { ...t.caption, color: c.inkMuted }, bodyStrong: { ...t.bodyStrong, color: c.ink },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: sp.s3 },
  doneDot: { width: 40, height: 40, borderRadius: KIEU_D ? 20 : 10, alignItems: 'center', justifyContent: 'center' },
  teamNum: { ...t.figureLg, color: c.ink },
  teamOf: { ...t.dense, color: c.inkMuted },
  teamBar: { flexDirection: 'row', height: 12, borderRadius: 3, overflow: 'hidden', gap: 3 },
  teamKey: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  teamDot: { width: 8, height: 8, borderRadius: 4 },
  // One white panel for lists, floating on a soft shadow.
  panel: { backgroundColor: c.surface, borderRadius: theme.radius.card, overflow: 'hidden', ...theme.shadows.card },
  tileRow: { flexDirection: 'row', gap: 10 },
  tileCell: { flex: 1 },
  countChip: { alignSelf: 'center' },
  // Shortcuts (đề xuất B240): one cream sheet cut into stubs by 3 px strips of the paper ground, a square tinted icon on each
  // B240c kiểu C: separate white plates 10 px apart, 18 px corners (no shared sheet)
  grid: KIEU_C || BLOOM ? { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }
    : { flexDirection: 'row', flexWrap: 'wrap', gap: 3, borderRadius: theme.radius.card, overflow: 'hidden', backgroundColor: c.canvas, ...theme.shadows.card },
  gridCell: { flexBasis: '45%', flexGrow: 1 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: c.surface, ...(KIEU_C ? { borderRadius: theme.radius.tile } : null) },
  pillIcon: { width: 36, height: 36, borderRadius: KIEU_D ? 18 : 10, alignItems: 'center', justifyContent: 'center' },
  pillText: { ...t.bodyStrong, color: c.ink, flex: 1 },
  // H: the shortcut tile (icon over words) and the attendance card's corners and turning shape
  pillBloom: { flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'space-between', minHeight: 112, borderRadius: 28, padding: 16, gap: 12 },
  pillIconBloom: { width: 'auto', height: 'auto' },
  pillTextBloom: { ...BT.key, flex: 0 },
  punchBloom: { borderRadius: 44, padding: 24, overflow: 'hidden' },
  bloomKeys: { gap: 8 },
  punchShape: { position: 'absolute', right: -80, top: -70 },
  unread: { width: 10, height: 10, borderRadius: 5, backgroundColor: fresh.badge, borderWidth: 2, borderColor: c.surface, position: 'absolute', top: 10, right: 10 },
});
// B240b kiểu A: the words and marks of the colour block for each shift state (theme stateBlocks), built once.
const blockStyle = (b: { bg: string; on: string; onMuted: string; accent: string; chip: string }) => StyleSheet.create({
  block: { backgroundColor: b.bg }, greeting: { color: b.on }, count: { borderColor: b.bg },
  muted: { color: b.onMuted }, accent: { color: b.accent }, on: { color: b.on, fontWeight: '700' },
  chip: { backgroundColor: b.chip }, dot: { backgroundColor: b.accent },
});
const BLOCK = Object.fromEntries((Object.keys(stateBlocks) as StateBlockKey[]).map(k => [k, blockStyle(stateBlocks[k])])) as Record<StateBlockKey, ReturnType<typeof blockStyle>>;
// B240c kiểu C: the same roles drawn on the page ground — ink words (13.7:1), muted 6.9:1, forest for what is live, white
// chips; the ruler's ticks are the line colour, worked ticks forest (gold never sits on the light ground).
const GROUND = { bg: c.canvas, on: c.ink, onMuted: c.inkMuted, accent: fresh.teal, track: c.line, soft: c.surfaceSunken, chip: c.surface } as const;
const GROUND_STYLE = blockStyle(GROUND);
// Kiểu D: the same roles on the mist attendance card — ink words, the forest for what is live (lime in the dark), white chips
const CARD = { bg: c.surface, on: c.ink, onMuted: c.inkMuted, accent: fresh.teal, track: c.line, soft: c.surfaceSunken, chip: c.canvas } as const;
const CARD_STYLE = blockStyle(CARD);
// Hướng H (chosen 02/01/2027 01:45): the attendance card is the shift's field of colour, as on the slimmed Hôm nay — violet at
// work (the live marks lime), sun on a break, the quiet lilac before and after — with each hue's own words (7:1) and chips
// a reader can still pick out: ink chips on the violet, the paler sun, the floating white on the lilac.
const BLOOM_CARD = {
  // Liquid Glass ít màu: white on the violet card; lime is only the live dot of "Trong ca" (LivePulse below)
  violet: { bg: B.hue.violet.bg, on: B.hue.violet.on, onMuted: B.hue.violet.mute, accent: B.hue.violet.on, track: B.hue.violet.shape, soft: B.hue.violet.shape, chip: B.inkKey.bg },
  sun: { bg: B.hue.plain.bg, on: B.hue.plain.on, onMuted: B.hue.plain.mute, accent: B.hue.plain.on, track: B.hue.plain.shape, soft: B.hue.plain.shape, chip: B.hue.plain.shape },
  plain: { bg: B.hue.plain.bg, on: B.hue.plain.on, onMuted: B.hue.plain.mute, accent: B.key.bg, track: B.hue.plain.shape, soft: B.hue.plain.shape, chip: B.float },
};
const BLOOM_STYLE = { violet: blockStyle(BLOOM_CARD.violet), sun: blockStyle(BLOOM_CARD.sun), plain: blockStyle(BLOOM_CARD.plain) };
const bloomHueOf = (status: string): keyof typeof BLOOM_CARD => status === 'ACTIVE' || status === 'OVERTIME' ? 'violet' : status === 'ON_BREAK' ? 'sun' : 'plain';
// the shortcuts' tints as H's hues (by meaning: money mint, work time sky, leave violet, reports sun, people the quiet lilac)
const HUE_OF: Partial<Record<TintName, BloomHue>> = { green: 'mint', blue: 'sky', violet: 'violet', amber: 'sun', slate: 'plain' };
const SIGN_COLOR: Record<ChipTone, string> = { ok: c.successText, warn: c.warningText, danger: c.dangerText, info: fresh.teal, mute: c.inkMuted };
const GPS_CARD = {
  permission: { text: 'App chưa được dùng vị trí nên không ghi được đường đi. Bấm Mở cài đặt, cho app dùng vị trí mọi lúc.', button: 'Mở cài đặt' },
  services: { text: 'Vị trí trên máy đang tắt nên không ghi được đường đi. Bấm Bật vị trí rồi bật công tắc Vị trí.', button: 'Bật vị trí' },
  stopped: { text: 'GPS chạy nền đã dừng dù ca còn mở. Bấm Bật lại GPS. Nếu vẫn dừng, tắt tiết kiệm pin cho app.', button: 'Bật lại GPS' },
};
/** B251 L1: the red card's words while a shift is open and background GPS is not running (also used by HomeGon). */
export const gpsCardOf = (status: string, problem?: 'permission' | 'services' | 'stopped' | null) =>
  (status === 'ACTIVE' || status === 'OVERTIME') && problem ? GPS_CARD[problem] : null;
export function GpsProblemCard({ card, onFix }: { card: { text: string; button: string }; onFix?: () => void }) {
  return <View style={s.gpsCard} accessibilityRole="alert">
    <View style={s.gpsCardHead}><MapPinOff size={18} color={c.dangerText} /><Text style={s.gpsCardTitle}>GPS chưa chạy trong ca</Text></View>
    <Text style={s.gpsCardText}>{card.text}</Text>
    <Button title={card.button} onPress={() => onFix?.()} />
  </View>;
}
