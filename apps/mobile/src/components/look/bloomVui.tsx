// Hướng H · Expressive: the mascot and the two celebrations (B270-3o, 02/01/2027; he-thong.md mục 9; Claude chat 01:50: "đưa
// nhân vật đội mũ bảo hộ + ăn mừng Vào ca / Xong việc của I vào kit chung của H, phối màu theo H"). The clay figures of hướng I
// (vòng 3) in H's hues: a little worker in a hard hat and five things (clock, task board, coins, map pin, star), each drawn
// here as SVG from round shapes, no bought, copied or licensed picture. None of them carries words or is read out.
// Vui wraps the words a screen already shows: the mascot jumps up beside them and bits of every H hue fly out, about 2.4 s,
// then it stands still. It adds no words, so the tests that read a screen's words do not change. Still under Reduce Motion.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { bloomLook as B } from '../../theme/bloom';
import { useReduceMotion } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';

export type FigureName = 'clock' | 'board' | 'coins' | 'pin' | 'star';
const INK = '#1B1530';
// one colour family (anh Cường 02:44 and 02:49, "không nhiều màu"): the main violet, its lighter shape, its pale tint and white,
// the tokens of theme/bloom.ts that stay the same by day and at night; the hard hat is a white one, as a site engineer's
const V = B.hue.violet;
const BODY = V.shape, HAT = V.on, HAT_EDGE = V.mute, HAT_TOP = V.mute, CHEEK = V.mute;
const PALE = V.mute, SOFT = V.shape, DEEP = V.bg, PAPER = V.on;

const tint = (hex: string, by: number) => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex; // a token given as rgba() or with alpha is used as it is
  const n = parseInt(hex.slice(1), 16), to = by > 0 ? 255 : 0, a = Math.abs(by);
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (to - v) * a).toString(16).padStart(2, '0')).join('')}`;
};
// one clay material: light where the lamp hits (upper left), the colour itself, a shade on the far side
const Mat = ({ id, c }: { id: string; c: string }) => (
  <RadialGradient id={id} cx="34%" cy="24%" r="90%" fx="34%" fy="24%">
    <Stop offset="0" stopColor={tint(c, 0.45)} /><Stop offset="0.5" stopColor={c} /><Stop offset="1" stopColor={tint(c, -0.28)} />
  </RadialGradient>
);
// `u` starts every gradient id: on the web the ids of all mounted screens share one page, and a figure that named its gradient
// like a figure on a hidden screen got that one, which does not paint (the board lost its colours in hướng I)
let drawn = 0;
const useU = () => useState(() => `bv${++drawn}-`)[0];
const hidden = { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

/** The worker in a hard hat, in a 120 × 120 box. `cho` waits (eyes open, hands down); `vui` cheers (happy eyes, hands up). */
export function Mascot({ size = 96, mood = 'cho', style }: { size?: number; mood?: 'cho' | 'vui'; style?: StyleProp<ViewStyle> }) {
  const u = useU(), f = (k: string) => `url(#${u}${k})`, up = mood === 'vui';
  return (
    <View {...hidden} style={[{ width: size, height: size, pointerEvents: 'none' }, style]}>
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Defs><Mat id={u + 'body'} c={BODY} /><Mat id={u + 'hat'} c={HAT} /></Defs>
        <Ellipse cx={60} cy={113} rx={34} ry={6} fill={INK} opacity={0.16} />
        {up ? <>
          <Path d="M30 66 L14 42" stroke={BODY} strokeWidth={9} strokeLinecap="round" /><Path d="M90 66 L106 42" stroke={BODY} strokeWidth={9} strokeLinecap="round" />
          <Circle cx={13} cy={40} r={9} fill={f('body')} /><Circle cx={107} cy={40} r={9} fill={f('body')} />
        </> : <><Circle cx={17} cy={84} r={9} fill={f('body')} /><Circle cx={103} cy={84} r={9} fill={f('body')} /></>}
        <Rect x={22} y={34} width={76} height={75} rx={34} fill={f('body')} />
        {up ? <>
          <Path d="M38 73 Q46 63 54 73" stroke={INK} strokeWidth={4.5} strokeLinecap="round" fill="none" />
          <Path d="M66 73 Q74 63 82 73" stroke={INK} strokeWidth={4.5} strokeLinecap="round" fill="none" />
          <Path d="M47 86 Q60 104 73 86 Z" fill={INK} /><Path d="M53 93 Q60 99 67 93 Z" fill={PALE} />
        </> : <>
          <Circle cx={46} cy={71} r={10} fill="#FFFFFF" /><Circle cx={74} cy={71} r={10} fill="#FFFFFF" />
          <Circle cx={48} cy={72} r={5} fill={INK} /><Circle cx={76} cy={72} r={5} fill={INK} />
          <Circle cx={50} cy={70} r={1.8} fill="#FFFFFF" /><Circle cx={78} cy={70} r={1.8} fill="#FFFFFF" />
          <Path d="M50 88 Q60 97 70 88" stroke={INK} strokeWidth={4} strokeLinecap="round" fill="none" />
        </>}
        <Circle cx={35} cy={85} r={5} fill={CHEEK} opacity={0.8} /><Circle cx={85} cy={85} r={5} fill={CHEEK} opacity={0.8} />
        <Path d="M25 46 Q25 12 60 12 Q95 12 95 46 Z" fill={f('hat')} />
        <Rect x={18} y={41} width={84} height={11} rx={5.5} fill={HAT_EDGE} />
        <Rect x={54} y={10} width={12} height={32} rx={6} fill={HAT_TOP} />
        <Ellipse cx={40} cy={26} rx={9} ry={5} fill="#FFFFFF" opacity={0.45} transform="rotate(-35 40 26)" />
      </Svg>
    </View>
  );
}

