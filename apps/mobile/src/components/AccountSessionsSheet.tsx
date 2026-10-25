import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View, Pressable } from 'react-native';
import Sheet from './ui/Sheet';
import { AccountSession, readAccountSessions, revokeAccountSession } from '../services/AccountSessions';
import { getDeveloperGeneration } from '../services/DeveloperAccessState';
import { logout } from '../services/SyncService';
import { theme } from '../theme';

export default function AccountSessionsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [rows, setRows] = useState<AccountSession[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  async function load() {
    const current = ++request.current, generation = getDeveloperGeneration();
    setBusy(true); setError('');
    try {
      const data = await readAccountSessions();
      if (request.current === current && generation === getDeveloperGeneration()) setRows(data);
    } catch { if (request.current === current) setError('Chưa tải được phiên. Kiểm tra mạng hoặc cập nhật server rồi thử lại.'); }
    finally { if (request.current === current) setBusy(false); }
  }
  useEffect(() => {
    if (visible) { setRows([]); void load(); }
    return () => { request.current++; };
  }, [visible]);
  function revoke(row: AccountSession) {
    Alert.alert('Đăng xuất phiên này?', `${row.deviceLabel}. Những thiết bị khác vẫn giữ đăng nhập.`, [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: () => {
        const generation = getDeveloperGeneration();
        setBusy(true);
        void (async () => {
          try {
            await revokeAccountSession(row.id);
            if (generation !== getDeveloperGeneration()) return;
            if (row.isCurrent) { onClose(); await logout(); } else await load();
          } catch { setError('Chưa xác nhận thu hồi. Hãy tải lại trước khi thử tiếp.'); }
          finally { setBusy(false); }
        })();
      } },
    ]);
  }
  return <Sheet visible={visible} onClose={onClose} title="Thiết bị & phiên đăng nhập">
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
      <Text style={{ color: theme.colors.textSecondary }}>Chỉ hiển thị phiên của bạn, tối đa 50 phiên còn hạn. Thiết bị cũ xuất hiện sau khi kết nối lại; tên thiết bị chỉ để nhận biết, không phải xác minh danh tính.</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void load()}><Text style={{ color: theme.colors.primary }}>Tải lại danh sách</Text></Pressable>
      {busy && <ActivityIndicator color={theme.colors.primary} />}
      {!!error && <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>{error}</Text>}
      {!busy && !error && !rows.length && <Text style={{ color: theme.colors.textSecondary }}>Chưa có phiên được ghi nhận.</Text>}
      {rows.map(row => <View key={row.id} style={{ padding: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, gap: 8 }}>
        <Text style={{ color: theme.colors.textPrimary, fontWeight: '700' }}>{row.deviceLabel}{row.isCurrent ? ' · Máy này' : ''}</Text>
        <Text style={{ color: theme.colors.textSecondary }}>Ghi nhận: {new Date(row.createdAt).toLocaleString('vi-VN')}{'\n'}Hoạt động gần nhất: {new Date(row.lastSeenAt).toLocaleString('vi-VN')}</Text>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => revoke(row)} style={{ paddingVertical: 10 }}><Text style={{ color: theme.colors.danger }}>Đăng xuất phiên này</Text></Pressable>
      </View>)}
    </ScrollView>
  </Sheet>;
}
