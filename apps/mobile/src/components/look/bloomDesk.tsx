// Hướng H · Expressive (B270-3o, 02/01/2027): the pieces only the screens of my part draw in H (he-thong.md §2: a piece
// used in one's own part only lives in one's own file). The fact a screen is opened for as a big round field of colour, the
// person on it (Tôi), the month's pay that shows on one tap, and tiles of colour for the few things a screen is opened for.
// The screens branch on DESK_H and keep their own words, labels and actions; these pieces only draw them.
import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { bloomLook as B, type BloomHue } from '../../theme/bloom';
import { UI_HUONG } from '../../theme/uiHuong';
import { hapticFeedback } from '../../utils/haptics';
import { Cookie, Rise, Spin, T } from './bloom';

export const DESK_H = UI_HUONG === 'h';
type Icon = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
/**
 * Anh Cường 02/01 02:44 ("nhiều màu sắc quá không được"): one main colour (violet) and its pale tint only; money in or out,
 * late and wrong are said by the colour of the words, never by a field of another colour.
 */
export type DeskHue = Extract<BloomHue, 'violet' | 'plain'>;
/** The plain glass pane (B270o 75e28243) for a block a screen draws itself, such as the row groups of Tôi. */
export const plainBlock = { backgroundColor: B.hue.plain.bg, ...B.glass };
/** A row of a settings list in H (Tôi, Cài đặt & tài khoản): 72 tall, a round icon on the pale tint, the name at 19. */
export const deskRow = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, paddingVertical: 12, paddingHorizontal: 18 },
  icon: { width: 48, height: 48, borderRadius: 24, backgroundColor: B.tint, alignItems: 'center', justifyContent: 'center' },
  title: { ...T.strong, fontSize: 19, lineHeight: 25, color: B.ink },
  sub: { ...T.small, color: B.mute },
  section: { ...T.title, color: B.ink, paddingHorizontal: 6, marginTop: 18 },
});

/** A big round field of colour with a cookie turning slowly behind what it holds; it comes in from below. */
export function Field({ hue = 'violet', children, style }: { hue?: DeskHue; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = B.hue[hue];
  return (
    <Rise>
      <View style={[st.field, { backgroundColor: c.bg }, style]}>
        <Spin style={st.shape}><Cookie size={220} color={c.shape} /></Spin>
        {children}
      </View>
    </Rise>
  );
}

/** Tôi: the person on a violet field, the picture left of the name, the code and the role under it. */
export function Person({ avatar, name, code, chips }: { avatar: React.ReactNode; name: string; code: string; chips?: React.ReactNode }) {
  const c = B.hue.violet;
  return (
    <Field hue="violet">
      <View style={st.person}>
        {avatar}
        <View style={st.who}>
          <Text style={[T.title, { color: c.on }]} numberOfLines={3}>{name}</Text>
          <Text style={[T.small, st.figures, { color: c.mute }]}>{code}</Text>
          {chips}
        </View>
      </View>
    </Field>
  );
}

/** The month's pay as the violet field, hidden until one tap (the words and the label are the screen's own). */
export function Pay({ label, value, hint, onPress, a11y }: { label: string; value: string; hint: string; onPress: () => void; a11y: string }) {
  const c = B.hue.violet;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} style={({ pressed }) => [pressed && st.down]}>
      <Field hue="violet">
        <Text style={[T.strong, { color: c.mute }]}>{label}</Text>
        {/* the amount with its month and days is long: the web build does not shrink text, so it drops to the title size */}
        <Text style={[value.length <= 14 ? T.money : T.title, { color: c.on }]} numberOfLines={3}>{value}</Text>
        <Text style={[T.strong, { color: c.on }]}>{hint}</Text>
      </Field>
    </Pressable>
  );
}

/** A tile: its picture at the top, its name at the foot, on a field of colour; `wide` takes the whole row, the picture left and a count right. */
export function Tile({ hue, icon: I, label, sub, value, onPress, a11y, testID, wide }: {
  hue: DeskHue; icon?: Icon; label: string; sub?: string | null; value?: string | null; onPress: () => void; a11y?: string; testID?: string; wide?: boolean;
}) {
  const c = B.hue[hue], pill = hue === 'violet' ? { bg: B.float, on: B.ink } : { bg: B.hue.violet.bg, on: B.hue.violet.on };
  return (
    <Pressable testID={testID} onPress={() => { hapticFeedback.touch(); onPress(); }} accessibilityRole="button" accessibilityLabel={a11y || label}
      style={({ pressed }) => [st.tile, wide ? st.wide : st.half, { backgroundColor: c.bg }, pressed && st.tileDown]}>
      {I ? <View style={[st.icon, { backgroundColor: hue === 'plain' ? B.tint : c.shape }]}><I size={26} color={c.on} strokeWidth={2.4} /></View> : null}
      <View style={wide ? st.grow : st.foot}>
        <Text style={[wide ? T.keyBig : T.title, { color: c.on }]} numberOfLines={3}>{label}</Text>
        {sub ? <Text style={[T.small, { color: c.mute }]} numberOfLines={2}>{sub}</Text> : null}
      </View>
      {/* the count (or "Mới") is a violet pill; on the violet tile it turns white */}
      {value ? <View style={[st.pill, { backgroundColor: pill.bg }]}>
        <Text style={[T.key, st.figures, { color: pill.on }]}>{value}</Text>
      </View> : null}
    </Pressable>
  );
}
/** Tiles two to a row (a wide one alone), 12 apart. */
export function Tiles({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[st.tiles, style]}>{children}</View>;
}

const st = StyleSheet.create({
  // Liquid Glass (B270o 75e28243): every block has the lit edge and soft drop of the system's glass
  field: { borderRadius: 44, padding: 24, gap: 6, overflow: 'hidden', ...B.glass },
  shape: { position: 'absolute', right: -80, top: -70 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  who: { flex: 1, minWidth: 0, gap: 4, alignItems: 'flex-start' },
  figures: { fontVariant: ['tabular-nums'] },
  down: { transform: [{ scale: 0.98 }] },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { minHeight: 148, borderRadius: 36, padding: 18, gap: 12, justifyContent: 'space-between', overflow: 'hidden', ...B.glass },
  half: { flexBasis: '45%', flexGrow: 1 },
  // width, not flexBasis: a wide tile also stands alone in a column (Đội), where a basis of 100% would be the whole height
  wide: { width: '100%', minHeight: 88, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 14 },
  // pressed: the tile gives a little and its corners tighten (look/bloom Squish, without the spring)
  tileDown: { transform: [{ scale: 0.96 }], borderRadius: 24 },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  foot: { gap: 4 },
  pill: { minWidth: 48, minHeight: 40, borderRadius: 20, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, minWidth: 0, gap: 4 },
});
