import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import * as Updates from 'expo-updates';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Sheet from './ui/Sheet';
import FieldButton from './FieldButton';
import { theme, UI_HUONG, UI_KIEU } from '../theme';
import { markInAppReload } from '../services/TokenStorage';

// Kiểu D · Vòng Ngọc (B270-3): "Cập nhật ngay" is the sheet's pearl button, on its own row above "Để sau"
const KIEU_D = UI_KIEU === 'd';
const CHECK_UPDATE = 'fieldpulse:check-update';
type Mode = 'checking' | 'downloading' | 'ready' | 'current' | 'error' | 'unavailable' | 'installing';
const copy: Record<Mode, [string, string]> = {
  checking: ['Đang kiểm tra bản mới', 'Chờ một chút, app đang tìm bản cập nhật phù hợp.'],
  downloading: ['Đang tải bản cập nhật', 'Bạn có thể đóng bảng này và tiếp tục sử dụng ứng dụng.'],
  ready: ['Bản mới đã sẵn sàng', 'Khởi động lại ứng dụng để áp dụng các cải tiến mới.'],
  current: ['Đã kiểm tra xong', 'Chưa có bản cập nhật mới cho phiên bản bạn đang dùng.'],
  error: ['Chưa cập nhật được', 'Kiểm tra kết nối mạng rồi thử lại. Dữ liệu của bạn vẫn được giữ.'],
  unavailable: ['Chưa thể cập nhật tại đây', 'Phiên bản đang chạy chưa hỗ trợ cập nhật trong ứng dụng.'],
  installing: ['Đang mở phiên bản mới', 'Ứng dụng sẽ khởi động lại trong giây lát.'],
};

export function AppUpdateAction() {
  const { isUpdatePending, isChecking, isDownloading, isRestarting } = Updates.useUpdates();
  const busy = isChecking || isDownloading || isRestarting;
  const label = isDownloading ? 'Đang tải bản cập nhật…' : busy ? 'Đang kiểm tra…' : isUpdatePending ? 'Bản mới đã tải · Xem cập nhật' : 'Kiểm tra cập nhật ứng dụng';
  return <FieldButton size="md" variant={isUpdatePending && !busy ? 'primary' : 'secondary'} title={label} disabled={busy} onPress={() => DeviceEventEmitter.emit(CHECK_UPDATE)} />;
}

