import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { useReduceMotion } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';
import { COL, DRAGON_FIT, MANE_KEYS, ORBIT_KEYS, RING_KEYS, SIG_KEYS, SPIKE_KEYS, SW, makeRig, rigFrame, tick, type DragonState, type Frame } from './dragon';

/** What the screen is doing. One-shots (checkIn, checkOut) play once and the dragon rests in Nghỉ; the others last. */
export type LogoState = 'idle' | 'checkIn' | 'checkOut' | 'offline' | 'loading';

type Parts = { A: typeof import('react-native-reanimated'); svg: any; AG: any; APath: any; ACircle: any };
let parts: Parts | null = null;
// Loaded on first draw (the pattern of AnimatedCheck), so importing a screen does not load Reanimated or react-native-svg.
function load(): Parts {
  if (!parts) {
    const A = require('react-native-reanimated');
    const svg = require('react-native-svg');
    const make = A.default.createAnimatedComponent;
    parts = { A, svg, AG: make(svg.G), APath: make(svg.Path), ACircle: make(svg.Circle) };
  }
  return parts;
}

/** One drawn part: its props are the frame's entry for `part`, read on the UI thread. */
function Live({ as: C, frame, part, ...rest }: { as: React.ComponentType<any>; frame: SharedValue<Frame>; part: string; [prop: string]: unknown }) {
  const animatedProps = load().A.useAnimatedProps(() => {
    'worklet';
    return frame.value[part];
  });
  return <C {...rest} animatedProps={animatedProps} />;
}

const ORBIT_FADE = ORBIT_KEYS.map((_, i) => Math.round(Math.pow((i + 1) / 10, 1.4) * 1000) / 1000);
const LINE = { stroke: COL.ink, strokeWidth: SW, strokeLinejoin: 'round' };
const GOLD = 'url(#dg)';

/** The drawing, in the order of the approved demo (C:/Orca/_tam/b241/demo/rig.js render). Rendered once per size. */
function Drawing({ size, frame }: { size: number; frame: SharedValue<Frame> }) {
  const { svg, AG, APath, ACircle } = load();
  const { Defs, LinearGradient, RadialGradient, Stop, ClipPath, G } = svg;
  const Svg = svg.default;
  const path = (part: string, props: object, key = part) => <Live key={key} as={APath} frame={frame} part={part} {...props} />;
  const group = (part: string, children: React.ReactNode) => <Live as={AG} frame={frame} part={part}>{children}</Live>;
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024">
      <Defs>
        <LinearGradient id="dg" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={COL.gold1} /><Stop offset="1" stopColor={COL.gold2} /></LinearGradient>
        <LinearGradient id="ds" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={COL.shade1} /><Stop offset="1" stopColor={COL.shade2} /></LinearGradient>
        <RadialGradient id="dh"><Stop offset="0" stopColor={COL.lime} stopOpacity={0.75} /><Stop offset="0.45" stopColor={COL.lime} stopOpacity={0.28} /><Stop offset="1" stopColor={COL.lime} stopOpacity={0} /></RadialGradient>
        <ClipPath id="de">{path('eye', {})}</ClipPath>
      </Defs>
      <G transform={`translate(512 512) scale(${DRAGON_FIT}) translate(-512 -512)`}>
        {group('vis', <>
          <Live as={ACircle} frame={frame} part="glow" fill="url(#dh)" />
          {RING_KEYS.map(k => <Live key={k} as={ACircle} frame={frame} part={k} fill="none" stroke={COL.lime} />)}
          {group('orbitG', ORBIT_KEYS.map((k, i) => path(k, { fill: 'none', stroke: COL.lime, strokeWidth: 10 + i * 2.2, opacity: ORBIT_FADE[i] })))}
          {SPIKE_KEYS.map(k => path(k, { fill: GOLD, ...LINE }))}
          {path('tail', { fill: GOLD, ...LINE })}
          {path('body', { fill: GOLD, ...LINE })}
          {path('belly', { fill: COL.belly })}
          {path('hornB', { fill: 'url(#ds)', ...LINE })}
          {MANE_KEYS.map(k => path(k, { fill: GOLD, ...LINE }))}
          {path('mouth', { fill: COL.mouth, ...LINE })}
          {path('jaw', { fill: GOLD, ...LINE })}
          {path('fang', { fill: COL.card, stroke: COL.ink, strokeWidth: SW * 0.5, strokeLinejoin: 'round' })}
          {path('hornF', { fill: GOLD, ...LINE })}
          {path('head', { fill: GOLD, ...LINE })}
          {path('nostril', { fill: COL.ink })}
          {path('smile', { fill: 'none', stroke: COL.ink, strokeWidth: SW * 0.8, strokeLinecap: 'round' })}
          {group('eyeG', <>
            {path('eye', { fill: COL.card })}
            <G clipPath="url(#de)">{path('pupil', { fill: COL.ink })}{path('hl', { fill: COL.card })}</G>
            {path('eyeLine', { fill: COL.ink, fillRule: 'evenodd' })}
          </>)}
          {path('happy', { fill: 'none', stroke: COL.ink, strokeWidth: SW * 1.15, strokeLinecap: 'round' })}
          {path('brow', { fill: 'none', stroke: COL.ink, strokeWidth: SW * 0.95, strokeLinecap: 'round' })}
          {group('sigG', <>{path('sigDot', { fill: COL.muted })}{SIG_KEYS.map(k => path(k, { fill: 'none', stroke: COL.muted, strokeWidth: 11, strokeLinecap: 'round' }))}</>)}
          <Live as={ACircle} frame={frame} part="pearl" fill={COL.dim} stroke={COL.ink} strokeWidth={SW} />
          {path('crescent', { fill: COL.dimLo, opacity: 0.6 })}
          {group('limeG', <>
            <Live as={ACircle} frame={frame} part="pearl" fill={COL.lime} stroke={COL.ink} strokeWidth={SW} />
            {path('crescent', { fill: COL.limeLo, opacity: 0.6 }, 'crescentLime')}
          </>)}
          {path('pearlHl', { fill: COL.card })}
          {group('sparkG', <>{path('sparkLime', { fill: COL.lime, stroke: COL.ink, strokeWidth: 3 })}{path('sparkCard', { fill: COL.card, stroke: COL.ink, strokeWidth: 3 })}</>)}
        </>)}
      </G>
    </Svg>
  );
}

