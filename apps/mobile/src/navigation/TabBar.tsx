import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { Home, Clock, User, Users, ClipboardList, Receipt, Landmark, ArrowLeftRight, PenLine } from 'lucide-react-native';
import { theme, DOCK_HEIGHT, UI_KIEU, glass, slab } from '../theme';
import { useReduceMotion } from '../theme/motion';
import { hapticFeedback } from '../utils/haptics';
import { UI_HUONG } from '../theme/uiHuong';
import { TabKeys } from '../components/look/keypad';
import { TabWords } from '../components/look/dayline';
import { TabBloom } from '../components/look/bloomTab';

export const PAY_BADGE_SUFFIX = ', có phiếu mới chưa xem';
const TAB_ICONS: Record<string, typeof Home> = {
  ManagerDashboardTab: Users, HomeTab: Home, FinanceTab: Landmark, TrackingTab: Clock, TasksTab: ClipboardList, PayTab: Receipt, ProfileTab: User,
  FlowTab: ArrowLeftRight, WriteTab: PenLine,
};

// Tab bar (direction "C · Giấy & Mực", owner 10/11/2026): an ink dock floating above the bottom edge, 5 tabs of icon +
// 12 px label in a quiet sand. The current tab's icon stands on a lime tile that pops in with a little overshoot (240 ms)
// and its label turns paper-white and bold. Static under Reduce Motion.
// Đề xuất B240b (theme/uiKieu.ts): A floats a round ink pill whose lime indicator stretches open under the icon on a spring;
// B is a glass bar (blur, a light veil, a bright rim) where the current tab sits on a solid white lens. Words on the glass
// are ink, 4.5:1 over the darkest card that passes under it (tests/mobile-design.test.ts).
// Đề xuất B240c (C · Bảng hiệu ngoài trời): a full-width forest slab on the bottom edge with 28 px top corners; the current
// tab's icon stands on a gold plate that stretches open on a spring, its label white and bold, the rest a quiet sage.
// Kiểu D · Vòng Ngọc (B270): a floating ink pill (72 px, fully round, solid: no blur); the current tab is a whole lime pill
// inside it, 6 px from the dock's edge all round (concentric), its icon and label in ink. The other tabs are quiet sage.
const KIEU_A = UI_KIEU === 'a', KIEU_B = UI_KIEU === 'b', KIEU_C = UI_KIEU === 'c', KIEU_D = UI_KIEU === 'd';
export function TabIcon({ focused, children }: { focused: boolean; children: React.ReactNode; active?: React.ReactNode }) {
  const reduceMotion = useReduceMotion();
  const on = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) { on.setValue(focused ? 1 : 0); return; }
    const animation = KIEU_A || KIEU_B || KIEU_C || KIEU_D
      ? Animated.spring(on, { toValue: focused ? 1 : 0, ...theme.motion.spring.spatial, useNativeDriver: true, isInteraction: false })
      : Animated.timing(on, { toValue: focused ? 1 : 0, duration: 240, easing: Easing.out(Easing.back(1.8)), useNativeDriver: true, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [focused, on, reduceMotion]);
  const grow = KIEU_A || KIEU_C ? { scaleX: on.interpolate({ inputRange: [0, 1], outputRange: [KIEU_C ? 0.45 : 0.3, 1] }) } : { scale: on.interpolate({ inputRange: [0, 1], outputRange: [KIEU_B || KIEU_D ? 0.85 : 0.6, 1] }) };
  return (
    <View style={styles.tabFace}>
      <Animated.View pointerEvents="none" style={[styles.dot, { opacity: on.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [grow] }]} />
      <View style={styles.tabFace}>{children}</View>
    </View>
  );
}

