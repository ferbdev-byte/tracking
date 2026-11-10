import React, { memo, useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { fresh, theme } from '../../theme';
import { useReduceMotion } from '../../theme/motion';
import { LogoGold } from '../FieldPulseLogo';
import { LOGO_BOX, LOGO_DRAGON, LOGO_DRAGON_BOX, LOGO_PEARL, LOGO_SHINE } from './logoShape';
import { afterLaunchPicture } from './launchState';

/**
 * How the app's mark (the gold dragon holding a lime pearl) moves. Draw it on the ink tile.
 *  - 'enter' (Đăng nhập): the dragon sweeps in from tail to head like a brush stroke, a light runs over it, the pearl
 *    appears in its mouth and sends out a ring; after that one soft ring every 2.4 s.
 *  - 'wait' (the app is starting): the dragon is there, the pearl beats and sends rings, a glint crosses the dragon now
 *    and then. The mark is the loader.
 *  - 'done' (the app is ready): the waiting motion fades, one light runs over the dragon, the pearl flashes with a
 *    last ring, then `onSettled`.
 *
 * Each of these is ONE native-driver timing (a timeline from 0 to 1, or a loop) and every part reads its place on that
 * timeline through an interpolation. Nothing waits on a JS timer or a JS callback between steps, so the mark keeps
 * moving while JS is busy starting the app or mounting the first screen. The animated styles are built once per
 * instance and the component is memoised, so a parent re-render cannot swap animated nodes under a running loop.
 * Under Reduce Motion the mark is still. `size` and the kind of instance are fixed for its life: 'enter' stays
 * 'enter'; 'wait' may turn into 'done'.
 */
export type LogoPlay = 'enter' | 'wait' | 'done';

export const LOGO_MOTION = {
  // 'enter', as fractions of enterTotal: the brush stroke, the light, then the pearl and its ring
  enterTotal: 1300, wipeFrom: 0.06, wipeTo: 0.5, shineFrom: 0.46, shineTo: 0.8, pearlFrom: 0.6, pearlPeak: 0.7, pearlTo: 0.78, ringFrom: 0.7,
  // Đăng nhập, at rest: one ring per live-pulse period (theme.motion.durations.livePulse), travelling in its last 58 %
  idleTravelFrom: 0.42,
  // 'wait': two rings half a period apart, each travelling for 80 % of a 1.4 s period; a glint over the dragon once a
  // period; the pearl swells once per 1.04 s
  waitPeriod: 1400, waitTravelTo: 0.8, glintFrom: 0.08, glintTo: 0.44, beatPeriod: 1040,
  // 'done', as fractions of doneTotal: the waiting motion fades, then the light, the flash and the last ring, and from
  // leaveFrom the launch picture around the mark fades away (LaunchIntro reads the same timeline); then `onSettled`
  doneTotal: 700, fadeTo: 0.16, doneFrom: 0.2, doneShineTo: 0.62, donePulseTo: 0.94, leaveFrom: 0.68,
} as const;

const native = { useNativeDriver: true, isInteraction: false } as const;
const clamp = { extrapolate: 'clamp' } as const;
const RING_SCALE = [1, 3.6] as const;
const RING_PEAK = { at: 0.14, opacity: 0.85 } as const;
const SHINE_TILT = '14deg';
const ringScaleAt = (p: number) => RING_SCALE[0] + (RING_SCALE[1] - RING_SCALE[0]) * p;
const ringOpacityAt = (p: number) => (p < RING_PEAK.at ? (RING_PEAK.opacity * p) / RING_PEAK.at : RING_PEAK.opacity * (1 - (p - RING_PEAK.at) / (1 - RING_PEAK.at)));

type Node = Animated.Value | Animated.AnimatedInterpolation<number> | Animated.AnimatedMultiplication<number>;
/** `node` goes from 0 at `from` to 1 at `to`, fast first and settling (three straight pieces: the native driver has no easing inside an interpolation). */
const easeOutBetween = (node: Animated.Value, from: number, to: number) =>
  node.interpolate({ inputRange: [from, from + (to - from) * 0.3, from + (to - from) * 0.65, to], outputRange: [0, 0.58, 0.9, 1], ...clamp });

/** A ring that grows away from the pearl and fades while `value` runs from `from` to `to`. */
function travel(value: Animated.Value, from = 0, to = 1, gain?: Node) {
  const span = to - from;
  const opacity = value.interpolate({ inputRange: [from, from + span * RING_PEAK.at, to], outputRange: [0, RING_PEAK.opacity, 0], ...clamp });
  return {
    opacity: gain ? Animated.multiply(opacity, gain) : opacity,
    transform: [{ scale: value.interpolate({ inputRange: [from, to], outputRange: [RING_SCALE[0], RING_SCALE[1]], ...clamp }) }],
  };
}

/** The same ring half a period later, read from the same looping value: it starts at 0.5 and finishes after the wrap. */
function travelHalfPeriodLater(value: Animated.Value, to: number, gain: Node) {
  const atWrap = 0.5 / to;          // how far the ring has travelled when the loop value wraps from 1 to 0
  const end = to - 0.5;             // where it finishes, counted from the start of the next loop
  return {
    opacity: Animated.multiply(value.interpolate({ inputRange: [0, end, 0.5, 0.5 + to * RING_PEAK.at, 1], outputRange: [ringOpacityAt(atWrap), 0, 0, RING_PEAK.opacity, ringOpacityAt(atWrap)] }), gain),
    transform: [{ scale: value.interpolate({ inputRange: [0, end, end + 0.01, 0.5, 1], outputRange: [ringScaleAt(atWrap), RING_SCALE[1], RING_SCALE[0], RING_SCALE[0], ringScaleAt(atWrap)] }) }],
  };
}

/**
 * The light: a tilted band that crosses the mark while `value` runs from `from` to `to`. The band is a window onto a
 * lighter copy of the dragon; the copy carries the opposite move, so it stays where the dragon is.
 */
function light(value: Animated.Value, from: number, to: number, reach: number, gain?: Node) {
  const edge = (to - from) * 0.04;
  const shown = value.interpolate({ inputRange: [from, from + edge, to - edge, to], outputRange: [0, 1, 1, 0], ...clamp });
  return {
    band: { opacity: gain ? Animated.multiply(shown, gain) : shown, transform: [{ translateX: value.interpolate({ inputRange: [from, to], outputRange: [-reach, reach], ...clamp }) }, { rotate: SHINE_TILT }] },
    copy: { transform: [{ rotate: `-${SHINE_TILT}` }, { translateX: value.interpolate({ inputRange: [from, to], outputRange: [reach, -reach], ...clamp }) }] },
  };
}

/** Values and animated styles of one instance; made once so re-renders never replace animated nodes. */
function build(size: number, entering: boolean, timeline?: Animated.Value) {
  const M = LOGO_MOTION;
  const unit = size / LOGO_BOX;
  const v = {
    line: timeline ?? new Animated.Value(0), // the one-off timeline: the entrance ('enter') or the last move ('done')
    loop: new Animated.Value(0),   // phase of the repeating rings and of the glint (starting, at rest)
    beat: new Animated.Value(0),   // phase of the pearl's beat while starting
    live: new Animated.Value(0),   // 1 while the repeating motion may show (0 under Reduce Motion)
  };
  // the waiting motion (beat, repeating rings, glint) fades at the start of 'done'
  const live: Node = entering ? v.live : Animated.multiply(v.live, v.line.interpolate({ inputRange: [0, M.fadeTo], outputRange: [1, 0], ...clamp }));
  // the brush stroke: a window as wide as the dragon slides in from the left while the dragon inside slides back
  const window = { x: LOGO_DRAGON_BOX.x - 0.5, width: LOGO_DRAGON_BOX.width + 1 };
  const windowPx = window.width * unit;
  const stroke = entering ? easeOutBetween(v.line, M.wipeFrom, M.wipeTo) : null;
  const reach = 0.64 * size;
  const beat = v.beat.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 0.7, 1, 0.7, 0] });
  const styles = {
    strokeWindow: { position: 'absolute' as const, left: window.x * unit, top: 0, width: windowPx, height: size, overflow: 'hidden' as const, transform: stroke ? [{ translateX: stroke.interpolate({ inputRange: [0, 1], outputRange: [-windowPx, 0] }) }] : [] },
    strokeContent: { width: windowPx, height: size, transform: stroke ? [{ translateX: stroke.interpolate({ inputRange: [0, 1], outputRange: [windowPx, 0] }) }] : [] },
    lights: entering
      ? [light(v.line, M.shineFrom, M.shineTo, reach)]
      : [light(v.loop, M.glintFrom, M.glintTo, reach, live), light(v.line, M.doneFrom, M.doneShineTo, reach)],
    pearl: {
      transform: [{
        scale: entering
          ? v.line.interpolate({ inputRange: [M.pearlFrom, M.pearlPeak, M.pearlTo], outputRange: [0, 1.3, 1], ...clamp })
          : Animated.add(1, Animated.add(Animated.multiply(Animated.multiply(beat, live), 0.26), v.line.interpolate({ inputRange: [M.doneFrom, M.doneFrom + 0.12, M.doneFrom + 0.34], outputRange: [0, 0.55, 0], ...clamp }))),
      }],
    },
    rings: entering
      ? [travel(v.line, M.ringFrom, 1), travel(v.loop, M.idleTravelFrom, 1, live)]
      : [travel(v.loop, 0, M.waitTravelTo, live), travelHalfPeriodLater(v.loop, M.waitTravelTo, live), travel(v.line, M.doneFrom, M.donePulseTo)],
  };
  return { unit, window, windowPx, v, styles };
}

