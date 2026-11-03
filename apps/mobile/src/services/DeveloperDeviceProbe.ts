import * as Location from 'expo-location';
import NetInfo from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { isBackgroundTrackingRunning } from './BackgroundTasks';
import { getGpsDiagnostic, getGpsDatabaseFullCounts, getOldestPendingTimestamp } from './DiagnosticHelper';
import { getIsSyncing, getSyncStartedAt, getLastSyncHeartbeatAt, getNextAllowedSyncTime, getLocationRetryCooldownUntil } from './SyncService';
import { getSocketConnected, getSocketDiagnostic } from './SocketClient';
import { getTrackingPolicy } from '../utils/trackingPolicy';

export type DeviceProbe = 'gps' | 'network' | 'sync';
const state = (value: boolean | null | undefined) => value == null ? 'Chưa xác định' : value ? 'Có' : 'Không';
const age = (timestamp: string | number | null | undefined) => {
  const time = typeof timestamp === 'number' ? timestamp : Date.parse(timestamp || '');
  return !time || !Number.isFinite(time) ? 'Chưa có' : `${Math.max(0, Math.round((Date.now() - time) / 1000))} s trước`;
};
const remaining = (time: number) => `${Math.max(0, Math.ceil((time - Date.now()) / 1000))} s`;

// Called only after the shared probe has verified authority with /dev/overview.
export async function readDeveloperDeviceProbe(kind: DeviceProbe): Promise<[string, string][]> {
  if (kind === 'network') {
    const network = await NetInfo.fetch();
    const socket = getSocketDiagnostic();
    return [['Loại kết nối', network.type], ['Có kết nối mạng', state(network.isConnected)],
      ['Internet truy cập được', state(network.isInternetReachable)], ['Socket đang kết nối', state(getSocketConnected())],
      ['Socket đang kết nối lại', state(socket.reconnecting)],
      ['Lý do ngắt socket gần nhất', socket.lastDisconnectReason || 'Chưa ghi nhận'],
      ['Thời điểm ngắt socket', socket.lastDisconnectAt || 'Chưa ghi nhận'],
      ['Kết nối socket gần nhất', socket.lastConnectedAt || 'Chưa ghi nhận'],
      ['Trạng thái app', AppState.currentState || 'Chưa xác định'],
      ['Lưu ý', 'Socket ngắt không đồng nghĩa GPS nền ngừng gửi HTTP']];
  }
  if (kind === 'gps') {
    const [foreground, background, enabled, running, shift, summary] = await Promise.all([
      Location.getForegroundPermissionsAsync(), Location.getBackgroundPermissionsAsync(),
      Location.hasServicesEnabledAsync(), isBackgroundTrackingRunning(),
      AsyncStorage.getItem('attendance_shift_status'), getGpsDiagnostic(),
    ]);
    return [['Quyền vị trí khi mở app', foreground.status], ['Quyền vị trí nền', background.status],
      ['Dịch vụ vị trí thiết bị bật', state(enabled)], ['Task GPS đã đăng ký', state(running)],
      ['Trạng thái ca cục bộ', shift || 'Chưa có'], ['Chính sách hiện tại', getTrackingPolicy(Date.now(), shift || undefined)],
      ['Callback nền gần nhất', age(summary.lastTaskRunAt)], ['Điểm nhận / hợp lệ / đã ghi', `${summary.lastReceived} / ${summary.lastValid} / ${summary.lastInserted}`],
      ['Giới hạn phép đọc', 'Đã đăng ký task không chứng minh Android đang phát tọa độ; không lấy GPS mới']];
  }
  const [counts, oldest, summary] = await Promise.all([getGpsDatabaseFullCounts(), getOldestPendingTimestamp(), getGpsDiagnostic()]);
  const errorStatus = summary.lastSyncError?.status;
  return [['Điểm đang chờ', String(counts.pending)], ['Điểm đã gửi', String(counts.synced)],
    ['Điểm cách ly', String(counts.quarantined)], ['Tuổi điểm chờ cũ nhất', age(oldest)],
    ['Đang đồng bộ', state(getIsSyncing())], ['Bắt đầu lượt sync', getIsSyncing() ? age(getSyncStartedAt()) : 'Đang rảnh'],
    ['Heartbeat lượt sync', getIsSyncing() ? age(getLastSyncHeartbeatAt()) : 'Đang rảnh'],
    ['Backoff mạng còn lại', remaining(getNextAllowedSyncTime())], ['Cooldown vị trí còn lại', remaining(getLocationRetryCooldownUntil())],
    ['Đồng bộ gần nhất', age(summary.lastSyncAt)], ['Kết quả gần nhất', summary.lastSyncResult || 'Chưa có'],
    ['Mã lỗi gần nhất', Number.isInteger(errorStatus) ? String(errorStatus) : 'Chưa có'],
    ['Phạm vi', 'Chỉ đọc; không gửi lại, xóa, giải cách ly hay thay đổi hàng đợi']];
}
