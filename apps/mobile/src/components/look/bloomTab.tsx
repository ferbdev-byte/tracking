// Hướng H · Expressive (chosen 02/01/2027 01:45): the tab bar. The ink dock of kiểu D, same place and height (screens pad
// for DOCK_HEIGHT), but the current tab is one lime pill that slides to the tab pressed and stretches on the way, then
// settles (the pill morph of Material 3 Expressive); the pressed tab squishes. Same routes, words, labels and test ids as
// navigation/TabBar. Still under Reduce Motion.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme, DOCK_HEIGHT } from '../../theme';
import { bloomLook as B } from '../../theme/bloom';
import { FONT } from '../../theme/fonts';
import { useReduceMotion } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';

type Icon = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
const c = theme.colors;
const INSET = 6;

function Tab({ on, label, a11y, testID, icon: I, badge, tight, onPress }: { on: boolean; label: string; a11y: string; testID: string; icon?: Icon; badge: boolean; tight: boolean; onPress: () => void }) {
  const still = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  const to = (x: number) => { if (!still) Animated.spring(v, { toValue: x, speed: x ? 50 : 12, bounciness: x ? 0 : 14, useNativeDriver: true }).start(); };
  const color = on ? B.key.on : B.mute;
  return (
    <Pressable testID={testID} accessibilityRole="tab" accessibilityLabel={a11y} accessibilityState={{ selected: on }} aria-selected={on} style={s.tab}
      onPress={onPress} onPressIn={() => to(1)} onPressOut={() => to(0)}>
      <Animated.View style={[s.face, { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) }] }]}>
        <View>
          {I ? <I size={24} color={color} strokeWidth={on ? 2.6 : 2.2} /> : null}
          {badge ? <View style={s.dot} /> : null}
        </View>
        <Text style={[s.word, tight && s.wordTight, { color }, on && s.wordOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function TabBloom({ state, descriptors, navigation, hidden = {}, badgeSuffix = '', icons = {} }: any) {
  const insets = useSafeAreaInsets(), still = useReduceMotion();
  const [w, setW] = useState(0);
  const openName = state.routes[state.index]?.name;
  const shown = state.routes.filter((r: any) => !(r.name in hidden));
  const at = Math.max(0, shown.findIndex((r: any) => r.name === openName || hidden[openName] === r.name));
  const x = useRef(new Animated.Value(at)).current, stretch = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) { x.setValue(at); return; }
    stretch.setValue(1);
    const move = Animated.parallel([
      Animated.spring(x, { toValue: at, stiffness: 220, damping: 18, mass: 1, useNativeDriver: true, isInteraction: false }),
      Animated.timing(stretch, { toValue: 0, duration: 480, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false }),
    ]);
    move.start(); return () => move.stop();
  }, [at, still, x, stretch]);
  const cell = w / Math.max(shown.length, 1);
  return (
    <View pointerEvents="box-none" style={[s.dock, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={s.bar}>
        <View pointerEvents="none" style={s.halo} />
        <View style={s.row} accessibilityRole="tablist" onLayout={e => setW(e.nativeEvent.layout.width)}>
          {w ? (
            <Animated.View pointerEvents="none" style={[s.pill, { width: cell, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, cell] }) },
              { scaleX: stretch.interpolate({ inputRange: [0, 1], outputRange: [1, 1.22] }) }, { scaleY: stretch.interpolate({ inputRange: [0, 1], outputRange: [1, 0.84] }) }] }]} />
          ) : null}
          {shown.map((route: any) => {
            const open = state.routes[state.index]?.key === route.key, on = open || hidden[openName] === route.name;
            const { options } = descriptors[route.key], badge = options.tabBarBadge != null;
            return (
              <Tab key={route.key} on={on} label={options.title} a11y={options.title + (badge ? badgeSuffix : '')} testID={`tab-${route.name}`} icon={icons[route.name]} badge={badge}
                tight={shown.length > 4} onPress={() => {
                  const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!open && !event.defaultPrevented) { hapticFeedback.selection(); navigation.navigate(route.name, route.params); }
                }} />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  // Liquid Glass: a floating pane of glass with a lit edge; the open tab is the main violet, the rest ink grey
  bar: { height: DOCK_HEIGHT, borderRadius: DOCK_HEIGHT / 2, backgroundColor: B.float, padding: INSET, ...B.glass },
  // the 4 px ring of the ground that cuts the dock out of what scrolls under it (as kiểu D)
  halo: { position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderRadius: DOCK_HEIGHT / 2 + 4, borderWidth: 4, borderColor: c.screenGround },
  row: { flex: 1, flexDirection: 'row' },
  pill: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: (DOCK_HEIGHT - INSET * 2) / 2, backgroundColor: B.key.bg },
  tab: { flex: 1, minHeight: 56 },
  face: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
  word: { fontFamily: FONT.semibold, fontSize: 13, lineHeight: 16, textAlign: 'center' },
  // five tabs: at 13 the longest word ("Công việc") fills its 66 px cell and the web cuts it (as kiểu D)
  wordTight: { fontSize: 12 },
  wordOn: { fontFamily: FONT.heavy },
  dot: { position: 'absolute', top: -2, right: -6, width: 11, height: 11, borderRadius: 6, backgroundColor: B.bad, borderWidth: 2, borderColor: B.float },
});