/** The five things, each in a 120 × 120 box, set like a sticker (tilted a little). */
export function Figure({ name, size = 72, tilt = 0, style }: { name: FigureName; size?: number; tilt?: number; style?: StyleProp<ViewStyle> }) {
  const u = useU(), f = (k: string) => `url(#${u}${k})`;
  const art = name === 'clock' ? (
    <>
      <Defs><Mat id={u + 'a'} c={DEEP} /><Mat id={u + 'b'} c={BODY} /><Mat id={u + 'c'} c={PAPER} /></Defs>
      <Circle cx={33} cy={24} r={12} fill={f('b')} /><Circle cx={87} cy={24} r={12} fill={f('b')} />
      <Circle cx={40} cy={103} r={7} fill={f('b')} /><Circle cx={80} cy={103} r={7} fill={f('b')} />
      <Circle cx={60} cy={62} r={43} fill={f('a')} /><Circle cx={60} cy={62} r={31} fill={f('c')} />
      <Path d="M60 62 L60 42" stroke={INK} strokeWidth={6} strokeLinecap="round" /><Path d="M60 62 L75 70" stroke={INK} strokeWidth={6} strokeLinecap="round" />
      <Circle cx={60} cy={62} r={4.5} fill={BODY} />
    </>
  ) : name === 'board' ? (
    <>
      <Defs><Mat id={u + 'a'} c={SOFT} /><Mat id={u + 'b'} c={DEEP} /><Mat id={u + 'c'} c={PAPER} /></Defs>
      <Rect x={24} y={20} width={72} height={89} rx={16} fill={f('a')} /><Rect x={33} y={32} width={54} height={67} rx={10} fill={f('c')} />
      <Rect x={43} y={11} width={34} height={19} rx={9.5} fill={f('b')} />
      <Path d="M44 62 L56 74 L78 48" stroke={DEEP} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Rect x={42} y={84} width={36} height={6} rx={3} fill={V.mute} />
    </>
  ) : name === 'coins' ? (
    <>
      <Defs><Mat id={u + 'a'} c={SOFT} /></Defs>
      {[92, 72, 52].map(y => (
        <G key={y}>
          <Ellipse cx={60} cy={y} rx={38} ry={14} fill={DEEP} /><Rect x={22} y={y - 9} width={76} height={9} fill={DEEP} />
          <Ellipse cx={60} cy={y - 9} rx={38} ry={14} fill={f('a')} />
        </G>
      ))}
      <Ellipse cx={60} cy={43} rx={25} ry={8} fill="none" stroke={PALE} strokeWidth={3} />
    </>
  ) : name === 'pin' ? (
    <>
      <Defs><Mat id={u + 'a'} c={SOFT} /></Defs>
      <Path d="M60 10 C36 10 20 28 20 50 C20 78 60 110 60 110 C60 110 100 78 100 50 C100 28 84 10 60 10 Z" fill={f('a')} />
      <Circle cx={60} cy={48} r={16} fill={PAPER} />
    </>
  ) : (
    <>
      <Defs><Mat id={u + 'a'} c={SOFT} /></Defs>
      <Path d="M60 14 L72.9 42.2 L103.8 45.8 L80.9 66.8 L87 97.2 L60 82 L33 97.2 L39.1 66.8 L16.2 45.8 L47.1 42.2 Z" fill={f('a')} stroke={SOFT} strokeWidth={12} strokeLinejoin="round" />
      <Circle cx={50} cy={58} r={4.5} fill={INK} /><Circle cx={70} cy={58} r={4.5} fill={INK} />
      <Path d="M50 68 Q60 79 70 68" stroke={INK} strokeWidth={4} strokeLinecap="round" fill="none" />
    </>
  );
  return (
    <View {...hidden} style={[{ width: size, height: size, pointerEvents: 'none', transform: [{ rotate: `${tilt}deg` }] }, style]}>
      <Svg width={size} height={size} viewBox="0 0 120 120"><Ellipse cx={60} cy={113} rx={30} ry={5} fill={INK} opacity={0.16} />{art}</Svg>
    </View>
  );
}

