import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Animated,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  AppState,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Home, Clock, User, Users, ClipboardList, Receipt, Landmark } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectSocket } from '../services/SocketClient';
import { restoreActiveShiftRuntime, syncShiftFromServer } from '../services/ShiftRestore';
import { getAuthToken } from '../services/TokenStorage';
import { getMyPayrollSlips, getMySalarySlips } from '../api/payroll';
import { theme, motionSpec, TAB_BAR_HEIGHT } from '../theme';
import { useReduceMotion } from '../theme/motion';
import { hapticFeedback } from '../utils/haptics';
import AppBackground from '../components/ui/AppBackground';
import PushNotificationsBridge from '../components/PushNotificationsBridge';
import { AppLockGate } from '../components/AppLock';
import ShiftPrivacyBridge from '../components/ShiftPrivacyBridge';

// Screens
import TermsGate from '../components/TermsGate';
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
import EntryDetailScreen from '../screens/EntryDetailScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Height constant including margin for screens to add bottom padding
// Chiều cao thanh điều hướng dưới để các màn hình tính toán paddingBottom
export const CUSTOM_TAB_BAR_HEIGHT = TAB_BAR_HEIGHT;

// MOBILE-TARGET-IA §1 / §5.1. Route names are stable: deep links and navigate('...') depend on them.
export type TabKey = 'team' | 'home' | 'finance' | 'shift' | 'tasks' | 'pay' | 'me';
export interface TabSpec { key: TabKey; name: string; title: string; payBadge: boolean }
const TAB_META: Record<TabKey, { name: string; title: string }> = {
  team: { name: 'ManagerDashboardTab', title: 'Đội' },
  home: { name: 'HomeTab', title: 'Hôm nay' },
  finance: { name: 'FinanceTab', title: 'Kế toán' },
  shift: { name: 'TrackingTab', title: 'Ca làm' },
  tasks: { name: 'TasksTab', title: 'Công việc' },
  pay: { name: 'PayTab', title: 'Lương' },
  me: { name: 'ProfileTab', title: 'Tôi' },
};
const TAB_SCREENS: Record<TabKey, React.ComponentType<any>> = {
  team: ManagerDashboardScreen, home: HomeScreen, finance: FinanceScreen, shift: TrackingScreen, tasks: TasksScreen, pay: SalaryListScreen, me: ProfileScreen,
};
const TAB_ICONS: Record<string, typeof Home> = {
  ManagerDashboardTab: Users, HomeTab: Home, FinanceTab: Landmark, TrackingTab: Clock, TasksTab: ClipboardList, PayTab: Receipt, ProfileTab: User,
};
export const TEAM_ROLES = ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'IT'];
export const PAY_BADGE_SUFFIX = ', có phiếu mới chưa xem';

/**
 * Staff (USER/STAFF/EMPLOYEE/…): Hôm nay · Ca làm · Công việc · Lương · Tôi. Team roles: Đội first, Lương inside Tôi.
 * ACCOUNTANT (Giai đoạn 3): Hôm nay · Kế toán · Ca làm · Công việc · Tôi, Lương inside Tôi.
 */
export function tabsForRole(role?: string | null): TabSpec[] {
  const r = String(role || '').toUpperCase();
  const keys: TabKey[] = TEAM_ROLES.includes(r) ? ['team', 'home', 'shift', 'tasks', 'me']
    : r === 'ACCOUNTANT' ? ['home', 'finance', 'shift', 'tasks', 'me']
    : ['home', 'shift', 'tasks', 'pay', 'me'];
  // The "new payslip" dot sits on the tab that leads to Lương: the tab itself, or Tôi when Lương lives there.
  const payOn: TabKey = keys.includes('pay') ? 'pay' : 'me';
  return keys.map(key => ({ key, ...TAB_META[key], payBadge: key === payOn }));
}

function isNewer(slips: unknown, lastSeenId: string | null) {
  return Array.isArray(slips) && slips.length > 0 && slips[0]?.id !== lastSeenId;
}

