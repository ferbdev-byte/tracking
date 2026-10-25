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
  ActivityIndicator,
  Share,
  Alert,
  AppState,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, RefreshCw, Copy, Trash2, ShieldCheck, Database, Radio, Activity } from 'lucide-react-native';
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
    Alert.alert('Xóa nhật ký chẩn đoán', 'Bạn có chắc chắn muốn xóa toàn bộ log chẩn đoán?', [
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
  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Thông số & kiểm tra kỹ thuật</Text>
            <Text style={styles.headerSubtitle}>Dev · Realtime Inspection</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconButton} onPress={loadData} disabled={loading}>
              <RefreshCw size={18} color="#ABB4CB" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconButton} onPress={onClose}>
              <X size={20} color="#F8FAFC" />
            </TouchableOpacity>
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#FF986A" />
            <Text style={styles.loadingText}>Đang đọc dữ liệu chẩn đoán...</Text>
          </View>
        ) : (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            <DeveloperLab />
            {/* Quick Status Cards */}
            <View style={styles.card}>
              <Text style={styles.cardHeader}>1. TRẠNG THÁI HỆ THỐNG HIỆN TẠI</Text>
              
              <View style={styles.row}>
                <Text style={styles.label}>AppState:</Text>
                <View style={[styles.badge, appStateVal === 'active' ? styles.badgeSuccess : styles.badgeWarning]}>
                  <Text style={styles.badgeText}>{appStateVal.toUpperCase()}</Text>
                </View>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Policy hiện tại:</Text>
                <View style={[styles.badge, policyVal === 'ALLOWED' ? styles.badgeSuccess : styles.badgeWarning]}>
                  <Text style={styles.badgeText}>{policyVal}</Text>
                </View>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>isSyncing:</Text>
                <View style={[styles.badge, isSyncingVal ? styles.badgeWarning : styles.badgeSuccess]}>
                  <Text style={styles.badgeText}>{isSyncingVal ? 'TRUE (Đang gửi)' : 'FALSE (Rảnh)'}</Text>
                </View>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Background Task:</Text>
                <View style={[styles.badge, isBgActive ? styles.badgeSuccess : styles.badgeDanger]}>
                  <Text style={styles.badgeText}>{isBgActive ? 'ĐÃ ĐĂNG KÝ' : 'CHƯA ĐĂNG KÝ'}</Text>
                </View>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Cũ nhất chờ gửi:</Text>
                <Text style={[styles.textWhite, { fontSize: 12, fontWeight: '600' }]}>
                  {oldestPendingTime ? new Date(oldestPendingTime).toLocaleTimeString('vi-VN') : 'Không có (0 điểm)'}
                </Text>
              </View>
            </View>

            {/* SQLite Counts */}
            <View style={styles.card}>
              <Text style={styles.cardHeader}>2. SỐ LƯỢNG ĐIỂM TRONG SQLITE</Text>
              <View style={styles.counterGrid}>
                <View style={styles.counterBox}>
                  <Text style={styles.counterValue}>{counts.pending}</Text>
                  <Text style={styles.counterLabel}>Chờ gửi (0)</Text>
                </View>
                <View style={styles.counterBox}>
                  <Text style={[styles.counterValue, { color: '#52D6A0' }]}>{counts.synced}</Text>
                  <Text style={styles.counterLabel}>Đã gửi (1)</Text>
                </View>
                <View style={styles.counterBox}>
                  <Text style={[styles.counterValue, { color: '#FF7C8A' }]}>{counts.quarantined}</Text>
                  <Text style={styles.counterLabel}>Cách ly (-1)</Text>
                </View>
              </View>
            </View>

            {/* Last Background Task Run */}
            <View style={styles.card}>
              <Text style={styles.cardHeader}>3. BACKGROUND TASK GẦN NHẤT</Text>
              <Text style={styles.textSmall}>
                Thời gian: <Text style={styles.textWhite}>{summary?.lastTaskRunAt ? new Date(summary.lastTaskRunAt).toLocaleTimeString('vi-VN') : 'Chưa có'}</Text>
              </Text>
              <Text style={styles.textSmall}>
                Nhận: <Text style={styles.textWhite}>{summary?.lastReceived ?? 0}</Text> | Hợp lệ: <Text style={styles.textWhite}>{summary?.lastValid ?? 0}</Text> | Đã ghi: <Text style={styles.textWhite}>{summary?.lastInserted ?? 0}</Text>
              </Text>
              {summary?.lastDropped && summary.lastDropped.length > 0 && (
                <View style={styles.droppedList}>
                  <Text style={[styles.textSmall, { color: '#F87171', fontWeight: '700' }]}>
                    Điểm bị bỏ gần nhất ({summary.lastDropped.length}):
                  </Text>
                  {summary.lastDropped.map((d, i) => (
                    <Text key={i} style={styles.droppedItemText}>
                      • {d.reason} lúc {new Date(d.timestamp).toLocaleTimeString('vi-VN')} (acc: {d.accuracy ?? 'N/A'}m)
                    </Text>
                  ))}
                </View>
              )}
            </View>

            {/* Last Sync */}
            <View style={styles.card}>
              <Text style={styles.cardHeader}>4. ĐỒNG BỘ GẦN NHẤT (SyncService)</Text>
              <Text style={styles.textSmall}>
                Thời gian: <Text style={styles.textWhite}>{summary?.lastSyncAt ? new Date(summary.lastSyncAt).toLocaleTimeString('vi-VN') : 'Chưa có'}</Text>
              </Text>
              <Text style={styles.textSmall}>
                Kết quả: <Text style={[styles.textWhite, summary?.lastSyncResult === 'SUCCESS' ? { color: '#52D6A0' } : { color: '#FF7C8A' }]}>
                  {summary?.lastSyncResult ?? 'N/A'}
                </Text>
              </Text>
              {summary?.lastSyncError && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>Lỗi: {JSON.stringify(summary.lastSyncError, null, 2)}</Text>
                </View>
              )}
            </View>

            {/* Log Stream */}
            <View style={styles.card}>
              <View style={styles.logHeader}>
                <Text style={styles.cardHeader}>5. NHẬT KÝ GẦN NHẤT</Text>
                <Text style={styles.textMuted}>({Math.min(logs.length, 50)} dòng / buffer {logs.length})</Text>
              </View>
              <View style={styles.logTerminal}>
                <ScrollView nestedScrollEnabled style={styles.logScroll} contentContainerStyle={styles.logContent} accessibilityLabel="Nhật ký kỹ thuật, cuộn để xem thêm">
                {logs.length === 0 ? (
                  <Text style={styles.emptyLogText}>Chưa có log nào được ghi nhận.</Text>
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
          </ScrollView>
        )}

        {/* Footer Actions */}
        <View style={styles.footer}>
          <TouchableOpacity style={[styles.actionBtn, styles.copyBtn]} onPress={handleCopy}>
            <Copy size={16} color="#0E1119" style={{ marginRight: 6 }} />
            <Text style={styles.actionBtnText}>Sao chép / Chia sẻ</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, styles.clearBtn]} onPress={handleClear}>
            <Trash2 size={16} color="#FF7C8A" style={{ marginRight: 6 }} />
            <Text style={[styles.actionBtnText, { color: '#FF7C8A' }]}>Xóa log</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#141925',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#242C40',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#FF986A',
    fontWeight: '600',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#242C40',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    color: '#ABB4CB',
    fontSize: 13,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  card: {
    backgroundColor: '#242C40',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FF986A',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 4,
  },
  label: {
    fontSize: 13,
    color: '#ABB4CB',
    fontWeight: '500',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeSuccess: {
    backgroundColor: 'rgba(34, 197, 94, 0.2)',
  },
  badgeWarning: {
    backgroundColor: 'rgba(234, 179, 8, 0.2)',
  },
  badgeDanger: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  counterGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  counterBox: {
    flex: 1,
    backgroundColor: '#141925',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  counterValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  counterLabel: {
    fontSize: 11,
    color: '#ABB4CB',
    marginTop: 2,
    fontWeight: '600',
  },
  textSmall: {
    fontSize: 12,
    color: '#ABB4CB',
    marginVertical: 2,
  },
  textWhite: {
    color: '#F8FAFC',
    fontWeight: '600',
  },
  textMuted: {
    fontSize: 11,
    color: '#8291A8',
  },
  droppedList: {
    marginTop: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    padding: 8,
    borderRadius: 6,
  },
  droppedItemText: {
    fontSize: 11,
    color: '#FCA5A5',
    marginVertical: 1,
  },
  errorBox: {
    marginTop: 6,
    backgroundColor: '#141925',
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FF7C8A',
  },
  errorText: {
    fontSize: 11,
    color: '#F87171',
    fontFamily: 'monospace',
  },
  logTerminal: {
    backgroundColor: '#020617',
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#242C40',
  },
  logLine: {
    flexShrink: 1,
    fontSize: 10.5,
    fontFamily: 'monospace',
    color: '#CBD5E1',
    lineHeight: 15,
  },
  emptyLogText: {
    fontSize: 11,
    color: '#8291A8',
    fontStyle: 'italic',
  },
  logHeader: { gap: 4, marginBottom: 8 },
  logScroll: { maxHeight: 250, flexShrink: 1 },
  logContent: { padding: 10, gap: 4 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#242C40',
    backgroundColor: '#141925',
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 48,
    borderRadius: 8,
  },
  copyBtn: {
    backgroundColor: '#FA5D19',
  },
  clearBtn: {
    backgroundColor: '#242C40',
    borderWidth: 1,
    borderColor: '#334155',
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0E1119',
  },
});
