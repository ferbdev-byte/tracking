import React, { useEffect, useRef, useState } from 'react';
import { View, Animated, Text, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Clock, User, Users, ClipboardList, Receipt, Landmark } from 'lucide-react-native';
import { theme, motionSpec } from '../theme';
import { useReduceMotion } from '../theme/motion';
import { hapticFeedback } from '../utils/haptics';

export const PAY_BADGE_SUFFIX = ', có phiếu mới chưa xem';
const TAB_ICONS: Record<string, typeof Home> = {
  ManagerDashboardTab: Users, HomeTab: Home, FinanceTab: Landmark, TrackingTab: Clock, TasksTab: ClipboardList, PayTab: Receipt, ProfileTab: User,
};

// App v2 tab bar: a white bar floating 10 px above the bottom edge (radius 32, the one resting shadow), a navy pill that
// slides to the current tab (spring). Each tab has a grey face and a white face that cross-fade as the pill arrives or
// leaves (260 ms, the white one 90 ms late so the pill leads: white text never sits on the white bar), and the chosen
// face grows a little. Static under Reduce Motion.
const BAR_MARGIN = 12, BAR_PAD = 6;
export function TabIcon({ focused, children, active }: { focused: boolean; children: React.ReactNode; active?: React.ReactNode }) {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) { progress.setValue(focused ? 1 : 0); return; }
    const animation = Animated.timing(progress, { toValue: focused ? 1 : 0, duration: motionSpec.tabDuration, delay: focused ? 90 : 0, easing: theme.motion.easing.taste, useNativeDriver: true, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [focused, progress, reduceMotion]);
  return (
    <Animated.View style={[styles.tabFace, { transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.04] }) }] }]}>
      <Animated.View style={[styles.tabFace, { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>{children}</Animated.View>
      {active ? <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
        style={[StyleSheet.absoluteFill, styles.tabFace, { opacity: progress }]}>{active}</Animated.View> : null}
    </Animated.View>
  );
}

/** The navy pill under the current tab; it springs across when the tab changes. It measures the bar it sits in. */
function TabPill({ index, count }: { index: number; count: number }) {
  const reduceMotion = useReduceMotion();
  // First guess from the window (− side margins, the 1 px border each side, the inner padding), then the real width.
  const [inner, setInner] = useState(Dimensions.get('window').width - BAR_MARGIN * 2 - 2 - BAR_PAD * 2);
  const width = inner / Math.max(1, count);
  const x = useRef(new Animated.Value(index * width)).current;
  const placed = useRef(false);
  useEffect(() => {
    if (reduceMotion || !placed.current) { x.setValue(index * width); return; }
    const animation = Animated.spring(x, { toValue: index * width, ...theme.motion.spring.slide, useNativeDriver: true });
    animation.start(); return () => animation.stop();
  }, [index, width, x, reduceMotion]);
  return <View pointerEvents="none" style={styles.tabTrack} onLayout={e => { placed.current = true; setInner(e.nativeEvent.layout.width); }}>
    <Animated.View style={[styles.tabPill, { width, transform: [{ translateX: x }] }]} />
  </View>;
}

export function BottomTabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabDock, { bottom: insets.bottom + 10 }]}>
    <View style={styles.tabBar} accessibilityRole="tablist">
      <TabPill index={state.index} count={state.routes.length} />
      {state.routes.map((route: any, index: number) => {
        const { options } = descriptors[route.key];
        const isFocused = state.index === index;
        const badge = options.tabBarBadge != null;
        const Icon = TAB_ICONS[route.name] || Home;
        // The same icon and label twice: grey on the bar, white on the pill (TabIcon cross-fades them).
        const face = (color: string, on: boolean) => <>
          <View style={styles.tabIcon}>
            <Icon color={color} size={22} strokeWidth={on ? 2.2 : 1.8} />
            {badge ? <View style={styles.tabDot} /> : null}
          </View>
          <Text style={[styles.tabText, { color }, on && styles.tabTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {options.title}
          </Text>
        </>;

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
            <TabIcon focused={isFocused} active={face(theme.colors.onNavy, true)}>{face(theme.colors.inkMuted, false)}</TabIcon>
          </TouchableOpacity>
        );
      })}
    </View>
    </View>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  // App v2 floating bar (see BottomTabBar): 64 px tall, 52 px tabs keep the 44 px touch target; the navy pill sits under
  // the current tab, whose icon and label turn white.
  tabDock: { position: 'absolute', left: BAR_MARGIN, right: BAR_MARGIN, borderRadius: 32, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, ...theme.shadows.float },
  tabBar: { flexDirection: 'row', padding: BAR_PAD, borderRadius: 32 },
  tabTrack: { position: 'absolute', top: BAR_PAD, bottom: BAR_PAD, left: BAR_PAD, right: BAR_PAD },
  tabPill: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 26, backgroundColor: c.navy },
  tabItem: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingVertical: 4, paddingHorizontal: 2, gap: 2 },
  tabIcon: { width: 40, height: 26, alignItems: 'center', justifyContent: 'center' },
  tabFace: { alignItems: 'center', justifyContent: 'center', gap: 2, alignSelf: 'stretch' },
  tabDot: { position: 'absolute', top: -1, right: 4, width: 10, height: 10, borderRadius: 5, backgroundColor: c.dangerText, borderWidth: 2, borderColor: c.surface },
  tabText: { fontSize: 12, lineHeight: 16, fontWeight: '500', textAlign: 'center' },
  tabTextActive: { fontWeight: '700' },
});
