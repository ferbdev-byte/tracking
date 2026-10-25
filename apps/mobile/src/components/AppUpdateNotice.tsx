import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import * as Updates from 'expo-updates';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ArrowDownToLine, Check, RefreshCw, ShieldCheck } from 'lucide-react-native';
import Sheet from './ui/Sheet';
import AppReleaseInfo from './AppReleaseInfo';
import FieldButton from './FieldButton';
import { theme } from '../theme';

const CHECK_UPDATE = 'fieldpulse:check-update';
type Mode = 'checking' | 'downloading' | 'ready' | 'current' | 'error' | 'unavailable' | 'installing';
const copy: Record<Mode, [string, string]> = {
  checking: ['Đang kiểm tra bản mới', 'Chờ một chút, FieldPulse đang tìm bản cập nhật phù hợp.'],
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
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} style={styles.action} onPress={() => DeviceEventEmitter.emit(CHECK_UPDATE)}>
    <Text style={styles.actionText}>{isDownloading ? 'Đang tải bản cập nhật…' : busy ? 'Đang kiểm tra…' : isUpdatePending ? 'Bản mới đã tải · Xem cập nhật' : 'Kiểm tra cập nhật ứng dụng'}</Text>
  </TouchableOpacity>;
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
    try { await Updates.reloadAsync(); }
    catch { setMode('error'); }
    finally { inFlight.current = false; }
  };

  const busy = mode === 'checking' || mode === 'downloading' || mode === 'installing';
  const progress = typeof downloadProgress === 'number' && Number.isFinite(downloadProgress)
    ? Math.round(Math.max(0, Math.min(1, downloadProgress)) * 100) : null;
  const Icon = mode === 'current' ? Check : mode === 'ready' || mode === 'downloading' ? ArrowDownToLine : RefreshCw;
  return <Sheet visible={mode !== null} onClose={() => setMode(null)} title="Cập nhật ứng dụng">
    {mode && <ScrollView style={[styles.contentScroll, { maxHeight: height * 0.55 }]} contentContainerStyle={styles.content}>
      <View style={styles.icon}><Icon size={28} color={theme.colors.primary} /></View>
      <Text style={styles.eyebrow}>FIELDPULSE</Text>
      <Text accessibilityRole="header" style={styles.title}>{copy[mode][0]}</Text>
      <Text accessibilityLiveRegion="polite" style={styles.description}>{copy[mode][1]}</Text>
      {mode === 'downloading' && progress !== null && <View style={styles.progressBlock}>
        <Text style={styles.progressText}>Đã tải {progress}%</Text>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress }} style={styles.track}>
          <View style={[styles.fill, { width: `${progress}%` }]} />
        </View>
      </View>}
      <View style={styles.dataNote}><ShieldCheck size={18} color={theme.colors.success} /><Text style={styles.noteText}>Giữ đăng nhập và dữ liệu chờ đồng bộ.</Text></View>
      <AppReleaseInfo />
      {mode === 'ready' && hasShift && <Text style={styles.shiftNote}>Bạn đang có ca làm. Cập nhật sẽ khởi động lại giao diện và có thể gián đoạn ngắn; bạn có thể để sau.</Text>}
      <FieldButton title={mode === 'ready' ? 'Cập nhật ngay' : mode === 'error' ? 'Thử lại' : busy ? copy[mode][0] : 'Đã hiểu'} loading={busy} onPress={mode === 'ready' ? install : mode === 'error' ? check : () => setMode(null)} />
      {(busy || mode === 'ready') && <FieldButton variant="ghost" title={mode === 'ready' ? 'Để sau' : 'Tiếp tục sử dụng'} onPress={() => setMode(null)} />}
    </ScrollView>}
  </Sheet>;
}

const styles = StyleSheet.create({
  action: { paddingVertical: theme.spacing.md, paddingHorizontal: theme.spacing.lg, minHeight: theme.touchTarget.minHeight },
  actionText: { ...theme.typography.subtitle, color: theme.colors.primary },
  contentScroll: { flexShrink: 1 },
  content: { gap: theme.spacing.md, paddingBottom: theme.spacing.sm },
  icon: { width: 60, height: 60, borderRadius: theme.radius.md, backgroundColor: theme.colors.primaryGlow, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { ...theme.typography.captionBold, color: theme.colors.primary, letterSpacing: 1.5 },
  title: { ...theme.typography.h2, color: theme.colors.textPrimary },
  description: { ...theme.typography.body, color: theme.colors.textSecondary },
  dataNote: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, padding: theme.spacing.md, borderRadius: theme.radius.sm, backgroundColor: theme.colors.backgroundSubtle },
  noteText: { ...theme.typography.caption, flex: 1, color: theme.colors.textSecondary, lineHeight: 20 },
  shiftNote: { ...theme.typography.body, color: theme.colors.warning },
  progressBlock: { gap: theme.spacing.sm },
  progressText: { ...theme.typography.caption, color: theme.colors.textSecondary },
  track: { height: 6, borderRadius: theme.radius.full, backgroundColor: theme.colors.border, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: theme.colors.primary, borderRadius: theme.radius.full },
});
