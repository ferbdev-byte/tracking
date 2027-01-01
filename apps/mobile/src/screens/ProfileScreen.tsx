import DiagnosticModal from '../components/DiagnosticModal';
import AccountSessionsSheet from '../components/AccountSessionsSheet';
import QuickLeaveSheet from '../components/QuickLeaveSheet';
import QuickAdvanceSheet from '../components/QuickAdvanceSheet';
import AppReleaseInfo from '../components/AppReleaseInfo';
import { AppLockSetting } from '../components/AppLock';
import ScreenReveal from '../components/ui/ScreenReveal';
import AvatarHalo from '../components/AvatarHalo';
import { useDeveloperAccess } from '../hooks/useDeveloperAccess';
import { getDeveloperGeneration } from '../services/DeveloperAccessState';
import { logout } from '../services/SyncService';
import { readPushPermission } from '../services/PushNotifications';
import { loadTerms, TermsDocument } from '../services/TermsService';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, TextInput, Image, Linking, AppState } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommonActions, useFocusEffect } from '@react-navigation/native';
import { CalendarClock, Landmark, CalendarDays, FileText, History, Contact, Banknote, FileSpreadsheet, UserCog, Lock, Smartphone, Bell, ShieldCheck, LifeBuoy, Wrench, Calendar, ChevronRight, ALargeSmall, BookOpen, Settings, Wifi, SunMoon } from 'lucide-react-native';
import { saveThisWifi, WifiFor } from '../services/CompanyWifi';
import { TEXT_SIZE, TEXT_SIZES, TextSizeKey } from '../theme/textScale';
import { applyTextSize, applyUiSac } from '../services/TextSizeService';
import { openFirstRunGuide } from '../components/FirstRunGuide';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { getMyPayrollSlips, getMySalarySlips } from '../api/payroll';
import EditProfileModal from './EditProfileModal';
import ExemptDaysModal from './ExemptDaysModal';
import SupportModal from './SupportModal';
import { theme, TAB_BAR_HEIGHT, UI_KIEU, UI_SAC } from '../theme';
import { Button, Chip, Sheet, ScreenHeader, StateView, errorStateKind, errorStatus } from '../components/ui';
import { tabsForRole } from '../navigation/AppNavigator';
import { DIRECTORY_ROLES } from '../navigation/roleGroups';
import { gonTabs } from '../navigation/roleGroups';
import { UI_GON } from '../navigation/uiGon';
import { vnd } from '../api/finance';
import { hapticFeedback } from '../utils/haptics';
import { DESK_H, Pay, Person, Tile, Tiles, plainBlock, deskRow } from '../components/look/bloomDesk';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
// Kiểu D · Vòng Ngọc (B270-3): groups are mist cards with no outline, icon cells are round, and Tôi gets the row "Giao diện"
// (Nền sáng / Nền tối; only kiểu D has a dark ground).
const KIEU_D = UI_KIEU === 'd';
// D sets no word in capitals (he-thong.md mục 6) and marks "new" with the unread dot, not the cross of a failure; the other looks keep the old badge
const NEW_CHIP = KIEU_D
  ? <Chip tone="danger" label="Mới" icon={<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.dangerText }} />} />
  : <Chip tone="danger" label="MỚI" />;
const LOOKS = [['sang', 'Nền sáng'], ['toi', 'Nền tối']] as const;

// MS-077: the server sends the effective role in upper case (rbacRole.name or legacy role).
const ROLE_LABELS: Record<string, string> = {
  USER: 'Nhân viên', STAFF: 'Nhân viên', EMPLOYEE: 'Nhân viên', MANAGER: 'Quản lý', ADMIN: 'Quản trị viên',
  SUPER_ADMIN: 'Quản trị cấp cao', IT: 'Kỹ thuật viên IT', ACCOUNTANT: 'Kế toán', OFFICE: 'Văn phòng',
};
export function roleLabel(role?: string | null) {
  const key = String(role || '').trim().toUpperCase();
  return ROLE_LABELS[key] || (key ? key : 'Nhân viên');
}
/** "Nguyễn Văn A" → "NA" (first + last word), "nguyenvana" → "N". */
export function initialsOf(name?: string | null) {
  const words = String(name || 'U').trim().split(/\s+/);
  return ((words[0]?.charAt(0) || 'U') + (words.length > 1 ? words[words.length - 1].charAt(0) : '')).toUpperCase();
}
/** Roles whose RBAC grants `users.view` (GET /admin/employees); the server still decides the scope. */
export { DIRECTORY_ROLES };

type Push = 'on' | 'off' | 'unknown';
const PUSH_COPY: Record<Push, { chip: string; tone: 'ok' | 'warn' | 'mute'; sub: string }> = {
  on: { chip: 'Đang bật', tone: 'ok', sub: 'Theo quyền thông báo thật của máy' },
  off: { chip: 'Đã tắt', tone: 'warn', sub: 'Đã tắt trong cài đặt máy, bạn sẽ không nhận tin lương, nhắc ca' },
  unknown: { chip: 'Không xác định', tone: 'mute', sub: 'Thiết bị này không cho đọc quyền thông báo' },
};

