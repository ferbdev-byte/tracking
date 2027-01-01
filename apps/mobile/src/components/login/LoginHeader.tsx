import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import LogoMotion from '../brand/LogoMotion';
import { afterLaunchPicture } from '../brand/launchState';
import { theme, fresh, stateBlocks, UI_KIEU } from '../../theme';

// MS-058 / MS-162: brand row, overline, page title "Chào ngày mới." and one supporting line.
// Direction "C · Giấy & Mực": dark type on the paper ground, the dragon on an ink tile, in the brand row, never over the
// title. Opened straight here (no launch picture) the dragon plays Mở app; after the launch picture, which played it, it
// rests. It looks worried while the phone has no network (Mất mạng) and hops when touched.
export default function LoginHeader() {
  const [mode, setMode] = useState<'wait' | 'intro' | 'idle'>('wait');
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let waited = false;
    const cancel = afterLaunchPicture(() => setMode(waited ? 'idle' : 'intro'));
    waited = true;
    return cancel;
  }, []);
  useEffect(() => {
    // required here, not imported: the module needs its native side, which tests that render this header do not have
    const NetInfo = require('@react-native-community/netinfo').default;
    return NetInfo.addEventListener((st: { isConnected: boolean | null }) => setOnline(st.isConnected !== false));
  }, []);
  return <View style={s.hero}>
    <View style={s.brandRow}><View style={s.mark}>{mode !== 'wait' && <LogoMotion size={52} intro={mode === 'intro'} state={online ? 'idle' : 'offline'} tappable />}</View><Text style={s.wordmark}>BLS HUB</Text></View>
    <Text style={s.overline}>Không gian làm việc của bạn</Text>
    <Text accessibilityRole="header" style={s.title}>Chào ngày mới.</Text>
    <Text style={s.subtitle}>Một không gian cho mỗi ngày làm việc.</Text>
  </View>;
}
// B240b kiểu A: the header sits on Đăng nhập's cobalt field, so its words turn white and light lilac (4.5:1 on cobalt).
// B240c kiểu C: it is the forest sign at the top of Đăng nhập — white words, sage notes (7.6:1), the gold dragon straight on
// the forest (no tile), the title at the 46 px sign size.
// B270 kiểu D: it is the lime poster at the top of Đăng nhập — ink words and moss notes (the "before" block's, 6:1 on the
// lime, the same in the dark), the dragon on a round ink pearl.
const KIEU_C = UI_KIEU === 'c', KIEU_D = UI_KIEU === 'd', ON_DARK = UI_KIEU === 'a' || KIEU_C;
const ON = KIEU_D ? stateBlocks.before.on : ON_DARK ? fresh.onTeal : fresh.ink, ON_MUTED = KIEU_D ? stateBlocks.before.onMuted : ON_DARK ? fresh.onTealMuted : fresh.inkMuted;
const s = StyleSheet.create({
  hero: { gap: theme.spacing.sm, marginBottom: theme.spacing.xl, paddingTop: KIEU_C ? 88 : KIEU_D ? 72 : 120 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, marginBottom: theme.spacing.md },
  mark: KIEU_C ? { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }
    : KIEU_D ? { width: 52, height: 52, borderRadius: 26, backgroundColor: stateBlocks.before.on, alignItems: 'center', justifyContent: 'center' }
    : { width: 52, height: 52, borderRadius: 14, backgroundColor: fresh.dock, alignItems: 'center', justifyContent: 'center', ...theme.shadows.elevated },
  wordmark: { ...theme.typography.routeTitle, fontSize: KIEU_C ? 26 : KIEU_D ? 22 : 18, color: ON },
  overline: { ...theme.typography.caption, color: ON_MUTED },
  title: { ...theme.typography.pageTitle, fontSize: UI_KIEU === 'a' || KIEU_D ? 44 : KIEU_C ? 46 : 36, lineHeight: UI_KIEU === 'a' ? 50 : KIEU_C ? 56 : KIEU_D ? 52 : 44, color: ON },
  subtitle: { ...theme.typography.body, color: ON_MUTED },
});
