import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, Platform, TouchableOpacity } from 'react-native';
import axios from 'axios';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import { getAuthToken } from '../services/TokenStorage';
import { theme, UI_HUONG, UI_KIEU } from '../theme';
// H · ít màu (anh Cường 02:45): the result sits on glass, only its words carry the colour
import { bloomLook as B } from '../theme/bloom';
import { Button, Sheet, errorStatus } from '../components/ui';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
// Kiểu D · Vòng Ngọc (B270-3): the kind of report is a row of pills (the chosen one forest), the facts sent along are mist
// tiles on the white sheet, and "Gửi báo cáo" is the sheet's pearl button
const KIEU_D = UI_KIEU === 'd';
export type SupportCategory = 'BUG' | 'FEEDBACK' | 'ACCOUNT' | 'OTHER';
// Same labels as the server (SUPPORT_CATEGORY_LABELS); BUG is the default.
export const SUPPORT_CATEGORIES: Array<[SupportCategory, string]> = [['BUG', 'Báo lỗi'], ['FEEDBACK', 'Góp ý'], ['ACCOUNT', 'Tài khoản'], ['OTHER', 'Hỗ trợ khác']];
export const SUPPORT_MAX_LENGTH = 2000;

/** POST /api/v1/support/report — 201 { success, receivedAt }. */
export async function sendSupportReport(category: SupportCategory, message: string): Promise<{ receivedAt?: string }> {
  const token = await getAuthToken();
  if (!token) throw Object.assign(new Error('NO_SESSION'), { response: { status: 401 } });
  const ota = Updates.updateId ? Updates.updateId.slice(0, 8) : 'embedded';
  const { data } = await axios.post(`${API_URL}/api/v1/support/report`, {
    category,
    message: message.trim(),
    appVersion: `${Constants.expoConfig?.version || '?'} · OTA ${ota} · ${Updates.channel || 'không kênh'}`.slice(0, 100),
    platform: `${Platform.OS} ${Platform.Version ?? ''}`.trim().slice(0, 50),
  }, { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 });
  return data ?? {};
}

