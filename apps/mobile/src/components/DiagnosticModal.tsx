import DeveloperLab from './DeveloperLab';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useDeveloperAccess } from '../hooks/useDeveloperAccess';
import { getDeveloperAccess } from '../services/DeveloperAccessState';
import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Share,
  Alert,
  AppState,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, RefreshCw } from 'lucide-react-native';
import { Button, Chip, StateView } from './ui';
import { theme, UI_HUONG, UI_KIEU } from '../theme';
import {
  getGpsDiagnostic,
  getDiagnosticLogs,
  clearDiagnosticData,
  getGpsDatabaseFullCounts,
  getOldestPendingTimestamp,
  GpsDiagnosticSummary,
} from '../services/DiagnosticHelper';
import { getIsSyncing, getSyncStartedAt, getLastSyncHeartbeatAt } from '../services/SyncService';
import { readDeveloperDeviceProbe } from '../services/DeveloperDeviceProbe';
import * as Updates from 'expo-updates';
import { getTrackingPolicy } from '../utils/trackingPolicy';
import { isBackgroundTrackingRunning } from '../services/BackgroundTasks';

interface DiagnosticModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function DiagnosticModal({ visible, onClose }: DiagnosticModalProps) {
  const isDeveloper = useDeveloperAccess();
  const [loading, setLoading] = useState<boolean>(true);
  const [summary, setSummary] = useState<GpsDiagnosticSummary | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [counts, setCounts] = useState<{ pending: number; synced: number; quarantined: number }>({
    pending: 0,
    synced: 0,
    quarantined: 0,
  });
  const [isSyncingVal, setIsSyncingVal] = useState<boolean>(false);
  const [policyVal, setPolicyVal] = useState<string>('UNKNOWN');
  const [isBgActive, setIsBgActive] = useState<boolean>(false);
  const [oldestPendingTime, setOldestPendingTime] = useState<string | null>(null);
  const [appStateVal, setAppStateVal] = useState<string>(AppState.currentState);
  const [tab, setTab] = useState<'lab' | 'diag'>('lab');
  const [loadedAt, setLoadedAt] = useState<number | null>(null);

