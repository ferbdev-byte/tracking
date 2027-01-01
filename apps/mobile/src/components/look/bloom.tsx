// Hướng H · Expressive (B270-2, vòng 3; owner 01/01/2027 23:53: more creative, young, the trend of 2026). Material 3
// Expressive on the real screens: today is a bento of large fields of colour in several hues, the numbers that matter are
// set very large, every shape is round and changes under the thumb (a pill sinks into a rounded square, then springs back),
// blocks rise in one after another on a spring, and a finished job is cheered. Same data, same actions and the same words
// as the screens it replaces; keys stay 64 px and up with their label in words, ink on colour 7:1, so it still works in the
// sun with dirty hands. This file holds the pieces (and the look of look/parts); Hôm nay and Đăng nhập are in look/bloomHome.
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { bloomLook as B, type BloomHue } from '../../theme/bloom';
import { FONT } from '../../theme/fonts';
import { useReduceMotion } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';

type Icon = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
const type = (family: string, fontSize: number, lineHeight: number, extra: TextStyle = {}): TextStyle => ({ fontFamily: family, fontSize, lineHeight, letterSpacing: 0, ...extra });
const TAB: TextStyle['fontVariant'] = ['tabular-nums'];
// Google Sans Flex, the typeface of Material 3 Expressive, already in the app with its Vietnamese marks: the rounded
// extra-bold cut at sizes a phone held at arm's length still reads
export const T = {
  giant: type(FONT.heavy, 84, 88, { letterSpacing: -4, fontVariant: TAB }),
  huge: type(FONT.heavy, 60, 64, { letterSpacing: -2.4, fontVariant: TAB }),
  big: type(FONT.heavy, 40, 46, { letterSpacing: -1.2 }),
  money: type(FONT.heavy, 44, 50, { letterSpacing: -1.6, fontVariant: TAB }),
  title: type(FONT.heavy, 26, 32, { letterSpacing: -0.5 }),
  key: type(FONT.heavy, 19, 24, { letterSpacing: -0.2 }),
  keyBig: type(FONT.heavy, 21, 26, { letterSpacing: -0.3 }),
  strong: type(FONT.bold, 17, 24),
  body: type(FONT.medium, 17, 24),
  small: type(FONT.semibold, 15, 20),
};

