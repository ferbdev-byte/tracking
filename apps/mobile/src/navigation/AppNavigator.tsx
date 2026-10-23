import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Home, MapPin, User, LayoutDashboard, ClipboardList } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { connectSocket } from '../services/SocketClient';
import { restoreActiveShiftRuntime, syncShiftFromServer } from '../services/ShiftRestore';
import { theme } from '../theme';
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
export const CUSTOM_TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 92 : 82;

function FloatingTabBar({ state, descriptors, navigation }: any) {
  const { width } = useWindowDimensions();
  const reduceMotion = isReduceMotionEnabled();

  const tabCount = state.routes.length;
  // Tab bar width with 16px margin on each side
  const barWidth = width - 32;
  const tabWidth = barWidth / tabCount;

  // Sliding indicator position
  const indicatorX = useSharedValue(state.index * tabWidth);

  useEffect(() => {
    if (reduceMotion) {
      indicatorX.value = state.index * tabWidth;
    } else {
      indicatorX.value = withSpring(state.index * tabWidth, {
        damping: 18,
        stiffness: 160,
        mass: 0.8,
      });
    }
  }, [state.index, tabWidth, reduceMotion]);

  const animatedIndicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
    width: tabWidth,
  }));

  return (
    <View style={styles.tabBarWrapper} pointerEvents="box-none">
      <View style={styles.tabBarContainer}>
        <BlurView intensity={45} tint="dark" style={styles.blurBar}>
          {/* Animated Sliding Indicator with Glow */}
          <Animated.View
            style={[styles.slidingIndicator, animatedIndicatorStyle]}
            pointerEvents="none"
          >
            <View style={styles.indicatorPill} />
            <View style={styles.indicatorGlow} />
          </Animated.View>

          {/* Tab Items */}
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

            const iconColor = isFocused
              ? '#38bdf8'
              : 'rgba(255, 255, 255, 0.45)';
            const textColor = isFocused
              ? '#38bdf8'
              : 'rgba(255, 255, 255, 0.45)';

            return (
              <TouchableOpacity
                key={route.key}
                onPress={onPress}
                style={[styles.tabItem, { width: tabWidth }]}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityLabel={options.title}
                accessibilityState={{ selected: isFocused }}
              >
                <Icon
                  color={iconColor}
                  size={21}
                  strokeWidth={isFocused ? 2.4 : 1.8}
                />
                <Text
                  style={[
                    styles.tabText,
                    {
                      color: textColor,
                      fontWeight: isFocused ? '700' : '500',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {options.title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </BlurView>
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
      tabBar={(props) => <FloatingTabBar {...props} />}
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
    backgroundColor: '#09090b',
  },
  tabBarWrapper: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 24 : 14,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBarContainer: {
    marginHorizontal: 16,
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    ...theme.shadows.float,
    backgroundColor:
      Platform.OS === 'android'
        ? 'rgba(18, 18, 24, 0.92)'
        : 'rgba(18, 18, 24, 0.75)',
  },
  blurBar: {
    flexDirection: 'row',
    height: 62,
    alignItems: 'center',
    position: 'relative',
    paddingHorizontal: 4,
  },
  slidingIndicator: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    left: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  indicatorPill: {
    width: '84%',
    height: '100%',
    borderRadius: 20,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.28)',
  },
  indicatorGlow: {
    position: 'absolute',
    width: '60%',
    height: 12,
    bottom: -2,
    borderRadius: 6,
    backgroundColor: 'rgba(56, 189, 248, 0.35)',
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    zIndex: 2,
  },
  tabText: {
    fontSize: 10.5,
    marginTop: 3,
    letterSpacing: 0.1,
  },
});