/** 429 keeps the server's own words (5 reports / 10 minutes); 400 shows the field rule; never a fake success. */
export function supportError(error: unknown): { tone: 'warn' | 'danger'; title: string; message: string } {
  const status = errorStatus(error);
  const data = (error as { response?: { data?: { error?: unknown; details?: Array<{ path?: unknown[]; message?: unknown }> } } })?.response?.data;
  const serverText = typeof data?.error === 'string' && data.error.trim() ? data.error : '';
  if (status === 429) return { tone: 'warn', title: 'Tạm dừng gửi báo cáo', message: serverText || 'Bạn đã gửi quá nhiều báo cáo. Vui lòng thử lại sau ít phút.' };
  if (status === 400) {
    const detail = data?.details?.find(d => Array.isArray(d.path) && d.path[0] === 'message')?.message;
    return { tone: 'danger', title: 'Chưa gửi được báo cáo', message: typeof detail === 'string' ? detail : 'Nội dung báo cáo chưa hợp lệ. Kiểm tra lại rồi gửi.' };
  }
  if (status === 401) return { tone: 'danger', title: 'Chưa gửi được báo cáo', message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
  if (!status) return { tone: 'danger', title: 'Chưa gửi được báo cáo', message: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.' };
  return { tone: 'danger', title: 'Chưa gửi được báo cáo', message: serverText || 'Chưa gửi được báo cáo. Vui lòng thử lại.' };
}

interface SupportModalProps {
  visible: boolean;
  onClose: () => void;
  profile: any;
}

export default function SupportModal({ visible, onClose, profile }: SupportModalProps) {
  const [category, setCategory] = useState<SupportCategory>('BUG');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ tone: 'ok' | 'warn' | 'danger'; title: string; message: string } | null>(null);
  useEffect(() => { if (visible) setResult(null); }, [visible]);

  const handleSubmit = async () => {
    if (loading) return;
    if (!message.trim()) {
      setResult({ tone: 'danger', title: 'Thiếu nội dung', message: 'Vui lòng mô tả lỗi hoặc góp ý của bạn trước khi gửi.' });
      return;
    }
    setLoading(true); setResult(null);
    try {
      const data = await sendSupportReport(category, message);
      const at = data.receivedAt ? new Date(data.receivedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
      setMessage('');
      setResult({ tone: 'ok', title: 'Đã gửi báo cáo', message: `Bộ phận IT đã nhận${at ? ` lúc ${at}` : ''} và sẽ liên hệ nếu cần thêm thông tin.` });
    } catch (error) {
      setResult(supportError(error));
    } finally { setLoading(false); }
  };

  const info = [
    ['Người báo cáo', profile?.fullName || profile?.username || 'Không rõ'],
    ['Hệ điều hành', `${Platform.OS} ${Platform.Version ?? ''}`.trim()],
    ['Kênh cập nhật', Updates.channel || 'development'],
    ['Mã phiên bản (OTA)', Updates.isEmbeddedLaunch ? 'Bản gốc (APK/IPA)' : (Updates.updateId ? Updates.updateId.substring(0, 8) : 'Không có')],
  ];
  const tone = result ? toneColors[result.tone] : null;

  return (
    <Sheet visible={visible} onClose={onClose} title="Hỗ trợ & báo lỗi" closeLabel="Đóng hỗ trợ">
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={styles.label}>Loại báo cáo</Text>
        <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel="Loại báo cáo">
          {SUPPORT_CATEGORIES.map(([value, text]) => {
            const selected = value === category;
            return <TouchableOpacity key={value} accessibilityRole="radio" accessibilityState={{ selected, checked: selected, disabled: loading }} disabled={loading}
              onPress={() => setCategory(value)} style={[styles.choice, selected && styles.choiceOn]}>
              <Text style={[styles.choiceText, selected && styles.choiceTextOn]}>{text}</Text>
            </TouchableOpacity>;
          })}
        </View>

        <Text accessibilityRole="header" style={styles.sectionTitle}>Thông tin hệ thống gửi kèm</Text>
        <View style={styles.grid}>
          {info.map(([label, value]) => <View key={label} style={styles.kv}><Text style={styles.caption}>{label}</Text><Text selectable style={styles.value}>{value}</Text></View>)}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Mô tả chi tiết vấn đề / Góp ý</Text>
          <TextInput
            style={styles.textArea}
            accessibilityLabel="Mô tả chi tiết vấn đề / Góp ý"
            placeholder="Bạn gặp lỗi gì, ở màn nào, lúc mấy giờ?"
            placeholderTextColor={theme.colors.inkSubtle}
            value={message}
            onChangeText={text => { setMessage(text); if (result?.tone !== 'warn') setResult(null); }}
            editable={!loading}
            maxLength={SUPPORT_MAX_LENGTH}
            multiline
            numberOfLines={6}
            textAlignVertical="top"
          />
          <Text style={[styles.caption, styles.counter]}>{message.length}/{SUPPORT_MAX_LENGTH}</Text>
        </View>

        {result && tone ? <View style={[styles.result, { backgroundColor: UI_HUONG === 'h' ? B.hue.plain.bg : tone.bg }]} accessibilityRole={result.tone === 'ok' ? undefined : 'alert'} accessibilityLiveRegion="polite">
          <Text style={[styles.resultTitle, { color: tone.fg }]}>{result.title}</Text>
          <Text style={[styles.resultText, { color: tone.fg }]}>{result.message}</Text>
        </View> : null}
        <Button title="Gửi báo cáo" accessibilityLabel="Gửi báo cáo hỗ trợ" pearl={KIEU_D && UI_HUONG !== 'h'} loading={loading} onPress={handleSubmit} />
        <Text style={styles.caption}>Báo cáo gửi tới quản trị cấp cao và IT của tổ chức. Không kèm vị trí hay nhật ký trên máy.</Text>
      </ScrollView>
    </Sheet>
  );
}

const c = theme.colors;
const toneColors = {
  ok: { bg: c.successTint, fg: c.successText },
  warn: { bg: c.warningTint, fg: c.warningText },
  danger: { bg: c.dangerTint, fg: c.dangerText },
};
const styles = StyleSheet.create({
  body: { gap: theme.spacing.s3, paddingBottom: theme.spacing.md },
  label: { ...theme.typography.bodyStrong, color: c.ink },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  choice: KIEU_D ? { minHeight: 44, paddingHorizontal: theme.spacing.md, borderRadius: theme.radius.pill, backgroundColor: c.surface, justifyContent: 'center' }
    : { minHeight: 44, paddingHorizontal: theme.spacing.s3, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.borderControl, backgroundColor: c.surface, justifyContent: 'center' },
  choiceOn: KIEU_D ? { backgroundColor: c.navy } : { borderColor: c.navy, backgroundColor: c.navyTint },
  choiceText: { ...theme.typography.body, color: c.ink },
  choiceTextOn: KIEU_D ? { color: c.onNavy, fontFamily: theme.typography.bodyStrong.fontFamily } : { color: c.navy, fontWeight: '600' },
  sectionTitle: { ...theme.typography.overline, color: c.inkMuted, marginTop: theme.spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  kv: { width: '48%', flexGrow: 1, gap: 2, padding: KIEU_D ? theme.spacing.s3 : theme.spacing.sm, borderRadius: theme.radius.control, backgroundColor: KIEU_D ? c.surface : c.surfaceSunken },
  caption: { ...theme.typography.caption, color: c.inkMuted },
  value: { ...theme.typography.body, color: c.ink },
  field: { gap: 6 },
  textArea: { ...(KIEU_D ? theme.typography.body : { fontSize: 16, lineHeight: 22 }), minHeight: 140, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, padding: theme.spacing.s3, color: c.ink, backgroundColor: c.surface },
  counter: { alignSelf: 'flex-end' },
  result: { borderRadius: theme.radius.control, padding: theme.spacing.s3, gap: 2 },
  resultTitle: { ...theme.typography.bodyStrong },
  resultText: { ...theme.typography.body },
});
