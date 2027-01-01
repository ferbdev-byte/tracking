import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  StyleSheet,
  Platform,
  AppState,
} from 'react-native';
import { useIsFocused, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectSocket } from '../services/SocketClient';
import { restoreActiveShiftRuntime, syncShiftFromServer } from '../services/ShiftRestore';
import { getAuthToken } from '../services/TokenStorage';
import { getMyPayrollSlips, getMySalarySlips } from '../api/payroll';
import { theme, TAB_BAR_HEIGHT, UI_KIEU, UI_HUONG } from '../theme';
import { useReduceMotion } from '../theme/motion';
import { BottomTabBar } from './TabBar';
import AppBackground from '../components/ui/AppBackground';
import PushNotificationsBridge from '../components/PushNotificationsBridge';
import { AppLockGate } from '../components/AppLock';
import ShiftPrivacyBridge from '../components/ShiftPrivacyBridge';
import TaskQueueBridge from '../components/TaskQueueBridge';
import { BOSS_ROLES, GonTab, gonTabs, roleGroups } from './roleGroups';
import { setGonRole, UI_GON } from './uiGon';

// Screens
import TermsGate from '../components/TermsGate';
import FirstRunGuide from '../components/FirstRunGuide';
import ScreenErrorBoundary from '../components/ScreenErrorBoundary';
import LoginScreen from '../screens/LoginScreen';
import HomeScreen from '../screens/HomeScreen';
import TrackingScreen from '../screens/TrackingScreen';
import ProfileScreen from '../screens/ProfileScreen';
import ManagerDashboardScreen from '../screens/ManagerDashboardScreen';
import CheckinHistoryScreen from '../screens/CheckinHistoryScreen';
import TasksScreen from '../screens/TasksScreen';
import TaskDetailScreen from '../screens/TaskDetailScreen';
import AssignTaskScreen from '../screens/AssignTaskScreen';
import MyTimesheetScreen from '../screens/MyTimesheetScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import FinanceScreen from '../screens/FinanceScreen';
import TeamMapScreen from '../screens/TeamMapScreen';
import MapPickScreen from '../screens/MapPickScreen';
import LeaveScreen from '../screens/LeaveScreen';
import ReportScreen from '../screens/ReportScreen';
import StaffScreen from '../screens/StaffScreen';
import PayrollListScreen from '../screens/PayrollListScreen';
import PayrollDetailScreen from '../screens/PayrollDetailScreen';
import SalaryListScreen from '../screens/SalaryListScreen';
import SalaryDetailScreen from '../screens/SalaryDetailScreen';
import QuickEntryScreen from '../screens/QuickEntryScreen';
import AdvancePayScreen from '../screens/AdvancePayScreen';
import DocumentsScreen from '../screens/DocumentsScreen';
import SendDocumentScreen from '../screens/SendDocumentScreen';
import EntryDetailScreen from '../screens/EntryDetailScreen';
import CashMoveScreen from '../screens/CashMoveScreen';
import BankFeedScreen from '../screens/BankFeedScreen';
import ReceiptCaptureScreen from '../screens/ReceiptCaptureScreen';
import VideoGuideScreen from '../screens/VideoGuideScreen';
import CashFlowScreen from '../screens/CashFlowScreen';
import WriteScreen from '../screens/WriteScreen';
import ScanPaperScreen from '../screens/ScanPaperScreen';
import ConfirmPapersScreen from '../screens/ConfirmPapersScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Height constant including margin for screens to add bottom padding
// Chiều cao thanh điều hướng dưới để các màn hình tính toán paddingBottom
export const CUSTOM_TAB_BAR_HEIGHT = TAB_BAR_HEIGHT;

// B244b: a render error in Ca làm (camera, photo preview) shows the error card in that tab and leaves the other tabs working.
const SafeTrackingScreen = (props: any) => <ScreenErrorBoundary name="Ca làm"><TrackingScreen {...props} /></ScreenErrorBoundary>;

