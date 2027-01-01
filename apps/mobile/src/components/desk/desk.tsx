// Bàn làm việc (B270-3; owner 01/01/2027 23:04: keep every function, build the interface again, for people who work in the
// sun with dirty hands). The pieces the screens of kế toán, chủ, quản lý, kỹ thuật and Tôi are built again from, drawn in
// hướng E · Phím lớn (components/look/keypad.tsx, the same rule, key and sign): a board to read above, bands cut by a 3 px
// rule instead of cards, every action a key 64 px tall or more with its label in words, and the screen's keys on a deck
// at the bottom edge. The screens name only these pieces, so another direction is drawn by changing this file alone.
import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type RefreshControlProps, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { keypadLook as P, dockTop } from '../../theme';
import { UI_HUONG } from '../../theme/uiHuong';
import ScreenPurpose from '../ui/ScreenPurpose';
import type { GuideKey } from '../../utils/screenGuides';
import { hapticFeedback } from '../../utils/haptics';

/** True when a new direction is on (theme/uiHuong.ts): the screens of this part then draw their rebuilt layout. */
export const MOI = UI_HUONG !== 'd';
export const look = P;
const RULE = 3;

export type KeyTone = 'plain' | 'main' | 'bad';
type KeyRole = 'button' | 'tab' | 'radio' | 'checkbox' | 'switch';
/** A key: a flat cap with a thick lower edge that sinks when pressed. `on` fills it (the chosen part, the chosen answer). */
export function Key({ label, sub, onPress, tone = 'plain', big, small, huge, on, disabled, loading, role = 'button', a11y, hint, testID, style, left, haptic = true }: {
  label: string; sub?: string | null; onPress?: () => void; tone?: KeyTone; big?: boolean; small?: boolean; huge?: boolean; on?: boolean; disabled?: boolean; loading?: boolean;
  role?: KeyRole; a11y?: string; hint?: string; testID?: string; style?: StyleProp<ViewStyle>; left?: React.ReactNode; haptic?: boolean;
}) {
  const off = disabled && !loading, filled = on ? 'main' : tone;
  const fill = off ? P.rest : filled === 'main' ? P.main : filled === 'bad' ? P.bad : P.key;
  const ink = off ? P.onRestMute : filled === 'main' ? P.onMain : filled === 'bad' ? P.onBad : P.ink;
  const state = on === undefined ? null : role === 'checkbox' || role === 'switch' ? { checked: on } : { selected: on };
  return (
    <Pressable testID={testID} onPress={() => { if (haptic) hapticFeedback.touch(); onPress?.(); }} disabled={disabled || loading} accessibilityRole={role} accessibilityLabel={a11y || label}
      accessibilityHint={hint} accessibilityState={{ disabled: !!disabled, busy: !!loading, ...state }} aria-disabled={!!disabled}
      style={({ pressed }) => [k.key, big && k.big, small && k.small, huge && k.huge, { backgroundColor: fill }, pressed && k.down, style]}>
      {loading ? <ActivityIndicator color={ink} /> : left}
      <View style={k.words}>
        <Text style={[k.label, big && k.labelBig, small && k.labelSmall, huge && k.labelHuge, { color: ink }]} numberOfLines={huge ? 3 : 2}>{label}</Text>
        {sub ? <Text style={[k.sub, huge && k.subHuge, { color: ink }]} numberOfLines={huge ? 4 : 2}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}
/** Keys side by side, each the same width. */
export function Keys({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[k.row, style]}>{React.Children.map(children, ch => (ch ? <View style={k.grow}>{ch}</View> : null))}</View>;
}

type BoardTone = 'plain' | 'live' | 'rest' | 'bad';
const BOARD: Record<BoardTone, { bg: string; on: string; mute: string }> = {
  plain: { bg: P.ground, on: P.ink, mute: P.mute },
  live: { bg: P.live, on: P.onLive, mute: P.onLiveMute },
  rest: { bg: P.rest, on: P.onRest, mute: P.onRestMute },
  bad: { bg: P.bad, on: P.onBad, mute: P.onBad },
};
// a figure is sized by its length, not by adjustsFontSizeToFit: the web build does not shrink text
const figureSize = (text: string) => (text.length <= 5 ? 84 : text.length <= 8 ? 64 : text.length <= 11 ? 48 : text.length <= 14 ? 40 : 32);
/** The board at the top of a screen: what to read first, from arm's length. Lime = something waits for you now. */
export function Board({ tone = 'plain', top, word, figure, tail, note, onPress, a11y, hint, testID, children }: {
  tone?: BoardTone; top?: string | null; word?: string | null; figure?: string | null; tail?: string | null; note?: string | null; onPress?: () => void; a11y?: string; hint?: string;
  testID?: string; children?: React.ReactNode;
}) {
  const c = BOARD[tone], size = figure ? figureSize(figure + (tail || '')) : 0;
  const body = <>
    {top ? <Text style={[b.top, { color: c.mute }]}>{top}</Text> : null}
    {figure ? <Text style={[b.figure, { color: c.on, fontSize: size, lineHeight: Math.round(size * 1.1) }]}>{figure}{tail ? <Text style={[b.tail, { color: c.mute, fontSize: Math.round(size * 0.5) }]}>{tail}</Text> : null}</Text> : null}
    {word ? <Text style={[figure ? b.wordUnder : b.word, { color: c.on }]} accessibilityRole="header">{word}</Text> : null}
    {note ? <Text style={[b.note, { color: c.mute }]}>{note}</Text> : null}
    {children}
  </>;
  return onPress ? <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} accessibilityHint={hint} style={[b.board, { backgroundColor: c.bg }]}>{body}</Pressable>
    : <View testID={testID} style={[b.board, { backgroundColor: c.bg }]}>{body}</View>;
}

/** The heading of a group of bands: a filled bar with the group's name, and its count on the right. */
export function Head({ children, right }: { children: string; right?: string | null }) {
  return (
    <View style={h.head}>
      <Text style={h.text} accessibilityRole="header">{children}</Text>
      {right ? <Text style={h.text}>{right}</Text> : null}
    </View>
  );
}

type BandTone = 'plain' | 'mark' | 'bad' | 'rest' | 'live';
/**
 * One band of a screen, cut from the next by the rule: the hour on the left margin, the words, then a figure or the band's
 * one key on the right. `onPress` makes the whole band the touch target. `tone="mark"` is a band still waiting for the
 * user (a lime edge). Children go under the words, full width.
 */
export function Band({ left, title, sub, value, good, keyLabel, keyTone, onKey, keyA11y, keyTestID, keyDisabled, keyLoading, onPress, a11y, hint, testID, tone = 'plain', compact, children, role, on, bigValue }: {
  left?: string | null; title?: string | null; sub?: string | null; value?: string | null; good?: boolean; keyLabel?: string | null; keyTone?: KeyTone; onKey?: () => void; keyA11y?: string;
  keyTestID?: string; keyDisabled?: boolean; keyLoading?: boolean; onPress?: () => void; a11y?: string; hint?: string; testID?: string; tone?: BandTone; compact?: boolean;
  children?: React.ReactNode; role?: 'button' | 'radio' | 'checkbox' | 'tab'; on?: boolean; bigValue?: boolean;
}) {
  const bad = tone === 'bad', ink = on ? P.onMain : bad ? P.onBad : tone === 'live' ? P.onLive : P.ink, mute = on ? P.onMain : bad ? P.onBad : tone === 'live' ? P.onLiveMute : P.mute;
  const body = <>
    <View style={d.row}>
      {left != null ? <Text style={[d.left, { color: mute }]}>{left}</Text> : null}
      <View style={d.words}>
        {title ? <Text style={[d.title, { color: ink }]}>{title}</Text> : null}
        {sub ? <Text style={[d.sub, { color: mute }]}>{sub}</Text> : null}
      </View>
      {value ? <Text style={[d.value, bigValue && d.valueBig, { color: good && !on ? P.good : ink }]}>{value}</Text> : null}
      {keyLabel && onKey ? <Key label={keyLabel} tone={keyTone} onPress={onKey} a11y={keyA11y} testID={keyTestID} disabled={keyDisabled} loading={keyLoading} style={d.key} /> : null}
    </View>
    {children}
  </>;
  const style = [d.band, compact && d.compact, tone === 'mark' && d.mark, bad && { backgroundColor: P.bad }, tone === 'rest' && { backgroundColor: P.rest }, tone === 'live' && { backgroundColor: P.live }, on && { backgroundColor: P.main }];
  return onPress ? <Pressable testID={testID} onPress={onPress} accessibilityRole={role || 'button'} accessibilityLabel={a11y} accessibilityHint={hint}
    accessibilityState={on === undefined ? undefined : role === 'checkbox' ? { checked: on } : { selected: on }} style={style}>{body}</Pressable>
    : <View testID={testID} style={style} accessibilityLabel={a11y}>{body}</View>;
}

/** A figure line: what it is on the left, the number on the right in the heavy face. */
export function Fig({ label, value, good, bad, note }: { label: string; value: string; good?: boolean; bad?: boolean; note?: string | null }) {
  return (
    <View style={f.fig}>
      <View style={f.line}>
        <Text style={f.label}>{label}</Text>
        <Text style={[f.value, good && { color: P.good }, bad && { color: P.bad }]}>{value}</Text>
      </View>
      {note ? <Text style={tx.mute}>{note}</Text> : null}
    </View>
  );
}

/** One part at a time: the parts of a long screen as keys with their counts; the open one is filled. */
export function Parts<T extends string>({ items, value, onChange, a11y }: {
  items: { key: T; label: string; sub?: string | null; testID?: string; a11y?: string }[]; value: T | null; onChange: (key: T) => void; a11y?: string;
}) {
  return (
    <View style={p.parts} accessibilityRole="tablist" accessibilityLabel={a11y}>
      {items.map(item => <Key key={item.key} role="tab" on={item.key === value} label={item.label} sub={item.sub} onPress={() => onChange(item.key)} testID={item.testID}
        a11y={item.a11y || `${item.label}${item.sub ? `, ${item.sub}` : ''}`} style={items.length > 3 ? p.half : p.grow} />)}
    </View>
  );
}

/** Free content between two rules (a form's fields, a paragraph, a photo). */
export function Block({ children, style, tone }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; tone?: 'rest' | 'live' }) {
  return <View style={[g.block, tone === 'rest' && { backgroundColor: P.rest }, tone === 'live' && { backgroundColor: P.live }, style]}>{children}</View>;
}

