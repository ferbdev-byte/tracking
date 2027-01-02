// Hướng H · Expressive (B270-2, vòng 3; owner 01/01/2027 23:53: more creative, young, the trend of 2026). Material 3
// Expressive on the real screens: today is a bento of large fields of colour in several hues, the numbers that matter are
// set very large, every shape is round and changes under the thumb (a pill sinks into a rounded square, then springs back),
// blocks rise in one after another on a spring, and a finished job is cheered. Same data, same actions and the same words
// as the screens it replaces; keys stay 64 px and up with their label in words, ink on colour 7:1, so it still works in the
// sun with dirty hands. This file holds the pieces (and the look of look/parts); Hôm nay and Đăng nhập are in look/bloomHome.
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import { bloomLook as B } from '../../theme/bloom';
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
export function Squish({ onPress, a11y, hint, disabled, busy, round = 32, style, wrap, role = 'button', selected, children }: {
  onPress: () => void; a11y?: string; hint?: string; disabled?: boolean; busy?: boolean; round?: number; style?: StyleProp<ViewStyle>; wrap?: StyleProp<ViewStyle>;
  role?: 'button' | 'tab'; selected?: boolean; children: React.ReactNode;
}) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  const to = (x: number) => { if (!reduce && !disabled) Animated.spring(v, { toValue: x, speed: x ? 50 : 12, bounciness: x ? 0 : 16, useNativeDriver: false }).start(); };
  return (
    <Pressable onPress={onPress} onPressIn={() => to(1)} onPressOut={() => to(0)} disabled={disabled || busy} accessibilityRole={role} accessibilityLabel={a11y} accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, busy: !!busy, ...(selected == null ? {} : { selected }) }} aria-selected={selected} aria-disabled={!!disabled} style={wrap}>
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