// MOBILE-TARGET-IA §1 / §5.1. Route names are stable: deep links and navigate('...') depend on them.
export type TabKey = 'team' | 'home' | 'finance' | 'shift' | 'tasks' | 'pay' | 'me' | 'flow' | 'write';
/** `hidden` (đề xuất B240f): registered so navigate('…') still lands, but drawn on no tab button. */
export interface TabSpec { key: TabKey; name: string; title: string; payBadge: boolean; hidden?: boolean }
const TAB_META: Record<TabKey, { name: string; title: string }> = {
  team: { name: 'ManagerDashboardTab', title: 'Đội' },
  home: { name: 'HomeTab', title: 'Hôm nay' },
  finance: { name: 'FinanceTab', title: 'Kế toán' },
  shift: { name: 'TrackingTab', title: 'Ca làm' },
  tasks: { name: 'TasksTab', title: 'Công việc' },
  pay: { name: 'PayTab', title: 'Lương' },
  me: { name: 'ProfileTab', title: 'Tôi' },
  flow: { name: 'FlowTab', title: 'Dòng tiền' },
  write: { name: 'WriteTab', title: 'Ghi' },
};
const TAB_SCREENS: Record<TabKey, React.ComponentType<any>> = {
  team: ManagerDashboardScreen, home: HomeScreen, finance: FinanceScreen, shift: SafeTrackingScreen, tasks: TasksScreen, pay: SalaryListScreen, me: ProfileScreen,
  flow: CashFlowScreen, write: WriteScreen,
};
export const TEAM_ROLES = BOSS_ROLES;
export { BottomTabBar, TabIcon, PAY_BADGE_SUFFIX } from './TabBar';

/**
 * One app, Hôm nay first for everyone, at most 5 tabs (B116): Hôm nay · [the role's tab] · Ca làm · Công việc · Tôi.
 * Staff: the role's tab is Lương. Quản lý (MANAGER/ADMIN/IT): Đội. Kế toán: Kế toán. Lương lives in Tôi when it has no tab.
 * The owner (SUPER_ADMIN) is quản lý and kế toán: Kế toán gets the tab (reminders open it as a tab) and Đội opens from
 * Hôm nay's "Đội hôm nay" card as the stack route Team. Ca làm and Công việc stay tabs for all: shift start, push and
 * assign flows open them by tab name.
 */
export function tabsForRole(role?: string | null): TabSpec[] {
  const g = roleGroups(role);
  const own: TabKey = g.includes('accounting') ? 'finance' : g.includes('boss') ? 'team' : 'pay';
  // staff keep the order they know (Lương fourth); a work tab (Kế toán, Đội) sits next to Hôm nay
  const keys: TabKey[] = own === 'pay' ? ['home', 'shift', 'tasks', 'pay', 'me'] : ['home', own, 'shift', 'tasks', 'me'];
  // The "new payslip" dot sits on the tab that leads to Lương: the tab itself, or Tôi when Lương lives there.
  const payOn: TabKey = keys.includes('pay') ? 'pay' : 'me';
  return keys.map(key => ({ key, ...TAB_META[key], payBadge: key === payOn }));
}

function isNewer(slips: unknown, lastSeenId: string | null) {
  return Array.isArray(slips) && slips.length > 0 && slips[0]?.id !== lastSeenId;
}

/**
 * Đề xuất B240f (navigation/uiGon.ts): the slimmed tab bar. Staff and office: Hôm nay · Việc · Tôi; the accountant: Hôm nay ·
 * Dòng tiền · Ghi · Tôi; quản lý and the owner keep tabsForRole. The role's old tabs stay registered behind them (hidden), so
 * every navigate('TrackingTab' | 'PayTab' | 'FinanceTab' | 'TasksTab') of Hôm nay, push and reminders still lands. Lương lives in
 * Tôi, so the "new payslip" dot sits there.
 */
export function gonTabsForRole(role?: string | null): TabSpec[] {
  const shown = gonTabs(role), old = tabsForRole(role);
  if (!shown) return old;
  const visible = shown.map(key => ({ key, ...TAB_META[key], ...(key === 'tasks' ? { title: 'Việc' } : null), payBadge: key === 'me' }));
  return [...visible, ...old.filter(t => !shown.includes(t.key as GonTab)).map(t => ({ ...t, payBadge: false, hidden: true }))];
}
/** Which tab button lights while a hidden tab is open: Ca làm and the accountant's Công việc belong to Hôm nay, Lương to Tôi. */
const HIDDEN_PARENT: Partial<Record<TabKey, string>> = { shift: 'HomeTab', tasks: 'HomeTab', pay: 'ProfileTab', finance: 'WriteTab' };

