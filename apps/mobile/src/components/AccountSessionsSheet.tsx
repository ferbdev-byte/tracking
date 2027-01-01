import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { Button, Sheet, StateView } from './ui';
import { AccountSession, readAccountSessions, revokeAccountSession } from '../services/AccountSessions';
import { getDeveloperGeneration } from '../services/DeveloperAccessState';
import { logout } from '../services/SyncService';
import { theme, UI_KIEU } from '../theme';

// Kiểu D · Vòng Ngọc (B270-3): the sheet's ground is white, so each session is a mist card with no outline
const KIEU_D = UI_KIEU === 'd';

export default function AccountSessionsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [rows, setRows] = useState<AccountSession[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const request = useRef(0);
  async function load() {
    const current = ++request.current, generation = getDeveloperGeneration();
    setBusy(true); setError(''); setConfirming(null);
    try {
      const data = await readAccountSessions();
      if (request.current === current && generation === getDeveloperGeneration()) setRows(data);
    } catch { if (request.current === current) setError('Chưa tải được phiên. Kiểm tra mạng rồi thử lại.'); }
    finally { if (request.current === current) setBusy(false); }
  }
  useEffect(() => {
    if (visible) { setRows([]); void load(); }
    return () => { request.current++; };
  }, [visible]);
  // Inline confirmation replaces the old Alert (MS-115); revoking this device returns to Đăng nhập.
  function revoke(row: AccountSession) {
    const generation = getDeveloperGeneration();
    setConfirming(null); setBusy(true);
    void (async () => {
      try {
        await revokeAccountSession(row.id);
        if (generation !== getDeveloperGeneration()) return;
        if (row.isCurrent) { onClose(); await logout(); } else await load();
      } catch { setError('Chưa xác nhận thu hồi. Hãy tải lại trước khi thử tiếp.'); }
      finally { setBusy(false); }
    })();
  }
  const loading = busy && !rows.length && !error;
  return <Sheet visible={visible} onClose={onClose} title="Thiết bị & phiên đăng nhập" closeLabel="Đóng phiên đăng nhập">
    <ScrollView contentContainerStyle={s.body}>
      <Text style={s.muted}>Chỉ hiển thị phiên của bạn, tối đa 50 phiên còn hạn. Thiết bị cũ xuất hiện sau khi kết nối lại; tên thiết bị chỉ để nhận biết, không phải xác minh danh tính.</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void load()} style={s.link}><Text style={s.linkText}>Tải lại danh sách</Text></Pressable>
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {loading && <StateView kind="loading" title="Đang tải phiên..." skeletonRows={2} />}
      {!busy && !error && !rows.length && <StateView kind="empty" title="Chưa có phiên được ghi nhận." />}
      {rows.map(row => <View key={row.id} style={s.card}>
        <Text style={s.title}>{row.deviceLabel}{row.isCurrent ? <Text style={s.current}> · Máy này</Text> : null}</Text>
        <Text style={s.muted}>Ghi nhận: {new Date(row.createdAt).toLocaleString('vi-VN')}</Text>
        <Text style={s.muted}>Hoạt động gần nhất: {new Date(row.lastSeenAt).toLocaleString('vi-VN')}</Text>
        {confirming === row.id ? <View style={s.confirm} accessibilityRole="alert" accessibilityLabel="Đăng xuất phiên này?">
          <Text style={s.title}>Đăng xuất phiên này?</Text>
          <Text style={s.muted}>{row.deviceLabel}. {row.isCurrent ? 'Đây là máy đang dùng: bạn sẽ về màn Đăng nhập.' : 'Những thiết bị khác vẫn giữ đăng nhập.'}</Text>
          <View style={s.pair}>
            <Button variant="secondary" title="Hủy" onPress={() => setConfirming(null)} style={s.half} />
            <Button variant="danger" title="Đăng xuất" accessibilityLabel={`Đăng xuất ${row.deviceLabel}`} disabled={busy} onPress={() => revoke(row)} style={s.half} />
          </View>
        </View> : <Button variant="danger" size="sm" title="Đăng xuất phiên này" disabled={busy} onPress={() => setConfirming(row.id)} style={s.start} />}
      </View>)}
    </ScrollView>
  </Sheet>;
}
const c = theme.colors;
const s = StyleSheet.create({
  body: { gap: theme.spacing.s3, paddingBottom: theme.spacing.md },
  muted: { ...theme.typography.body, color: c.inkMuted },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { ...theme.typography.bodyStrong, color: c.navy },
  error: { ...theme.typography.body, color: c.dangerText, backgroundColor: c.dangerTint, padding: theme.spacing.s3, borderRadius: theme.radius.control },
  card: KIEU_D ? { padding: theme.spacing.md, borderRadius: theme.radius.card, backgroundColor: c.surface, gap: 6 }
    : { padding: theme.spacing.s3, borderRadius: theme.radius.card, borderWidth: 1, borderColor: c.line, gap: 6 },
  title: { ...theme.typography.bodyStrong, color: c.ink },
  current: { color: c.navy },
  confirm: { padding: KIEU_D ? theme.spacing.s3 : 10, borderRadius: KIEU_D ? 16 : theme.radius.control, backgroundColor: KIEU_D ? c.canvas : c.surfaceSunken, gap: theme.spacing.sm },
  pair: { flexDirection: 'row', gap: theme.spacing.sm },
  half: { flex: 1 },
  start: { alignSelf: 'flex-start' },
});
