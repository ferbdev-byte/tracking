import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Clock, User, Users, ClipboardList, Receipt, Landmark } from 'lucide-react-native';
import { theme } from '../theme';
import { useReduceMotion } from '../theme/motion';
import { hapticFeedback } from '../utils/haptics';

export const PAY_BADGE_SUFFIX = ', có phiếu mới chưa xem';
const TAB_ICONS: Record<string, typeof Home> = {
  ManagerDashboardTab: Users, HomeTab: Home, FinanceTab: Landmark, TrackingTab: Clock, TasksTab: ClipboardList, PayTab: Receipt, ProfileTab: User,
};

// Tab bar (direction "B · Bạc hà tươi", Claude Design canvas): a white bar on the bottom edge lifted by a soft teal shadow,
// 5 tabs of icon + 12 px label. The current tab is deep teal and bold; its icon hops up and a small teal dot pops in under
// the label with a little overshoot (240 ms); the others are muted. Static under Reduce Motion.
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
      <Animated.View style={[styles.tabFace, { transform: [{ translateY: on.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) }] }]}>{children}</Animated.View>
      <Animated.View pointerEvents="none" style={[styles.dot, { opacity: on.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: on }] }]} />
    </View>
  );
}

export function BottomTabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabDock, { paddingBottom: insets.bottom }]}>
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
                <View style={styles.tabIcon}>
                  <Icon color={color} size={22} strokeWidth={isFocused ? 2.2 : 1.8} />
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
  tabDock: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.surface, ...theme.shadows.card, shadowOffset: { width: 0, height: -6 } },
  tabBar: { flexDirection: 'row', height: 64 },
  tabItem: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  tabFace: { alignItems: 'center', justifyContent: 'center', gap: 3, alignSelf: 'stretch', flex: 1 },
  dot: { position: 'absolute', bottom: 4, width: 5, height: 5, borderRadius: 3, backgroundColor: c.navy },
  tabIcon: { width: 40, height: 26, alignItems: 'center', justifyContent: 'center' },
  tabDot: { position: 'absolute', top: -1, right: 4, width: 10, height: 10, borderRadius: 5, backgroundColor: c.dangerText, borderWidth: 2, borderColor: c.surface },
  tabText: { fontSize: 12, lineHeight: 16, fontWeight: '500', textAlign: 'center' },
  tabTextActive: { fontWeight: '800' },
});