/**
 * The BLS HUB dragon, alive (owner approved idea 2, 25/12/2026). It runs on the UI thread: Reanimated steps the rig of
 * ./dragon.ts every frame and react-native-svg draws it, so a busy JS thread does not stop it. Reduce Motion: no hop, turn
 * or flight, only colour and opacity change. `intro` plays Mở app first; `tappable` lets a touch make it hop (Chạm vào logo).
 * Decorative: hidden from screen readers.
 */
function LogoMotion({ size, state = 'idle', intro = false, tappable = false }: { size: number; state?: LogoState; intro?: boolean; tappable?: boolean }) {
  const reduce = useReduceMotion();
  const { A } = load();
  const [seed] = useState(() => {
    const rig = makeRig(intro ? 'intro' : state, state, reduce);
    return { rig, frame: rigFrame(rig, null) };
  });
  const rig = A.useSharedValue(seed.rig);
  const frame = A.useSharedValue(seed.frame);
  const want = A.useSharedValue<DragonState>(state);
  const calm = A.useSharedValue(reduce);
  const taps = A.useSharedValue(0);
  const tapCount = useRef(0);
  useEffect(() => { want.value = state; }, [state, want]);
  useEffect(() => { calm.value = reduce; }, [reduce, calm]);
  A.useFrameCallback((info) => {
    'worklet';
    const s = rig.value;
    if (s.dead) return;
    try {
      tick(s, info.timeSincePreviousFrame ?? 1000 / 60, want.value, calm.value, taps.value);
      frame.value = rigFrame(s, frame.value);
    } catch (e) {
      s.dead = true; // a fault stops the motion where it is; it never takes the screen down
    }
  });
  const drawing = useMemo(() => <Drawing size={size} frame={frame} />, [size, frame]);
  const box = { width: size, height: size };
  if (!tappable) {
    return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={box}>{drawing}</View>;
  }
  return (
    <Pressable accessible={false} importantForAccessibility="no-hide-descendants" style={box}
      onPress={() => { tapCount.current += 1; taps.value = tapCount.current; void hapticFeedback.touch(); }}>
      {drawing}
    </Pressable>
  );
}

export default memo(LogoMotion);