type IconType = typeof Bell;
// Hook-free row helpers: a tappable row (chevron) or a read-only label/value row.
function Row({ icon: Icon, title, subtitle, onPress, right, below, label }: { icon?: IconType; title: string; subtitle?: string; onPress?: () => void; right?: React.ReactNode; below?: React.ReactNode; label?: string }) {
  const body = <>
    {Icon ? <View style={st.ri}><Icon size={DESK_H ? 24 : 20} color={c.navy} /></View> : null}
    <View style={st.rt}><Text style={st.rowTitle}>{title}</Text>{subtitle ? <Text style={st.cap}>{subtitle}</Text> : null}{below}</View>
    {right}
    {onPress ? <ChevronRight size={18} color={c.inkSubtle} /> : null}
  </>;
  if (!onPress) return <View style={st.row}>{body}</View>;
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label || title} onPress={() => { hapticFeedback.touch(); onPress(); }} style={st.row}>{body}</TouchableOpacity>;
}
function Info({ label, value, note }: { label: string; value: string; note?: string }) {
  return <View style={st.row} accessible accessibilityLabel={`${label}: ${value}`}>
    <View style={st.rt}><Text style={st.cap}>{label}</Text><Text style={st.value}>{value}</Text>{note ? <Text style={st.cap}>{note}</Text> : null}</View>
  </View>;
}
function Group({ title, children }: { title?: string; children: React.ReactNode }) {
  const items = React.Children.toArray(children).filter(Boolean);
  return <View style={st.section}>
    {title ? <Text accessibilityRole="header" style={st.sec}>{title}</Text> : null}
    <View style={[st.grp, DESK_H && plainBlock]}>{items.map((child, i) => <View key={i} style={i ? st.sep : undefined}>{child}</View>)}</View>
  </View>;
}

