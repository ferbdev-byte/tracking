import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import LogoMotion from '../brand/LogoMotion';
import { afterLaunchPicture } from '../brand/launchState';
import { theme, fresh } from '../../theme';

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
const s = StyleSheet.create({
  hero: { gap: theme.spacing.sm, marginBottom: theme.spacing.xl, paddingTop: 120 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, marginBottom: theme.spacing.md },
  mark: { width: 52, height: 52, borderRadius: 14, backgroundColor: fresh.dock, alignItems: 'center', justifyContent: 'center', ...theme.shadows.elevated },
  wordmark: { ...theme.typography.routeTitle, fontSize: 18, color: fresh.ink },
  overline: { ...theme.typography.caption, color: fresh.inkMuted },
  title: { ...theme.typography.pageTitle, fontSize: 36, lineHeight: 44, color: fresh.ink },
  subtitle: { ...theme.typography.body, color: fresh.inkMuted },
});
