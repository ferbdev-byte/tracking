// Hướng H · Expressive, the figures and the two celebrations (B270-3o, 02/01/2027; Claude chat 01:50: "đưa nhân vật đội mũ bảo
// hộ + ăn mừng Vào ca / Xong việc của I vào kit chung của H, phối màu theo H"). The clay figures of hướng I (vòng 3,
// components/clay on demo/vong3-i) in H's hues: a little worker in a hard hat, an alarm clock, a task board, coins, a map pin
// and a star, each drawn here as SVG from round shapes (no bought, copied or licensed picture). Party is the celebration:
// the figure pops in, bits of every H hue fly out, fall and stay, one word says what happened; it adds no step (about two
// seconds, a tap ends it) and under Reduce Motion the figure and the word just appear. StartCheer plays "Vào ca rồi!" once
// when the shift starts while Hôm nay is up.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { bloomLook as B } from '../../theme/bloom';
import { TOI } from '../../theme/designTokens';
import { useReduceMotion } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';
import { T } from './bloom';

export type FigureName = 'buddy' | 'clock' | 'board' | 'coins' | 'pin' | 'star';
const INK = '#1B1530';
// H's hues (theme/bloom.ts) as clay: the figure's own colour, a deeper edge for its parts
const VIOLET = '#7358FF', SUN = '#FFD43B', SUN_DEEP = '#E0AE00', CORAL = '#FF8F73', SKY = '#5CBDF7', LIME = '#D2F34C', GOOD = '#0F6B45';