function TabNavigator() {
  // null until the stored role is read, so a manager never lands on the staff tab set first.
  const [role, setRole] = useState<string | null>(null);
  const [payUnread, setPayUnread] = useState(false);
  const isFocused = useIsFocused();

  // Same rule as Home/Tôi: the newest slip differs from the last one the user opened.
  const checkPayUnread = useCallback(async () => {
    try {
      if (!(await getAuthToken())) return;
      const [slips, salarySlips, lastSeenId, lastSeenSalaryId] = await Promise.all([
        getMyPayrollSlips().catch(() => []),
        getMySalarySlips().catch(() => []),
        AsyncStorage.getItem('last_seen_payroll_slip_id').catch(() => null),
        AsyncStorage.getItem('last_seen_salary_slip_id').catch(() => null),
      ]);
      setPayUnread(isNewer(slips, lastSeenId) || isNewer(salarySlips, lastSeenSalaryId));
    } catch (e) {}
  }, []);

  // Re-check when MainTabs regains focus, e.g. back from a slip detail.
  useEffect(() => { if (isFocused) void checkPayUnread(); }, [isFocused, checkPayUnread]);

  useEffect(() => {
    let active = true;
    let restoring = false;
    const checkRole = async () => {
      if (!active || restoring) return;
      restoring = true;
      const t0 = Date.now();
      if (__DEV__) console.log(`[PERF][${t0}] AppNavigator checkRole started`);
      try {
        const token = await getAuthToken();
        if (!token) return;
        const userData = await AsyncStorage.getItem('user');
        if (userData) {
          const user = JSON.parse(userData);
          setRole(prev => (user.role ? String(user.role).toUpperCase() : prev ?? 'USER'));

          // Try to sync with server in case local data was cleared
          if (user.id) {
            await syncShiftFromServer(user.id);
          }

          const status = await AsyncStorage.getItem('attendance_shift_status');
          if (!active || await getAuthToken() !== token) return;
          if ((status === 'ACTIVE' || status === 'OVERTIME') && user.id && AppState.currentState === 'active') {
            await restoreActiveShiftRuntime(user.id);
          }
        }
        if (__DEV__)
          console.log(
            `[PERF][${Date.now()}] AppNavigator checkRole finished in ${
              Date.now() - t0
            }ms`
          );
      } catch (e) {
        console.warn('[AppNavigator] restore failed:', e);
      } finally {
        restoring = false;
        // No token, no stored user or a read failure: fall back to the staff tab set, as before.
        setRole(prev => prev ?? 'USER');
      }
    };
    checkRole();
    connectSocket();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') { void checkRole(); void checkPayUnread(); }
    });
    return () => { active = false; subscription.remove(); };
  }, [checkPayUnread]);

  if (!role) return null;
  setGonRole(!!gonTabs(role)); // before any screen draws: the slimmed steps follow the slimmed tabs
  const tabs = UI_GON ? gonTabsForRole(role) : tabsForRole(role);
  const hidden = Object.fromEntries(tabs.filter(t => t.hidden).map(t => [t.name, HIDDEN_PARENT[t.key] ?? '']));

  return (
    <Tab.Navigator
      key={tabs.map(t => t.key).join()}
      tabBar={(props) => <BottomTabBar {...props} hidden={hidden} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: 'transparent' },
      }}
      screenLayout={HIDE_BACK_TABS ? frontTabLayout : undefined}
    >
      {tabs.map(tab => (
        <Tab.Screen
          key={tab.name}
          name={tab.name}
          component={TAB_SCREENS[tab.key]}
          options={{ title: tab.title, tabBarBadge: tab.payBadge && payUnread ? 'MỚI' : undefined }}
        />
      ))}
    </Tab.Navigator>
  );
}

// Đề xuất B240b kiểu B: every screen is clear over the sky (palette.screenGround). On web React Navigation paints its theme
// background (#F2F2F2) under each stack screen, so B hands it a clear one; and on web the bottom tabs keep every visited tab
// drawn behind the current one (react-native-screens detaches them only on a phone), so B hides the tabs not in front.
// Hướng H (Liquid Glass ít màu) is clear over its own band the same way.
const CLEAR_SCREENS = UI_KIEU === 'b' || (UI_KIEU === 'd' && UI_HUONG === 'h');
const KIEU_B_NAV_THEME = CLEAR_SCREENS ? { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: 'transparent' } } : null;
const HIDE_BACK_TABS = CLEAR_SCREENS && Platform.OS === 'web';
function FrontTabOnly({ children }: { children: React.ReactNode }) {
  const focused = useIsFocused();
  return <View style={[styles.frontTab, !focused && styles.backTab]}>{children}</View>;
}
const frontTabLayout = ({ children }: { children: React.ReactNode }) => <FrontTabOnly>{children}</FrontTabOnly>;

