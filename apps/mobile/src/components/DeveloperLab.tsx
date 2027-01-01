import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import { Button, Chip } from './ui';
import { getDeveloperAccess, getDeveloperGeneration } from '../services/DeveloperAccessState';
import { DeveloperProbe, ProbeResult, runDeveloperProbe } from '../services/DeveloperTools';
import { theme, UI_KIEU } from '../theme';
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
  const gpsChip = gpsPaused === null ? { label: 'Đang xác minh', tone: 'mute' as const } : gpsPaused ? { label: 'Đã dừng trên máy', tone: 'warn' as const } : { label: 'Theo lịch làm việc', tone: 'ok' as const };
  const probes = [['gps', 'Kiểm tra GPS và quyền chạy nền'], ['network', 'Kiểm tra mạng và Socket'], ['sync', 'Kiểm tra hàng đợi và đồng bộ'], ['server', 'Đọc thông số server'], ['database', 'Kiểm tra kết nối DB'], ['js', 'Đo độ trễ lịch JS']] as const;
  return <View style={s.root}>
    <View style={s.card}>
      <View style={s.head}><Text accessibilityRole="header" style={s.title}>GPS riêng tư</Text><Chip tone={gpsChip.tone} label={gpsChip.label} accessibilityLabel={`GPS riêng tư: ${gpsChip.label}`} /></View>
      <Text style={s.note}>Dừng thu vị trí của chính bạn và ẩn trên bản đồ; máy chủ ghi nhật ký mỗi lần bật/tắt. Không thay đổi công hoặc xóa lịch sử trước đó.</Text>
      <Button variant={gpsPaused ? 'primary' : 'danger'} title={gpsBusy ? 'Đang xác nhận…' : gpsPaused ? 'Bật lại GPS' : 'Dừng GPS và ẩn trên bản đồ'} onPress={() => gpsCommand(gpsPaused === null ? undefined : !gpsPaused)} disabled={gpsBusy || gpsPaused === null} />
      <Button variant="secondary" title="Xác nhận lại trạng thái GPS" onPress={() => gpsCommand(undefined, true)} disabled={gpsBusy} />
      {!!gpsMessage && <Text accessibilityLiveRegion="polite" style={s.message}>{gpsMessage}</Text>}
    </View>
    <View style={s.card}>
      <Text accessibilityRole="header" style={s.title}>Thông tin bản cài</Text>
      <Text style={s.note}>Chỉ dành cho vongoccuong · IT. Các phép thử không ghi điểm GPS, sửa ca hay xóa hàng đợi.</Text>
      {([['Thiết bị', `${Platform.OS} ${Platform.Version}`],
        ['Phiên bản cấu hình', `${Constants.expoConfig?.version || 'Chưa có'} · Build Android ${Constants.expoConfig?.android?.versionCode ?? 'chưa có'}`],
        ['Runtime · Kênh', `${Updates.runtimeVersion || 'Không xác định'} · ${Updates.channel || 'embedded'}`],
        ['OTA', `${Updates.updateId ? Updates.updateId.substring(0, 8) : 'embedded'} | Runtime: ${Updates.runtimeVersion || 'N/A'}`]] as const).map(([label, value]) =>
        <View key={label} style={s.row}><Text style={s.label}>{label}</Text><Text selectable style={s.value}>{value}</Text></View>)}
      {Updates.updateId ? <Text selectable style={s.note}>Mã OTA đầy đủ: {Updates.updateId}</Text> : null}
    </View>
    <Text accessibilityRole="header" style={s.sec}>Phép thử (chỉ đọc)</Text>
    <Text style={s.note}>Mỗi lần kiểm tra GPS, mạng hoặc hàng đợi đều xác minh quyền lại với server. Không tự xin thêm quyền thiết bị.</Text>
    {probes.map(([kind, label]) => <Button key={kind} variant="secondary" title={label} onPress={() => run(kind)} disabled={busy} accessibilityLabel={label} />)}
    {busy && <Text accessibilityLiveRegion="polite" style={s.note}>Đang kiểm tra…</Text>}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {result && <View style={s.card} accessibilityLiveRegion="polite"><Text style={s.note}>Đo lúc {new Date(result.capturedAt).toLocaleTimeString('vi-VN')}</Text>{result.rows.map(([label, value]) => <View key={label} style={s.row}><Text style={s.label}>{label}</Text><Text selectable style={s.value}>{value}</Text></View>)}</View>}
  </View>;
}
const c = theme.colors;
// Kiểu D · Vòng Ngọc (B270-3): mist cards with no outline; the server's answer is a white box inside the card
const KIEU_D = UI_KIEU === 'd';
const s = StyleSheet.create({
  root: { gap: theme.spacing.s3 },
  card: { padding: theme.spacing.md, borderRadius: theme.radius.card, backgroundColor: c.surface, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, gap: theme.spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, flexWrap: 'wrap' },
  title: { ...theme.typography.sectionTitle, color: c.ink, flex: 1 },
  sec: KIEU_D ? { ...theme.typography.sectionTitle, color: c.ink, marginTop: theme.spacing.xs } : { ...theme.typography.overline, color: c.inkMuted, marginTop: theme.spacing.xs },
  note: { ...theme.typography.caption, color: c.inkMuted },
  message: { ...theme.typography.body, color: c.ink, backgroundColor: KIEU_D ? c.canvas : c.surfaceSunken, padding: KIEU_D ? theme.spacing.s3 : 10, borderRadius: KIEU_D ? 16 : theme.radius.control },
  row: { flexDirection: 'row', gap: theme.spacing.s3, paddingVertical: theme.spacing.sm, borderTopWidth: KIEU_D ? 2 : 1, borderColor: KIEU_D ? c.canvas : c.line },
  label: { flex: 1, ...theme.typography.caption, color: c.inkMuted },
  value: { flex: 1, textAlign: 'right', ...theme.typography.amount, color: c.ink },
  error: { ...theme.typography.body, color: c.dangerText },
});
