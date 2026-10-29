import React, { useState, useEffect, useRef } from 'react';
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
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Home, MapPin, User, LayoutDashboard, ClipboardList } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectSocket } from '../services/SocketClient';
import { restoreActiveShiftRuntime, syncShiftFromServer } from '../services/ShiftRestore';
import { getAuthToken } from '../services/TokenStorage';
import { theme, motionSpec } from '../theme';
import { isReduceMotionEnabled, useReduceMotion } from '../theme/motion';
import { hapticFeedback } from '../utils/haptics';
import AppBackground from '../components/ui/AppBackground';
import PushNotificationsBridge from '../components/PushNotificationsBridge';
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
import LeaveScreen from '../screens/LeaveScreen';
import ReportScreen from '../screens/ReportScreen';
import StaffScreen from '../screens/StaffScreen';
import PayrollListScreen from '../screens/PayrollListScreen';
import PayrollDetailScreen from '../screens/PayrollDetailScreen';
import SalaryListScreen from '../screens/SalaryListScreen';
import SalaryDetailScreen from '../screens/SalaryDetailScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Height constant including margin for screens to add bottom padding
// Chiều cao thanh điều hướng dưới để các màn hình tính toán paddingBottom
export const CUSTOM_TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 88 : 72;

function TabContent({ focused, children }: { focused: boolean; children: React.ReactNode }) {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) { progress.setValue(focused ? 1 : 0); return; }
    const animation = Animated.timing(progress, { toValue: focused ? 1 : 0, duration: motionSpec.tabDuration, useNativeDriver: true });
    animation.start(); return () => animation.stop();
  }, [focused, progress, reduceMotion]);
  return <Animated.View style={[styles.tabContent, focused && styles.tabContentActive, { transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) }] }]}>{children}</Animated.View>;
}

function BottomTabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const [barWidth, setBarWidth] = useState(0);
  const selection = useRef(new Animated.Value(state.index)).current;
  useEffect(() => {
    if (reduceMotion) { selection.setValue(state.index); return; }
    const animation = Animated.spring(selection, { toValue: state.index, useNativeDriver: true, speed: 18, bounciness: 4, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [state.index, selection, reduceMotion]);
  const bottomPadding = Math.max(insets.bottom, Platform.OS === 'ios' ? 10 : 6);

  return (
    <View
      style={[
        styles.tabBarContainer,
        {
          paddingBottom: bottomPadding,
        },
      ]}
      accessibilityRole="tablist"
    >
      <View style={styles.tabBarInner} onLayout={event => setBarWidth(event.nativeEvent.layout.width)}>
        {barWidth > 0 && <Animated.View pointerEvents="none" style={[styles.tabHighlight, { width: (barWidth - 12) / state.routes.length, transform: [{ translateX: selection.interpolate({ inputRange: [0, state.routes.length - 1], outputRange: [0, (barWidth - 12) * (state.routes.length - 1) / state.routes.length] }) }] }]} />}
        {state.routes.map((route: any, index: number) => {
          const { options } = descriptors[route.key];
          const isFocused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              hapticFeedback.selection();
              navigation.navigate(route.name, route.params);
            }
          };

          let Icon = Home;
          if (route.name === 'ManagerDashboardTab') Icon = LayoutDashboard;
          if (route.name === 'TasksTab') Icon = ClipboardList;
          if (route.name === 'TrackingTab') Icon = MapPin;
          if (route.name === 'ProfileTab') Icon = User;

          const iconColor = isFocused ? theme.colors.primary : theme.colors.textTertiary;
          const textColor = iconColor;

          return (
            <TouchableOpacity
              key={route.key}
              onPress={onPress}
              style={styles.tabItem}
              activeOpacity={0.75}
              accessibilityRole="tab"
              accessibilityLabel={options.title}
              accessibilityState={{ selected: isFocused }}
            >
              <TabContent focused={isFocused}>
                <Icon
                  color={iconColor}
                  size={20}
                  strokeWidth={isFocused ? 2.2 : 1.8}
                />
                <Text
                  style={[
                    styles.tabText,
                    {
                      color: textColor,
                      fontWeight: isFocused ? '600' : '500',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {options.title}
                </Text>
              </TabContent>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function TabNavigator() {
  const [role, setRole] = useState<string>('USER');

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
          if (user.role) setRole(user.role.toUpperCase());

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
      } finally { restoring = false; }
    };
    checkRole();
    connectSocket();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void checkRole();
    });
    return () => { active = false; subscription.remove(); };
  }, []);

  const isManagerOrAdmin = role === 'MANAGER' || role === 'ADMIN';

  return (
    <Tab.Navigator
      tabBar={(props) => <BottomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: 'transparent' },
      }}
    >
      {isManagerOrAdmin ? (
        <Tab.Screen
          name="ManagerDashboardTab"
          component={ManagerDashboardScreen}
          options={{ title: 'Giám sát' }}
        />
      ) : (
        <Tab.Screen
          name="HomeTab"
          component={HomeScreen}
          options={{ title: 'Trang chủ' }}
        />
      )}
      <Tab.Screen
        name="TrackingTab"
        component={TrackingScreen}
        options={{ title: 'Ca làm' }}
      />
      <Tab.Screen
        name="TasksTab"
        component={TasksScreen}
        options={{ title: 'Công việc' }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileScreen}
        options={{ title: 'Cá nhân' }}
      />
    </Tab.Navigator>
  );
}

function ConsentedTabs({ navigation }: { navigation: any }) {
  return <TermsGate><PushNotificationsBridge navigation={navigation} /><ShiftPrivacyBridge /><TabNavigator /></TermsGate>;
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
        <Stack.Screen name="CheckinHistory" component={CheckinHistoryScreen} />
        <Stack.Screen name="TaskDetail" component={TaskDetailScreen} />
        <Stack.Screen name="LeaveScreen" component={LeaveScreen} />
        <Stack.Screen name="ReportScreen" component={ReportScreen} />
        <Stack.Screen name="StaffScreen" component={StaffScreen} />
        <Stack.Screen name="PayrollList" component={PayrollListScreen} />
        <Stack.Screen name="PayrollDetail" component={PayrollDetailScreen} />
        <Stack.Screen name="SalaryList" component={SalaryListScreen} />
        <Stack.Screen name="SalaryDetail" component={SalaryDetailScreen} />
      </Stack.Navigator>
    </View>
  );
}

const styles = StyleSheet.create({
  appRoot: {
    flex: 1,
    backgroundColor: '#0E1119',
  },
  tabBarContainer: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
    borderRadius: 22,
    backgroundColor: '#1A2030',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3,
  },
  tabBarInner: {
    flexDirection: 'row',
    height: 56,
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    paddingHorizontal: 1,
  },
  tabContent: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 14,
  },
  tabContentActive: {
    backgroundColor: 'transparent',
  },
  tabHighlight: { position: 'absolute', left: 6, top: 4, height: 48, borderRadius: 20, backgroundColor: theme.colors.primaryGlow, borderWidth: 1, borderColor: 'rgba(255, 152, 106, 0.12)' },
  tabText: {
    fontSize: 11,
    marginTop: 2,
    letterSpacing: 0,
  },
});