function ConsentedTabs({ navigation }: { navigation: any }) {
  return <TermsGate><PushNotificationsBridge navigation={navigation} /><ShiftPrivacyBridge /><TaskQueueBridge /><AppLockGate><TabNavigator /></AppLockGate><FirstRunGuide /></TermsGate>;
}

export default function AppNavigator({
  initialRouteName = 'Login',
}: {
  initialRouteName?: 'Login' | 'MainTabs';
}) {
  const reduceMotion = useReduceMotion();

  const nav = (
    <View style={styles.appRoot}>
      {/* Shared decoration never controls location or shift state. */}
      <AppBackground />

      <Stack.Navigator
        initialRouteName={initialRouteName}
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: 'transparent' },
          animation: reduceMotion
            ? 'none'
            : Platform.OS === 'ios'
            ? 'slide_from_right'
            : 'fade_from_bottom',
          animationDuration: 220,
        }}
      >
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="MainTabs" component={ConsentedTabs} />
        {/* Reachable for every role (IA §0.4); entry buttons live on Hôm nay / Tôi / Đội. */}
        <Stack.Screen name="CheckinHistory" component={CheckinHistoryScreen} />
        <Stack.Screen name="TaskDetail" component={TaskDetailScreen} />
        <Stack.Screen name="AssignTask" component={AssignTaskScreen} />
        <Stack.Screen name="MyTimesheet" component={MyTimesheetScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="Finance" component={FinanceScreen} />
        {/* Đội for a role whose tabs have no room for it (the owner): opened from Hôm nay's "Đội hôm nay" card. */}
        <Stack.Screen name="Team" component={ManagerDashboardScreen} />
        <Stack.Screen name="TeamMap" component={TeamMapScreen} />
        <Stack.Screen name="MapPick" component={MapPickScreen} />
        <Stack.Screen name="LeaveScreen" component={LeaveScreen} />
        <Stack.Screen name="ReportScreen" component={ReportScreen} />
        <Stack.Screen name="StaffScreen" component={StaffScreen} />
        <Stack.Screen name="PayrollList" component={PayrollListScreen} />
        <Stack.Screen name="PayrollDetail" component={PayrollDetailScreen} />
        <Stack.Screen name="SalaryList" component={SalaryListScreen} />
        <Stack.Screen name="SalaryDetail" component={SalaryDetailScreen} />
        {/* Kế toán on the phone (Giai đoạn 3): the screens check the role themselves; the server enforces it. */}
        <Stack.Screen name="QuickEntry" component={QuickEntryScreen} />
        <Stack.Screen name="AdvancePay" component={AdvancePayScreen} />
        <Stack.Screen name="Documents" component={DocumentsScreen} />
        <Stack.Screen name="SendDocument" component={SendDocumentScreen} />
        <Stack.Screen name="EntryDetail" component={EntryDetailScreen} />
        {/* Nộp / rút tiền mặt (09/11/2026): one internal transfer between the cash box and the company bank account. */}
        <Stack.Screen name="CashMove" component={CashMoveScreen} />
        {/* Biến động ACB (07/11/2026): the keeper's own account movements; the server answers only what the keeper may see. */}
        <Stack.Screen name="BankFeed" component={BankFeedScreen} />
        <Stack.Screen name="ReceiptCapture" component={ReceiptCaptureScreen} />
        {/* Video hướng dẫn (07/11/2026): the web's step-by-step Kế toán videos, opened from Kế toán. */}
        <Stack.Screen name="VideoGuide" component={VideoGuideScreen} />
        {/* Đề xuất B240f Chụp giấy tờ (văn phòng và kế toán): quét, máy đọc, người xác nhận; and the accountant's list of papers to confirm. */}
        <Stack.Screen name="ScanPaper" component={ScanPaperScreen} />
        <Stack.Screen name="ConfirmPapers" component={ConfirmPapersScreen} />
        {/* Đề xuất B240f vòng 2: "Cài đặt & tài khoản" of the slimmed Tôi (the same screen, its second page). */}
        <Stack.Screen name="ProfileSettings" component={ProfileScreen} />
      </Stack.Navigator>
    </View>
  );
  return KIEU_B_NAV_THEME ? <ThemeProvider value={KIEU_B_NAV_THEME}>{nav}</ThemeProvider> : nav;
}

const c = theme.colors;
const styles = StyleSheet.create({
  appRoot: { flex: 1, backgroundColor: c.canvas },
  frontTab: { flex: 1 },
  backTab: { display: 'none' },
});