const tint = (hex: string, by: number) => {
  const n = parseInt(hex.slice(1), 16), to = by > 0 ? 255 : 0, a = Math.abs(by);
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (to - v) * a).toString(16).padStart(2, '0')).join('')}`;
};
// one clay material: light where the lamp hits (upper left), the colour itself, a shade on the far side
const Mat = ({ id, c }: { id: string; c: string }) => (
  <RadialGradient id={id} cx="34%" cy="24%" r="90%" fx="34%" fy="24%">
    <Stop offset="0" stopColor={tint(c, 0.45)} /><Stop offset="0.5" stopColor={c} /><Stop offset="1" stopColor={tint(c, -0.28)} />
  </RadialGradient>
);
/**
 * The figures, each in a 120 × 120 box. `u` starts every gradient id: on the web the ids of all mounted screens share one
 * page, and a figure that named its gradient like a figure on a hidden screen got that one, which does not paint.
 */
function Art({ name, u }: { name: FigureName; u: string }) {
  const f = (k: string) => `url(#${u}${k})`;
  if (name === 'buddy') return (
    <>
      <Defs><Mat id={u + 'body'} c={VIOLET} /><Mat id={u + 'hat'} c={SUN} /></Defs>
      <Ellipse cx={60} cy={112} rx={34} ry={6} fill={INK} opacity={0.16} />
      <Circle cx={17} cy={82} r={9} fill={f('body')} /><Circle cx={103} cy={66} r={9} fill={f('body')} />
      <Rect x={22} y={34} width={76} height={75} rx={34} fill={f('body')} />
      <Circle cx={46} cy={71} r={10} fill="#FFFFFF" /><Circle cx={74} cy={71} r={10} fill="#FFFFFF" />
      <Circle cx={48} cy={72} r={5} fill={INK} /><Circle cx={76} cy={72} r={5} fill={INK} />
      <Circle cx={50} cy={70} r={1.8} fill="#FFFFFF" /><Circle cx={78} cy={70} r={1.8} fill="#FFFFFF" />
      <Circle cx={35} cy={85} r={5} fill={CORAL} opacity={0.8} /><Circle cx={85} cy={85} r={5} fill={CORAL} opacity={0.8} />
      <Path d="M50 88 Q60 98 70 88" stroke={INK} strokeWidth={4} strokeLinecap="round" fill="none" />
      <Path d="M25 46 Q25 12 60 12 Q95 12 95 46 Z" fill={f('hat')} />
      <Rect x={18} y={41} width={84} height={11} rx={5.5} fill={SUN_DEEP} />
      <Rect x={54} y={10} width={12} height={32} rx={6} fill="#FFE27A" />
      <Ellipse cx={40} cy={26} rx={9} ry={5} fill="#FFFFFF" opacity={0.45} transform="rotate(-35 40 26)" />
    </>
  );
  if (name === 'clock') return (
    <>
      <Defs><Mat id={u + 'clock'} c={CORAL} /><Mat id={u + 'bell'} c={VIOLET} /><Mat id={u + 'face'} c="#FFFDF5" /></Defs>
      <Ellipse cx={60} cy={113} rx={32} ry={5} fill={INK} opacity={0.16} />
      <Circle cx={33} cy={24} r={12} fill={f('bell')} /><Circle cx={87} cy={24} r={12} fill={f('bell')} />
      <Circle cx={40} cy={103} r={7} fill={f('bell')} /><Circle cx={80} cy={103} r={7} fill={f('bell')} />
      <Circle cx={60} cy={62} r={43} fill={f('clock')} />
      <Circle cx={60} cy={62} r={31} fill={f('face')} />
      <Path d="M60 62 L60 42" stroke={INK} strokeWidth={6} strokeLinecap="round" /><Path d="M60 62 L75 70" stroke={INK} strokeWidth={6} strokeLinecap="round" />
      <Circle cx={60} cy={62} r={4.5} fill={VIOLET} />
      <Ellipse cx={37} cy={37} rx={12} ry={6} fill="#FFFFFF" opacity={0.32} transform="rotate(-35 37 37)" />
    </>
  );
  if (name === 'board') return (
    <>
      <Defs><Mat id={u + 'board'} c={SUN} /><Mat id={u + 'clip'} c={VIOLET} /><Mat id={u + 'paper'} c="#FFFDF5" /></Defs>
      <Ellipse cx={60} cy={114} rx={32} ry={5} fill={INK} opacity={0.16} />
      <Rect x={24} y={20} width={72} height={89} rx={16} fill={f('board')} />
      <Rect x={33} y={32} width={54} height={67} rx={10} fill={f('paper')} />
      <Rect x={43} y={11} width={34} height={19} rx={9.5} fill={f('clip')} />
      <Path d="M44 62 L56 74 L78 48" stroke={GOOD} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Rect x={42} y={84} width={36} height={6} rx={3} fill="#DDD5F0" />
    </>
  );
  if (name === 'coins') return (
    <>
      <Defs><Mat id={u + 'coin'} c={SUN} /></Defs>
      <Ellipse cx={60} cy={111} rx={38} ry={6} fill={INK} opacity={0.16} />
      {[92, 72, 52].map(y => (
        <G key={y}>
          <Ellipse cx={60} cy={y} rx={38} ry={14} fill={SUN_DEEP} /><Rect x={22} y={y - 9} width={76} height={9} fill={SUN_DEEP} />
          <Ellipse cx={60} cy={y - 9} rx={38} ry={14} fill={f('coin')} />
        </G>
      ))}
      <Ellipse cx={60} cy={43} rx={25} ry={8} fill="none" stroke={SUN_DEEP} strokeWidth={3} />
      <Ellipse cx={43} cy={38} rx={10} ry={3.5} fill="#FFFFFF" opacity={0.5} />
    </>
  );
  if (name === 'pin') return (
    <>
      <Defs><Mat id={u + 'pin'} c={SKY} /></Defs>
      <Ellipse cx={60} cy={113} rx={22} ry={5} fill={INK} opacity={0.16} />
      <Path d="M60 10 C36 10 20 28 20 50 C20 78 60 110 60 110 C60 110 100 78 100 50 C100 28 84 10 60 10 Z" fill={f('pin')} />
      <Circle cx={60} cy={48} r={16} fill="#FFFDF5" />
      <Ellipse cx={40} cy={30} rx={11} ry={6} fill="#FFFFFF" opacity={0.35} transform="rotate(-40 40 30)" />
    </>
  );
  return (
    <>
      <Defs><Mat id={u + 'star'} c={SUN} /></Defs>
      <Ellipse cx={60} cy={113} rx={30} ry={5} fill={INK} opacity={0.16} />
      <Path d="M60 14 L72.9 42.2 L103.8 45.8 L80.9 66.8 L87 97.2 L60 82 L33 97.2 L39.1 66.8 L16.2 45.8 L47.1 42.2 Z" fill={f('star')} stroke={SUN} strokeWidth={12} strokeLinejoin="round" />
      <Circle cx={50} cy={58} r={4.5} fill={INK} /><Circle cx={70} cy={58} r={4.5} fill={INK} />
      <Path d="M50 68 Q60 79 70 68" stroke={INK} strokeWidth={4} strokeLinecap="round" fill="none" />
      <Circle cx={41} cy={67} r={4} fill={CORAL} opacity={0.8} /><Circle cx={79} cy={67} r={4} fill={CORAL} opacity={0.8} />
    </>
  );
}

let figures = 0;
/** A figure set on the screen like a sticker: tilted a little, bobbing gently when `float` (still under Reduce Motion). Hidden from screen readers. */
export function Figure({ name, size = 96, tilt = 0, float, style }: { name: FigureName; size?: number; tilt?: number; float?: boolean; style?: StyleProp<ViewStyle> }) {
  const calm = useReduceMotion();
  const [u] = useState(() => `bf${++figures}-`);
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!float || calm) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [float, calm, bob]);
  return (
    <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[{ width: size, height: size, pointerEvents: 'none', transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) }, { rotate: `${tilt}deg` }] }, style]}>
      <Svg width={size} height={size} viewBox="0 0 120 120"><Art name={name} u={u} /></Svg>
    </Animated.View>
  );
}

