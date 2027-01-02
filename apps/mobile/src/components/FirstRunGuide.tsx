import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { theme, UI_KIEU } from '../theme';
import { Button, Sheet } from './ui';
import { guidePages } from '../utils/screenGuides';

// B116 app cho người mới: a one-minute tour the first time a person opens the app on this phone, pages by role. "Bỏ qua"
// (or closing the sheet) ends it for good; Tôi › Xem lại hướng dẫn opens it again.
export const guideSeenKey = (userId: string) => `guide_seen_v1:${userId}`;
let opener: (() => void) | null = null;
export function openFirstRunGuide() { opener?.(); }

export default function FirstRunGuide() {
  const [user, setUser] = useState<{ id: string; role?: string } | null>(null);
  const [page, setPage] = useState(-1);
  useEffect(() => {
    let alive = true;
    opener = () => setPage(0);
    (async () => {
      try {
        const u = JSON.parse(await AsyncStorage.getItem('user') || 'null');
        if (!alive || typeof u?.id !== 'string') return;
        setUser(u);
        if (await AsyncStorage.getItem(guideSeenKey(u.id)) !== '1' && alive) setPage(0);
      } catch { /* no tour rather than a broken start */ }
    })();
    return () => { alive = false; opener = null; };
  }, []);

  if (page < 0) return null;
  const pages = guidePages(user?.role);
  const p = pages[Math.min(page, pages.length - 1)];
  const last = page >= pages.length - 1;
  const close = () => {
    setPage(-1);
    if (user) AsyncStorage.setItem(guideSeenKey(user.id), '1').catch(() => {});
  };
  return (
    <Sheet visible onClose={close} title={p.title} closeLabel="Bỏ qua hướng dẫn">
      <Text style={s.count}>Hướng dẫn 1 phút · {page + 1}/{pages.length}</Text>
      {p.lines.map(line => <Text key={line} style={s.line}>{line}</Text>)}
      <View style={s.actions}>
        {last ? null : <Button variant="ghost" title="Bỏ qua" onPress={close} style={s.skip} />}
        <Button title={last ? 'Bắt đầu dùng' : 'Tiếp'} onPress={() => (last ? close() : setPage(page + 1))} style={s.next} pearl={UI_KIEU === 'd'} />
      </View>
    </Sheet>
  );
}

const c = theme.colors;
const s = StyleSheet.create({
  count: { ...theme.typography.caption, color: c.inkMuted, marginBottom: theme.spacing.sm },
  line: { ...theme.typography.bodyLg, color: c.ink, marginBottom: theme.spacing.sm },
  actions: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.md },
  skip: { flex: 1 },
  next: { flex: 2 },
});