// The current tab's navy-tint pill grows in from 60 % width and fades up (220 ms, one ease); static under Reduce Motion (MS-028).
export function TabIcon({ focused, children }: { focused: boolean; children: React.ReactNode }) {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) { progress.setValue(focused ? 1 : 0); return; }
    const animation = Animated.timing(progress, { toValue: focused ? 1 : 0, duration: motionSpec.tabDuration, easing: theme.motion.easing.taste, useNativeDriver: true, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [focused, progress, reduceMotion]);
  return (
    <View style={styles.tabIcon}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.tabIconActive, { opacity: progress, transform: [{ scaleX: progress.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]} />
      {children}
    </View>
  );
}

export function BottomTabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabDock, { paddingBottom: insets.bottom + 6 }]}>
    <View style={styles.tabBar} accessibilityRole="tablist">
      {state.routes.map((route: any, index: number) => {
        const { options } = descriptors[route.key];
        const isFocused = state.index === index;
        const badge = options.tabBarBadge != null;
        const Icon = TAB_ICONS[route.name] || Home;
        const color = isFocused ? theme.colors.navy : theme.colors.inkMuted;

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!isFocused && !event.defaultPrevented) {
            hapticFeedback.selection();
            navigation.navigate(route.name, route.params);
          }
        };

        return (
          <TouchableOpacity
            key={route.key}
            onPress={onPress}
            style={styles.tabItem}
            activeOpacity={0.7}
            accessibilityRole="tab"
            accessibilityLabel={options.title + (badge ? PAY_BADGE_SUFFIX : '')}
            accessibilityState={{ selected: isFocused }}
            aria-selected={isFocused}
            testID={`tab-${route.name}`}
          >
            <TabIcon focused={isFocused}>
              <Icon color={color} size={22} strokeWidth={isFocused ? 2 : 1.75} />
              {badge ? <View style={styles.tabDot} /> : null}
            </TabIcon>
            <Text style={[styles.tabText, { color }, isFocused && styles.tabTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {options.title}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
    </View>
  );
}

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
  const tabs = tabsForRole(role);

  return (
    <Tab.Navigator
      key={tabs[0].key}
      tabBar={(props) => <BottomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: 'transparent' },
      }}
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

function ConsentedTabs({ navigation }: { navigation: any }) {
  return <TermsGate><PushNotificationsBridge navigation={navigation} /><ShiftPrivacyBridge /><AppLockGate><TabNavigator /></AppLockGate></TermsGate>;
}

export default function AppNavigator({
  initialRouteName = 'Login',
}: {
  initialRouteName?: 'Login' | 'MainTabs';
}) {
  const reduceMotion = useReduceMotion();

  return (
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
        <Stack.Screen name="EntryDetail" component={EntryDetailScreen} />
      </Stack.Navigator>
    </View>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  appRoot: { flex: 1, backgroundColor: c.canvas },
  // Calm bottom bar (owner 06/11/2026, taste-skill redesign): a white bar with one hairline on top, no shadow; the current
  // tab is navy with a navy-tint pill behind its icon (the web's selected tab). 56 px tabs keep the 44 px touch target.
  tabDock: { paddingHorizontal: 8, paddingTop: 6, backgroundColor: c.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
  tabBar: { flexDirection: 'row', gap: 2, backgroundColor: c.surface },
  tabItem: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingVertical: 4, paddingHorizontal: 2, gap: 4 },
  tabIcon: { width: 56, height: 30, alignItems: 'center', justifyContent: 'center' },
  tabIconActive: { backgroundColor: c.navyTint, borderRadius: 15 },
  tabDot: { position: 'absolute', top: 1, right: 12, width: 10, height: 10, borderRadius: 5, backgroundColor: c.dangerText, borderWidth: 2, borderColor: c.surface },
  tabText: { fontSize: 13, lineHeight: 16, fontWeight: '500', textAlign: 'center' },
  tabTextActive: { fontWeight: '600' },
});
