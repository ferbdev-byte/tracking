import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Clock, User, Users, ClipboardList, Receipt, Landmark } from 'lucide-react-native';
import { theme, DOCK_HEIGHT } from '../theme';
import { useReduceMotion } from '../theme/motion';
import { hapticFeedback } from '../utils/haptics';

export const PAY_BADGE_SUFFIX = ', có phiếu mới chưa xem';
const TAB_ICONS: Record<string, typeof Home> = {
  ManagerDashboardTab: Users, HomeTab: Home, FinanceTab: Landmark, TrackingTab: Clock, TasksTab: ClipboardList, PayTab: Receipt, ProfileTab: User,
};

// Tab bar (direction "C · Giấy & Mực", owner 10/11/2026): an ink dock floating above the bottom edge, 5 tabs of icon +
// 12 px label in a quiet sand. The current tab's icon stands on a lime tile that pops in with a little overshoot (240 ms)
// and its label turns paper-white and bold. Static under Reduce Motion.
export function TabIcon({ focused, children }: { focused: boolean; children: React.ReactNode; active?: React.ReactNode }) {
  const reduceMotion = useReduceMotion();
  const on = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) { on.setValue(focused ? 1 : 0); return; }
    const animation = Animated.timing(on, { toValue: focused ? 1 : 0, duration: 240, easing: Easing.out(Easing.back(1.8)), useNativeDriver: true, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [focused, on, reduceMotion]);
  return (
    <View style={styles.tabFace}>
      <Animated.View pointerEvents="none" style={[styles.dot, { opacity: on.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: on.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]} />
      <View style={styles.tabFace}>{children}</View>
    </View>
  );
}

export function BottomTabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.tabDock, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.tabBar} accessibilityRole="tablist">
        {state.routes.map((route: any, index: number) => {
          const { options } = descriptors[route.key];
          const isFocused = state.index === index;
          const badge = options.tabBarBadge != null;
          const Icon = TAB_ICONS[route.name] || Home;
          const color = isFocused ? theme.colors.onDock : theme.colors.onDockMuted;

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
                <View style={styles.tabIcon}>
                  <Icon color={isFocused ? theme.colors.ink : color} size={21} strokeWidth={isFocused ? 2.4 : 1.8} />
                  {badge ? <View style={styles.tabDot} /> : null}
                </View>
                <Text style={[styles.tabText, { color }, isFocused && styles.tabTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                  {options.title}
                </Text>
              </TabIcon>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  tabDock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  tabBar: { flexDirection: 'row', height: DOCK_HEIGHT, borderRadius: 22, backgroundColor: c.dock, paddingHorizontal: 4, ...theme.shadows.elevated },
  tabItem: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  tabFace: { alignItems: 'center', justifyContent: 'center', gap: 3, alignSelf: 'stretch', flex: 1 },
  dot: { position: 'absolute', top: 8, width: 44, height: 30, borderRadius: 10, backgroundColor: c.glow },
  tabIcon: { width: 44, height: 30, alignItems: 'center', justifyContent: 'center' },
  tabDot: { position: 'absolute', top: -1, right: 4, width: 10, height: 10, borderRadius: 5, backgroundColor: c.dangerText, borderWidth: 2, borderColor: c.dock },
  tabText: { fontSize: 12, lineHeight: 16, fontWeight: '500', textAlign: 'center' },
  tabTextActive: { fontWeight: '800' },
});
