import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform, Animated } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Home, MapPin, User, LayoutDashboard, ClipboardList } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import { connectSocket } from '../services/SocketClient';
import { restoreActiveShiftRuntime, syncShiftFromServer } from '../services/ShiftRestore';
import { theme, TAB_BAR_HEIGHT } from '../theme';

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
import AnimatedButton from '../components/AnimatedButton';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

export const CUSTOM_TAB_BAR_HEIGHT = TAB_BAR_HEIGHT;



function CustomTabBar({ state, descriptors, navigation }: any) {
  return (
    <View style={styles.tabBarWrapper}>
      <BlurView intensity={85} tint="light" style={styles.tabBarInner}>
        {state.routes.map((route: any, index: number) => {
          const { options } = descriptors[route.key];
          const isFocused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          };

          let Icon = Home;
          if (route.name === 'ManagerDashboardTab') Icon = LayoutDashboard;
          if (route.name === 'TasksTab') Icon = ClipboardList;
          if (route.name === 'TrackingTab') Icon = MapPin;
          if (route.name === 'ProfileTab') Icon = User;

          const iconColor = isFocused ? theme.colors.primary : theme.colors.textTertiary;
          const textColor = isFocused ? theme.colors.primary : theme.colors.textSecondary;

          return (
            <AnimatedButton
              key={route.key}
              onPress={onPress}
              style={styles.tabItem}
              accessibilityRole="tab"
              accessibilityLabel={options.title}
              accessibilityState={{ selected: isFocused }}
            >
              <View style={[styles.iconWrapper, isFocused && styles.iconWrapperActive]}>
                <Icon color={iconColor} size={23} strokeWidth={isFocused ? 2.4 : 1.9} />
              </View>
              <Text style={[styles.tabText, { color: textColor, fontWeight: isFocused ? '700' : '600' }]}>
                {options.title}
              </Text>
            </AnimatedButton>
          );
        })}
      </BlurView>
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
        if (__DEV__) console.log(`[PERF][${Date.now()}] AppNavigator checkRole finished in ${Date.now() - t0}ms`);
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
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      {isManagerOrAdmin ? (
        <Tab.Screen name="ManagerDashboardTab" component={ManagerDashboardScreen} options={{ title: 'Giám sát' }} />
      ) : (
        <Tab.Screen name="HomeTab" component={HomeScreen} options={{ title: 'Tổng quan' }} />
      )}
      <Tab.Screen name="TasksTab" component={TasksScreen} options={{ title: 'Nhiệm vụ' }} />
      <Tab.Screen name="TrackingTab" component={TrackingScreen} options={{ title: 'Hiện trường' }} />
      <Tab.Screen name="ProfileTab" component={ProfileScreen} options={{ title: 'Hồ sơ' }} />
    </Tab.Navigator>
  );
}

export default function AppNavigator({ initialRouteName = 'Login' }: { initialRouteName?: 'Login' | 'MainTabs' }) {
  return (
    <Stack.Navigator 
      initialRouteName={initialRouteName}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
        animation: 'fade', // Smooth premium transitions
      }}
    >
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="MainTabs" component={TabNavigator} />
      <Stack.Screen name="CheckinHistory" component={CheckinHistoryScreen} />
      <Stack.Screen name="TaskDetail" component={TaskDetailScreen} />
      <Stack.Screen name="LeaveScreen" component={LeaveScreen} />
      <Stack.Screen name="ReportScreen" component={ReportScreen} />
      <Stack.Screen name="StaffScreen" component={StaffScreen} />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBarWrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'transparent',
  },
  tabBarInner: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingBottom: Platform.OS === 'ios' ? 26 : 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderStrong,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    ...theme.shadows.card,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    minHeight: 46,
  },
  iconWrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    height: 32,
    width: 32,
    borderRadius: 16,
  },
  iconWrapperActive: {
    backgroundColor: theme.colors.primaryGlow,
  },
  tabText: {
    fontSize: 11,
    marginTop: 4,
    letterSpacing: 0.2,
  },
});