// the bits: round squares and dots of the one colour family, thrown out from the mascot (deep and light violet read on a light
// ground, the pale tint and white on a dark one)
const MIX = { 'vao-ca': [V.bg, V.shape, V.mute, V.on], 'xong-viec': [V.shape, V.bg, V.on, V.mute] } as const;
const BITS = Array.from({ length: 18 }, (_, i) => {
  const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.25, far = 70 + ((i * 37) % 80);
  return { x: Math.cos(a) * far, y: Math.sin(a) * far * 0.8 - 30, spin: (i % 2 ? 1 : -1) * (240 + ((i * 53) % 240)), round: i % 3 === 0, w: 10 + (i % 4) * 3 };
});
/** How long a celebration moves: the jump and the bits, then everything stands still. */
export const VUI_MS = 2400;

/**
 * Wraps the words a screen shows for a shift just started (`vao-ca`) or a job just done (`xong-viec`): the mascot jumps up at
 * their right and bits fly out, then it stands still, cheering. Mount it when the thing has just happened (useJustStarted).
 */
export function Vui({ kind, children, size = 88, style }: { kind: 'vao-ca' | 'xong-viec'; children: React.ReactNode; size?: number; style?: StyleProp<ViewStyle> }) {
  const calm = useReduceMotion();
  const v = useRef(new Animated.Value(calm ? 1 : 0)).current, jump = useRef(new Animated.Value(calm ? 1 : 0)).current;
  useEffect(() => {
    hapticFeedback.success();
    if (calm) return;
    const run = Animated.parallel([
      Animated.timing(v, { toValue: 1, duration: VUI_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(jump, { toValue: 1, friction: 4, tension: 110, useNativeDriver: true }),
    ]);
    run.start();
    return () => run.stop();
  }, []);
  const hues = MIX[kind];
  return (
    <View style={[w.row, style]}>
      <View style={w.words}>{children}</View>
      <View style={{ width: size, height: size }}>
        {calm ? null : (
          <View pointerEvents="none" style={[w.centre, { left: size / 2, top: size / 2 }]}>
            {BITS.map((bit, i) => (
              <Animated.View key={i} style={{ position: 'absolute', left: -bit.w / 2, top: -bit.w / 2, width: bit.w, height: bit.w, borderRadius: bit.round ? bit.w : bit.w * 0.32,
                backgroundColor: hues[i % hues.length],
                opacity: v.interpolate({ inputRange: [0, 0.05, 0.6, 1], outputRange: [0, 1, 1, 0] }),
                transform: [{ translateX: v.interpolate({ inputRange: [0, 0.6], outputRange: [0, bit.x], extrapolate: 'clamp' }) },
                  { translateY: v.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, bit.y, bit.y + 60] }) },
                  { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${bit.spin}deg`] }) }] }} />
            ))}
          </View>
        )}
        <Animated.View style={{ transform: [{ translateY: jump.interpolate({ inputRange: [0, 1], outputRange: [size * 0.5, 0] }) },
          { scale: jump.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }, { rotate: jump.interpolate({ inputRange: [0, 1], outputRange: ['-14deg', '0deg'] }) }] }}>
          <Mascot size={size} mood="vui" />
        </Animated.View>
      </View>
    </View>
  );
}

const STARTED = new Set(['ACTIVE', 'ON_BREAK', 'OVERTIME', 'ENDED']);
/**
 * True from the moment the shift goes from not started to ACTIVE while this screen is up, and then for the life of the screen
 * (so a Vui mounted with it stays). Not when the app opens in a shift: a status read from the phone in the first 2.5 s after
 * `ready` does not count. When the shift was started on Ca làm, it turns true as soon as this screen is back in front.
 */
export function useJustStarted(status: string, ready = true) {
  const focused = useIsFocused();
  const seen = useRef({ status, since: 0, owed: false });
  const [on, setOn] = useState(false);
  useEffect(() => {
    const s = seen.current;
    if (!s.since && ready) s.since = Date.now();
    if (s.status !== status) { s.owed = status === 'ACTIVE' && !STARTED.has(s.status) && !!s.since && Date.now() - s.since > 2500; s.status = status; }
    if (s.owed && focused) { s.owed = false; setOn(true); }
  }, [status, focused, ready]);
  return on;
}

const w = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  words: { flex: 1, minWidth: 0 },
  centre: { position: 'absolute' },
});