export default function ProfileScreen({ navigation, route }: any) {
  const isDeveloper = useDeveloperAccess();
  const [developerToolsVisible, setDeveloperToolsVisible] = useState(false);
  const [sheet, setSheet] = useState<null | 'password' | 'privacy' | 'logout' | 'sessions' | 'edit' | 'exempt' | 'support' | 'text' | 'look'>(null);
  const [textNote, setTextNote] = useState<string | null>(null);
  const sizeNow = TEXT_SIZES.find(z => z.key === TEXT_SIZE)!;
  const pickSize = async (key: TextSizeKey) => {
    if (key === TEXT_SIZE) { setSheet(null); return; }
    const result = await applyTextSize(key);
    if (result === 'reopen') setTextNote('Đã lưu. Tắt app rồi mở lại để thấy chữ mới.');
    if (result === 'no-store') setTextNote('Bản app này chưa lưu được cỡ chữ. Cập nhật app rồi thử lại.');
  };
  // Giao diện (B270): kept on this phone, then the app restarts itself, the same way and with the same answers as Cỡ chữ
  const pickLook = async (sac: 'sang' | 'toi') => {
    if (sac === UI_SAC) { setSheet(null); return; }
    const result = await applyUiSac(sac);
    if (result === 'reopen') setTextNote('Đã lưu. Tắt app rồi mở lại để thấy màu mới.');
    if (result === 'no-store') setTextNote('Bản app này chưa lưu được lựa chọn này. Cập nhật app rồi thử lại.');
  };
  useEffect(() => { if (!isDeveloper) setDeveloperToolsVisible(false); }, [isDeveloper]);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [push, setPush] = useState<Push>('unknown');
  const [terms, setTerms] = useState<TermsDocument | null>(null);
  const [termsState, setTermsState] = useState<'idle' | 'busy' | 'error'>('idle');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [hasUnreadSlip, setHasUnreadSlip] = useState(false);
  const [hasUnreadSalarySlip, setHasUnreadSalarySlip] = useState(false);

  const checkPayrollUnread = async () => {
    try {
      const [slips, salarySlips, lastSeenId, lastSeenSalaryId] = await Promise.all([
        getMyPayrollSlips().catch(() => []),
        getMySalarySlips().catch(() => []),
        AsyncStorage.getItem('last_seen_payroll_slip_id').catch(() => null),
        AsyncStorage.getItem('last_seen_salary_slip_id').catch(() => null),
      ]);
      setHasUnreadSlip(Array.isArray(slips) && slips.length > 0 && slips[0].id !== lastSeenId);
      setHasUnreadSalarySlip(Array.isArray(salarySlips) && salarySlips.length > 0 && salarySlips[0].id !== lastSeenSalaryId);
    } catch (e) {}
  };

  const reloadProfile = async () => {
    const authGeneration = getDeveloperGeneration();
    setLoading(true); setLoadError(null);
    try {
      const data = await AsyncStorage.getItem('user');
      if (data) setProfile(JSON.parse(data));
      const token = await getAuthToken();
      if (token) {
        const res = await axios.get(`${API_URL}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const serverUser = res.data?.user || res.data;
        if (authGeneration !== getDeveloperGeneration()) return;
        const newData = { ...(data ? JSON.parse(data) : {}), ...serverUser, isDeveloper: serverUser.isDeveloper === true };
        setProfile(newData);
        await AsyncStorage.setItem('user', JSON.stringify(newData));
      }
    } catch (e) {
      // 401 is handled app-wide (back to Đăng nhập); other failures keep the stored profile and say so.
      if (errorStatus(e) !== 401) setLoadError(e);
    } finally { setLoading(false); }
    checkPayrollUnread();
  };

  // MS-091: the push row reflects the OS permission; re-read after returning from Settings.
  const refreshPush = useCallback(() => { void readPushPermission().then(setPush); }, []);
  useFocusEffect(useCallback(() => { checkPayrollUnread(); refreshPush(); }, [refreshPush]));
  useEffect(() => {
    void reloadProfile();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') refreshPush(); });
    return () => sub.remove();
  }, [refreshPush]);

  // B254: an admin at the company saves the Wi-Fi this phone is on; people on it later start a shift as "at the company".
  const runSaveWifi = async (forRole: WifiFor) => {
    const r = await saveThisWifi(forRole);
    Alert.alert(r.ok ? 'Đã lưu' : 'Chưa lưu được', r.message);
  };
  const askSaveWifi = () => Alert.alert('Lưu Wi-Fi này là Wi-Fi công ty', 'Dùng cho ai?', [
    { text: 'Tất cả', onPress: () => void runSaveWifi('ALL') },
    { text: 'Văn phòng', onPress: () => void runSaveWifi('OFFICE') },
    { text: 'Kế toán', onPress: () => void runSaveWifi('ACCOUNTANT') },
  ], { cancelable: true });

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      hapticFeedback.warning();
      Alert.alert('Lỗi', 'Vui lòng nhập đầy đủ thông tin');
      return;
    }
    if (newPassword !== confirmPassword) {
      hapticFeedback.warning();
      Alert.alert('Lỗi', 'Mật khẩu mới không khớp');
      return;
    }
    if (newPassword.length < 8) {
      hapticFeedback.warning();
      Alert.alert('Lỗi', 'Mật khẩu mới phải có ít nhất 8 ký tự');
      return;
    }
    try {
      hapticFeedback.action();
      setPasswordLoading(true);
      const token = await getAuthToken();
      await axios.post(`${API_URL}/api/v1/auth/password/change`, {
        currentPassword, newPassword
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 15000
      });
      hapticFeedback.success();
      Alert.alert('Thành công', 'Đổi mật khẩu thành công');
      setSheet(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      hapticFeedback.error();
      Alert.alert('Lỗi', err.response?.data?.error || 'Không thể đổi mật khẩu');
    } finally {
      setPasswordLoading(false);
    }
  };

  const confirmLogout = async () => {
    setSheet(null);
    hapticFeedback.action();
    await logout();
    await AsyncStorage.removeItem('remember_me');
    navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Login' }] }));
  };

  const readTerms = async () => {
    setTermsState('busy');
    try {
      const token = await getAuthToken();
      if (!token || typeof profile?.id !== 'string') throw new Error('NO_ACCOUNT');
      const document = await loadTerms(token, profile.id);
      if (!document.sections.length) throw new Error('OFFLINE_RECEIPT_ONLY');
      setTerms(document); setTermsState('idle');
    } catch { setTermsState('error'); }
  };

  const go = (route: string, params?: object) => navigation.navigate(route, params);
  const role = String(profile?.role || '').toUpperCase();
  // Đề xuất B240f (navigation/uiGon.ts): the month's pay first, hidden until one tap; quản lý and the owner keep the groups.
  const gon = UI_GON && !!gonTabs(role);
  // Vòng 2 (G4): the slimmed Tôi is one screen; the person, account, settings and Đăng xuất open as "Cài đặt & tài khoản"
  const settings = gon && route?.params?.settings === true;
  const slim = gon && !settings;
  const [quick, setQuick] = useState<null | 'leave' | 'advance'>(null);
  const [pay, setPay] = useState<string | null>(null);
  const togglePay = async () => {
    if (pay) { setPay(null); return; }
    const [salary, work] = await Promise.all([getMySalarySlips().catch(() => null), getMyPayrollSlips().catch(() => null)]);
    const s0: any = Array.isArray(salary) ? salary[0] : null, w0: any = Array.isArray(work) ? work[0] : null;
    setPay(salary == null ? 'Chưa tải được, chạm để thử lại' : !s0 ? 'Chưa có phiếu lương'
      : `${vnd(s0.netSalary)} · tháng ${s0.month}${w0 ? ` · công ${w0.actualWorkDays ?? '—'}/${w0.standardWorkDays ?? '—'}` : ''}`);
  };
  const label = roleLabel(role);
  const hasPayTab = tabsForRole(role).some(tab => tab.key === 'pay');
  const name = profile?.fullName || profile?.username || 'Chưa cập nhật';
  const initials = initialsOf(profile?.fullName || profile?.username);
  const pushCopy = PUSH_COPY[push];
  const pushChip = <Chip tone={pushCopy.tone} label={pushCopy.chip} accessibilityLabel={`Thông báo đẩy: ${pushCopy.chip}`} />;
  const loadKind = loadError ? errorStateKind(loadError) : null;
  const code = `Mã nhân viên: ${(profile?.employeeCode || profile?.id || 'N/A').toUpperCase()}`;
  const avatar = <AvatarHalo><View style={st.avatar}>
    {profile?.avatarUrl ? (
      <Image accessibilityIgnoresInvertColors source={{ uri: profile.avatarUrl + (profile.avatarUrl.includes('token=') ? '' : (profile.avatarUrl.includes('?') ? '&' : '?') + 'v=' + (profile.avatarVersion || '1')) }} style={st.avatarImage} />
    ) : <Text style={st.avatarText}>{initials}</Text>}
  </View></AvatarHalo>;
  const chips = <View style={st.chips}>
    <Chip tone="info" label={label} accessibilityLabel={`Vai trò: ${label}`} />
    {isDeveloper ? <Chip tone="mute" label="developer" /> : null}
  </View>;

  return (
    <SafeAreaView style={st.container} edges={['top', 'left', 'right']}>
      <ScreenReveal>
        <ScrollView style={st.scroll} contentContainerStyle={st.scrollContent} showsVerticalScrollIndicator={false}>
          {settings ? <ScreenHeader guide="Profile" title="Cài đặt & tài khoản" onBack={() => navigation.goBack()} style={st.header} inset={false} />
            : <ScreenHeader guide="Profile" title="Tôi" subtitle="Hồ sơ cá nhân, lương, cài đặt" style={st.header} inset={false} />}

          {loadError ?<StateView kind="error" error={loadError} style={st.block}
            title={loadKind === 'error' ? 'Chưa tải được hồ sơ mới nhất' : undefined}
            message={loadKind === 'error' ? 'Đang hiện thông tin lưu trên máy từ lần trước. Kiểm tra mạng rồi thử lại.' : undefined}
            onRetry={() => void reloadProfile()} /> : null}

          {slim ? null : !profile && loading ? <StateView kind="loading" title="Đang tải hồ sơ..." style={st.block} /> : DESK_H ? (
            <Person avatar={avatar} name={name} code={code} chips={chips} />
          ) : (
            <View style={[st.card, st.profile]}>
              {avatar}
              <View style={st.who}>
                <Text style={st.name}>{name}</Text>
                <Text style={st.code}>{code}</Text>
                {chips}
              </View>
            </View>
          )}

          {slim ? <>
            {/* H: the pay is a mint field, and the three things Tôi is opened for are tiles of colour */}
            {DESK_H ? <>
              <Pay label="Lương tháng này" value={pay ?? '•••••• ₫'} hint={pay ? 'Chạm để ẩn' : 'Chạm để xem'} onPress={() => void togglePay()}
                a11y={pay ? `Lương tháng này: ${pay}. Chạm để ẩn` : 'Lương tháng này, số tiền đang ẩn. Chạm để xem'} />
              <Tiles>
                <Tile hue="plain" icon={CalendarDays} label="Xin nghỉ" onPress={() => setQuick('leave')} />
                <Tile hue="plain" icon={Banknote} label="Ứng lương" onPress={() => setQuick('advance')} />
                <Tile wide hue={hasUnreadSalarySlip || hasUnreadSlip ? 'violet' : 'plain'} icon={FileSpreadsheet} label="Phiếu lương & bảng công" value={hasUnreadSalarySlip || hasUnreadSlip ? 'Mới' : null}
                  a11y={hasUnreadSalarySlip || hasUnreadSlip ? 'Phiếu lương & bảng công · Mới' : 'Phiếu lương & bảng công'} onPress={() => go('SalaryList')} />
              </Tiles>
            </> : <>
            <TouchableOpacity accessibilityRole="button" onPress={() => void togglePay()} style={[st.grp, gs.pay]}
              accessibilityLabel={pay ? `Lương tháng này: ${pay}. Chạm để ẩn` : 'Lương tháng này, số tiền đang ẩn. Chạm để xem'}>
              <Text style={gs.payLabel}>Lương tháng này</Text>
              <Text style={gs.payValue} numberOfLines={2} adjustsFontSizeToFit>{pay ?? '•••••• ₫'}</Text>
              <Text style={gs.payHint}>{pay ? 'Chạm để ẩn' : 'Chạm để xem'}</Text>
            </TouchableOpacity>
            <View style={gs.big}>
              <Button size="lg" variant="secondary" title="Xin nghỉ" icon={<CalendarDays size={22} color={c.ink} />} onPress={() => setQuick('leave')} />
              <Button size="lg" variant="secondary" title="Ứng lương" icon={<Banknote size={22} color={c.ink} />} onPress={() => setQuick('advance')} />
              <Button size="lg" variant="secondary" title={hasUnreadSalarySlip || hasUnreadSlip ? 'Phiếu lương & bảng công · Mới' : 'Phiếu lương & bảng công'}
                icon={<FileSpreadsheet size={22} color={c.ink} />} onPress={() => go('SalaryList')} />
            </View>
            </>}
            <Group>
              <Row icon={Bell} title="Thông báo" onPress={() => go('Notifications')} />
              <Row icon={Settings} title="Cài đặt & tài khoản" onPress={() => go('ProfileSettings', { settings: true })} />
            </Group>
          </> : settings ? <Group title="Ngày công và báo cáo">
            <Row icon={CalendarClock} title="Ngày công của tôi" onPress={() => go('MyTimesheet')} />
            <Row icon={History} title="Lịch sử check-in" onPress={() => go('CheckinHistory')} />
            <Row icon={FileText} title="Báo cáo ngày" onPress={() => go('ReportScreen')} />
            {DIRECTORY_ROLES.includes(role) ? <Row icon={Contact} title="Danh bạ nhân sự" onPress={() => go('StaffScreen')} /> : null}
          </Group> : <>
          <Group title="Việc của tôi">
            <Row icon={CalendarDays} title="Nghỉ phép" subtitle={role === 'MANAGER' ? 'Tạo đơn của bạn; duyệt đơn trong phạm vi đội' : 'Tạo, hủy đơn và xem trạng thái'} onPress={() => go('LeaveScreen')} />
            <Row icon={FileText} title="Báo cáo ngày" subtitle="Soạn và gửi báo cáo hôm nay" onPress={() => go('ReportScreen')} />
            <Row icon={CalendarClock} title="Ngày công của tôi" subtitle="Đi làm, đi trễ, tăng ca theo từng ngày" onPress={() => go('MyTimesheet')} />
            <Row icon={History} title="Lịch sử check-in" subtitle="Check-in và ca theo ngày, có ảnh và vị trí" onPress={() => go('CheckinHistory')} />
            {['ACCOUNTANT', 'SUPER_ADMIN'].includes(role) ? <Row icon={Landmark} title="Kế toán" subtitle={role === 'SUPER_ADMIN' ? 'Thu chi, ứng lương, chứng từ, duyệt điều chỉnh lương' : 'Ghi thu chi, ứng lương, chụp chứng từ'} onPress={() => go('Finance')} /> : null}
            {DIRECTORY_ROLES.includes(role) ? <Row icon={Contact} title="Danh bạ nhân sự" subtitle="Tìm theo tên, mã NV, SĐT; gọi điện" onPress={() => go('StaffScreen')} /> : null}
          </Group>

          <View style={st.section}>
            <Text accessibilityRole="header" style={st.sec}>Lương</Text>
            {!hasPayTab ? <Text style={[st.cap, st.secNote]}>Vai trò {label} không có tab Lương. Xem phiếu của chính bạn tại đây.</Text> : null}
            <View style={[st.grp, DESK_H && plainBlock]}>
              <Row icon={Banknote} title="Phiếu lương của tôi" subtitle="Xem chi tiết phiếu lương hàng tháng từ kế toán"
                label={'Phiếu lương của tôi' + (hasUnreadSalarySlip ? ', có mục mới' : '')}
                right={hasUnreadSalarySlip ? NEW_CHIP : null} onPress={() => go('SalaryList')} />
              <View style={st.sep}>
                <Row icon={FileSpreadsheet} title="Bảng công của tôi" subtitle="Xem chi tiết ngày công, nghỉ & tăng ca"
                  label={'Bảng công của tôi' + (hasUnreadSlip ? ', có mục mới' : '')}
                  right={hasUnreadSlip ? NEW_CHIP : null} onPress={() => go('PayrollList')} />
              </View>
            </View>
          </View>
          </>}

          {slim ? null : <>
          <Group title="Thông tin công việc">
            <Info label="Phòng ban" value={profile?.department || profile?.departmentName || 'Chưa thiết lập'} />
            <Info label="Chức vụ" value={profile?.position || 'Chưa thiết lập'} />
            <Info label="Đội nhóm" value={profile?.teamName || profile?.team?.name || 'Không có'} />
            {!profile?.hideAttendanceMode && profile?.attendanceMode === 'EXEMPT' ? <Info label="Giờ làm việc" value="Linh hoạt, không giới hạn khung giờ" /> : null}
            {!profile?.hideAttendanceMode && profile?.attendanceMode === 'EXEMPT'
              ? <Row icon={Calendar} title="Ngày nghỉ" subtitle="Nghỉ 4 Chủ nhật đầu tháng (chạm để xem)" right={<Chip tone="mute" label="Chỉ xem" />} onPress={() => setSheet('exempt')} /> : null}
            {!profile?.hideAttendanceMode && profile?.attendanceMode && profile.attendanceMode !== 'EXEMPT' ? <Info label="Khu vực hoạt động" value="Rạch Giá - An Giang" /> : null}
            {!profile?.hideAttendanceMode && profile?.attendanceMode && profile.attendanceMode !== 'EXEMPT' ? <Info label="Lịch làm việc" value="Thứ 2 - Thứ 6" /> : null}
            {!gon && !profile?.hideAttendanceMode && profile?.attendanceMode && profile.attendanceMode !== 'EXEMPT'
              ? <Info label="Giờ tiêu chuẩn" value="Vào ca 07:30–08:15 · nghỉ trưa 11:30–13:00 · kết thúc 17:30" note="GPS ghi từ 07:30 khi đang trong ca; tăng ca theo dõi tới 22:00." /> : null}
          </Group>

          <Group title="Thông tin liên hệ">
            <Info label="Email" value={profile?.email || 'Chưa cập nhật'} />
            <Info label="Số điện thoại" value={profile?.phone || 'Chưa cập nhật'} />
            <Info label="Mã nhân viên" value={profile?.employeeCode ? profile.employeeCode.toUpperCase() : 'Chưa cập nhật'} />
          </Group>

          <Group title="Tài khoản & bảo mật">
            <Row icon={UserCog} title="Chỉnh sửa hồ sơ" subtitle="Cập nhật thông tin cá nhân" onPress={() => setSheet('edit')} />
            <Row icon={Lock} title="Đổi mật khẩu" subtitle="Tăng cường bảo mật" onPress={() => setSheet('password')} />
            <Row icon={Smartphone} title="Thiết bị & phiên đăng nhập" subtitle="Xem và đăng xuất riêng từng phiên" onPress={() => setSheet('sessions')} />
            <AppLockSetting />
            {['SUPER_ADMIN', 'IT', 'ADMIN'].includes(role) ? <Row icon={Wifi} title="Lưu Wi-Fi này là Wi-Fi công ty" subtitle="Làm khi đang ở công ty và nối Wi-Fi công ty" onPress={askSaveWifi} /> : null}
          </Group>

          <Group title="Cài đặt ứng dụng">
            <View>
              <Row icon={ALargeSmall} title="Cỡ chữ" subtitle={`Đang dùng: ${sizeNow.title}`} onPress={() => { setTextNote(null); setSheet('text'); }} />
              {/* D: these rows share one block, so each takes the group's cut itself; the push chip sits under its words (beside them it squeezed the title) */}
              {KIEU_D ? <View style={st.sep}><Row icon={SunMoon} title="Giao diện" subtitle={`Đang dùng: ${LOOKS.find(l => l[0] === UI_SAC)![1]}`} onPress={() => { setTextNote(null); setSheet('look'); }} /></View> : null}
            <View style={KIEU_D ? st.sep : undefined}><Row icon={BookOpen} title="Xem lại hướng dẫn" subtitle="Hướng dẫn 1 phút khi mới dùng app" onPress={openFirstRunGuide} /></View>
            <View style={KIEU_D ? st.sep : undefined}><Row icon={Bell} title="Thông báo đẩy" subtitle={pushCopy.sub} right={KIEU_D ? undefined : pushChip} below={KIEU_D ? pushChip : undefined} /></View>
              {push === 'off' ? <View style={st.rowAction}><Button variant="secondary" title="Mở cài đặt thông báo của máy" onPress={() => { void Linking.openSettings(); }} /></View> : null}
            </View>
            <Row icon={ShieldCheck} title="Quyền riêng tư" subtitle="Bảo vệ vị trí sau giờ làm" onPress={() => setSheet('privacy')} />
            <Row icon={LifeBuoy} title="Hỗ trợ & báo lỗi" subtitle="Gửi mô tả lỗi kèm thông tin máy" onPress={() => setSheet('support')} />
          </Group>

          <View style={st.section}>
            <Text accessibilityRole="header" style={st.sec}>Phiên bản & cập nhật</Text>
            <AppReleaseInfo />
          </View>

          {isDeveloper ? <Group title="Dành riêng cho IT">
            <Row icon={Wrench} title="Phòng kỹ thuật" subtitle="Thông số hệ thống · kiểm tra API, DB và JS" onPress={() => setDeveloperToolsVisible(true)} />
          </Group> : null}

          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Đăng xuất khỏi thiết bị. Dữ liệu chưa đồng bộ sẽ được giữ lại"
            onPress={() => { hapticFeedback.warning(); setSheet('logout'); }} style={[st.logout, DESK_H && plainBlock]}>
            <Text style={st.logoutTitle}>Đăng xuất khỏi thiết bị</Text>
            <Text style={st.logoutSub}>Dữ liệu chưa đồng bộ sẽ được giữ lại</Text>
          </TouchableOpacity>
          </>}
        </ScrollView>
      </ScreenReveal>

      {isDeveloper && developerToolsVisible && <DiagnosticModal visible={developerToolsVisible} onClose={() => setDeveloperToolsVisible(false)} />}
      <AccountSessionsSheet visible={sheet === 'sessions'} onClose={() => setSheet(null)} />
      {slim ? <QuickLeaveSheet visible={quick === 'leave'} onClose={() => setQuick(null)} onMore={() => go('LeaveScreen')} /> : null}
      {slim ? <QuickAdvanceSheet visible={quick === 'advance'} onClose={() => setQuick(null)} onMore={() => go('SalaryList', { tab: 'advance' })} /> : null}
      {sheet === 'edit' && (
        <EditProfileModal visible onClose={() => setSheet(null)} profile={profile} onSuccess={() => { void reloadProfile(); setSheet(null); }} />
      )}
      <SupportModal visible={sheet === 'support'} onClose={() => setSheet(null)} profile={profile} />
      <ExemptDaysModal visible={sheet === 'exempt'} onClose={() => setSheet(null)} onSuccess={() => void reloadProfile()} />

      <Sheet visible={sheet === 'password'} onClose={() => setSheet(null)} title="Đổi mật khẩu" closeLabel="Đóng đổi mật khẩu">
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={st.sheetBody}>
          {([['Mật khẩu hiện tại', currentPassword, setCurrentPassword, 'Nhập mật khẩu hiện tại', 'current-password'],
            ['Mật khẩu mới', newPassword, setNewPassword, 'Nhập mật khẩu mới (tối thiểu 8 ký tự)', 'new-password'],
            ['Nhập lại mật khẩu mới', confirmPassword, setConfirmPassword, 'Nhập lại mật khẩu mới', 'new-password']] as const).map(([fieldLabel, value, set, placeholder, auto]) => (
            <View key={fieldLabel} style={st.field}>
              <Text style={st.label}>{fieldLabel}</Text>
              <TextInput style={st.input} accessibilityLabel={fieldLabel} placeholder={placeholder} placeholderTextColor={c.inkSubtle}
                secureTextEntry autoComplete={auto} value={value} onChangeText={set} />
            </View>
          ))}
          <Button title="Cập nhật mật khẩu" pearl={KIEU_D} onPress={handleChangePassword} loading={passwordLoading} />
          <Text style={st.cap}>Tối thiểu 8 ký tự, khác mật khẩu cũ; tối đa 5 lần thử / 10 phút. Thiết bị khác vẫn giữ đăng nhập; đăng xuất từng phiên ở "Thiết bị & phiên đăng nhập".</Text>
        </ScrollView>
      </Sheet>

      <Sheet visible={sheet === 'text'} onClose={() => setSheet(null)} title="Cỡ chữ" closeLabel="Đóng cỡ chữ">
        <View style={st.sheetBody}>
          <Text style={st.body}>Chọn cỡ chữ dễ đọc nhất. App sẽ tự mở lại để đổi chữ.</Text>
          {TEXT_SIZES.map(z => <Button key={z.key} title={z.title} variant={z.key === TEXT_SIZE ? 'primary' : 'secondary'}
            accessibilityLabel={z.key === TEXT_SIZE ? `${z.title}, đang dùng` : z.title} onPress={() => void pickSize(z.key)} />)}
          {textNote ? <Text style={st.body} accessibilityRole="alert">{textNote}</Text> : null}
        </View>
      </Sheet>

      {KIEU_D ? <Sheet visible={sheet === 'look'} onClose={() => setSheet(null)} title="Giao diện" closeLabel="Đóng giao diện">
        <View style={st.sheetBody}>
          <Text style={st.body}>Chọn nền sáng hoặc nền tối. App sẽ tự mở lại để đổi màu.</Text>
          {LOOKS.map(([key, title]) => <Button key={key} title={title} variant={key === UI_SAC ? 'primary' : 'secondary'}
            accessibilityLabel={key === UI_SAC ? `${title}, đang dùng` : title} onPress={() => void pickLook(key)} />)}
          {textNote ? <Text style={st.body} accessibilityRole="alert">{textNote}</Text> : null}
        </View>
      </Sheet> : null}

      <Sheet visible={sheet === 'privacy'} onClose={() => setSheet(null)} title="Quyền riêng tư" closeLabel="Đóng quyền riêng tư">
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={st.sheetBody}>
          <Text style={st.body}>Bảo vệ vị trí sau giờ làm: ứng dụng chỉ ghi vị trí khi bạn đang trong ca.</Text>
          <View style={st.grp}>
            <Info label="GPS bắt đầu ghi" value="từ 07:30, khi đã vào ca (vào ca 07:30–08:15)" />
            <View style={st.sep}><Info label="Nghỉ trưa" value="11:30–13:00 dừng ghi; 13:00 nhắc tiếp tục làm việc" /></View>
            <View style={st.sep}><Info label="Kết thúc ca" value="17:30 tự dừng ghi" /></View>
            <View style={st.sep}><Info label="Tăng ca" value={'chỉ khi bạn bấm "Bắt đầu tăng ca", ghi tới 22:00'} /></View>
          </View>
          {!terms ? <Button variant="secondary" title="Đọc lại điều khoản quyền riêng tư" loading={termsState === 'busy'} onPress={readTerms} /> : null}
          {termsState === 'error' ? <Text accessibilityRole="alert" style={st.error}>Chưa tải được điều khoản. Hãy kết nối mạng và thử lại.</Text> : null}
          {terms ? <View style={st.terms}>
            {terms.sections.map(section => <View key={section.title} style={st.field}><Text style={st.rowTitle}>{section.title}</Text><Text style={st.body}>{section.body}</Text></View>)}
            <Text style={st.cap}>Phiên bản {terms.version}{terms.acceptedAt ? ` · Bạn đã đồng ý lúc ${new Date(terms.acceptedAt).toLocaleString('vi-VN')}` : ''}</Text>
          </View> : null}
        </ScrollView>
      </Sheet>

      <Sheet visible={sheet === 'logout'} onClose={() => setSheet(null)} title="Đăng xuất" closeLabel="Hủy đăng xuất">
        <View style={st.sheetBody}>
          <Text style={st.rowTitle}>Bạn có chắc chắn muốn đăng xuất?</Text>
          <Text style={st.body}>Dữ liệu chưa đồng bộ sẽ được giữ lại trên máy và gửi khi bạn đăng nhập lại.</Text>
          <View style={st.pair}>
            <Button variant="secondary" title="Hủy" onPress={() => setSheet(null)} style={st.half} />
            <Button variant="danger" title="Đăng xuất" onPress={() => void confirmLogout()} style={st.half} />
          </View>
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

const c = theme.colors;
// B240f: the pay card of the slimmed Tôi
const gs = StyleSheet.create({
  pay: { marginHorizontal: UI_KIEU === 'd' ? 0 : theme.spacing.md, marginTop: theme.spacing.md, padding: theme.spacing.lg, gap: 4, minHeight: 120 },
  payLabel: { ...theme.typography.bodyLg, color: c.inkMuted },
  payValue: { ...theme.typography.figureLg, color: c.ink },
  payHint: { ...theme.typography.bodyLg, color: c.navy },
  big: { gap: theme.spacing.sm, marginTop: theme.spacing.sm },
});
const st = StyleSheet.create({
  // App v2: the page ground behind the status bar too (the large title sits on it); room at the bottom for the floating tab bar.
  container: { flex: 1, backgroundColor: c.screenGround },
  scroll: { flex: 1, backgroundColor: c.screenGround },
  scrollContent: { paddingHorizontal: theme.spacing.md, paddingBottom: TAB_BAR_HEIGHT + theme.spacing.xl, gap: theme.spacing.s3 },
  header: { marginHorizontal: -theme.spacing.md },
  block: { marginBottom: 0 },
  // The person (direction B · Bạc hà tươi, Claude Design canvas B-Toi): a white card, the avatar centred in a turning halo,
  // name, code and role chips below.
  // Đề xuất B240: paper does not float; the person is a ticket drawn in ink, the name the one large line
  // Đề xuất B240b: kiểu A and B set the person on a plain white card (A flat on its tinted ground, B with the soft shadow)
  card: UI_KIEU === 'hien-tai' ? { backgroundColor: c.surface, borderRadius: 20, borderWidth: 1.5, borderColor: c.ink }
    : { backgroundColor: c.surface, borderRadius: theme.radius.card, ...theme.shadows.card },
  profile: { alignItems: 'center', gap: 12, padding: 20 },
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  // D: the figure role names its own face, so no weight is stacked on it
  avatarText: KIEU_D ? { ...theme.typography.figure, color: c.navy } : { fontSize: 24, fontWeight: '700', color: c.navy },
  name: { ...theme.typography.pageTitle, color: c.ink, textAlign: 'center' },
  code: { ...theme.typography.caption, color: c.inkMuted, fontVariant: ['tabular-nums'], textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  section: { gap: theme.spacing.sm },
  sec: DESK_H ? deskRow.section : { ...theme.typography.sectionTitle, color: c.ink, paddingHorizontal: theme.spacing.xs, marginTop: theme.spacing.md },
  secNote: { paddingHorizontal: theme.spacing.xs },
  grp: { backgroundColor: c.surface, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, borderRadius: theme.radius.card, overflow: 'hidden' },
  sep: { borderTopWidth: 3, borderTopColor: c.canvas },
  row: DESK_H ? deskRow.row : { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 64, paddingVertical: theme.spacing.s3, paddingHorizontal: theme.spacing.md },
  rowAction: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.s3 },
  ri: DESK_H ? deskRow.icon : { width: 40, height: 40, borderRadius: KIEU_D ? 20 : 16, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center' },
  rt: { flex: 1, minWidth: 0, gap: 2 },
  who: { alignItems: 'center', gap: 4 },
  rowTitle: DESK_H ? deskRow.title : { ...theme.typography.bodyStrong, color: c.ink },
  value: { ...theme.typography.body, color: c.ink },
  cap: DESK_H ? deskRow.sub : { ...theme.typography.caption, color: c.inkMuted },
  body: { ...theme.typography.body, color: c.inkMuted },
  error: { ...theme.typography.body, color: c.dangerText },
  // D: a dangerous action is a pale red pill with no outline, like the system's `danger` button
  logout: { minHeight: 56, borderRadius: theme.radius.pill, borderWidth: KIEU_D ? 0 : 1, borderColor: c.dangerText, backgroundColor: KIEU_D ? c.dangerTint : c.surface, alignItems: 'center', justifyContent: 'center', paddingVertical: theme.spacing.sm, marginTop: theme.spacing.sm },
  logoutTitle: { ...theme.typography.bodyStrong, color: c.dangerText },
  logoutSub: { ...theme.typography.caption, color: c.dangerText },
  sheetBody: { gap: theme.spacing.s3, paddingBottom: theme.spacing.md },
  field: { gap: 6 },
  label: { ...theme.typography.bodyStrong, color: c.ink },
  input: { ...(KIEU_D ? theme.typography.body : { fontSize: 16 }), minHeight: KIEU_D ? 52 : 48, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, color: c.ink, backgroundColor: c.surface },
  terms: { gap: theme.spacing.s3 },
  pair: { flexDirection: 'row', gap: theme.spacing.sm },
  half: { flex: 1 },
});
