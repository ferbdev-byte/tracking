import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, ImagePlus } from 'lucide-react-native';
import ScreenReveal from '../components/ui/ScreenReveal';
import { Button, ScreenHeader } from '../components/ui';
import { theme, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { pickReceiptPhoto, sendError } from '../utils/receiptPhoto';
import { saveToInbox } from '../api/accountingEntry';
import { T } from '../components/look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270): the step's one main action is the pearl button

/**
 * Gửi giấy tờ (B116 GĐ2, Văn phòng): take or pick a photo of a paper, look at it, send it into the company's document inbox.
 * The accountant files it on the web. Office staff see nothing of the inbox, the cash book or the bank: the server lets this
 * role through only for the upload. Success is shown only after the server stored the file.
 */
export default function SendDocumentScreen({ navigation }: any) {
  const [uri, setUri] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = async (source: 'camera' | 'library') => {
    setError(null); setNotice(null);
    const r = await pickReceiptPhoto(source);
    if (!r) return;
    if ('error' in r) setError(r.error); else setUri(r.uri);
  };
  const send = async () => {
    if (!uri || busy) return;
    setBusy(true); setError(null);
    try {
      const r = await saveToInbox(uri);
      hapticFeedback.success();
      setNotice(r.already ? 'Ảnh này đã gửi rồi. Kế toán đã có.' : 'Đã gửi cho kế toán.');
      setUri('');
    } catch (e) { setError(sendError(e, 'Chưa gửi được giấy tờ')); } finally { setBusy(false); }
  };

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="SendDocument" title="Gửi giấy tờ" subtitle="Chụp ảnh giấy tờ, gửi cho kế toán" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        {notice ? <Text style={[s.strong, { color: c.successText }]} accessibilityRole="alert">{notice}</Text> : null}
        {uri ? (
          <View style={s.gap}>
            <Image source={{ uri }} style={s.preview} resizeMode="contain" accessibilityLabel="Ảnh giấy tờ sẽ gửi" />
            <Text style={s.body}>Ảnh có rõ chữ không? Mờ thì bấm “Chụp lại”.</Text>
            <Button title={busy ? 'Đang gửi…' : 'Gửi cho kế toán'} size="lg" pearl={KIEU_D} onPress={send} loading={busy} disabled={busy}
              accessibilityHint="Gửi ảnh vào hộp giấy tờ của công ty" />
            <Button title="Chụp lại" variant="secondary" size="lg" onPress={() => pick('camera')} disabled={busy} />
          </View>
        ) : (
          <View style={s.gap}>
            <Button title="Chụp giấy tờ" size="lg" pearl={KIEU_D && Camera} icon={<Camera size={22} color={c.onNavy} />} onPress={() => pick('camera')} />
            <Button title="Chọn ảnh" variant="secondary" size="lg" icon={<ImagePlus size={22} color={c.ink} />} onPress={() => pick('library')}
              accessibilityHint="Chọn ảnh giấy tờ đã chụp sẵn trong máy" />
          </View>
        )}
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        <Text style={s.hint}>Ảnh gửi vào hệ thống của công ty. Chỉ kế toán và chủ xem được.</Text>
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: sp.md, paddingTop: sp.xs, paddingBottom: 120, gap: sp.s3 },
  gap: { gap: sp.s3 },
  body: { ...t.bodyLg, color: c.ink },
  strong: { ...t.bodyStrong, color: c.ink },
  hint: { ...t.caption, color: c.inkMuted },
  error: { ...t.bodyStrong, color: c.dangerText },
  preview: { width: '100%', height: 320, borderRadius: theme.radius.card, backgroundColor: KIEU_D ? c.surface : c.surfaceSunken },
  // hướng H (B270-2o): the picture on a quiet block round 36; no word under 15
  ...(KIEU_D && UI_HUONG === 'h' ? {
    content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 120, gap: 16 },
    gap: { gap: 14 },
    body: { ...T.body, color: B.ink },
    strong: { ...T.strong, color: B.ink },
    hint: { ...T.small, color: B.mute },
    error: { ...T.strong, color: B.bad },
    preview: { width: '100%', height: 320, borderRadius: 36, backgroundColor: B.hue.plain.bg, ...B.glass },
  } as const : {}),
});
