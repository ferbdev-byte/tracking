import WeatherCard from './WeatherCard';
import FieldPulseLogo from '../FieldPulseLogo';
import React from 'react';
import { Image, StyleSheet, Text, View, ScrollView } from 'react-native';
import { Activity, Play, ArrowUpRight, ArrowRight, ShieldCheck, Cloud, CloudOff, Banknote, FileSpreadsheet, CalendarDays, BarChart2, Users, MapPin } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import PulseOrbit from '../ui/PulseOrbit';
import Skeleton from '../ui/Skeleton';
import ScreenReveal from '../ui/ScreenReveal';
import { theme } from '../../theme';

interface Notice { id: string; title: string; body?: string; onPress: () => void }
export interface HomeDashboardProps {
  ownerId?: string; name: string; employeeCode?: string; avatarUrl?: string; status: string; elapsed: string;
  online: boolean; pending: number; locationPermission: boolean; loading: boolean;
  stage: 'idle' | 'processing' | 'success'; salaryUnread: boolean; payrollUnread: boolean;
  showStaff: boolean; notices: Notice[]; onWork: () => void; onNavigate: (route: string) => void;
}
export default function HomeDashboard(p: HomeDashboardProps) {
  const active = ['ACTIVE', 'ON_BREAK', 'OVERTIME'].includes(p.status);
  const status = p.status === 'ON_BREAK' ? 'Tạm nghỉ' : p.status === 'OVERTIME' ? 'Tăng ca' : active ? 'Trong ca' : 'Chưa vào ca';
  const actions = [
    { title: 'Phiếu lương', sub: 'Phiếu lương của bạn', route: 'SalaryList', Icon: Banknote, unread: p.salaryUnread },
    { title: 'Bảng công', sub: 'Ngày công & tăng ca', route: 'PayrollList', Icon: FileSpreadsheet, unread: p.payrollUnread },
    { title: 'Xin phép', sub: 'Sắp xếp thời gian', route: 'LeaveScreen', Icon: CalendarDays, unread: false },
    { title: 'Báo cáo', sub: 'Ghi nhận công việc', route: 'ReportScreen', Icon: BarChart2, unread: false },
    ...(p.showStaff ? [{ title: 'Nhân sự', sub: 'Kết nối đồng đội', route: 'StaffScreen', Icon: Users, unread: false }] : []),
  ];
  return <View style={s.page}>
    <View style={s.masthead}><View style={s.brand}><FieldPulseLogo size={34} /><Text style={s.wordmark}>FieldPulse</Text></View>
      <AnimatedButton onPress={() => p.onNavigate('ProfileTab')} accessibilityRole="button" accessibilityLabel="Mở hồ sơ cá nhân" style={s.avatar}>
        {p.avatarUrl ? <Image source={{ uri: p.avatarUrl }} style={s.avatarImage} /> : <Text style={s.avatarLetter}>{p.name.charAt(0).toUpperCase()}</Text>}
      </AnimatedButton>
    </View>
    <View style={s.greetingRow}><View style={{ flex: 1 }}><Text style={s.greeting}>Chào {p.name.trim().split(' ').at(-1)} 👋</Text><Text style={s.headline}>{active ? 'Công việc đang vào nhịp.' : 'Một ngày mới, một nhịp làm việc mới.'}</Text></View><Text style={s.date}>{new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}</Text></View>
    <ScreenReveal fill={false} delay={40}>
    <View style={s.session}>
      <View style={s.sessionTop}><View style={s.status}><View style={[s.dot, { backgroundColor: active ? theme.colors.success : theme.colors.primary }]} /><Text style={s.statusText}>{status}</Text></View><Text style={s.serial}>Ca làm hôm nay</Text></View>
      <View style={s.sessionBottom}><View style={{ flex: 1 }}>{p.loading ? <Skeleton width="90%" height={54} /> : <Text adjustsFontSizeToFit minimumFontScale={0.65} numberOfLines={1} style={s.timer}>{active ? p.elapsed : '00h 00m'}</Text>}<Text style={s.sessionLabel}>Thời gian làm việc</Text></View>
        <View style={s.orbitCrop}><PulseOrbit size={100} muted={p.status === 'ON_BREAK'} /></View>
      </View>
      <Text style={s.sessionHint}>{p.status === 'ON_BREAK' ? 'Đang tạm nghỉ · mở ca để tiếp tục' : active ? 'Ca làm đang mở' : 'Chưa bắt đầu ca'}</Text>
      <AnimatedButton onPress={p.onWork} disabled={p.loading || (p.stage !== 'idle' && !active)} accessibilityRole="button" accessibilityLabel={active ? 'Mở ca làm việc' : 'Bắt đầu làm việc'} accessibilityState={{ busy: p.loading || p.stage === 'processing' }} style={s.mainAction}>
        <Text style={s.mainActionText}>{p.stage === 'processing' ? 'Đang chuẩn bị…' : p.stage === 'success' ? 'Sẵn sàng làm việc' : active ? 'Mở ca làm việc' : 'Vào ca làm'}</Text><Play size={20} color={theme.colors.textInverted} />
      </AnimatedButton>
    </View>
    </ScreenReveal>
    <View style={s.connection}>
      {p.online ? <Cloud size={15} color={theme.colors.textSecondary} /> : <CloudOff size={15} color={theme.colors.warning} />}
      <Text style={s.connectionText}>{!p.online ? 'Ngoại tuyến · Dữ liệu được giữ trên thiết bị' : p.pending ? `${p.pending} mục đang chờ đồng bộ` : 'Dữ liệu của bạn đã được đồng bộ'}</Text>
      {p.online && !p.pending && <View style={[s.dot, { backgroundColor: theme.colors.success }]} />}
    </View>
    <WeatherCard ownerId={p.ownerId} />
    {!p.locationPermission && <View style={s.warning}><MapPin size={18} color={theme.colors.warning} /><Text style={s.warningText}>Chưa có quyền vị trí. Kiểm tra quyền trước khi vào ca.</Text></View>}

    <View style={s.sectionHead}><Text style={s.sectionTitle}>Lối tắt của bạn</Text><Text style={s.micro}>Vuốt để xem →</Text></View>
    <ScreenReveal fill={false} delay={100}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.actionGrid}>{actions.map((action, index) => <AnimatedButton key={action.route} onPress={() => p.onNavigate(action.route)} style={s.actionTile} accessibilityRole="button" accessibilityLabel={action.title}>
      <View style={[s.tileTop, { backgroundColor: ['#273C36', '#3F3030', '#32334A', '#29394A'][index % 4] }]}><action.Icon size={23} color={['#9BE1BC', '#FFC091', '#C1B9F5', '#A4D0F4'][index % 4]} />{action.unread && <View style={s.unread} />}</View>
      <Text style={s.tileTitle}>{action.title}</Text>
    </AnimatedButton>)}</ScrollView></ScreenReveal>
    <ScreenReveal fill={false} delay={160}><View style={s.sectionHead}><Text style={s.sectionTitle}>Nhịp hoạt động</Text></View>
    {p.notices.map(notice => <AnimatedButton key={notice.id} onPress={notice.onPress} style={s.notice} accessibilityRole="button" accessibilityLabel={notice.title}><View style={{ flex: 1 }}><Text style={s.noticeTitle}>{notice.title}</Text><Text style={s.noticeBody}>{notice.body}</Text></View><ArrowUpRight size={20} color={theme.colors.primary} /></AnimatedButton>)}
    {!p.notices.length && <View style={s.notice}><View style={[s.dot, { backgroundColor: c.primary }]} /><View style={{ flex: 1 }}><Text style={s.noticeTitle}>{active ? 'Ca làm của bạn đang mở' : 'Mọi thứ đã sẵn sàng'}</Text><Text style={s.noticeBody}>{p.status === 'ON_BREAK' ? 'Bạn đang tạm nghỉ. Mở ca để xem các thao tác.' : active ? 'Xem trạng thái và thao tác trong mục Ca làm.' : 'Vào ca khi bạn muốn bắt đầu.'}</Text></View></View>}
    </ScreenReveal>
    <AnimatedButton onPress={() => p.onNavigate('TrackingTab')} style={s.privacy} accessibilityRole="button" accessibilityLabel="Xem ca làm và quyền riêng tư"><ShieldCheck size={20} color={theme.colors.primary} /><View style={{ flex: 1 }}><Text style={s.privacyTitle}>Công việc có nhịp. Riêng tư có ranh giới.</Text><Text style={s.privacySub}>Xem trạng thái ca và chính sách ghi nhận vị trí.</Text></View><ArrowRight size={18} color={theme.colors.textTertiary} /></AnimatedButton>

  </View>;
}
const c = theme.colors;
const s = StyleSheet.create({
  page: { paddingHorizontal: 21, paddingTop: 14, paddingBottom: 20 }, masthead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 }, brandGlyph: { width: 32, height: 32, borderRadius: 11, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }, wordmark: { fontSize: 20, fontWeight: '700', color: c.textPrimary, letterSpacing: -0.7 }, orange: { color: c.primary }, avatar: { height: 48, width: 48, borderRadius: 24, backgroundColor: '#384035', justifyContent: 'center', alignItems: 'center' }, avatarImage: { width: 48, height: 48, borderRadius: 24 }, avatarLetter: { fontSize: 16, color: '#E2EACF', fontWeight: '700' },
  greetingRow: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 24 }, greeting: { color: c.textPrimary, fontSize: 28, lineHeight: 36, fontWeight: '700', letterSpacing: -0.8 }, headline: { color: c.textSecondary, fontSize: 13, lineHeight: 20, marginTop: 5 }, date: { padding: 8, borderRadius: 14, backgroundColor: c.surface, color: c.textSecondary, fontSize: 11 }, micro: { color: c.textSecondary, fontSize: 11 },
  session: { backgroundColor: c.workSurface, borderRadius: 26, borderWidth: 1, borderColor: c.workBorder, padding: 20, overflow: 'hidden' }, sessionTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', gap: 8, alignItems: 'center' }, status: { flexDirection: 'row', gap: 6, alignItems: 'center' }, dot: { width: 5, height: 5, borderRadius: 3 }, statusText: { color: c.textSecondary, fontSize: 11 }, serial: { color: c.textSecondary, fontSize: 11 },
  timer: { color: c.workText, fontSize: 40, lineHeight: 54, letterSpacing: -1.7, fontWeight: '600', marginTop: 0, fontVariant: ['tabular-nums'] }, sessionBottom: { flexDirection: 'row', alignItems: 'center', minHeight: 126, marginBottom: 4 }, sessionLabel: { color: c.textSecondary, fontSize: 11, marginBottom: 7 }, sessionHint: { color: c.textSecondary, fontSize: 12, lineHeight: 19, marginBottom: 16, paddingTop: 12, borderTopWidth: 1, borderColor: c.workBorder }, orbitCrop: { width: 90, height: 88, justifyContent: 'center', alignItems: 'center' },
  mainAction: { minHeight: 52, paddingHorizontal: 16, backgroundColor: c.primary, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', borderRadius: 17, gap: 9 }, mainActionText: { color: c.textInverted, fontSize: 15, fontWeight: '700', flexShrink: 1 }, connection: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 16 }, connectionText: { fontSize: 11, color: c.textSecondary, flex: 1, lineHeight: 16 },
  warning: { flexDirection: 'row', gap: 10, borderRadius: 17, backgroundColor: c.warningLight, padding: 14, marginBottom: 12 }, warningText: { color: c.warning, flex: 1, fontSize: 13, lineHeight: 19 }, notice: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, marginBottom: 10, backgroundColor: c.surface, borderRadius: 22, borderWidth: 1, borderColor: c.border }, noticeTitle: { color: c.textPrimary, fontSize: 14, fontWeight: '600' }, noticeBody: { color: c.textSecondary, fontSize: 12, marginTop: 5, lineHeight: 18 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, marginBottom: 16 }, sectionTitle: { color: c.textPrimary, fontSize: 18, letterSpacing: -0.4, fontWeight: '700' }, actionGrid: { gap: 12, paddingBottom: 4 }, actionTile: { width: 86, minHeight: 100, paddingVertical: 10, backgroundColor: c.surface, borderRadius: 22, alignItems: 'center' }, tileTop: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 10 }, unread: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary, position: 'absolute', top: -2, right: -2 }, tileTitle: { fontSize: 11, color: c.textPrimary, fontWeight: '600' },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 20, marginTop: 12 }, privacyTitle: { fontSize: 12, color: c.textPrimary, lineHeight: 18 }, privacySub: { fontSize: 11, color: c.textSecondary, marginTop: 4, lineHeight: 17 },
});