export default function AppUpdateNotice() {
  const { height } = useWindowDimensions();
  const { isUpdatePending, isChecking, isDownloading, downloadProgress } = Updates.useUpdates();
  const [mode, setMode] = useState<Mode | null>(null);
  const [hasShift, setHasShift] = useState(true);
  const inFlight = useRef(false);
  const prompted = useRef(false);
  const updateState = useRef({ isUpdatePending, isChecking, isDownloading });
  updateState.current = { isUpdatePending, isChecking, isDownloading };

  const showReady = useCallback(() => {
    prompted.current = true;
    setHasShift(true);
    setMode('ready');
    void AsyncStorage.getItem('attendance_shift_status').then(status => {
      setHasShift(['ACTIVE', 'ON_BREAK', 'OVERTIME'].includes(status || ''));
    }).catch(() => { /* Keep the shift warning if local status cannot be read. */ });
  }, []);

  const check = useCallback(async () => {
    if (inFlight.current) return;
    if (updateState.current.isUpdatePending) { showReady(); return; }
    if (updateState.current.isChecking || updateState.current.isDownloading) {
      setMode(updateState.current.isDownloading ? 'downloading' : 'checking');
      return;
    }
    if (!Updates.isEnabled) { setMode('unavailable'); return; }
    inFlight.current = true;
    setMode('checking');
    try {
      const next = await Updates.checkForUpdateAsync();
      if (!next.isAvailable) { setMode('current'); return; }
      setMode('downloading');
      const fetched = await Updates.fetchUpdateAsync();
      if (fetched.isNew || fetched.isRollBackToEmbedded) showReady();
      else setMode('current');
    } catch { setMode('error'); }
    finally { inFlight.current = false; }
  }, [showReady]);

  useEffect(() => {
    const listener = DeviceEventEmitter.addListener(CHECK_UPDATE, () => { void check(); });
    return () => listener.remove();
  }, [check]);

  useEffect(() => {
    if (!isUpdatePending) { prompted.current = false; return; }
    const prompt = () => {
      if (!prompted.current && AppState.currentState === 'active') showReady();
    };
    prompt();
    const listener = AppState.addEventListener('change', prompt);
    return () => listener.remove();
  }, [isUpdatePending, showReady]);

  const install = async () => {
    if (mode !== 'ready' || inFlight.current) return;
    inFlight.current = true;
    setMode('installing');
    // A restart for the update is not the user reopening the app: keep the session (MS-061).
    await markInAppReload(true);
    try { await Updates.reloadAsync(); }
    catch { await markInAppReload(false); setMode('error'); }
    finally { inFlight.current = false; }
  };

  const busy = mode === 'checking' || mode === 'downloading' || mode === 'installing';
  const progress = typeof downloadProgress === 'number' && Number.isFinite(downloadProgress)
    ? Math.round(Math.max(0, Math.min(1, downloadProgress)) * 100) : null;
  return <Sheet visible={mode !== null} onClose={() => setMode(null)} title="Cập nhật ứng dụng" closeLabel="Đóng cập nhật ứng dụng">
    {mode && <ScrollView style={[styles.contentScroll, { maxHeight: height * 0.55 }]} contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>{copy[mode][0]}</Text>
      <Text accessibilityLiveRegion="polite" style={styles.description}>{copy[mode][1]}</Text>
      {mode === 'downloading' && progress !== null && <View style={styles.progressBlock}>
        <View accessibilityRole="progressbar" accessibilityLabel="Tiến độ tải bản cập nhật" accessibilityValue={{ min: 0, max: 100, now: progress }} style={styles.track}>
          <View style={[styles.fill, { width: `${progress}%` }]} />
        </View>
        <Text style={styles.note}>Đã tải {progress}%</Text>
      </View>}
      {mode === 'ready' && hasShift && <Text style={styles.shiftNote}>Bạn đang có ca làm. Cập nhật sẽ khởi động lại giao diện và có thể gián đoạn ngắn; bạn có thể để sau.</Text>}
      <Text style={styles.note}>Giữ đăng nhập và dữ liệu chờ đồng bộ.</Text>
      {mode === 'ready' ? <View style={styles.row}>
        <View style={styles.half}><FieldButton variant="secondary" title="Để sau" onPress={() => setMode(null)} /></View>
        <View style={styles.half}><FieldButton title="Cập nhật ngay" pearl={UI_HUONG !== 'h'} onPress={install} /></View>
      </View> : <>
        <FieldButton variant={mode === 'error' ? 'primary' : 'secondary'} title={mode === 'error' ? 'Thử lại' : busy ? copy[mode][0] : 'Đã hiểu'} loading={busy} onPress={mode === 'error' ? check : () => setMode(null)} />
        {busy && <FieldButton variant="ghost" title="Tiếp tục sử dụng" onPress={() => setMode(null)} />}
      </>}
    </ScrollView>}
  </Sheet>;
}

const c = theme.colors;
const styles = StyleSheet.create({
  contentScroll: { flexShrink: 1 },
  content: { gap: theme.spacing.s3, paddingBottom: theme.spacing.sm },
  title: { ...theme.typography.routeTitle, color: c.ink },
  description: { ...theme.typography.body, color: c.inkMuted },
  note: { ...theme.typography.caption, color: c.inkMuted },
  shiftNote: { ...theme.typography.body, color: c.warningText, backgroundColor: c.warningTint, padding: theme.spacing.s3, borderRadius: theme.radius.control },
  progressBlock: { gap: theme.spacing.xs },
  track: { height: 6, borderRadius: theme.radius.full, backgroundColor: c.surfaceSunken, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: c.navy, borderRadius: theme.radius.full },
  // D: the pearl pill needs the full width, so the pair stacks with "Cập nhật ngay" on top
  row: { flexDirection: KIEU_D ? 'column-reverse' : 'row', gap: theme.spacing.sm },
  half: KIEU_D ? {} : { flex: 1 },
});