// the bits of a celebration: H's six hues as round squares and dots, thrown out around the figure
const HUES = [B.hue.violet.bg, B.hue.lime.bg, B.hue.coral.bg, B.hue.sky.bg, B.hue.sun.bg, B.hue.mint.bg];
const BITS = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2 + (i % 3) * 0.2, far = 120 + ((i * 37) % 130);
  return { x: Math.cos(a) * far, y: Math.sin(a) * far * 0.8 - 70, spin: (i % 2 ? 1 : -1) * (360 + ((i * 53) % 360)), color: HUES[i % 6], round: i % 3 === 0, w: 12 + (i % 4) * 3 };
});
/** How long a celebration stays: its motion ends at 1.5 s, the finished picture stays to 2.4 s. */
export const PARTY_MS = 2400;
/**
 * The celebration. `word` says what happened ("Vào ca rồi!", "Đã xong"); `inline` plays inside a box (a sheet) instead of over
 * the whole screen. onDone runs when it ends or is tapped away (the full-screen one).
 */
export function Party({ word, figure = 'star', inline, onDone }: { word: string; figure?: FigureName; inline?: boolean; onDone?: () => void }) {
  const calm = useReduceMotion();
  const fly = useRef(new Animated.Value(0)).current, pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    hapticFeedback.success();
    if (calm) { fly.setValue(1); pop.setValue(1); }
    const run = Animated.parallel([
      Animated.timing(fly, { toValue: 1, duration: 1500, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
    ]);
    if (!calm) run.start();
    const end = setTimeout(() => onDone?.(), PARTY_MS);
    return () => { run.stop(); clearTimeout(end); };
  }, []);
  const body = (
    <View style={[p.stage, inline && p.inline]}>
      {calm ? null : BITS.map((bit, i) => (
        <Animated.View key={i} style={[p.bit, { width: bit.w, height: bit.w, borderRadius: bit.round ? bit.w : bit.w * 0.32, backgroundColor: bit.color,
          transform: [{ translateX: fly.interpolate({ inputRange: [0, 1], outputRange: [0, bit.x] }) },
            { translateY: fly.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, bit.y, bit.y + 90] }) },
            { rotate: fly.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${bit.spin}deg`] }) }] }]} />
      ))}
      <Animated.View style={{ alignItems: 'center', transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }, { rotate: pop.interpolate({ inputRange: [0, 1], outputRange: ['-18deg', '0deg'] }) }] }}>
        <Figure name={figure} size={150} />
        <View style={p.word}><Text style={[T.title, p.wordText]} accessibilityRole="alert">{word}</Text></View>
      </Animated.View>
    </View>
  );
  if (inline) return body;
  return (
    <Modal transparent animationType="none" onRequestClose={onDone} statusBarTranslucent>
      <Pressable style={p.veil} onPress={onDone} accessibilityRole="button" accessibilityLabel={`${word}. Chạm để đóng`}>{body}</Pressable>
    </Modal>
  );
}

const STARTED = new Set(['ACTIVE', 'ON_BREAK', 'OVERTIME', 'ENDED']);
/**
 * "Vào ca rồi!" once, when the shift goes from not started to running while this screen is up: not when the app opens in a
 * shift (the status read from the phone in the first 2.5 s), and, when it changed on Ca làm, as soon as Hôm nay is back.
 * `ready` = the screen has its first data. Put it anywhere inside Hôm nay: <StartCheer status={shiftStatus} ready={!loading} />
 */
export function StartCheer({ status, ready = true }: { status: string; ready?: boolean }) {
  const focused = useIsFocused();
  const seen = useRef({ status, since: 0, owed: false });
  const [on, setOn] = useState(false);
  useEffect(() => {
    const s = seen.current;
    if (!s.since && ready) s.since = Date.now();
    if (s.status !== status) { s.owed = status === 'ACTIVE' && !STARTED.has(s.status) && !!s.since && Date.now() - s.since > 2500; s.status = status; }
    if (s.owed && focused) { s.owed = false; setOn(true); }
  }, [status, focused, ready]);
  return on ? <Party word="Vào ca rồi!" figure="clock" onDone={() => setOn(false)} /> : null;
}

const p = StyleSheet.create({
  veil: { flex: 1, backgroundColor: TOI ? 'rgba(8,6,16,0.72)' : 'rgba(27,21,48,0.42)', alignItems: 'center', justifyContent: 'center' },
  stage: { alignItems: 'center', justifyContent: 'center' },
  inline: { height: 270 },
  bit: { position: 'absolute' },
  word: { marginTop: 6, borderRadius: 999, paddingHorizontal: 24, paddingVertical: 10, backgroundColor: LIME, shadowColor: INK, shadowOpacity: 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  wordText: { color: INK, textAlign: 'center' },
});