/** `timeline`: the parent's own value for the one-off timeline, when it moves something of its own with the mark (LaunchIntro). */
function LogoMotion({ size, play, timeline, onSettled }: { size: number; play: LogoPlay; timeline?: Animated.Value; onSettled?: () => void }) {
  const reduceMotion = useReduceMotion();
  const settled = useRef(onSettled);
  settled.current = onSettled;
  const made = useRef<ReturnType<typeof build> | null>(null);
  if (!made.current) made.current = build(size, play === 'enter', timeline);
  const { unit, window, windowPx, v, styles } = made.current;

  useEffect(() => {
    const run = (value: Animated.Value, duration: number) => Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, ...native });
    const cycle = (value: Animated.Value, period: number) => Animated.loop(run(value, period));

    if (reduceMotion) {
      v.live.setValue(0);
      v.line.setValue(play === 'wait' ? 0 : 1);
      if (play !== 'wait') settled.current?.();
      return;
    }

    if (play === 'enter') {
      v.line.setValue(0); v.loop.setValue(0); v.live.setValue(1);
      const idle = cycle(v.loop, theme.motion.durations.livePulse);
      const entrance = run(v.line, LOGO_MOTION.enterTotal);
      // on a cold start the screen is still under the launch picture: the entrance waits until that clears
      const cancel = afterLaunchPicture(() => entrance.start(({ finished }) => { if (!finished) return; settled.current?.(); idle.start(); }));
      return () => { cancel(); entrance.stop(); idle.stop(); };
    }

    if (play === 'wait') {
      v.line.setValue(0); v.loop.setValue(0); v.beat.setValue(0); v.live.setValue(1);
      const loops = [cycle(v.beat, LOGO_MOTION.beatPeriod), cycle(v.loop, LOGO_MOTION.waitPeriod)];
      loops.forEach(l => l.start());
      return () => loops.forEach(l => l.stop());
    }

    // 'done': the loops were stopped where they stood; the timeline fades them, runs the light and sends the last ring
    const finale = run(v.line, LOGO_MOTION.doneTotal);
    finale.start(({ finished }) => { if (finished) settled.current?.(); });
    return () => finale.stop();
  }, [play, reduceMotion, v]);

  const bandWidth = 0.18 * size;
  const bandTop = -0.3 * size;
  const pearl = { left: (LOGO_PEARL.x - LOGO_PEARL.r) * unit, top: (LOGO_PEARL.y - LOGO_PEARL.r) * unit, width: LOGO_PEARL.r * 2 * unit, height: LOGO_PEARL.r * 2 * unit, borderRadius: LOGO_PEARL.r * unit };
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
    <Animated.View style={styles.strokeWindow}>
      <Animated.View style={styles.strokeContent}>
        <Svg width={windowPx} height={size} viewBox={`${window.x} 0 ${window.width} ${LOGO_BOX}`}><LogoGold /><Path d={LOGO_DRAGON} fill="url(#bls-gold)" /></Svg>
      </Animated.View>
    </Animated.View>
    {styles.lights.map((style, i) => (
      <Animated.View key={i} style={[{ position: 'absolute', left: (size - bandWidth) / 2, top: bandTop, width: bandWidth, height: size - bandTop * 2, overflow: 'hidden' }, style.band]}>
        <Animated.View style={[{ position: 'absolute', left: -(size - bandWidth) / 2, top: -bandTop, width: size, height: size }, style.copy]}>
          <Svg width={size} height={size} viewBox={`0 0 ${LOGO_BOX} ${LOGO_BOX}`}><Path d={LOGO_DRAGON} fill={LOGO_SHINE} /></Svg>
        </Animated.View>
      </Animated.View>
    ))}
    {styles.rings.map((style, i) => <Animated.View key={i} style={[{ position: 'absolute', ...pearl, borderWidth: Math.max(1, 0.5 * unit), borderColor: fresh.glow }, style]} />)}
    <Animated.View style={[{ position: 'absolute', ...pearl, backgroundColor: fresh.glow }, styles.pearl]} />
  </View>;
}

export default memo(LogoMotion);
