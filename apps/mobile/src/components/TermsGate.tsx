import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ShieldCheck } from 'lucide-react-native';
import { getAuthToken } from '../services/TokenStorage';
import { logout, stopSyncInterval } from '../services/SyncService';
import { stopBackgroundTracking } from '../services/BackgroundTasks';
import { stopHeartbeatService } from '../services/HeartbeatService';
import { disconnectSocket } from '../services/SocketClient';
import { acceptTerms, hasTermsReceipt, loadTerms, TermsDocument } from '../services/TermsService';

async function pauseUntilConsent() {
  stopHeartbeatService(); stopSyncInterval(); disconnectSocket();
  await stopBackgroundTracking();
}

export default function TermsGate({ children }: { children: React.ReactNode }) {
  const [document, setDocument] = useState<TermsDocument | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const owner = useRef<{ token: string; userId: string } | null>(null);
  const alive = useRef(false);
  const submitting = useRef(false);
  useEffect(() => {
    let active = true; alive.current = true;
    const load = async () => {
      setBusy(true); setError(''); setChecked(false); setAllowed(false); owner.current = null;
      const requestToken = await getAuthToken();
      try {
        const token = requestToken;
        const user = JSON.parse(await AsyncStorage.getItem('user') || 'null');
        if (!token || typeof user?.id !== 'string') throw new Error('NO_ACCOUNT');
        const terms = await loadTerms(token, user.id);
        if (!active || await getAuthToken() !== token) return;
        owner.current = { token, userId: user.id };
        const accepted = hasTermsReceipt(terms, user.id);
        if (!accepted) await pauseUntilConsent();
        if (!active || await getAuthToken() !== token) return;
        setDocument(terms); setAllowed(accepted);
      } catch { if (active && await getAuthToken() === requestToken) { await pauseUntilConsent(); if (active) setError('Chưa tải được điều khoản. Hãy kết nối mạng và thử lại.'); } }
      finally { if (active) setBusy(false); }
    };
    void load();
    return () => { active = false; alive.current = false; owner.current = null; };
  }, [attempt]);
  const confirm = async () => {
    const account = owner.current;
    if (!checked || !account || !document || submitting.current) return;
    submitting.current = true; setBusy(true); setError('');
    try {
      if (await getAuthToken() !== account.token) throw new Error('ACCOUNT_CHANGED');
      const receipt = await acceptTerms(account.token, account.userId, document.version);
      if (!alive.current || owner.current !== account || await getAuthToken() !== account.token) return;
      setAllowed(hasTermsReceipt(receipt, account.userId));
    } catch { if (alive.current) setError('Chưa lưu được xác nhận. Bạn chưa được mở khóa; vui lòng thử lại.'); }
    finally { submitting.current = false; if (alive.current) setBusy(false); }
  };
  if (allowed) return <>{children}</>;
  return <SafeAreaView style={s.root}>
    <ScrollView contentContainerStyle={s.content}>
      <View style={s.icon}><ShieldCheck color="#FF986A" size={28} /></View>
      <Text style={s.eyebrow}>FIELDPULSE / QUYỀN RIÊNG TƯ</Text>
      <Text accessibilityRole="header" style={s.title}>Minh bạch trước.{ '\n' }Đồng hành sau.</Text>
      <Text style={s.intro}>Điều khoản sử dụng & thông báo xử lý dữ liệu cá nhân. Vui lòng đọc trước khi tiếp tục.</Text>
      {document?.sections.map(section => <View key={section.title} style={s.section}><Text accessibilityRole="header" style={s.heading}>{section.title}</Text><Text style={s.body}>{section.body}</Text></View>)}
      {document && <Text style={s.version}>Phiên bản {document.version} · Xác nhận được lưu theo tài khoản trên máy chủ.</Text>}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {document && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked, disabled: busy }} accessibilityLabel="Tôi đã đọc và đồng ý với điều khoản và phạm vi xử lý dữ liệu" disabled={busy} onPress={() => setChecked(value => !value)} style={s.checkRow}><View style={[s.check, checked && s.selected]}><Text style={s.checkText}>{checked ? '✓' : ''}</Text></View><Text style={s.checkLabel}>Tôi đã đọc, hiểu và đồng ý với điều khoản cùng phạm vi xử lý dữ liệu nêu trên.</Text></Pressable>}
      {document ? <Pressable accessibilityRole="button" disabled={!checked || busy} accessibilityState={{ disabled: !checked || busy }} onPress={() => void confirm()} style={[s.primary, (!checked || busy) && s.disabled]}><Text style={s.primaryText}>{busy ? 'Đang lưu xác nhận…' : 'Đồng ý và tiếp tục'}</Text></Pressable> : <Pressable accessibilityRole="button" disabled={busy} onPress={() => setAttempt(value => value + 1)} style={s.primary}>{busy ? <ActivityIndicator color="#10151D" /> : <Text style={s.primaryText}>Thử tải lại điều khoản</Text>}</Pressable>}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void logout()} style={s.secondary}><Text style={s.body}>Không đồng ý · Đăng xuất</Text></Pressable>
    </ScrollView>
  </SafeAreaView>;
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0E1119' }, content: { padding: 24, paddingBottom: 40, maxWidth: 680, width: '100%', alignSelf: 'center' },
  icon: { width: 60, height: 60, borderRadius: 20, backgroundColor: '#FF986A18', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  eyebrow: { color: '#FF986A', fontSize: 10, letterSpacing: 2, marginBottom: 12 }, title: { color: '#F7F8FC', fontSize: 32, fontWeight: '700', lineHeight: 39, letterSpacing: -1 },
  intro: { color: '#ABB5C6', fontSize: 14, lineHeight: 23, marginTop: 14, marginBottom: 26 }, section: { marginBottom: 22 }, heading: { color: '#F7F8FC', fontSize: 16, fontWeight: '600', marginBottom: 9 }, body: { color: '#BCC5D3', fontSize: 14, lineHeight: 23 }, version: { color: '#9DA9BA', fontSize: 11, lineHeight: 18, marginBottom: 16 },
  error: { color: '#FFB4AB', fontSize: 13, lineHeight: 21, marginBottom: 16 }, checkRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 18 }, check: { width: 25, height: 25, borderWidth: 1, borderColor: '#7F8BA0', borderRadius: 7, alignItems: 'center', justifyContent: 'center' }, selected: { backgroundColor: '#FF986A', borderColor: '#FF986A' }, checkText: { fontSize: 18, fontWeight: '700', color: '#10151D' }, checkLabel: { flex: 1, color: '#E8EBF2', fontSize: 14, lineHeight: 23 }, primary: { minHeight: 54, backgroundColor: '#FF986A', borderRadius: 16, alignItems: 'center', justifyContent: 'center', padding: 14 }, primaryText: { color: '#10151D', fontWeight: '700', fontSize: 15 }, disabled: { opacity: .4 }, secondary: { padding: 18, alignItems: 'center' },
});
