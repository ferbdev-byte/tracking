import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { FRESH } from '../../theme';
import { useReduceMotion } from '../../theme/motion';
import { DRAGON_FIT, INTRO_CAUGHT_MS, INTRO_MS, LOADED_MS } from './dragon';
import LogoMotion from './LogoMotion';
import { launchPictureLeaving, launchPictureShown } from './launchState';

/** Shortest time the launch picture stays up under Giảm chuyển động (no entrance to wait for), so a fast start does not flash it. */
export const LAUNCH_MIN_MS = 600;
/** Frames the screen must draw after the first screen is mounted before the picture leaves. */
export const LAUNCH_SETTLE_FRAMES = 4;
/** Last resort: this long after the app is ready the picture is gone, whatever became of the frames or of the fade. */
export const LAUNCH_GIVE_UP_MS = 5000;
/** The ink disc the dragon sits on; app.config.js gives the system splash image the same width, so one hands over to the other. */
export const LAUNCH_DISC_SIZE = 112;
/** The dragon's box: assets/splash-icon.png draws the 1024 box at 0.996 of the disc, LogoMotion at DRAGON_FIT of its box. */
export const LAUNCH_MARK_SIZE = Math.round((LAUNCH_DISC_SIZE * 0.996) / DRAGON_FIT);
/** The picture's fade into the first screen. */
export const LAUNCH_FADE_MS = 300;

/**
 * The app's first picture after the system splash: the dragon on its ink disc, on the app's paper ground. It plays Mở app
 * (coils in, catches the pearl, the pearl lights). A start slower than that turns into Đang tải (the pearl circles inside
 * the coil); once ready the pearl goes back to the mouth (Tải xong). Then the picture fades into the first screen. It
 * does not hold the app back: the first screen mounts underneath as soon as boot is ready and takes touches while this fades.
 */
export default function LaunchIntro({ ready, onShown, onDone }: { ready: boolean; onShown?: () => void; onDone: () => void }) {
  const reduce = useReduceMotion();
  const [held, setHeld] = useState(false);
  const [late, setLate] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [fade] = useState(() => new Animated.Value(1));
  const done = useRef(onDone);
  done.current = onDone;
  // the pearl is caught and lit before the picture may go
  useEffect(() => {
    const timer = setTimeout(() => setHeld(true), reduce ? LAUNCH_MIN_MS : INTRO_CAUGHT_MS);
    return () => clearTimeout(timer);
  }, [reduce]);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setLate(true), INTRO_MS);
    return () => clearTimeout(timer);
  }, [ready]);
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
  useEffect(() => {
    if (!ready || !drawn || !held || leaving) return;
    const timer = setTimeout(() => setLeaving(true), late ? LOADED_MS : 0);
    return () => clearTimeout(timer);
  }, [ready, drawn, held, late, leaving]);
  useEffect(() => {
    if (!leaving) return;
    launchPictureLeaving();
    const run = Animated.timing(fade, { toValue: 0, duration: LAUNCH_FADE_MS, useNativeDriver: true });
    run.start(({ finished }) => { if (finished) done.current(); });
    return () => run.stop();
  }, [leaving, fade]);
  // The picture covers the whole app, so it can never be left up: if the frames or the fade do not come, it still
  // leaves, and the app (clocking in above all) can be used.
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => done.current(), LAUNCH_GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [ready]);
  // Entrances on the first screen (the dragon on Đăng nhập) wait for this picture to start clearing. Unmounting
  // releases them too, so nothing can be left waiting.
  useEffect(() => { launchPictureShown(); return launchPictureLeaving; }, []);
  return (
    <Animated.View onLayout={onShown} pointerEvents={leaving ? 'none' : 'auto'} accessible accessibilityRole="progressbar" accessibilityLabel="Đang khởi động BLS HUB…"
      style={[StyleSheet.absoluteFill, s.screen, { opacity: fade }]}>
      <View style={s.disc}>
        <LogoMotion size={LAUNCH_MARK_SIZE} intro state={late && !ready ? 'loading' : 'idle'} />
      </View>
    </Animated.View>
  );
}

// B240d: the system splash before this picture is built into the APK (app.config.js) as the y2 logo's ink disc on paper, so
// the picture keeps those colours whatever look the app ships (kiểu C's forest would jump at the handover).
const LOGO = FRESH['hien-tai'];
const s = StyleSheet.create({
  screen: { zIndex: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: LOGO.ground },
  disc: { width: LAUNCH_DISC_SIZE, height: LAUNCH_DISC_SIZE, borderRadius: LAUNCH_DISC_SIZE / 2, backgroundColor: LOGO.dock, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