  const loadData = async () => {
    if (!getDeveloperAccess()) return;
    try {
      setLoading(true);
      const [diagSummary, diagLogs, dbCounts, bgActive, oldestPending, shiftStatus] = await Promise.all([
        getGpsDiagnostic(),
        getDiagnosticLogs(),
        getGpsDatabaseFullCounts(),
        isBackgroundTrackingRunning().catch(() => false),
        getOldestPendingTimestamp(),
        AsyncStorage.getItem('attendance_shift_status'),
      ]);
      setSummary(diagSummary);
      setLogs(diagLogs);
      setCounts(dbCounts);
      setIsSyncingVal(getIsSyncing());
      setPolicyVal(getTrackingPolicy(Date.now(), shiftStatus || undefined));
      setIsBgActive(bgActive);
      setOldestPendingTime(oldestPending);
      setAppStateVal(AppState.currentState);
      setLoadedAt(Date.now());
    } catch (err) {
      console.warn('[DiagnosticModal] Failed to load diag data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!visible || !isDeveloper) return;
    void loadData();
    const interval = setInterval(() => { void loadData(); }, 60000);
    return () => clearInterval(interval);
  }, [visible, isDeveloper]);

  const handleCopy = async () => {
    if (!getDeveloperAccess()) return;
    try {
      const [freshSummary, freshCounts, freshOldest, freshRegistered, gps, network, sync] = await Promise.all([
        getGpsDiagnostic(), getGpsDatabaseFullCounts(), getOldestPendingTimestamp(),
        isBackgroundTrackingRunning().catch(() => false),
        readDeveloperDeviceProbe('gps').catch(() => []),
        readDeveloperDeviceProbe('network').catch(() => []),
        readDeveloperDeviceProbe('sync').catch(() => []),
      ]);
      const syncStartedAt = getSyncStartedAt(), syncHeartbeatAt = getLastSyncHeartbeatAt();
      if (!getDeveloperAccess()) return;
      const report = [
        '=== FIELD PULSE GPS DIAGNOSTIC REPORT ===',
        `Thời gian xuất: ${new Date().toLocaleString('vi-VN')}`,
        `Runtime: ${Updates.runtimeVersion || 'Chưa xác định'}`,
        `OTA: ${Updates.updateId || 'Bản cài APK'}`,
        `AppState: ${AppState.currentState}`,
        `isSyncing: ${getIsSyncing()}`,
        `Sync started: ${syncStartedAt ? new Date(syncStartedAt).toISOString() : 'IDLE'}`,
        `Sync heartbeat: ${syncHeartbeatAt ? new Date(syncHeartbeatAt).toISOString() : 'IDLE'}`,
        `Background task registered: ${freshRegistered}`,
        'Lưu ý: đã đăng ký không có nghĩa đang nhận callback GPS.',
        `Điểm cũ nhất đang chờ gửi: ${freshOldest || 'Không có'}`,
        '--- SQLITE LOCATIONS COUNTS ---',
        JSON.stringify(freshCounts),
        '--- LAST GPS DIAGNOSTIC ---',
        JSON.stringify({ lastTaskRunAt: freshSummary.lastTaskRunAt, lastReceived: freshSummary.lastReceived,
          lastValid: freshSummary.lastValid, lastInserted: freshSummary.lastInserted,
          lastDroppedCounts: freshSummary.lastDroppedCounts, lastSyncAt: freshSummary.lastSyncAt,
          lastSyncResult: freshSummary.lastSyncResult, lastSyncErrorStatus: freshSummary.lastSyncError?.status ?? null }, null, 2),
        '--- LOCAL GPS / PERMISSIONS ---', JSON.stringify(gps),
        '--- NETWORK ---', JSON.stringify(network),
        '--- SYNC ---', JSON.stringify(sync),
        '[Raw logs, coordinates, credentials and Wi-Fi identifiers omitted]',
      ].join('\n');

      await Share.share({
        title: 'FieldPulse GPS Diagnostic',
        message: report,
      });
    } catch (err: any) {
      Alert.alert('Lỗi', 'Không thể sao chép: ' + err.message);
    }
  };

  const handleClear = () => {
    if (!getDeveloperAccess()) return;
    Alert.alert('Xóa nhật ký chẩn đoán', 'Bạn có chắc chắn muốn xóa toàn bộ nhật ký chẩn đoán?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          if (!getDeveloperAccess()) return;
          await clearDiagnosticData();
          await loadData();
        },
      },
    ]);
  };

  if (!isDeveloper) return null;
  const kv = (label: string, value: React.ReactNode) => <View style={styles.row}><Text style={styles.label}>{label}</Text>{typeof value === 'string' ? <Text style={styles.value}>{value}</Text> : value}</View>;
  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        {/* M-DEV: one screen, two tabs (Phòng kỹ thuật · Chẩn đoán) */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.iconButton} onPress={onClose} accessibilityRole="button" accessibilityLabel="Quay lại Tôi">
            <ArrowLeft size={22} color={theme.colors.ink} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={styles.headerTitle}>Phòng kỹ thuật</Text>
            <Text style={styles.textMuted}>Thông số hệ thống · kiểm tra API, DB và JS</Text>
          </View>
        </View>
        <View style={styles.tabs} accessibilityRole="tablist">
          {([['lab', 'Phòng kỹ thuật'], ['diag', 'Chẩn đoán']] as const).map(([key, label]) => (
            <TouchableOpacity key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }} onPress={() => setTab(key)} style={[styles.tab, tab === key && styles.tabOn]}>
              <Text style={[styles.tabText, tab === key && styles.tabTextOn]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          {tab === 'lab' ? <DeveloperLab /> : <>
            <View style={[styles.card, styles.inline]}>
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" style={styles.cardTitle}>Thông số & kiểm tra kỹ thuật</Text>
                <Text style={styles.textMuted}>Dev · Realtime Inspection · tự làm mới mỗi 60 s{loadedAt ? ' · ' + new Date(loadedAt).toLocaleTimeString('vi-VN') : ''}</Text>
              </View>
              <TouchableOpacity style={styles.iconButton} onPress={loadData} disabled={loading} accessibilityRole="button" accessibilityLabel="Làm mới chẩn đoán" accessibilityState={{ busy: loading }}>
                <RefreshCw size={20} color={theme.colors.navy} />
              </TouchableOpacity>
            </View>

            {loading && !loadedAt ? <StateView kind="loading" title="Đang đọc dữ liệu chẩn đoán..." /> : <>
            <View style={styles.card}>
              <Text style={styles.cardHeader}>1. Trạng thái hệ thống hiện tại</Text>
              {kv('AppState', <Chip tone={appStateVal === 'active' ? 'ok' : 'warn'} label={KIEU_D ? appStateVal : appStateVal.toUpperCase()} />)}
              {kv('Policy hiện tại', <Chip tone={policyVal === 'ALLOWED' ? 'ok' : 'warn'} label={policyVal} />)}
              {kv('isSyncing', <Chip tone={isSyncingVal ? 'warn' : 'ok'} label={isSyncingVal ? 'TRUE (Đang gửi)' : 'FALSE (Rảnh)'} />)}
              {kv('Background Task', <Chip tone={isBgActive ? 'ok' : 'danger'} label={isBgActive ? (KIEU_D ? 'Đã đăng ký' : 'ĐÃ ĐĂNG KÝ') : (KIEU_D ? 'Chưa đăng ký' : 'CHƯA ĐĂNG KÝ')} />)}
              {kv('Cũ nhất chờ gửi', oldestPendingTime ? new Date(oldestPendingTime).toLocaleTimeString('vi-VN') : 'Không có (0 điểm)')}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardHeader}>2. Số lượng điểm trong SQLite</Text>
              {kv('Chờ gửi (0)', String(counts.pending))}
              {kv('Đã gửi (1)', String(counts.synced))}
              {kv('Cách ly (-1)', String(counts.quarantined))}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardHeader}>3. Background task gần nhất</Text>
              {kv('Thời gian', summary?.lastTaskRunAt ? new Date(summary.lastTaskRunAt).toLocaleTimeString('vi-VN') : 'Chưa có')}
              {kv('Nhận / Hợp lệ / Đã ghi', (summary?.lastReceived ?? 0) + ' / ' + (summary?.lastValid ?? 0) + ' / ' + (summary?.lastInserted ?? 0))}
              {summary?.lastDropped && summary.lastDropped.length > 0 && (
                <View style={styles.droppedList}>
                  <Text style={styles.droppedTitle}>Điểm bị bỏ gần nhất ({summary.lastDropped.length}):</Text>
                  {summary.lastDropped.map((d, i) => (
                    <Text key={i} style={styles.droppedItemText}>
                      • {d.reason} lúc {new Date(d.timestamp).toLocaleTimeString('vi-VN')} (acc: {d.accuracy ?? 'N/A'}m)
                    </Text>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardHeader}>4. Đồng bộ gần nhất (SyncService)</Text>
              {kv('Thời gian', summary?.lastSyncAt ? new Date(summary.lastSyncAt).toLocaleTimeString('vi-VN') : 'Chưa có')}
              {kv('Kết quả', <Text style={[styles.value, { color: summary?.lastSyncResult === 'SUCCESS' ? theme.colors.successText : theme.colors.dangerText }]}>{summary?.lastSyncResult ?? 'N/A'}</Text>)}
              {summary?.lastSyncError && (
                <View style={styles.errorBox}>
                  <Text selectable style={styles.errorText}>Lỗi: {JSON.stringify(summary.lastSyncError, null, 2)}</Text>
                </View>
              )}
            </View>

            <View style={styles.card}>
              <View style={styles.logHeader}>
                <Text style={styles.cardHeader}>5. Nhật ký gần nhất</Text>
                <Text style={styles.textMuted}>{Math.min(logs.length, 50)} dòng cuối · bộ đệm {logs.length} dòng · chọn được để sao chép</Text>
              </View>
              <View style={styles.logTerminal}>
                <ScrollView nestedScrollEnabled style={styles.logScroll} contentContainerStyle={styles.logContent} accessibilityLabel="Nhật ký kỹ thuật, cuộn để xem thêm">
                {logs.length === 0 ? (
                  <Text style={styles.emptyLogText}>Chưa có dòng nhật ký nào.</Text>
                ) : (
                  logs.slice(-50).map((log, index) => (
                    <Text key={index} selectable style={styles.logLine}>
                      {log}
                    </Text>
                  ))
                )}
                </ScrollView>
              </View>
            </View>
            </>}

            <View style={styles.footer}>
              <Button title="Sao chép / Chia sẻ" pearl={KIEU_D && UI_HUONG !== 'h'} onPress={handleCopy} style={KIEU_D ? undefined : { flex: 1 }} />
              <Button variant="danger" title="Xóa nhật ký" onPress={handleClear} style={KIEU_D ? undefined : { flex: 1 }} />
            </View>
            <Text style={styles.textMuted}>Báo cáo không chứa tọa độ và không chứa nhật ký thô. Mất quyền giữa chừng thì chặn chia sẻ. Nhật ký tự xoá khi đăng nhập / đăng xuất.</Text>
          </>}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const c = theme.colors;
// Kiểu D · Vòng Ngọc (B270-3): the header sits on the white ground with a round back button, the two tabs are one mist pill
// (the open one forest), cards are mist with no outline, and the log is 13 px, not 11.
const KIEU_D = UI_KIEU === 'd';
const inCard = KIEU_D ? 16 : theme.radius.control;
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  header: KIEU_D ? { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, minHeight: 64 }
    : { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.s3, paddingVertical: theme.spacing.sm, minHeight: 64, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.line },
  headerTitle: { ...theme.typography.routeTitle, color: c.ink },
  iconButton: KIEU_D ? { width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, justifyContent: 'center', alignItems: 'center' }
    : { width: 44, height: 44, borderRadius: theme.radius.control, justifyContent: 'center', alignItems: 'center' },
  tabs: KIEU_D ? { flexDirection: 'row', backgroundColor: c.surface, borderRadius: theme.radius.pill, padding: 4, marginHorizontal: theme.spacing.md }
    : { flexDirection: 'row', backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.line, paddingHorizontal: theme.spacing.md },
  tab: KIEU_D ? { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.pill }
    : { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: KIEU_D ? { backgroundColor: c.navy } : { borderBottomColor: c.navy },
  tabText: KIEU_D ? { ...theme.typography.bodyStrong, color: c.inkMuted } : { ...theme.typography.body, color: c.inkMuted },
  tabTextOn: KIEU_D ? { color: c.onNavy } : { color: c.navy, fontWeight: '600' },
  scroll: { flex: 1 },
  scrollContent: { padding: theme.spacing.md, gap: theme.spacing.s3, paddingBottom: theme.spacing.xl },
  card: KIEU_D ? { backgroundColor: c.surface, borderRadius: theme.radius.card, padding: theme.spacing.md }
    : { backgroundColor: c.surface, borderRadius: theme.radius.card, paddingVertical: theme.spacing.s3, paddingHorizontal: 14, borderWidth: 1, borderColor: c.line },
  inline: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  cardTitle: { ...theme.typography.sectionTitle, color: c.ink },
  cardHeader: { ...theme.typography.bodyStrong, color: c.ink, marginBottom: theme.spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing.s3, minHeight: 36, paddingVertical: 6, borderTopWidth: KIEU_D ? 2 : 1, borderTopColor: KIEU_D ? c.canvas : c.line },
  label: { ...theme.typography.body, color: c.inkMuted, flex: 1 },
  value: { ...theme.typography.amount, color: c.ink, textAlign: 'right', flexShrink: 1 },
  textMuted: { ...theme.typography.caption, color: c.inkMuted },
  droppedList: { marginTop: 6, backgroundColor: c.dangerTint, padding: theme.spacing.sm, borderRadius: inCard, gap: 2 },
  droppedTitle: { ...theme.typography.captionBold, color: c.dangerText },
  droppedItemText: { ...theme.typography.caption, color: c.dangerText },
  errorBox: { marginTop: 6, backgroundColor: c.surfaceSunken, padding: theme.spacing.sm, borderRadius: inCard },
  errorText: { ...theme.typography.mono, fontSize: KIEU_D ? 13 : 11, color: c.dangerText },
  logTerminal: { backgroundColor: c.surfaceSunken, borderRadius: inCard, overflow: 'hidden', borderWidth: KIEU_D ? 0 : 1, borderColor: c.line },
  logLine: { flexShrink: 1, ...theme.typography.mono, fontSize: KIEU_D ? 13 : 11, lineHeight: KIEU_D ? 18 : 16, color: c.ink },
  emptyLogText: { ...theme.typography.body, color: c.inkMuted, textAlign: 'center' },
  logHeader: { gap: 4, marginBottom: 8 },
  logScroll: { maxHeight: 250, flexShrink: 1 },
  logContent: { padding: 10, gap: 4 },
  // D: the pearl pill needs the full width, so the two buttons stack
  footer: { flexDirection: KIEU_D ? 'column' : 'row', gap: theme.spacing.sm },
});
