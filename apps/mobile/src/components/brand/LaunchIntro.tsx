import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { fresh } from '../../theme';
import LogoMotion, { LOGO_MOTION } from './LogoMotion';
import { launchPictureLeaving, launchPictureShown } from './launchState';

/** Shortest time the launch picture stays up, so a fast start does not flash it. */
export const LAUNCH_MIN_MS = 600;
/** Frames the screen must draw after the first screen is mounted before the mark plays its last move. */
export const LAUNCH_SETTLE_FRAMES = 4;
/** Last resort: this long after the app is ready the picture leaves, whatever became of the frames or of the last move. */
export const LAUNCH_GIVE_UP_MS = 5000;
/** The ink disc the mark sits on; app.config.js gives the system splash image the same width, so one hands over to the other. */
export const LAUNCH_DISC_SIZE = 112;
/** Size of the mark inside the disc (scripts/generate-mobile-brand.cjs draws the splash image in the same proportion). */
export const LAUNCH_MARK_SIZE = 76;

/**
 * The app's first picture after the system splash: the mark on its ink disc, on the app's paper ground, alive while
 * the app starts (storage upgrade, session check). Then a light runs over the dragon, the pearl flashes and the
 * picture fades into the first screen. It does not hold the app back: the first screen mounts underneath as soon as
 * boot is ready and takes touches while this fades.
 *
 * The last move (light, flash, last ring, this picture fading) is one native timeline shared with the mark, so nothing
 * in it waits on JS. It starts once the first screen has been mounted and the screen has drawn a few frames again:
 * mounting stalls drawing for a moment, and a move started inside that stall would be skipped rather than seen.
 */
export default function LaunchIntro({ ready, onShown, onDone }: { ready: boolean; onShown?: () => void; onDone: () => void }) {
  const [held, setHeld] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  // the timeline, this picture's own fade on it and the callback are made once: a re-render must not swap animated nodes
  const made = useRef<{ line: Animated.Value; fade: object; leave: () => void } | null>(null);
  if (!made.current) {
    const line = new Animated.Value(0);
    const leaving = line.interpolate({ inputRange: [LOGO_MOTION.leaveFrom, 1], outputRange: [0, 1], extrapolate: 'clamp' });
    made.current = {
      line,
      fade: { opacity: leaving.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ scale: leaving.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }] },
      leave: () => done.current(),
    };
  }
  const { line, fade, leave } = made.current;
  useEffect(() => {
    const timer = setTimeout(() => setHeld(true), LAUNCH_MIN_MS);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!ready) return;
    // The first screen mounts in the commit that makes `ready` true; this runs after it. A frame callback only comes
    // when the screen draws, so counting frames waits out the stall however long it is on this phone.
    let frame = 0;
    let left = LAUNCH_SETTLE_FRAMES;
    const tick = () => { left -= 1; if (left <= 0) setDrawn(true); else frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  const finishing = ready && drawn && held;
  // The picture covers the whole app, so it can never be left up: if the frames or the last move do not come, it still
  // leaves, and the app (clocking in above all) can be used.
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(leave, LAUNCH_GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [ready, leave]);
  // Entrances on the first screen (the mark on Đăng nhập) wait for this picture: they start so that the dragon sweeps
  // in just as the picture begins to clear. Unmounting releases them too, so nothing can be left waiting.
  useEffect(() => { launchPictureShown(); return launchPictureLeaving; }, []);
  useEffect(() => {
    if (!finishing) return;
    const timer = setTimeout(launchPictureLeaving, LOGO_MOTION.doneTotal * LOGO_MOTION.leaveFrom - LOGO_MOTION.enterTotal * LOGO_MOTION.wipeFrom);
    return () => clearTimeout(timer);
  }, [finishing]);
  return (
    <Animated.View onLayout={onShown} pointerEvents={finishing ? 'none' : 'auto'} accessible accessibilityRole="progressbar" accessibilityLabel="Đang khởi động BLS HUB…"
      style={[StyleSheet.absoluteFill, s.screen, fade]}>
      <View style={s.disc}>
        <LogoMotion size={LAUNCH_MARK_SIZE} play={finishing ? 'done' : 'wait'} timeline={line} onSettled={finishing ? leave : undefined} />
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  screen: { zIndex: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: fresh.ground },
  disc: { width: LAUNCH_DISC_SIZE, height: LAUNCH_DISC_SIZE, borderRadius: LAUNCH_DISC_SIZE / 2, backgroundColor: fresh.dock, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
