import WeatherCard from './WeatherCard';
import FieldPulseLogo from '../FieldPulseLogo';
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, ShieldCheck, Cloud, CloudOff, Banknote, FileSpreadsheet, CalendarDays, PenLine, Users, MapPinOff, FileText } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import { Button, Card, Chip, ChipTone, Skeleton, StateView } from '../ui';
import ScreenReveal from '../ui/ScreenReveal';
import { SHIFT_HOURS } from '../../services/ShiftPrivacy';
import { theme } from '../../theme';

interface Notice { id: string; title: string; body?: string; kind?: string; onPress: () => void }
export interface Todo { key: string; count: number; tone: ChipTone; title: string; sub: string; route: string }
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
}

const SHIFT_CHIP: Record<string, [string, ChipTone, string]> = {
  ACTIVE: ['Trong ca', 'ok', 'Ca làm đang mở'],
  ON_BREAK: ['Tạm nghỉ', 'warn', 'Đang tạm nghỉ · mở ca để tiếp tục'],
  OVERTIME: ['Tăng ca', 'info', `Đang tăng ca · GPS ghi tới ${SHIFT_HOURS.overtimeEnd}`],
  ENDED: ['Đã kết thúc', 'mute', 'Ca gần nhất đã kết thúc'],
};

export default function HomeDashboard(p: HomeDashboardProps) {
  const active = ['ACTIVE', 'ON_BREAK', 'OVERTIME'].includes(p.status);
  const [label, tone, hint] = SHIFT_CHIP[p.status] || ['Chưa vào ca', 'mute' as ChipTone, 'Chưa bắt đầu ca'];
  const first = p.name.trim().split(' ').at(-1) || p.name;
  const today = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  const syncText = !p.online ? `Ngoại tuyến · Dữ liệu được giữ trên thiết bị${p.pending ? ` · ${p.pending} mục đang chờ đồng bộ` : ''}` : p.pending ? `${p.pending} mục đang chờ đồng bộ` : 'Dữ liệu của bạn đã được đồng bộ';
  const actions = [
    { title: 'Phiếu lương', route: 'SalaryList', Icon: Banknote, unread: p.salaryUnread, unreadLabel: 'có phiếu mới chưa xem' },
    { title: 'Bảng công', route: 'PayrollList', Icon: FileSpreadsheet, unread: p.payrollUnread, unreadLabel: 'có bảng công mới chưa xem' },
    { title: 'Xin phép', route: 'LeaveScreen', Icon: CalendarDays, unread: false, unreadLabel: '' },
    { title: 'Báo cáo', route: 'ReportScreen', Icon: PenLine, unread: false, unreadLabel: '' },
    ...(p.showStaff ? [{ title: 'Nhân sự', route: 'StaffScreen', Icon: Users, unread: false, unreadLabel: '' }] : []),
  ];
  return <View>
    {!p.online && <View style={s.offline} accessibilityRole="alert"><CloudOff size={18} color={c.warningText} /><Text style={s.offlineText}>Ngoại tuyến{p.pending ? ` · ${p.pending} mục chờ đồng bộ` : ''}. Dữ liệu được giữ trên thiết bị.</Text></View>}
    <View style={s.masthead}>
      <FieldPulseLogo size={28} /><Text style={s.wordmark}>FieldPulse</Text>
      <AnimatedButton onPress={() => p.onNavigate('ProfileTab')} accessibilityRole="button" accessibilityLabel="Mở hồ sơ cá nhân" style={s.avatarHit}>
        {p.avatarUrl ? <Image source={{ uri: p.avatarUrl }} style={s.avatar} /> : <View style={s.avatar}><Text style={s.avatarLetter}>{p.name.charAt(0).toUpperCase()}</Text></View>}
      </AnimatedButton>
    </View>
    <View style={s.page}>
      <View>
        <Text style={s.sub}>Chào {first},</Text>
        <Text style={s.headline} accessibilityRole="header">{active ? 'Công việc đang vào nhịp.' : 'Một ngày mới, một nhịp làm việc mới.'}</Text>
        <Text style={s.note}>{today}</Text>
      </View>
      <View style={s.row}>
        <Text style={[s.note, { flex: 1 }]}>Kéo xuống để làm mới · tự làm mới khi quay lại màn và khi có thông báo lương mới</Text>
        <Button title="Làm mới" variant="secondary" size="sm" onPress={p.onRefresh} accessibilityLabel="Làm mới Hôm nay" />
      </View>

      <ScreenReveal fill={false} delay={40}>
        <Card><View style={s.stack}>
          <View style={s.row}><Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Ca làm hôm nay</Text><Chip label={label} tone={tone} /></View>
          <View>
            <Text style={s.note}>Thời gian làm việc</Text>
            {p.loading ? <Skeleton width="55%" height={36} /> : <Text style={s.timer} accessibilityLabel={`Thời gian làm việc ${active ? p.elapsed : '00h 00m'}`}>{active ? p.elapsed : '00h 00m'}</Text>}
            <Text style={s.sub}>{hint}</Text>
          </View>
          {active ? <Button title={p.status === 'ON_BREAK' ? 'Mở Ca làm để tiếp tục' : 'Mở Ca làm'} onPress={() => p.onNavigate('TrackingTab')} accessibilityLabel={p.status === 'ON_BREAK' ? 'Mở Ca làm để tiếp tục' : 'Mở Ca làm'} />
            : <>
              <Button title="Bắt đầu ca" onPress={p.onStart} disabled={p.loading || !p.canStart} accessibilityHint="Kiểm tra quyền vị trí, lấy GPS, gửi máy chủ rồi mở Ca làm" />
              {p.canStart ? <Text style={s.note}>Bắt đầu ca thật ngay tại đây (cùng luồng với tab Ca làm), rồi mở Ca làm.</Text>
                : <Text style={s.warn} accessibilityRole="text">Chỉ được bắt đầu ca từ {SHIFT_HOURS.admission.replace('–', ' đến ')}. Trường hợp ngoại lệ cần quản lý đối soát.</Text>}
            </>}
          {p.status === 'ENDED' && <Button title="Xem lịch sử check-in & ca" variant="secondary" onPress={() => p.onNavigate('CheckinHistory')} />}
          {!p.locationPermission && <View style={s.warnBox}><MapPinOff size={18} color={c.warningText} /><Text style={[s.warnText, { flex: 1 }]}>Chưa có quyền vị trí. Kiểm tra quyền trước khi vào ca.</Text></View>}
          <View style={[s.row, s.divider]} accessibilityRole="text">
            {p.online ? <Cloud size={18} color={c.inkMuted} /> : <CloudOff size={18} color={c.warningText} />}
            <Text style={[s.sub, { flex: 1 }, !p.online && { color: c.warningText }]}>{syncText}</Text>
          </View>
          <Text style={s.note}>Vào ca {SHIFT_HOURS.admission} · GPS ghi {SHIFT_HOURS.morning} và {SHIFT_HOURS.afternoon} · ca tự kết thúc {SHIFT_HOURS.end} · tăng ca (đăng ký {SHIFT_HOURS.overtime}) GPS tới {SHIFT_HOURS.overtimeEnd}. Giờ làm tính từ lúc vào ca, chặn ở {SHIFT_HOURS.end} (tăng ca: {SHIFT_HOURS.overtimeEnd}), trừ thời gian tạm rời ca.</Text>
        </View></Card>
      </ScreenReveal>

      <View style={s.section}>
        <Text style={s.h2} accessibilityRole="header">Việc hôm nay</Text>
        {p.todos === null ? <StateView kind="loading" skeletonRows={2} title="Đang tải việc hôm nay…" />
          : p.todoError ? <StateView kind="error" title="Chưa tải được việc hôm nay." onRetry={p.onRetryTodos} />
          : !p.todos.length ? <Card><Text style={s.sub}>Không có việc nào đang chờ bạn hôm nay.</Text></Card>
          : <Card padding="xs">{p.todos.map(todo => <Pressable key={todo.key} onPress={() => p.onNavigate(todo.route)} accessibilityRole="button" accessibilityLabel={`${todo.title}, ${todo.count}. ${todo.sub}`} style={({ pressed }) => [s.listRow, pressed && s.pressed]}>
              <Chip label={String(todo.count)} tone={todo.tone} />
              <View style={{ flex: 1, minWidth: 0 }}><Text style={s.bodyStrong}>{todo.title}</Text><Text style={s.note}>{todo.sub}</Text></View>
              <ChevronRight size={18} color={c.inkSubtle} />
            </Pressable>)}</Card>}
      </View>

      <ScreenReveal fill={false} delay={100}><View style={s.section}>
        <Text style={s.h2} accessibilityRole="header">Nhịp hoạt động</Text>
        {p.noticeError !== undefined && <StateView kind="error" error={p.noticeError} title="Chưa tải được thông báo lương và bảng công." onRetry={p.onRetryNotices} />}
        {p.notices.length > 0 && <Card padding="xs">{p.notices.map(notice => <Pressable key={notice.id} onPress={notice.onPress} accessibilityRole="button" accessibilityLabel={`${notice.title}, đánh dấu đã đọc và mở`} style={({ pressed }) => [s.listRow, pressed && s.pressed]}>
          <View style={s.iconTile}><FileText size={20} color={c.navy} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>{notice.kind ? <Chip label={notice.kind} tone="info" /> : null}<Text style={s.bodyStrong}>{notice.title}</Text>{notice.body ? <Text style={s.sub}>{notice.body}</Text> : null}</View>
          <ChevronRight size={18} color={c.inkSubtle} />
        </Pressable>)}</Card>}
        {!p.notices.length && p.noticeError === undefined && <Card><Text style={s.bodyStrong}>{active ? 'Ca làm của bạn đang mở' : 'Mọi thứ đã sẵn sàng'}</Text><Text style={s.sub}>{p.status === 'ON_BREAK' ? 'Bạn đang tạm nghỉ. Mở ca để xem các thao tác.' : active ? 'Xem trạng thái và thao tác trong mục Ca làm.' : 'Vào ca khi bạn muốn bắt đầu.'}</Text></Card>}
      </View></ScreenReveal>

      <ScreenReveal fill={false} delay={160}><View style={s.section}>
        <Text style={s.h2} accessibilityRole="header">Lối tắt của bạn</Text>
        <View style={s.grid}>{actions.map(action => <AnimatedButton key={action.route} onPress={() => p.onNavigate(action.route)} style={s.tile} accessibilityRole="button" accessibilityLabel={action.unread ? `${action.title}, ${action.unreadLabel}` : action.title}>
          <View style={s.iconTile}><action.Icon size={20} color={c.navy} />{action.unread && <View style={s.unread} />}</View>
          <Text style={s.tileTitle}>{action.title}</Text>
        </AnimatedButton>)}</View>
        <Text style={s.note}>Chấm đỏ: có phiếu lương / bảng công mới hơn lần xem gần nhất.</Text>
      </View></ScreenReveal>

      <WeatherCard ownerId={p.ownerId} />
      <Card onPress={() => p.onNavigate('TrackingTab')} accessibilityLabel="Xem ca làm và quyền riêng tư">
        <View style={s.row}><ShieldCheck size={22} color={c.navy} /><View style={{ flex: 1 }}><Text style={s.bodyStrong}>Công việc có nhịp. Riêng tư có ranh giới.</Text><Text style={s.sub}>Xem trạng thái ca và chính sách ghi nhận vị trí.</Text></View><ChevronRight size={18} color={c.inkSubtle} /></View>
      </Card>
    </View>
  </View>;
}
const c = theme.colors, t = theme.typography, sp = theme.spacing;
const s = StyleSheet.create({
  offline: { flexDirection: 'row', alignItems: 'center', gap: sp.s2, paddingHorizontal: sp.s4, paddingVertical: sp.s3, backgroundColor: c.warningTint },
  offlineText: { ...t.bodyStrong, color: c.warningText, flex: 1 },
  masthead: { flexDirection: 'row', alignItems: 'center', gap: sp.s2, minHeight: 60, paddingLeft: sp.s4, paddingRight: sp.s2, backgroundColor: c.surface, borderBottomWidth: 1, borderColor: c.line },
  wordmark: { ...t.sectionTitle, color: c.ink, flex: 1 },
  avatarHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { ...t.bodyStrong, color: c.navy },
  page: { padding: sp.s4, gap: sp.s6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  stack: { gap: sp.s3 }, divider: { borderTopWidth: 1, borderColor: c.line, paddingTop: sp.s3 },
  section: { gap: sp.s2 },
  headline: { ...t.pageTitle, color: c.ink }, h2: { ...t.sectionTitle, color: c.ink },
  sub: { ...t.body, color: c.inkMuted }, note: { ...t.caption, color: c.inkSubtle }, bodyStrong: { ...t.bodyStrong, color: c.ink },
  timer: { ...t.figureLg, fontSize: 32, lineHeight: 40, color: c.ink },
  warn: { ...t.body, color: c.warningText, backgroundColor: c.warningTint, padding: sp.s3, borderRadius: theme.radius.control },
  warnBox: { flexDirection: 'row', gap: sp.s2, alignItems: 'flex-start', backgroundColor: c.warningTint, padding: sp.s3, borderRadius: theme.radius.control },
  warnText: { ...t.body, color: c.warningText },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: sp.s3, minHeight: 56, paddingHorizontal: sp.s3, paddingVertical: sp.s3, borderRadius: theme.radius.control },
  pressed: { backgroundColor: c.surfaceSunken },
  iconTile: { width: 36, height: 36, borderRadius: theme.radius.card, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.s2 },
  tile: { width: '31.5%', minHeight: 84, gap: sp.s2, alignItems: 'center', justifyContent: 'center', padding: sp.s3, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: theme.radius.card },
  unread: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.dangerText, position: 'absolute', top: -2, right: -2 },
  tileTitle: { ...t.caption, color: c.ink, textAlign: 'center' },
});