/** What can be pressed: it sinks and its corners tighten under the thumb, then springs back past its rest. Still under Reduce Motion. */
export function Squish({ onPress, a11y, hint, disabled, busy, round = 32, style, wrap, children }: {
  onPress: () => void; a11y?: string; hint?: string; disabled?: boolean; busy?: boolean; round?: number; style?: StyleProp<ViewStyle>; wrap?: StyleProp<ViewStyle>; children: React.ReactNode;
}) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  const to = (x: number) => { if (!reduce && !disabled) Animated.spring(v, { toValue: x, speed: x ? 50 : 12, bounciness: x ? 0 : 16, useNativeDriver: false }).start(); };
  return (
    <Pressable onPress={onPress} onPressIn={() => to(1)} onPressOut={() => to(0)} disabled={disabled || busy} accessibilityRole="button" accessibilityLabel={a11y} accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }} aria-disabled={!!disabled} style={wrap}>
      <Animated.View style={[style, { borderRadius: v.interpolate({ inputRange: [0, 1], outputRange: [round, round * 0.5] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] }) }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** A block comes in from below on a spring, the i-th a little after the one before. */
export function Rise({ i = 0, style, children }: { i?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => { if (!reduce) Animated.spring(v, { toValue: 1, delay: 70 * i, speed: 9, bounciness: 12, useNativeDriver: true }).start(); }, [v, reduce, i]);
  return (
    <Animated.View style={[style, { opacity: v.interpolate({ inputRange: [0, 0.5], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }]}>{children}</Animated.View>
  );
}

/** The "cookie" of the shape library: a round square laid over itself turned 45°. Drawn, not an image; it carries no words. */
export function Cookie({ size, color }: { size: number; color: string }) {
  const leaf: ViewStyle = { position: 'absolute', left: size * 0.15, top: size * 0.15, width: size * 0.7, height: size * 0.7, borderRadius: size * 0.2, backgroundColor: color };
  return <View style={{ width: size, height: size }}><View style={leaf} /><View style={[leaf, { transform: [{ rotate: '45deg' }] }]} /></View>;
}
/** A shape that turns slowly behind the words, so a block is alive without moving what is read. */
export function Spin({ style, secs = 26, children }: { style?: StyleProp<ViewStyle>; secs?: number; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: secs * 1000, easing: Easing.linear, useNativeDriver: true, isInteraction: false }));
    loop.start();
    return () => loop.stop();
  }, [v, reduce, secs]);
  return <Animated.View pointerEvents="none" style={[style, { transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>{children}</Animated.View>;
}

/** What it wraps lands with a bounce (keyed by the caller to land again: the seconds of a countdown). */
export function BloomPop({ from = 1.35, children }: { from?: number; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : from)).current;
  useEffect(() => { if (!reduce) Animated.spring(v, { toValue: 1, speed: 14, bounciness: 18, useNativeDriver: true }).start(); }, [v, reduce]);
  return <Animated.View style={{ transform: [{ scale: v }] }}>{children}</Animated.View>;
}

const BITS: { hue: BloomHue; x: number; y: number; size: number; round: number }[] = [
  { hue: 'lime', x: -118, y: -62, size: 30, round: 15 }, { hue: 'coral', x: 112, y: -74, size: 24, round: 8 }, { hue: 'sky', x: -92, y: 58, size: 22, round: 11 },
  { hue: 'sun', x: 124, y: 40, size: 34, round: 12 }, { hue: 'violet', x: -30, y: -104, size: 20, round: 10 }, { hue: 'mint', x: 44, y: 96, size: 26, round: 9 },
  { hue: 'coral', x: -142, y: 4, size: 16, round: 8 }, { hue: 'lime', x: 64, y: -112, size: 18, round: 6 },
];
/** The job is done: what it wraps lands with a bounce while shapes of every hue fly out from behind it. */
export function BloomCheer({ children }: { children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => { if (!reduce) Animated.spring(v, { toValue: 1, speed: 6, bounciness: 14, useNativeDriver: true }).start(); }, [v, reduce]);
  return (
    <View style={s.cheer}>
      <View pointerEvents="none" style={s.cheerCentre}>
        {BITS.map((b, i) => (
          <Animated.View key={i} style={{ position: 'absolute', left: -b.size / 2, top: -b.size / 2, width: b.size, height: b.size, borderRadius: b.round, backgroundColor: B.hue[b.hue].bg,
            opacity: v.interpolate({ inputRange: [0, 0.15], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, b.x] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, b.y] }) },
              { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', i % 2 ? '-150deg' : '150deg'] }) }] }} />
        ))}
      </View>
      <BloomPop from={0.4}>{children}</BloomPop>
    </View>
  );
}

/** A key: a pill with its label in words, 64 px tall (`big` 72). `main` is the screen's one filled key, `ink` the key on a field of colour. */
export function BloomKey({ label, sub, onPress, tone = 'main', icon: I, big, disabled, loading, a11y, hint, style }: {
  label: string; sub?: string; onPress: () => void; tone?: 'main' | 'ink' | 'lime' | 'plain' | 'bad'; icon?: Icon; big?: boolean; disabled?: boolean; loading?: boolean;
  a11y?: string; hint?: string; style?: StyleProp<ViewStyle>;
}) {
  const off = disabled && !loading;
  const k = off ? { bg: B.hue.plain.bg, on: B.hue.plain.mute } : tone === 'main' ? B.key : tone === 'ink' ? B.inkKey : tone === 'lime' ? B.hue.lime : tone === 'bad' ? { bg: B.bad, on: B.onBad } : { bg: B.tint, on: B.ink };
  return (
    <Squish round={big ? 36 : 32} wrap={style} style={[s.key, big && s.keyBig, { backgroundColor: k.bg }]} onPress={() => { hapticFeedback.touch(); onPress(); }} disabled={disabled} busy={loading} a11y={a11y || label} hint={hint}>
      {loading ? <ActivityIndicator color={k.on} /> : I ? <I size={big ? 26 : 22} color={k.on} strokeWidth={2.6} /> : null}
      <View style={s.keyWords}>
        <Text style={[big ? T.keyBig : T.key, s.centre, { color: k.on }]} numberOfLines={2}>{label}</Text>
        {sub ? <Text style={[T.small, s.centre, { color: k.on }]} numberOfLines={2}>{sub}</Text> : null}
      </View>
    </Squish>
  );
}

// ---- the parts of components/look/parts.tsx, drawn in this look (same props)

/** The fact at the top of a screen as a field of colour: late is coral, done is mint. What follows it stands on the ground. */
export function BloomLead({ top, word, sub, note, tone = 'plain', children, style }: {
  top?: string | null; word?: string | null; sub?: string | null; note?: string | null; tone?: 'plain' | 'bad' | 'quiet' | 'fill'; children?: React.ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const h = B.hue[tone === 'bad' ? 'coral' : tone === 'quiet' ? 'mint' : tone === 'fill' ? 'violet' : 'sky'];
  return (
    <View style={[s.leadWrap, style]}>
      <Rise>
        <View style={[s.lead, { backgroundColor: h.bg }]}>
          <Spin style={s.leadShape}><Cookie size={190} color={h.shape} /></Spin>
          {top ? <Text style={[T.small, { color: h.mute }]}>{top}</Text> : null}
          {word ? <Text style={[T.big, { color: h.on }]}>{word}</Text> : null}
          {sub ? <Text style={[T.title, { color: h.on }]} accessibilityRole="header">{sub}</Text> : null}
          {note ? <Text style={[T.body, { color: h.mute }]}>{note}</Text> : null}
        </View>
      </Rise>
      {children}
    </View>
  );
}
export function BloomHead({ children, right }: { children: string; right?: React.ReactNode }) {
  return <View style={s.headRow}><Text style={[T.title, s.shrink, { color: B.ink }]} accessibilityRole="header">{children}</Text>{right}</View>;
}
/** The keys of a stack screen float over its foot on a round plate. */
export function BloomDock({ children, a11y }: { children: React.ReactNode; a11y?: string }) {
  const insets = useSafeAreaInsets();
  return <View pointerEvents="box-none" style={[s.dockWrap, { paddingBottom: Math.max(insets.bottom, 12) }]}><View style={s.dock} accessibilityLabel={a11y}>{children}</View></View>;
}

const lift: ViewStyle = { shadowColor: B.shadow, shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 8 };
// one sheet for this file and look/bloomHome
export const s = StyleSheet.create({
  flex: { flex: 1 },
  // minWidth 0: a text field keeps its own width on the web and pushed the Hiện key past the edge of Đăng nhập
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  centre: { textAlign: 'center' },
  page: { paddingHorizontal: 16, paddingTop: 12, gap: 12 },
  section: { marginTop: 8 },
  row: { flexDirection: 'row', gap: 12 },
  cell: { flex: 1 },
  hero: { borderRadius: 44, padding: 24, gap: 6, overflow: 'hidden', minHeight: 208 },
  heroShape: { position: 'absolute', right: -70, top: -60 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroFoot: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 'auto' },
  pill: { paddingHorizontal: 14, minHeight: 34, borderRadius: 17, backgroundColor: B.hue.lime.bg, justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 64, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 12 },
  tile: { minHeight: 172, borderRadius: 36, padding: 20, justifyContent: 'flex-end', gap: 4, overflow: 'hidden' },
  block: { borderRadius: 36, padding: 20, gap: 10 },
  sum: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 76, borderRadius: 30, paddingHorizontal: 22, paddingVertical: 14 },
  sumValue: { flexShrink: 1, textAlign: 'right', fontVariant: TAB },
  need: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 32, padding: 14, backgroundColor: B.hue.plain.bg },
  needBadge: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  needN: { position: 'absolute', fontVariant: TAB },
  needWords: { flex: 1, gap: 2 },
  needKey: { minWidth: 104 },
  key: { minHeight: 64, paddingHorizontal: 22, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  keyBig: { minHeight: 72 },
  keyWords: { flexShrink: 1, alignItems: 'center' },
  keyRow: { flexDirection: 'row', gap: 8, alignItems: 'stretch' },
  deck: { marginHorizontal: 12, marginBottom: 8, padding: 10, borderRadius: 46, backgroundColor: B.float, ...lift },
  // parts
  leadWrap: { gap: 12 },
  lead: { borderRadius: 44, padding: 24, gap: 8, overflow: 'hidden' },
  leadShape: { position: 'absolute', right: -70, bottom: -80 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  dockWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  dock: { padding: 10, gap: 8, borderRadius: 46, backgroundColor: B.float, ...lift },
  cheer: { alignSelf: 'stretch', minHeight: 230, alignItems: 'center', justifyContent: 'center' },
  cheerCentre: { position: 'absolute', left: '50%', top: '50%' },
  // Đăng nhập
  loginTop: { backgroundColor: B.hue.violet.bg, paddingHorizontal: 24, paddingTop: 96, paddingBottom: 68, overflow: 'hidden', gap: 2 },
  loginCookie: { position: 'absolute', right: -80, top: -70 },
  loginCookie2: { position: 'absolute', left: -36, bottom: -44 },
  loginDot: { position: 'absolute', right: 120, bottom: 26, width: 44, height: 44, borderRadius: 22, backgroundColor: B.hue.sky.bg },
  form: { marginTop: -40, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 32, gap: 10, borderTopLeftRadius: 44, borderTopRightRadius: 44, backgroundColor: B.ground, flexGrow: 1 },
  label: { color: B.ink, marginTop: 4 },
  hint: { color: B.mute },
  input: { minHeight: 64, borderRadius: 24, borderWidth: 3, borderColor: B.field, backgroundColor: B.field, paddingHorizontal: 20, ...T.body, color: B.ink },
  inputOn: { borderColor: B.key.bg },
  showKey: { minWidth: 92 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  box: { width: 40, height: 40, borderRadius: 14, borderWidth: 3, borderColor: B.fieldLine, backgroundColor: B.field, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: B.hue.lime.bg, borderColor: B.hue.lime.bg },
  note: { borderRadius: 24, padding: 16, gap: 2 },
});