/** A notice inside the page: what happened, in a ruled box; `bad` is filled. */
export function Note({ tone = 'plain', title, text, children, testID }: { tone?: 'plain' | 'bad' | 'good'; title?: string | null; text?: string | null; children?: React.ReactNode; testID?: string }) {
  const bad = tone === 'bad', ink = bad ? P.onBad : tone === 'good' ? P.good : P.ink;
  return (
    <View testID={testID} style={[g.note, bad && { backgroundColor: P.bad }]} accessibilityRole={bad ? 'alert' : undefined} accessibilityLiveRegion={bad ? 'assertive' : 'polite'}>
      {title ? <Text style={[tx.strong, { color: ink }]}>{title}</Text> : null}
      {text ? <Text style={[tx.body, { color: ink }, tone === 'good' && { fontWeight: '700' }]}>{text}</Text> : null}
      {children}
    </View>
  );
}

/**
 * A whole screen: a small title bar, the page, and the deck of keys on the bottom edge. `tab` is a screen that stands on
 * the tab keys (the page then ends above them). The deck is a sibling of the page, so it never covers the last band.
 */
export function Page({ title, sub, onBack, backLabel = 'Quay lại', right, guide, tab, deck, children, refreshControl, scroll = true, scrollRef, contentStyle }: {
  title: string; sub?: string | null; onBack?: () => void; backLabel?: string; right?: React.ReactNode; guide?: GuideKey; tab?: boolean; deck?: React.ReactNode; children: React.ReactNode;
  refreshControl?: React.ReactElement<RefreshControlProps>; scroll?: boolean; scrollRef?: React.Ref<ScrollView>; contentStyle?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView style={[g.page, tab && { paddingBottom: dockTop(insets.bottom) }]} edges={['top', 'left', 'right']}>
      <View style={g.bar}>
        {onBack ? <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={backLabel} style={g.back}><ArrowLeft size={28} color={P.ink} strokeWidth={3} /></Pressable> : null}
        <View style={g.barText}>
          <Text style={g.title} accessibilityRole="header" numberOfLines={2}>{title}</Text>
          {sub ? <Text style={g.sub} numberOfLines={2}>{sub}</Text> : null}
        </View>
        {right}
      </View>
      {guide ? <ScreenPurpose guide={guide} style={g.purpose} /> : null}
      {scroll ? <ScrollView ref={scrollRef} style={g.flex} contentContainerStyle={[g.content, contentStyle]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>{children}</ScrollView>
        : <View style={g.flex}>{children}</View>}
      {deck ? <View style={[g.deck, !tab && { paddingBottom: Math.max(insets.bottom, 12) }]}>{deck}</View> : null}
    </SafeAreaView>
  );
}

/** Text and input styles for what a screen draws itself (an input keeps its own props; only the style is from here). */
const texts = <S extends Record<string, TextStyle>>(styles: S) => styles;
export const tx = texts({
  body: { fontSize: 18, lineHeight: 26, fontWeight: '500', color: P.ink },
  strong: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: P.ink },
  mute: { fontSize: 16, lineHeight: 22, fontWeight: '500', color: P.mute },
  hint: { fontSize: 15, lineHeight: 21, fontWeight: '500', color: P.mute },
  good: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: P.good },
  bad: { fontSize: 18, lineHeight: 26, fontWeight: '700', color: P.bad },
  label: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: P.ink },
  amount: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: P.ink, fontVariant: ['tabular-nums'] },
  input: { minHeight: 64, borderWidth: RULE, borderColor: P.rule, backgroundColor: P.key, paddingHorizontal: 14, paddingVertical: 10, fontSize: 20, fontWeight: '500', color: P.ink },
  // the amount of a money form: the largest type of the screen
  inputBig: { minHeight: 92, borderWidth: RULE, borderColor: P.rule, backgroundColor: P.key, paddingHorizontal: 14, fontSize: 44, fontWeight: '800', color: P.ink, fontVariant: ['tabular-nums'] },
  area: { minHeight: 120, textAlignVertical: 'top' },
});

