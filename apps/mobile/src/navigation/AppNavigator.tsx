import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Home, MapPin, User, LayoutDashboard, ClipboardList } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectSocket } from '../services/SocketClient';
import { restoreActiveShiftRuntime, syncShiftFromServer } from '../services/ShiftRestore';
import { isReduceMotionEnabled } from '../theme/motion';
import { hapticFeedback } from '../utils/haptics';
import AppBackground from '../components/ui/AppBackground';

// Screens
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

function BottomTabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();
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
      <View style={styles.tabBarInner}>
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

          const iconColor = isFocused ? '#38BDF8' : '#94A3B8';
          const textColor = isFocused ? '#38BDF8' : '#94A3B8';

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
              <View style={[styles.tabContent, isFocused && styles.tabContentActive]}>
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
              </View>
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
    const checkRole = async () => {
      const t0 = Date.now();
      if (__DEV__) console.log(`[PERF][${t0}] AppNavigator checkRole started`);
      try {
        const userData = await AsyncStorage.getItem('user');
        if (userData) {
          const user = JSON.parse(userData);
          if (user.role) setRole(user.role.toUpperCase());

          // Try to sync with server in case local data was cleared
          if (user.id) {
            await syncShiftFromServer(user.id);
          }

          const status = await AsyncStorage.getItem('attendance_shift_status');
          if (status === 'ACTIVE' && user.id) {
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
      }
    };
    checkRole();
    connectSocket();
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
          options={{ title: 'Tổng quan' }}
        />
      )}
      <Tab.Screen
        name="TasksTab"
        component={TasksScreen}
        options={{ title: 'Nhiệm vụ' }}
      />
      <Tab.Screen
        name="TrackingTab"
        component={TrackingScreen}
        options={{ title: 'Hiện trường' }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileScreen}
        options={{ title: 'Hồ sơ' }}
      />
    </Tab.Navigator>
  );
}

export default function AppNavigator({
  initialRouteName = 'Login',
}: {
  initialRouteName?: 'Login' | 'MainTabs';
}) {
  const reduceMotion = isReduceMotionEnabled();

  return (
    <View style={styles.appRoot}>
      {/* ONE single shared lightweight Skia Particle Background for all screens */}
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
        <Stack.Screen name="MainTabs" component={TabNavigator} />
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
    backgroundColor: '#090A0F',
  },
  tabBarContainer: {
    backgroundColor: '#0D111D',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 12,
  },
  tabBarInner: {
    flexDirection: 'row',
    height: 52,
    alignItems: 'center',
    paddingHorizontal: 2,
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
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 14,
  },
  tabContentActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
  },
  tabText: {
    fontSize: 10,
    marginTop: 2,
    letterSpacing: 0,
  },
});
