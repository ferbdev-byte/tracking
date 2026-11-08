import React, { useEffect, useRef } from 'react';
import { View, Animated, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Clock, User, Users, ClipboardList, Receipt, Landmark } from 'lucide-react-native';
import { theme } from '../theme';
import { useReduceMotion } from '../theme/motion';
import { hapticFeedback } from '../utils/haptics';

export const PAY_BADGE_SUFFIX = ', có phiếu mới chưa xem';
const TAB_ICONS: Record<string, typeof Home> = {
  ManagerDashboardTab: Users, HomeTab: Home, FinanceTab: Landmark, TrackingTab: Clock, TasksTab: ClipboardList, PayTab: Receipt, ProfileTab: User,
};

// Tab bar as on the web's phone layout (owner 09/11/2026: "app chưa đúng với web"; web calm-tabbar.css): a flat white bar
// on the bottom edge with a 1 px line on top, 5 tabs of icon + 12 px label; the current tab is navy with a 3 px navy mark
// above it, the others muted. The mark fades in (140 ms); nothing moves under Reduce Motion.
export function TabIcon({ focused, children }: { focused: boolean; children: React.ReactNode; active?: React.ReactNode }) {
  const reduceMotion = useReduceMotion();
  const on = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) { on.setValue(focused ? 1 : 0); return; }
    const animation = Animated.timing(on, { toValue: focused ? 1 : 0, duration: 140, useNativeDriver: true, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [focused, on, reduceMotion]);
  return (
    <View style={styles.tabFace}>
      <Animated.View pointerEvents="none" style={[styles.mark, { opacity: on }]} />
      {children}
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
  tabDock: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.line },
  tabBar: { flexDirection: 'row', height: 60 },
  tabItem: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  tabFace: { alignItems: 'center', justifyContent: 'center', gap: 3, alignSelf: 'stretch', flex: 1 },
  mark: { position: 'absolute', top: 0, width: 32, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: c.navy },
  tabIcon: { width: 40, height: 26, alignItems: 'center', justifyContent: 'center' },
  tabDot: { position: 'absolute', top: -1, right: 4, width: 10, height: 10, borderRadius: 5, backgroundColor: c.dangerText, borderWidth: 2, borderColor: c.surface },
  tabText: { fontSize: 12, lineHeight: 16, fontWeight: '500', textAlign: 'center' },
  tabTextActive: { fontWeight: '600' },
});
