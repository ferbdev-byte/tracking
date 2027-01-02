import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ArrowRight, ShieldCheck } from 'lucide-react-native';
import { getAuthToken } from '../services/TokenStorage';
import { logout, stopSyncInterval } from '../services/SyncService';
import { stopBackgroundTracking } from '../services/BackgroundTasks';
import { stopHeartbeatService } from '../services/HeartbeatService';
import { disconnectSocket } from '../services/SocketClient';
import { acceptTerms, hasTermsReceipt, loadTerms, TermsDocument } from '../services/TermsService';
import { theme, TOI, UI_KIEU, UI_HUONG, bloomLook } from '../theme';

const LOAD_ERROR = 'Chưa tải được điều khoản. Hãy kết nối mạng và thử lại.';
const SESSION_ERROR = 'Phiên đăng nhập không còn hiệu lực. Vui lòng đăng nhập lại.';
/** No stored account, or the server refused the session: the cached receipt is never used (MS-056). */
function loadError(error: any) {
  const status = error?.response?.status;
  return error?.message === 'NO_ACCOUNT' || status === 401 || status === 403 ? SESSION_ERROR : LOAD_ERROR;
}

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
      } catch (failure) { if (active && await getAuthToken() === requestToken) { await pauseUntilConsent(); if (active) setError(loadError(failure)); } }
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
  const loading = busy && !document;
  // the words of the consent button: its only child outside kiểu D (tests find the button by them)
  const agree = <Text style={s.primaryText}>{busy ? 'Đang lưu xác nhận…' : 'Đồng ý và tiếp tục'}</Text>;
  return <SafeAreaView style={s.root}>
    <StatusBar style={TOI ? 'light' : 'dark'} />
    <ScrollView contentContainerStyle={s.content}>
      <View style={s.card}>
        <View style={s.head}>
          {BLOOM && <View pointerEvents="none" style={s.blob} />}
          <View style={s.brand}><ShieldCheck color={BLOOM ? bloomLook.hue.violet.on : theme.colors.navy} size={20} /><Text style={s.eyebrow}>BLS HUB · Quyền riêng tư</Text></View>
          <Text accessibilityRole="header" style={s.title}>Minh bạch trước.{'\n'}Đồng hành sau.</Text>
          <Text style={s.intro}>Điều khoản sử dụng & thông báo xử lý dữ liệu cá nhân. Vui lòng đọc trước khi tiếp tục.</Text>
        </View>
        {loading && <View accessible accessibilityRole="progressbar" accessibilityLabel="Đang tải điều khoản…" accessibilityState={{ busy: true }} style={s.block}>
          <Text style={s.body}>Đang tải điều khoản…</Text>
          {['60%', '95%', '85%', '50%'].map(width => <View key={width} style={[s.skeleton, { width: width as `${number}%` }]} />)}
        </View>}
        {!document && !loading && <View style={s.block}>
          {!!error && <Text accessibilityRole="alert" style={s.alert}>{error}</Text>}
          <Pressable accessibilityRole="button" onPress={() => setAttempt(value => value + 1)} style={[s.button, s.primary]}><Text style={s.primaryText}>Thử tải lại điều khoản</Text></Pressable>
        </View>}
        {document && document.sections.map(section => <View key={section.title} style={s.section}><Text accessibilityRole="header" style={s.heading}>{section.title}</Text><Text style={s.body}>{section.body}</Text></View>)}
        {document && <View style={s.footer}>
          <Text style={s.note}>Phiên bản {document.version} · Xác nhận được lưu theo tài khoản trên máy chủ.</Text>
          {!!error && <Text accessibilityRole="alert" style={s.alert}>{error}</Text>}
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked, disabled: busy }} accessibilityLabel="Tôi đã đọc và đồng ý với điều khoản và phạm vi xử lý dữ liệu" disabled={busy} onPress={() => setChecked(value => !value)} style={s.checkRow}><View style={[s.check, checked && s.selected]}><Text style={s.checkText}>{checked ? '✓' : ''}</Text></View><Text style={s.checkLabel}>Tôi đã đọc, hiểu và đồng ý với điều khoản cùng phạm vi xử lý dữ liệu nêu trên.</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={!checked || busy} accessibilityState={{ disabled: !checked || busy, busy }} onPress={() => void confirm()} style={[s.button, s.primary, (!checked || busy) && s.disabled]}>{D ? <><View style={s.pearl}><ArrowRight color={c.onPearl} size={24} strokeWidth={2.4} /></View>{agree}</> : agree}</Pressable>
        </View>}
        <View style={s.block}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void logout()} style={[s.button, s.danger]}><Text style={s.dangerText}>Không đồng ý · Đăng xuất</Text></Pressable>
          <Text style={s.note}>Khi chưa đồng ý: chấm công, GPS, đồng bộ, tín hiệu báo máy còn chạy và thông báo đẩy đều chưa chạy.</Text>
        </View>
      </View>
    </ScrollView>
  </SafeAreaView>;
}
const c = theme.colors;
// Đề xuất B240c kiểu C: the outdoor type and shapes — the 40 px sign title, reading text at 16 (the brief's floor; the other
// looks keep 14), 2 px edges and 56 px buttons. Only read in kiểu C (tests load this file with a colours-only theme).
const outdoor = UI_KIEU === 'c' ? (() => {
  const t = theme.typography;
  return {
    card: { backgroundColor: c.surface, borderRadius: theme.radius.card, overflow: 'hidden' as const },
    eyebrow: { ...t.captionBold, color: c.navy }, title: { ...t.pageTitle, color: c.ink }, intro: { ...t.body, color: c.inkMuted },
    heading: { ...t.bodyStrong, color: c.ink }, body: { ...t.body, color: c.inkMuted }, note: { ...t.caption, color: c.inkMuted },
    alert: { ...t.body, color: c.dangerText, backgroundColor: c.dangerTint, padding: 12, borderRadius: 12 },
    check: { width: 26, height: 26, borderWidth: 2, borderColor: c.borderControl, borderRadius: 8, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: c.surface },
    checkText: { ...t.bodyStrong, color: c.onNavy }, checkLabel: { ...t.body, flex: 1, color: c.ink },
    button: { minHeight: 56, borderRadius: theme.radius.control, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 16, borderWidth: 2 },
    primaryText: { ...t.bodyStrong, color: c.onNavy }, dangerText: { ...t.bodyStrong, color: c.dangerText },
  };
})() : null;
// Kiểu D · Vòng Ngọc (B270): one mist card with no lines (the sections are spaced, not ruled), the consent box a white
// inset, round-ended buttons and the pearl on "Đồng ý và tiếp tục". Only read in kiểu D, as `outdoor` is in kiểu C.
const D = UI_KIEU === 'd';
const vongNgoc = D ? (() => {
  const t = theme.typography, r = theme.radius;
  return {
    card: { backgroundColor: c.surface, borderRadius: r.card, overflow: 'hidden' as const },
    head: { padding: 20, gap: 8 }, eyebrow: { ...t.captionBold, color: c.navy }, title: { ...t.pageTitle, color: c.ink }, intro: { ...t.body, color: c.inkMuted },
    block: { paddingHorizontal: 20, paddingVertical: 16, gap: 10 }, section: { paddingHorizontal: 20, paddingVertical: 10, gap: 4 },
    heading: { ...t.bodyStrong, color: c.ink }, body: { ...t.body, color: c.inkMuted }, note: { ...t.caption, color: c.inkMuted },
    footer: { margin: 12, padding: 16, gap: 12, backgroundColor: c.canvas, borderRadius: r.tile },
    alert: { ...t.body, color: c.dangerText, backgroundColor: c.dangerTint, padding: 12, borderRadius: 16 },
    check: { width: 26, height: 26, borderWidth: 2, borderColor: c.borderControl, borderRadius: 8, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: c.surface },
    checkText: { ...t.bodyStrong, color: c.onNavy }, checkLabel: { ...t.body, flex: 1, color: c.ink },
    button: { minHeight: 64, borderRadius: 32, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 20 },
    danger: { backgroundColor: c.dangerTint }, primaryText: { ...t.bodyStrong, color: c.onNavy }, dangerText: { ...t.bodyStrong, color: c.dangerText },
    pearl: { position: 'absolute' as const, left: 6, top: 6, width: 52, height: 52, borderRadius: 26, backgroundColor: c.pearl, alignItems: 'center' as const, justifyContent: 'center' as const },
  };
})() : null;
// Hướng H (chosen 02/01/2027 01:45): the head is the violet field, white words over a pale round shape; the rest is kiểu D's
const BLOOM = D && UI_HUONG === 'h';
const bloomHead = BLOOM ? (() => {
  const t = theme.typography, v = bloomLook.hue.violet;
  return {
    head: { padding: 24, paddingTop: 28, gap: 10, backgroundColor: v.bg, overflow: 'hidden' as const },
    eyebrow: { ...t.captionBold, color: v.mute }, title: { ...t.pageTitle, color: v.on }, intro: { ...t.body, color: v.mute },
    blob: { position: 'absolute' as const, right: -60, top: -70, width: 200, height: 200, borderRadius: 100, backgroundColor: v.shape },
  };
})() : null;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.canvas }, content: { padding: 16, paddingBottom: 32, maxWidth: 680, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: 12, overflow: 'hidden' },
  head: { padding: 16, gap: 6, borderBottomWidth: 1, borderBottomColor: c.line }, brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyebrow: { color: c.navy, fontSize: 13, lineHeight: 18, fontWeight: '500' }, title: { color: c.ink, fontSize: 22, lineHeight: 28, fontWeight: '600' },
  intro: { color: c.inkMuted, fontSize: 14, lineHeight: 20 }, block: { padding: 16, gap: 10, borderTopWidth: 1, borderTopColor: c.line },
  section: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.line, gap: 2 }, heading: { color: c.ink, fontSize: 14, lineHeight: 20, fontWeight: '600' }, body: { color: c.inkMuted, fontSize: 14, lineHeight: 20 },
  footer: { padding: 16, gap: 10, backgroundColor: c.canvas }, note: { color: c.inkMuted, fontSize: 13, lineHeight: 18 },
  skeleton: { height: 12, borderRadius: 6, backgroundColor: c.surfaceSunken },
  alert: { color: c.dangerText, backgroundColor: c.dangerTint, fontSize: 14, lineHeight: 20, padding: 12, borderRadius: 8 },
  checkRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', minHeight: 44, paddingVertical: 6 }, check: { width: 24, height: 24, borderWidth: 1.5, borderColor: c.borderControl, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface }, selected: { backgroundColor: c.navy, borderColor: c.navy }, checkText: { fontSize: 14, fontWeight: '700', color: c.onNavy }, checkLabel: { flex: 1, color: c.ink, fontSize: 14, lineHeight: 20 },
  button: { minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderWidth: 1 },
  primary: { backgroundColor: c.navy, borderColor: c.navy }, primaryText: { color: c.onNavy, fontWeight: '600', fontSize: 14 }, disabled: { opacity: .5 },
  danger: { backgroundColor: c.surface, borderColor: c.dangerText }, dangerText: { color: c.dangerText, fontWeight: '600', fontSize: 14 },
  pearl: {}, blob: {},
  ...outdoor,
  ...vongNgoc,
  ...bloomHead,
});
