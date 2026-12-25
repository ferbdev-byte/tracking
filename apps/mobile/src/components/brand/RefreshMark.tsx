import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fresh, theme } from '../../theme';
import { LOADED_MS } from './dragon';
import LogoMotion from './LogoMotion';

/** The disc covers Android's pull-to-refresh spinner: a 40 dp circle that rests 24 dp below the top of the list. */
export const REFRESH_DISC = 48;
const REFRESH_TOP = 20;

/**
 * Kéo để tải lại: while the screen reloads, the dragon spins its pearl (Đang tải) on an ink disc over the spinner; when
 * done it puts the pearl back (Tải xong) and the disc fades. For a list that starts under the status bar (Hôm nay).
 */
export default function RefreshMark({ refreshing }: { refreshing: boolean }) {
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState(refreshing);
  const [fade] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (refreshing) { fade.setValue(1); setShown(true); return; }
    if (!shown) return;
    const run = Animated.sequence([Animated.delay(LOADED_MS), Animated.timing(fade, { toValue: 0, duration: 200, useNativeDriver: true })]);
    run.start(({ finished }) => { if (finished) setShown(false); });
    return () => run.stop();
  }, [refreshing, shown, fade]);
  if (!shown) return null;
  return (
    <Animated.View pointerEvents="none" style={[s.disc, { top: insets.top + REFRESH_TOP, opacity: fade }]}>
      <LogoMotion size={REFRESH_DISC} state={refreshing ? 'loading' : 'idle'} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  disc: {
    position: 'absolute', alignSelf: 'center', zIndex: 5, width: REFRESH_DISC, height: REFRESH_DISC, borderRadius: REFRESH_DISC / 2,
    backgroundColor: fresh.dock, overflow: 'hidden', ...theme.shadows.elevated,
  },
});
