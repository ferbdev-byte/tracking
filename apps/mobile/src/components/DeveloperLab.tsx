import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import AnimatedButton from './AnimatedButton';
import { getDeveloperAccess, getDeveloperGeneration } from '../services/DeveloperAccessState';
import { DeveloperProbe, ProbeResult, runDeveloperProbe } from '../services/DeveloperTools';
import { theme } from '../theme';
import { developerGpsPause } from '../services/DeveloperGpsPrivacy';
import { readGpsPause } from '../services/DeveloperGpsPrivacyState';
import { getDeveloperUserId } from '../services/DeveloperAccessState';

export default function DeveloperLab() {
  const [result, setResult] = useState<ProbeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [gpsPaused, setGpsPaused] = useState<boolean | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsMessage, setGpsMessage] = useState('');
  const gpsCommand = async (paused?: boolean, retryRecovery = false) => {
    if (gpsBusy || !getDeveloperAccess()) return;
    const generation = getDeveloperGeneration();
    setGpsBusy(true); setGpsMessage('');
    try {
      const next = await developerGpsPause(paused, retryRecovery);
      if (mounted.current && generation === getDeveloperGeneration()) {
        setGpsPaused(next.paused);
        setGpsMessage(next.paused ? 'Server đã xác nhận ẩn vị trí. Không lưu hành trình mới.' :
          next.recovery === 'started' ? 'Đã khởi động lại GPS và đồng bộ. Bản đồ sẽ hiện khi nhận điểm GPS mới.' :
          next.recovery === 'blocked' ? 'Đã bỏ ẩn, nhưng ca hiện tại chưa cho phép GPS. Vào Ca làm để kiểm tra ca, giờ làm và xác nhận tiếp tục buổi chiều.' :
          next.recovery === 'failed' ? 'Đã bỏ ẩn trên server nhưng chưa khởi động được GPS. Kiểm tra quyền vị trí, sau đó bấm Xác nhận lại trạng thái GPS.' : 'Đã bỏ ẩn GPS. Chỉ hiển thị khi có điểm mới từ ca hợp lệ.');
      }
    } catch {
      const id = getDeveloperUserId();
      const local = id ? await readGpsPause(id) : null;
      if (mounted.current && generation === getDeveloperGeneration()) { setGpsPaused(local?.paused ?? null); setGpsMessage(local?.pending ? 'GPS trên máy đã dừng. Chưa xác nhận ẩn trên server; kiểm tra mạng rồi bấm Xác nhận lại.' : 'Không xác minh được trạng thái với server.'); }
    } finally { if (mounted.current) setGpsBusy(false); }
  };
  useEffect(() => { void gpsCommand(); }, []);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current?.abort(); }; }, []);
  const run = async (kind: DeveloperProbe) => {
    if (request.current || !getDeveloperAccess()) return;
    const generation = getDeveloperGeneration();
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setError(''); setResult(null);
    try {
      const next = await runDeveloperProbe(kind, controller);
      if (mounted.current && getDeveloperAccess() && generation === getDeveloperGeneration()) setResult(next);
    } catch {
      if (mounted.current && !controller.signal.aborted) setError('Không đọc được thông số. Kiểm tra mạng hoặc quyền Dev ở server.');
    } finally {
      request.current = null;
      if (mounted.current) setBusy(false);
    }
  };
  return <View style={s.card}>
    <Text style={s.title}>Phòng kỹ thuật</Text>
    <Text style={s.note}>GPS riêng tư: {gpsPaused === null ? 'Đang xác minh' : gpsPaused ? 'Đã dừng trên máy' : 'Theo lịch làm việc'}. Không thay đổi công hoặc xóa lịch sử trước đó.</Text>
    <AnimatedButton onPress={() => gpsCommand(gpsPaused === null ? undefined : !gpsPaused)} disabled={gpsBusy || gpsPaused === null} style={s.button} accessibilityRole="button"><Text style={s.buttonText}>{gpsBusy ? 'Đang xác nhận…' : gpsPaused ? 'Bật lại GPS' : 'Dừng GPS và ẩn trên bản đồ'}</Text></AnimatedButton>
    <AnimatedButton onPress={() => gpsCommand(undefined, true)} disabled={gpsBusy} style={s.button} accessibilityRole="button"><Text style={s.buttonText}>Xác nhận lại trạng thái GPS</Text></AnimatedButton>
    {!!gpsMessage && <Text accessibilityLiveRegion="polite" style={s.note}>{gpsMessage}</Text>}
    <Text style={s.note}>Chỉ dành cho vongoccuong · IT. Các phép thử không ghi điểm GPS, sửa ca hay xóa hàng đợi.</Text>
    <Text style={s.meta}>Thiết bị: {Platform.OS} {Platform.Version}</Text>
    <Text style={s.meta}>Phiên bản cấu hình: {Constants.expoConfig?.version || 'Chưa có'} · Build Android cấu hình: {Constants.expoConfig?.android?.versionCode ?? 'Chưa có'}</Text>
    <Text style={s.meta}>Runtime: {Updates.runtimeVersion || 'Không xác định'} · Kênh: {Updates.channel || 'embedded'}</Text>
    <Text selectable style={s.meta}>OTA: {Updates.updateId || 'Bản trong APK'}</Text>
    <Text style={s.note}>Mỗi lần kiểm tra GPS, mạng hoặc hàng đợi đều xác minh quyền lại với server. Không tự xin thêm quyền thiết bị.</Text>
    {([['gps', 'Kiểm tra GPS và quyền chạy nền'], ['network', 'Kiểm tra mạng và Socket'], ['sync', 'Kiểm tra hàng đợi và đồng bộ'], ['server', 'Đọc thông số server'], ['database', 'Kiểm tra kết nối DB'], ['js', 'Đo độ trễ lịch JS']] as const).map(([kind, label]) => <AnimatedButton key={kind} onPress={() => run(kind)} disabled={busy} style={s.button} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy }}><Text style={s.buttonText}>{label}</Text></AnimatedButton>)}
    {busy && <Text style={s.note}>Đang kiểm tra…</Text>}
    {!!error && <Text style={s.error}>{error}</Text>}
    {result && <View accessibilityLiveRegion="polite"><Text style={s.note}>Đo lúc {new Date(result.capturedAt).toLocaleTimeString('vi-VN')}</Text>{result.rows.map(([label, value]) => <View key={label} style={s.row}><Text style={s.label}>{label}</Text><Text style={s.value}>{value}</Text></View>)}</View>}
  </View>;
}
const c = theme.colors;
const s = StyleSheet.create({
  card: { padding: 18, marginBottom: 16, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }, title: { fontSize: 19, lineHeight: 26, fontWeight: '700', color: c.textPrimary, marginBottom: 8 }, note: { fontSize: 12, lineHeight: 19, color: c.textSecondary, marginBottom: 12 }, meta: { fontSize: 12, lineHeight: 20, color: c.textSecondary, marginBottom: 5 }, button: { minHeight: 48, borderRadius: 15, padding: 14, backgroundColor: c.surfaceElevated, marginTop: 10 }, buttonText: { color: c.primary, fontSize: 14, fontWeight: '600' }, row: { flexDirection: 'row', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderColor: c.border }, label: { flex: 1, fontSize: 12, lineHeight: 19, color: c.textSecondary }, value: { flex: 1, textAlign: 'right', fontSize: 12, lineHeight: 19, color: c.textPrimary }, error: { color: c.danger, fontSize: 13, lineHeight: 20, marginTop: 12 },
});
