import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import { theme, UI_KIEU } from '../theme';
import { AppUpdateAction } from './AppUpdateNotice';
import { runningUpdate } from '../services/UpdateService';

// Tôi › "Phiên bản & cập nhật": version (MS-093), update check (MS-094) and release notes (MS-122) in one card.
export default function AppReleaseInfo() {
  const [notesOpen, setNotesOpen] = useState(false);
  return <View style={s.card}>
    <View style={s.grid}>
      <View style={s.kv}><Text style={s.cap}>Phiên bản ứng dụng</Text><Text selectable style={s.value}>{Constants.expoConfig?.version || 'Không xác định'}</Text></View>
      <View style={s.kv}><Text style={s.cap}>Bản cập nhật</Text><Text selectable style={s.value}>{runningUpdate().update || 'Bản đi kèm APK'}</Text></View>
    </View>
    <Text style={s.cap}>Bản cài: {Updates.runtimeVersion || Constants.expoConfig?.version || 'Chưa xác định'} · Ngày bản cập nhật: {Updates.createdAt ? Updates.createdAt.toLocaleDateString('vi-VN') : 'Theo bản cài'}</Text>
    <AppUpdateAction />
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: notesOpen }} onPress={() => setNotesOpen(open => !open)} style={s.link}>
      <Text style={s.linkText}>Ghi chú phát hành</Text>
    </Pressable>
    {notesOpen && <View style={s.notes}>
      <Text style={s.body}>Cải tiến mới: bảo vệ phiên đăng nhập, quản lý riêng từng phiên và giảm dữ liệu nhạy cảm trong nhật ký. Quản lý phiên cần máy chủ đã bật hỗ trợ.</Text>
      <Text style={s.body}>Không cần xóa dữ liệu app để cập nhật. Nếu bản mới gặp lỗi, giữ dữ liệu và gửi mã bản cập nhật cho IT; việc quay lại bản trước do IT phát hành.</Text>
    </View>}
  </View>;
}

const c = theme.colors;
// Kiểu D · Vòng Ngọc (B270-3): a mist card with no outline; the two boxes inside take the small inner radius
const KIEU_D = UI_KIEU === 'd';
const s = StyleSheet.create({
  card: KIEU_D ? { backgroundColor: c.surface, borderRadius: theme.radius.card, padding: theme.spacing.md, gap: theme.spacing.sm }
    : { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: theme.radius.card, paddingVertical: theme.spacing.s3, paddingHorizontal: 14, gap: theme.spacing.sm },
  grid: { flexDirection: 'row', gap: theme.spacing.sm },
  kv: { flex: 1, gap: 2, padding: theme.spacing.sm, borderRadius: KIEU_D ? 16 : theme.radius.control, backgroundColor: c.surfaceSunken },
  cap: { ...theme.typography.caption, color: c.inkMuted },
  value: { ...theme.typography.amount, color: c.ink },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { ...theme.typography.bodyStrong, color: c.navy },
  notes: { gap: theme.spacing.xs },
  body: { ...theme.typography.body, color: c.inkMuted },
});
