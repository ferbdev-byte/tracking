import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import ScreenReveal from './ui/ScreenReveal';
import { theme, motionSpec, UI_KIEU } from '../theme';
import { useReduceMotion } from '../theme/motion';
import type { HubTint } from '../accounting/hub';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';

// Hướng H · Liquid Glass ít màu (anh Cường 02:44): every part reads the same, a pane of glass with ink words; the main violet
// only fills the icon disc, a count and a chosen answer
const H = UI_HUONG === 'h';
export const ONE_TINT: HubTint = { fg: B.hue.violet.bg, bg: B.hue.plain.bg, tile: B.hue.plain.bg, border: B.fieldLine };

type Icon = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
// Kiểu D · Vòng Ngọc (B270-3): a part is one flat block in its own tint (`bg`), no outline; the icon sits on a round disc of
// the part colour; the cells inside the block are drawn on the ground colour by the screen.
const KIEU_D = UI_KIEU === 'd';

/** A count or state on a part's corner: pops in once when it changes (rests under reduced motion). */
export function PartBadge({ text, tint: own, soft = false }: { text: string; tint: HubTint; soft?: boolean }) {
  const tint = H ? ONE_TINT : own;
  const reduceMotion = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduceMotion) { scale.setValue(1); return; }
    scale.setValue(0.8);
    const pop = Animated.spring(scale, { toValue: 1, ...theme.motion.spring.release, useNativeDriver: true });
    pop.start(); return () => pop.stop();
  }, [text, reduceMotion, scale]);
  return (
    <Animated.View style={[s.badge, { backgroundColor: soft ? (KIEU_D ? theme.colors.canvas : tint.bg) : tint.fg, transform: [{ scale }] }]} accessible accessibilityLabel={text}>
      <Text style={[s.badgeText, { color: soft ? tint.fg : theme.colors.onNavy }]} numberOfLines={1}>{text}</Text>
    </Animated.View>
  );
}

/**
 * One part of the Kế toán hub (owner 07/11/2026): a tinted card in the part's colour, its icon in a tinted square, its name and
 * one line saying what it is for, then its own content. Parts rise in a short stagger when the screen opens.
 */
export default function HubPart({ tint: own, icon: Glyph, title, purpose, badge, badgeSoft, order = 0, children, style, testID }: {
  tint: HubTint; icon: Icon; title: string; purpose: string; badge?: string | null; badgeSoft?: boolean; order?: number;
  children?: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string;
}) {
  const tint = H ? ONE_TINT : own;
  return (
    <ScreenReveal fill={false} delay={order * motionSpec.revealStagger}>
      <View style={[s.part, KIEU_D ? { backgroundColor: tint.bg } : { backgroundColor: tint.tile, borderColor: tint.border }, H && s.glass, style]} testID={testID}>
        <View style={s.head}>
          <View style={[s.icon, { backgroundColor: KIEU_D ? tint.fg : tint.bg }]}><Glyph size={24} color={KIEU_D ? c.onNavy : tint.fg} strokeWidth={2} /></View>
          <View style={s.text}>
            <Text style={[s.title, { color: H ? B.ink : tint.fg }]} accessibilityRole="header">{title}</Text>
            <Text style={s.purpose}>{purpose}</Text>
            {/* D: the count sits under the words, so a long one no longer squeezes the title into two lines */}
            {KIEU_D && badge ? <PartBadge text={badge} tint={tint} soft={badgeSoft} /> : null}
          </View>
          {!KIEU_D && badge ? <PartBadge text={badge} tint={tint} soft={badgeSoft} /> : null}
        </View>
        {children}
      </View>
    </ScreenReveal>
  );
}

const c = theme.colors;
const s = StyleSheet.create({
  part: { gap: theme.spacing.s3, padding: theme.spacing.md, borderRadius: H ? 36 : theme.radius.card, borderWidth: KIEU_D ? 0 : 1 },
  glass: { ...B.glass },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3 },
  icon: { width: 48, height: 48, borderRadius: KIEU_D ? 24 : theme.radius.md, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...theme.typography.sectionTitle },
  purpose: { ...theme.typography.dense, color: c.inkMuted },
  badge: { alignSelf: 'flex-start', maxWidth: KIEU_D ? '100%' : 150, marginTop: KIEU_D ? 4 : 0, paddingHorizontal: 10, paddingVertical: 4, borderRadius: theme.radius.pill },
  badgeText: { ...theme.typography.captionBold, fontVariant: ['tabular-nums'] },
});