// one family of colour (owner 02/01 02:44 "nhiều màu sắc quá không được"): the bits are the violet and its tints
const V = B.hue.violet;
const BITS: { c: string; x: number; y: number; size: number; round: number }[] = [
  { c: V.bg, x: -118, y: -62, size: 30, round: 15 }, { c: B.tint, x: 112, y: -74, size: 24, round: 8 }, { c: V.shape, x: -92, y: 58, size: 22, round: 11 },
  { c: V.mute, x: 124, y: 40, size: 34, round: 12 }, { c: V.bg, x: -30, y: -104, size: 20, round: 10 }, { c: B.tint, x: 44, y: 96, size: 26, round: 9 },
  { c: V.shape, x: -142, y: 4, size: 16, round: 8 }, { c: V.mute, x: 64, y: -112, size: 18, round: 6 },
];
/** The job is done: what it wraps lands with a bounce while shapes of the violet family fly out from behind it. */
export function BloomCheer({ children }: { children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => { if (!reduce) Animated.spring(v, { toValue: 1, speed: 6, bounciness: 14, useNativeDriver: true }).start(); }, [v, reduce]);
  return (
    <View style={s.cheer}>
      <View pointerEvents="none" style={s.cheerCentre}>
        {BITS.map((b, i) => (
          <Animated.View key={i} style={{ position: 'absolute', left: -b.size / 2, top: -b.size / 2, width: b.size, height: b.size, borderRadius: b.round, backgroundColor: b.c,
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
  const k = off ? { bg: B.hue.plain.bg, on: B.hue.plain.mute } : tone === 'main' ? B.key : tone === 'ink' ? B.inkKey : tone === 'lime' ? B.hue.lime : tone === 'bad' ? { bg: B.tint, on: B.bad } : { bg: B.tint, on: B.ink };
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

/** The soft block of the one family: the violet's tint, ink words, the ground's colour for its shape. */
// shape: the glass edge's white (95 % by day, 14 % at night); the ground's colour drew a black cloud on the night tint
export const SOFT = { bg: B.tint, on: B.ink, mute: B.mute, shape: B.glass.borderColor } as const;

/** The fact at the top of a screen as a field of the one family: `fill` is the violet, late says it in the refusal colour's words. What follows it stands on the ground. */
export function BloomLead({ top, word, sub, note, tone = 'plain', children, style }: {
  top?: string | null; word?: string | null; sub?: string | null; note?: string | null; tone?: 'plain' | 'bad' | 'quiet' | 'fill'; children?: React.ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const h = tone === 'fill' ? B.hue.violet : tone === 'plain' ? SOFT : B.hue.plain;
  return (
    <View style={[s.leadWrap, style]}>
      <Rise>
        <View style={[s.lead, { backgroundColor: h.bg }]}>
          <Spin style={s.leadShape}><Cookie size={190} color={h.shape} /></Spin>
          {top ? <Text style={[T.small, { color: h.mute }]}>{top}</Text> : null}
          {word ? <Text style={[T.big, { color: tone === 'bad' ? B.bad : h.on }]}>{word}</Text> : null}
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

/** A count that filters the list below (look/parts Tile): the number large, what it counts under it; the chosen one wears the action colour. */
export function BloomTile({ n, label, on, alarm, three, tab, onPress, a11y }: { n: number | string; label: string; on: boolean; alarm?: boolean; three?: boolean; tab?: boolean; onPress: () => void; a11y: string }) {
  const h = on ? { ...B.key, mute: B.key.on } : B.hue.plain;
  return (
    <Squish round={28} role={tab ? 'tab' : 'button'} selected={on} onPress={onPress} a11y={a11y} wrap={[s.tileWrap, three && s.tileWrap3]} style={[s.count, { backgroundColor: h.bg }]}>
      <Text style={[T.big, { color: alarm && !on ? B.bad : h.on, fontVariant: TAB }]} numberOfLines={1}>{n}</Text>
      <Text style={[T.small, { color: h.mute }]} numberOfLines={2}>{label}</Text>
    </Squish>
  );
}
export function BloomTiles({ children, a11y, tabs }: { children: React.ReactNode; a11y?: string; tabs?: boolean }) {
  return <View style={s.tiles} accessibilityRole={tabs ? 'tablist' : undefined} accessibilityLabel={a11y}>{children}</View>;
}

/** One entry of a list in time order (look/parts Entry): the when on a tint disc at the left, what it is at the right, on a quiet block. */
export function BloomEntry({ when, whenSub, first, onPress, a11y, children }: { when: string; whenSub?: string | null; first?: boolean; onPress?: () => void; a11y?: string; children: React.ReactNode }) {
  const body = (
    <>
      <View style={s.entryWhen}>
        <Text style={[T.strong, s.centre, { color: B.ink, fontVariant: TAB }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{when}</Text>
        {whenSub ? <Text style={[T.small, s.centre, { color: B.mute }]}>{whenSub}</Text> : null}
      </View>
      <View style={s.entryBody}>{children}</View>
    </>
  );
  return onPress
    ? <Squish round={28} onPress={onPress} a11y={a11y} wrap={!first && s.entryGap} style={s.entry}>{body}</Squish>
    : <View style={[s.entry, !first && s.entryGap]}>{body}</View>;
}

/** One line of state above a list (look/parts Strip): the tint when something waits; when the server said no, a quiet block whose title is in the refusal colour. */
export function BloomStrip({ danger, icon: I, title, message, children }: { danger?: boolean; icon?: Icon; title: string; message?: string | null; children?: React.ReactNode }) {
  const bg = danger ? B.hue.plain.bg : B.tint, on = danger ? B.bad : B.ink;
  return (
    <View style={[s.strip, { backgroundColor: bg }]} accessibilityRole={danger ? 'alert' : undefined}>
      {I ? <I size={24} color={on} strokeWidth={2.6} /> : null}
      <View style={s.stripWords}>
        <Text style={[T.strong, { color: on }]}>{title}</Text>
        {message ? <Text style={[T.small, { color: B.ink }]}>{message}</Text> : null}
        {children}
      </View>
    </View>
  );
}

/** A label and its value on one line of a ledger (look/parts Fact); stand several in one quiet block (`s.block` on `hue.plain`). */
export function BloomFact({ label, value, note, tone, big, first }: { label: string; value: string; note?: string | null; tone?: 'good' | 'bad'; big?: boolean; first?: boolean }) {
  return (
    <View style={[s.fact, !first && s.factLine]}>
      <View style={s.factRow}>
        <Text style={[T.body, s.shrink, { color: B.mute }]}>{label}</Text>
        <Text style={[big ? T.title : T.strong, s.factValue, { color: tone === 'good' ? B.good : tone === 'bad' ? B.bad : B.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{value}</Text>
      </View>
      {note ? <Text style={[T.small, { color: B.mute }]}>{note}</Text> : null}
    </View>
  );
}

/** Where a thing stands on its way (Được giao, Đang làm, Xong việc): passed stages are the tint with a tick, the one now is the filled key; `at` = steps.length: all passed. */
export function BloomSteps({ steps, at }: { steps: string[]; at: number }) {
  return (
    <View style={s.steps} accessible accessibilityLabel={at >= steps.length ? `${steps[steps.length - 1]}: đủ ${steps.length} bước` : `${steps[at]}: bước ${at + 1} trên ${steps.length}`}>
      {steps.map((word, i) => {
        return (
          <React.Fragment key={word}>
            {i ? <View style={[s.stepLine, { backgroundColor: i <= at ? B.key.bg : B.tint }]} /> : null}
            <View style={s.step}>
              <View style={[s.stepDot, { backgroundColor: i < at ? B.tint : i === at ? B.key.bg : B.hue.plain.bg }]}>
                {i < at ? <Check size={24} color={B.key.bg} strokeWidth={3} /> : <Text style={[T.strong, { color: i === at ? B.key.on : B.mute }]}>{i + 1}</Text>}
              </View>
              <Text style={[T.small, s.centre, { color: i === at ? B.ink : B.mute }]}>{word}</Text>
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );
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
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 64, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 12, ...B.glass },
  tile: { minHeight: 172, borderRadius: 36, padding: 20, justifyContent: 'flex-end', gap: 4, overflow: 'hidden', ...B.glass },
  block: { borderRadius: 36, padding: 20, gap: 10, ...B.glass },
  sum: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 76, borderRadius: 30, paddingHorizontal: 22, paddingVertical: 14, ...B.glass },
  sumValue: { flexShrink: 1, textAlign: 'right', fontVariant: TAB },
  need: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 32, padding: 14, backgroundColor: B.hue.plain.bg, ...B.glass },
  needBadge: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  needN: { position: 'absolute', fontVariant: TAB },
  needWords: { flex: 1, gap: 2 },
  needKey: { minWidth: 104 },
  key: { minHeight: 64, paddingHorizontal: 22, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  keyBig: { minHeight: 72 },
  keyWords: { flexShrink: 1, alignItems: 'center' },
  keyRow: { flexDirection: 'row', gap: 8, alignItems: 'stretch' },
  stack: { gap: 12 },
  inBlock: { overflow: 'hidden', gap: 2 },
  inShape: { position: 'absolute', right: -40, top: -46 },
  // parts
  leadWrap: { gap: 12 },
  lead: { borderRadius: 44, padding: 24, gap: 8, overflow: 'hidden' },
  leadShape: { position: 'absolute', right: -70, bottom: -80 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  dockWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  dock: { padding: 10, gap: 8, borderRadius: 46, backgroundColor: B.float, ...lift },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tileWrap: { flexGrow: 1, flexBasis: '40%' },
  tileWrap3: { flexBasis: '28%' },
  count: { minHeight: 96, paddingHorizontal: 16, paddingVertical: 12, justifyContent: 'center', ...B.glass },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, padding: 12, borderRadius: 28, backgroundColor: B.hue.plain.bg, ...B.glass },
  entryGap: { marginTop: 8 },
  entryWhen: { width: 80, minHeight: 56, borderRadius: 22, paddingHorizontal: 6, paddingVertical: 6, backgroundColor: B.tint, alignItems: 'center', justifyContent: 'center' },
  entryBody: { flex: 1, gap: 4 },
  strip: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 28 },
  stripWords: { flex: 1, gap: 4 },
  fact: { paddingVertical: 12, gap: 2 },
  factLine: { borderTopWidth: 2, borderTopColor: B.glass.borderColor }, // glass white: the ground drew black lines at night
  factRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  factValue: { flexShrink: 0, maxWidth: '62%', textAlign: 'right', fontVariant: TAB },
  steps: { flexDirection: 'row', alignItems: 'flex-start' },
  step: { width: 88, alignItems: 'center', gap: 6 },
  stepDot: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  stepLine: { flex: 1, height: 6, borderRadius: 3, marginTop: 21, marginHorizontal: -14 },
  cheer: { alignSelf: 'stretch', minHeight: 230, alignItems: 'center', justifyContent: 'center' },
  cheerCentre: { position: 'absolute', left: '50%', top: '50%' },
  // Đăng nhập
  loginTop: { backgroundColor: B.hue.violet.bg, paddingHorizontal: 24, paddingTop: 96, paddingBottom: 68, overflow: 'hidden', gap: 2 },
  loginCookie: { position: 'absolute', right: -80, top: -70 },
  loginCookie2: { position: 'absolute', left: -36, bottom: -44 },
  loginDot: { position: 'absolute', right: 120, bottom: 26, width: 44, height: 44, borderRadius: 22, backgroundColor: B.hue.violet.mute },
  form: { marginTop: -40, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 32, gap: 10, borderTopLeftRadius: 44, borderTopRightRadius: 44, backgroundColor: B.ground, flexGrow: 1 },
  label: { color: B.ink, marginTop: 4 },
  hint: { color: B.mute },
  input: { minHeight: 64, borderRadius: 24, borderWidth: 3, borderColor: B.field, backgroundColor: B.field, paddingHorizontal: 20, ...T.body, color: B.ink },
  inputOn: { borderColor: B.key.bg },
  showKey: { minWidth: 92 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  box: { width: 40, height: 40, borderRadius: 14, borderWidth: 3, borderColor: B.fieldLine, backgroundColor: B.field, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: B.key.bg, borderColor: B.key.bg },
  note: { borderRadius: 24, padding: 16, gap: 2 },
});