/** `hidden` (đề xuất B240f): route name → the button that lights while that route is open; those routes get no button. */
export function BottomTabBar({ state, descriptors, navigation, hidden = {} }: any) {
  const insets = useSafeAreaInsets();
  // B270 (theme/uiHuong.ts, two directions shown to the owner, none chosen yet): each draws its own bar over the same routes
  if (UI_HUONG === 'e') return <TabKeys state={state} descriptors={descriptors} navigation={navigation} hidden={hidden} badgeSuffix={PAY_BADGE_SUFFIX} />;
  if (UI_HUONG === 'f') return <TabWords state={state} descriptors={descriptors} navigation={navigation} hidden={hidden} badgeSuffix={PAY_BADGE_SUFFIX} />;
  // hướng H (chosen 02/01 01:45): the same dock with a lime pill that slides and stretches to the tab pressed
  if (UI_HUONG === 'h') return <TabBloom state={state} descriptors={descriptors} navigation={navigation} hidden={hidden} badgeSuffix={PAY_BADGE_SUFFIX} icons={TAB_ICONS} />;
  const openName = state.routes[state.index]?.name;
  const tight = KIEU_D && state.routes.filter((r: any) => !(r.name in hidden)).length > 4;
  return (
    <View pointerEvents="box-none" style={[styles.tabDock, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.tabBar} accessibilityRole="tablist">
        {KIEU_B ? <BlurView pointerEvents="none" intensity={60} tint="default" style={StyleSheet.absoluteFill} /> : null}
        {KIEU_D ? <View pointerEvents="none" style={styles.halo} /> : null}
        {state.routes.map((route: any, index: number) => {
          if (route.name in hidden) return null;
          const { options } = descriptors[route.key];
          const open = state.index === index;
          const isFocused = open || hidden[openName] === route.name;
          const badge = options.tabBarBadge != null;
          const Icon = TAB_ICONS[route.name] || Home;
          const color = KIEU_B ? theme.colors.ink : isFocused ? (KIEU_D ? theme.colors.onGlow : theme.colors.onDock) : theme.colors.onDockMuted;
          const iconColor = KIEU_B ? (isFocused ? theme.colors.navy : theme.colors.ink) : isFocused && !KIEU_D ? theme.colors.ink : color;

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!open && !event.defaultPrevented) {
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
                  <Icon color={iconColor} size={KIEU_A || KIEU_C || KIEU_D ? 24 : 21} strokeWidth={KIEU_C ? (isFocused ? 2.6 : 2.2) : isFocused ? 2.4 : KIEU_D ? 2 : 1.8} />
                  {badge ? <View style={styles.tabDot} /> : null}
                </View>
                <Text style={[styles.tabText, tight && styles.tabTextTight, { color }, isFocused && styles.tabTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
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
  tabDock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: KIEU_A || KIEU_D ? 16 : KIEU_C ? 6 : 12,
    ...(KIEU_C ? { backgroundColor: slab.bg, borderTopLeftRadius: slab.radius, borderTopRightRadius: slab.radius } : null) },
  tabBar: KIEU_C ? { flexDirection: 'row', height: DOCK_HEIGHT } : {
    flexDirection: 'row', height: DOCK_HEIGHT, borderRadius: KIEU_A || KIEU_D ? DOCK_HEIGHT / 2 : KIEU_B ? 30 : 22, backgroundColor: KIEU_B ? glass.fill : c.dock,
    paddingHorizontal: KIEU_A ? 8 : 4, ...(KIEU_D ? null : theme.shadows.elevated), ...(KIEU_B ? { borderWidth: 1, borderColor: glass.edge, overflow: 'hidden' as const } : null),
  },
  // D: no shadow; a 4 px ring of the ground cuts the dock out of the cards that scroll under it (as home/ActionStub)
  halo: { position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderRadius: DOCK_HEIGHT / 2 + 4, borderWidth: 4, borderColor: c.screenGround },
  tabItem: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  tabFace: { alignItems: 'center', justifyContent: 'center', gap: 3, alignSelf: 'stretch', flex: 1 },
  dot: KIEU_C ? { position: 'absolute', top: 7, width: 58, height: 34, borderRadius: 14, backgroundColor: slab.plate }
    : KIEU_A ? { position: 'absolute', top: 8, width: 60, height: 32, borderRadius: 16, backgroundColor: c.glow }
    : KIEU_B ? { position: 'absolute', top: 5, bottom: 5, left: 0, right: 0, borderRadius: 24, backgroundColor: c.surface, ...theme.shadows.card }
    // D: the bar's 4 px and the item's 2 px leave 6 px at the ends, the same as above and below
    : KIEU_D ? { position: 'absolute', top: 6, bottom: 6, left: 0, right: 0, borderRadius: DOCK_HEIGHT / 2 - 6, backgroundColor: c.glow }
    : { position: 'absolute', top: 8, width: 44, height: 30, borderRadius: 10, backgroundColor: c.glow },
  tabIcon: { width: KIEU_A ? 60 : KIEU_C ? 58 : 44, height: KIEU_A ? 32 : KIEU_C ? 34 : KIEU_D ? 26 : 30, alignItems: 'center', justifyContent: 'center' },
  // D: the brighter badge red — the status red is a word colour for light grounds, too dark a dot on the ink dock
  tabDot: { position: 'absolute', top: -1, right: 4, width: 10, height: 10, borderRadius: 5, backgroundColor: KIEU_D ? theme.brand.badge : c.dangerText, borderWidth: 2, borderColor: KIEU_B ? c.surface : c.dock },
  tabText: { fontSize: KIEU_C || KIEU_D ? 13 : 12, lineHeight: 16, fontWeight: '500', textAlign: 'center' },
  // D, five tabs: at 13 the longest word ("Công việc", bold, 63 px) fills a 66 px tab on a 390 px screen and the web cuts it
  tabTextTight: { fontSize: 12 },
  // C: '800' would be the signage face; tab words stay Work Sans. D: '800' is the rounded title face; tab words stay bold
  tabTextActive: { fontWeight: KIEU_C || KIEU_D ? '700' : '800' },
});
