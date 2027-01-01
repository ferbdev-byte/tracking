/**
 * Mở app bằng vân tay / khuôn mặt (owner 04/11/2026, APK 1.0.6). A screen cover only: background GPS, sync and
 * notifications keep running underneath. Off by default; turned on per phone in Tôi › Tài khoản & bảo mật.
 * The phone's own PIN/pattern is always accepted as a fallback, so nobody is locked out by a dirty sensor.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Switch, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { Fingerprint } from 'lucide-react-native';
import { theme, UI_HUONG, UI_KIEU } from '../theme';
import { Button } from './ui';

// Kiểu D · Vòng Ngọc (B270-3): round icon cells; "Mở khóa" is the cover's one pearl button
const KIEU_D = UI_KIEU === 'd';

export const APP_LOCK_KEY = 'fieldpulse:app-lock:v1';
/** Away longer than this (ms) → ask again. Short trips (camera, a call) do not. */
export const RELOCK_AFTER = 2 * 60 * 1000;
export const shouldRelock = (enabled: boolean, backgroundedAt: number | null, now: number) => enabled && backgroundedAt != null && now - backgroundedAt >= RELOCK_AFTER;

export async function lockAvailable(): Promise<{ ok: boolean; label: string; why?: string }> {
  try {
    const [hw, enrolled, types] = await Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync(), LocalAuthentication.supportedAuthenticationTypesAsync()]);
    const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    const finger = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
    const label = face && finger ? 'vân tay hoặc khuôn mặt' : face ? 'khuôn mặt' : 'vân tay';
    if (!hw) return { ok: false, label, why: 'Máy này không có cảm biến vân tay hoặc khuôn mặt.' };
    if (!enrolled) return { ok: false, label, why: `Máy chưa cài ${label}. Cài trong Cài đặt của máy rồi bật lại.` };
    return { ok: true, label };
  } catch { return { ok: false, label: 'vân tay', why: 'Bản cài này chưa hỗ trợ. Cập nhật app bản 1.0.6.' }; }
}

export async function unlock(): Promise<boolean> {
  try {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Mở khóa BLS HUB', cancelLabel: 'Để sau', fallbackLabel: 'Dùng mật khẩu máy', disableDeviceFallback: false });
    return !!r.success;
  } catch { return false; }
}

const readEnabled = async () => { try { return (await AsyncStorage.getItem(APP_LOCK_KEY)) === '1'; } catch { return false; } };

/** Covers the app while locked; asks once automatically, then shows a "Mở khóa" button. */
export function AppLockGate({ children }: { children: React.ReactNode }) {
  const [locked, setLocked] = useState(false);
  const enabled = useRef(false);
  const away = useRef<number | null>(null);
  const asking = useRef(false);

  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try { if (await unlock()) setLocked(false); } finally { asking.current = false; }
  }, []);

  useEffect(() => {
    readEnabled().then(on => { enabled.current = on; if (on) { setLocked(true); ask(); } });
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background') { away.current = Date.now(); return; }
      if (state === 'active') {
        readEnabled().then(on => {
          enabled.current = on;
          if (shouldRelock(on, away.current, Date.now())) { setLocked(true); ask(); }
          away.current = null;
        });
      }
    });
    return () => sub.remove();
  }, [ask]);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {locked ? (
        <View style={s.cover} accessibilityViewIsModal>
          <View style={s.mark}><Fingerprint size={44} color={theme.colors.navy} strokeWidth={1.6} /></View>
          <Text style={s.title} accessibilityRole="header">BLS HUB đang khóa</Text>
          <Text style={s.sub}>Ca làm và GPS vẫn chạy bình thường.</Text>
          <Button title="Mở khóa" size="lg" variant="primary" pearl={KIEU_D && UI_HUONG !== 'h' ? Fingerprint : undefined} onPress={ask} style={{ alignSelf: 'stretch' }} accessibilityLabel="Mở khóa bằng vân tay, khuôn mặt hoặc mật khẩu máy" />
        </View>
      ) : null}
    </View>
  );
}

/** The switch in Tôi › Tài khoản & bảo mật. Turning it on asks once, so a broken sensor cannot lock anyone out. */
export function AppLockSetting() {
  const [on, setOn] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [label, setLabel] = useState('vân tay');
  useEffect(() => { readEnabled().then(setOn); lockAvailable().then(a => setLabel(a.label)); }, []);
  const toggle = async (next: boolean) => {
    setNote(null);
    if (next) {
      const a = await lockAvailable();
      if (!a.ok) { setNote(a.why || null); return; }
      if (!(await unlock())) { setNote('Chưa xác nhận được, thử lại.'); return; }
    }
    await AsyncStorage.setItem(APP_LOCK_KEY, next ? '1' : '0').catch(() => {});
    setOn(next);
  };
  return (
    <View style={s.row}>
      <View style={s.icon}><Fingerprint size={20} color={theme.colors.navy} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.rowTitle}>Mở app bằng {label}</Text>
        <Text style={s.rowSub}>{note || (on ? 'Đang bật · hỏi lại khi rời app hơn 2 phút' : 'Đang tắt')}</Text>
      </View>
      <Switch value={on} onValueChange={toggle} accessibilityLabel={`Mở app bằng ${label}`} trackColor={{ true: theme.colors.successText, false: theme.colors.borderControl }} />
    </View>
  );
}

const s = StyleSheet.create({
  // Calm lock cover: the light canvas, a navy line mark in a hairline square, ink title, one navy button.
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.colors.canvas, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.md, padding: theme.spacing.xl, zIndex: 1000, elevation: 1000 },
  mark: { width: 88, height: 88, borderRadius: KIEU_D ? 44 : theme.radius.card, borderWidth: KIEU_D ? 0 : 1, borderColor: theme.colors.line, backgroundColor: theme.colors.surface, alignItems: 'center', justifyContent: 'center' },
  title: { ...theme.typography.pageTitle, color: theme.colors.ink },
  sub: { ...theme.typography.body, color: theme.colors.inkMuted, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 64, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
  // the same 40 px tinted circle as the other Tôi rows, so the titles line up
  icon: { width: 40, height: 40, borderRadius: KIEU_D ? 20 : 16, backgroundColor: theme.colors.navyTint, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { ...theme.typography.bodyStrong, color: theme.colors.ink },
  rowSub: { ...theme.typography.caption, color: theme.colors.inkMuted },
});