const k = StyleSheet.create({
  key: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderWidth: RULE, borderBottomWidth: 7, borderColor: P.rule },
  big: { minHeight: 84 },
  small: { minHeight: 56, paddingHorizontal: 10 },
  huge: { minHeight: 132, paddingHorizontal: 18, paddingVertical: 14 },
  // pressed: the thick lower edge closes and the cap moves down by the same 4 px
  down: { borderBottomWidth: RULE, marginTop: 4 },
  words: { flexShrink: 1, alignItems: 'center' },
  label: { fontSize: 19, lineHeight: 24, fontWeight: '700', textAlign: 'center' },
  labelBig: { fontSize: 22, lineHeight: 28, fontWeight: '800' },
  labelSmall: { fontSize: 17, lineHeight: 22 },
  labelHuge: { fontSize: 32, lineHeight: 40, fontWeight: '800' },
  subHuge: { fontSize: 17, lineHeight: 24, marginTop: 4 },
  sub: { fontSize: 15, lineHeight: 20, fontWeight: '500', textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  grow: { flex: 1, minWidth: 0 },
});
const b = StyleSheet.create({
  board: { paddingHorizontal: 20, paddingVertical: 18, borderBottomWidth: RULE, borderColor: P.rule, gap: 2 },
  top: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  word: { fontSize: 34, lineHeight: 42, fontWeight: '800' },
  wordUnder: { fontSize: 22, lineHeight: 28, fontWeight: '800' },
  figure: { fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  tail: { fontWeight: '800', letterSpacing: 0 },
  note: { fontSize: 16, lineHeight: 22, fontWeight: '500', marginTop: 2 },
});
const h = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, backgroundColor: P.rule, paddingHorizontal: 20, paddingVertical: 8 },
  text: { fontSize: 17, lineHeight: 24, fontWeight: '700', color: P.ground },
});
const d = StyleSheet.create({
  band: { minHeight: 88, justifyContent: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: RULE, borderColor: P.rule, backgroundColor: P.ground },
  compact: { minHeight: 64, paddingVertical: 8 },
  mark: { borderLeftWidth: 14, borderLeftColor: P.live },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  left: { width: 58, fontSize: 17, lineHeight: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  sub: { fontSize: 16, lineHeight: 22, fontWeight: '500' },
  value: { fontSize: 22, lineHeight: 28, fontWeight: '800', fontVariant: ['tabular-nums'], textAlign: 'right', flexShrink: 0 },
  valueBig: { fontSize: 30, lineHeight: 38 },
  key: { minWidth: 104, maxWidth: 150 },
});
const f = StyleSheet.create({
  fig: { paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: RULE, borderColor: P.rule, backgroundColor: P.ground },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 },
  label: { fontSize: 18, lineHeight: 26, fontWeight: '600', color: P.mute },
  value: { fontSize: 32, lineHeight: 40, fontWeight: '800', color: P.ink, fontVariant: ['tabular-nums'] },
});
const p = StyleSheet.create({
  parts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: RULE, borderColor: P.rule, backgroundColor: P.ground },
  half: { flexBasis: '46%', flexGrow: 1 },
  grow: { flex: 1, minWidth: 0 },
});
const g = StyleSheet.create({
  page: { flex: 1, backgroundColor: P.ground },
  flex: { flex: 1 },
  content: { paddingBottom: 28 },
  bar: { flexDirection: 'row', alignItems: 'stretch', minHeight: 60, borderBottomWidth: RULE, borderColor: P.rule, backgroundColor: P.ground },
  back: { width: 64, alignItems: 'center', justifyContent: 'center', borderRightWidth: RULE, borderColor: P.rule },
  barText: { flex: 1, minWidth: 0, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: P.ink },
  sub: { fontSize: 15, lineHeight: 20, fontWeight: '500', color: P.mute },
  purpose: { marginTop: 8, paddingHorizontal: 20 },
  deck: { backgroundColor: P.ground, borderTopWidth: RULE, borderColor: P.rule, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12, gap: 10 },
  block: { paddingHorizontal: 20, paddingVertical: 14, gap: 10, borderBottomWidth: RULE, borderColor: P.rule, backgroundColor: P.ground },
  note: { borderWidth: RULE, borderColor: P.rule, padding: 14, gap: 4 },
});
