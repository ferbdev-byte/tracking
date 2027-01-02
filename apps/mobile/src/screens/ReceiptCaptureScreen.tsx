import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Camera, Check, ImagePlus } from 'lucide-react-native';
import ScreenReveal from '../components/ui/ScreenReveal';
import { Button, Card, ScreenHeader, StateView } from '../components/ui';
import { theme, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { pickReceiptPhoto, sendError } from '../utils/receiptPhoto';
import { isConnectionError } from '../api/accountingEntry';
import { findLines, pairReceipt, readReceipt, uploadReceiptPage, type AcbLine, type Reading } from '../api/receiptCapture';
import { forgetPhotos, keepReceipt, keptCount, lineText, MAX_PAGES, money, readingRows, sendKept } from '../accounting/receiptFlow';
import { SCREEN_GUIDES } from '../utils/screenGuides';
import { bloomLook as B } from '../theme/bloom';
import { BloomKey, T } from '../components/look/bloom';
import { DESK_H as H, Field } from '../components/look/bloomDesk';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270-3): the one main button of each step carries the pearl
const KIEU_D = UI_KIEU === 'd';
// Hướng H (B270-3o): what the machine read is a pale field, the ACB line it found the violet one (the answer now), the
// saved paper a pale one; each step has one solid key, the other way out is plain.
const UUID =/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Step = 'shoot' | 'busy' | 'pick' | 'done';
// the header's "Màn này để …" line (B116: every screen has one, from utils/screenGuides.ts)
export const PURPOSE = `Màn này để ${SCREEN_GUIDES.ReceiptCapture.purpose}.`;

/**
 * Chụp hóa đơn (B116 GĐ1, Đề xuất 5): take every page → "Xong, gửi" → the machine reads it and shows the ACB line it matches →
 * "Đúng, lưu" (or "Không phải" for the next one). No line matches: the photo stays in "Chờ ghép", to be paired later here or on
 * the web. Opened from the "Vừa chi" push, the photo goes straight to that line. No network: the pages are kept on the phone
 * and sent by themselves later. One main button on each step.
 */
export default function ReceiptCaptureScreen({ navigation, route }: any) {
  const pushLine: string | null = UUID.test(String(route?.params?.lineId || '')) ? route.params.lineId : null;
  const pushAmount = /^\d{1,12}$/.test(String(route?.params?.amount || '')) ? String(route.params.amount) : null;
  const [me, setMe] = useState<string | null>(null);
  const [pages, setPages] = useState<string[]>([]);
  const [step, setStep] = useState<Step>('shoot');
  const [busyText, setBusyText] = useState('');
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [reading, setReading] = useState<Reading | null>(null);
  const [lines, setLines] = useState<AcbLine[]>([]);
  const [at, setAt] = useState(0);
  const [typed, setTyped] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kept, setKept] = useState(0);

  useEffect(() => {
    void (async () => {
      let id: string | null = null;
      try { const u = JSON.parse((await AsyncStorage.getItem('user')) || 'null'); id = u?.id || null; } catch {}
      setMe(id);
      setKept(await keptCount(id));
      const r = await sendKept(id).catch(() => null);
      if (r) setKept(r.left);
    })();
  }, []);

  const reset = () => { setPages([]); setFileIds([]); setReading(null); setLines([]); setAt(0); setTyped(''); setDone(null); setError(null); setStep('shoot'); };
  const shoot = async (source: 'camera' | 'library') => {
    setError(null);
    const r = await pickReceiptPhoto(source);
    if (!r) return;
    if ('error' in r) { setError(r.error); return; }
    hapticFeedback.touch();
    setPages(p => [...p, r.uri].slice(0, MAX_PAGES));
  };
  const pairAll = (ids: string[], lineId: string) => Promise.all(ids.map(id => pairReceipt(id, lineId)));
  const saved = (results: { entryId: string | null }[]) =>
    results.some(r => r.entryId) ? 'Đã lưu. Ảnh đã vào hồ sơ của khoản này.' : 'Đã lưu. Khi khoản này được ghi sổ, ảnh tự vào hồ sơ.';

  const send = async () => {
    if (!pages.length) return;
    setError(null); setStep('busy'); setBusyText(`Đang gửi ${pages.length} tờ…`);
    const ids: string[] = [];
    try {
      for (const uri of pages) ids.push((await uploadReceiptPage(uri)).id);
    } catch (e) {
      if (isConnectionError(e) && me) {
        await keepReceipt(me, pages, pushLine, ids);
        setKept(await keptCount(me));
        setDone('Mất mạng. Ảnh đã giữ trên máy, tự gửi khi có mạng.'); setStep('done');
      } else { setError(sendError(e, 'Chưa gửi được ảnh')); setStep('shoot'); }
      return;
    }
    await forgetPhotos(pages);
    setFileIds(ids);
    if (pushLine) {
      try { setDone(saved(await pairAll(ids, pushLine))); hapticFeedback.success(); setStep('done'); }
      catch (e) { setError(sendError(e, 'Đã gửi ảnh nhưng chưa ghép được')); setDone('Ảnh đã vào Chờ ghép.'); setStep('done'); }
      return;
    }
    setBusyText('Máy đang đọc hóa đơn…');
    let got: { reading: Reading; matches: AcbLine[] } | null = null;
    // read page by page until one shows the amount (the total is often on the last page)
    for (const id of ids) {
      try { const r = await readReceipt(id); if (!got || r.reading?.amount) got = r; if (r.reading?.amount) break; } catch { break; }
    }
    setReading(got?.reading ?? null); setLines(got?.matches ?? []); setAt(0); setStep('pick');
  };
  const save = async (line: AcbLine) => {
    setError(null); setStep('busy'); setBusyText('Đang lưu…');
    try { setDone(saved(await pairAll(fileIds, line.id))); hapticFeedback.success(); setStep('done'); }
    catch (e) { setError(sendError(e, 'Chưa lưu được')); setStep('pick'); }
  };
  const search = async () => {
    const amount = typed.replace(/\D/g, '').replace(/^0+/, '');
    if (!amount) { setError('Gõ số tiền trên hóa đơn.'); return; }
    setError(null); setStep('busy'); setBusyText('Đang tìm dòng ACB…');
    try { setLines(await findLines(amount, reading?.date)); setAt(0); } catch (e) { setError(sendError(e, 'Chưa tìm được')); }
    setStep('pick');
  };
  const waiting = () => { setDone('Ảnh đã vào Chờ ghép. Ghép sau ở “Chụp chứng từ” hoặc trên web.'); setStep('done'); };
  const line = lines[at];
  const rows = readingRows(reading);

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="ReceiptCapture" title="Chụp hóa đơn" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {pushLine ? <Text style={s.box} testID="receipt-push-line">Khoản vừa chi{pushAmount ? ` ${money(pushAmount)}` : ''}. Ảnh sẽ lưu vào khoản này.</Text> : null}
        {kept ? <Text style={s.text}>Còn {kept} hóa đơn giữ trên máy, tự gửi khi có mạng.</Text> : null}
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}

        {H && step === 'shoot' ? <>
          {pages.length ? <>
            <Text style={s.strong}>Đã chụp {pages.length} tờ</Text>
            <View style={s.thumbs}>{pages.map((uri, i) => <Image key={uri} source={{ uri }} style={s.thumb} accessibilityLabel={`Tờ ${i + 1}`} />)}</View>
            {pages.length < MAX_PAGES ? <BloomKey tone="plain" icon={Camera} label={`Chụp tờ ${pages.length + 1}`} onPress={() => shoot('camera')} /> : null}
            <View testID="receipt-send"><BloomKey big label={`Xong, gửi ${pages.length} tờ`} onPress={send} /></View>
          </> : <>
            <View testID="receipt-shoot"><BloomKey big icon={Camera} label="Chụp tờ 1" onPress={() => shoot('camera')} /></View>
            <BloomKey tone="plain" icon={ImagePlus} label="Chọn ảnh có sẵn" onPress={() => shoot('library')} />
            <Text style={s.text}>Hóa đơn nhiều tờ: chụp hết từng tờ rồi bấm Xong.</Text>
          </>}
        </> : null}
        {H && step === 'pick' ? <>
          <Field hue="plain">
            <Text style={[T.title, { color: B.hue.plain.on }]}>{rows.length ? 'Máy đọc được' : 'Máy chưa đọc được số tiền.'}</Text>
            {rows.map(([k, v]) => <View key={k} style={s.row}><Text style={[T.body, { color: B.hue.plain.mute }]}>{k}</Text><Text style={[T.strong, { color: B.hue.plain.on }]}>{v}</Text></View>)}
          </Field>
          {line ? <>
            <Field hue="violet">
              <View style={s.gap} accessibilityLabel={`${lineText(line)}, ${line.description}`}>
                <Text style={[T.title, { color: B.hue.violet.on }]}>{lineText(line)}</Text>
                <Text style={[T.body, { color: B.hue.violet.on }]} numberOfLines={2}>{line.description}</Text>
                <Text style={[T.body, { color: B.hue.violet.mute }]}>{line.accountName}</Text>
              </View>
            </Field>
            <View testID="receipt-save"><BloomKey big icon={Check} label="Đúng, lưu" onPress={() => save(line)} /></View>
            <BloomKey tone="plain" label="Không phải" onPress={() => (at + 1 < lines.length ? setAt(at + 1) : setLines([]))} />
          </> : <>
            <Text style={s.strong}>Không khớp dòng ACB nào.</Text>
            <Text style={s.text}>Gõ số tiền trên hóa đơn để tìm lại, hoặc để ảnh vào Chờ ghép.</Text>
            <TextInput style={s.input} value={typed} onChangeText={setTyped} keyboardType="number-pad" maxLength={15} placeholder="Số tiền, ví dụ 8500000"
              placeholderTextColor={B.mute} accessibilityLabel="Số tiền trên hóa đơn" />
            <BloomKey tone="plain" label="Tìm theo số tiền này" onPress={search} />
            <View testID="receipt-wait"><BloomKey big label="Để vào Chờ ghép" onPress={waiting} /></View>
          </>}
        </> : null}
        {H && step === 'done' ? <>
          <Field hue="plain"><Text style={[T.title, { color: B.hue.plain.on }]} accessibilityRole="alert">{done}</Text></Field>
          <BloomKey big icon={Camera} label="Chụp hóa đơn khác" onPress={reset} />
        </> : null}

        {!H && step === 'shoot' ? <>
          {pages.length ? <>
            <Text style={s.strong}>Đã chụp {pages.length} tờ</Text>
            <View style={s.thumbs}>{pages.map((uri, i) => <Image key={uri} source={{ uri }} style={s.thumb} accessibilityLabel={`Tờ ${i + 1}`} />)}</View>
            {pages.length < MAX_PAGES ? <Button title={`Chụp tờ ${pages.length + 1}`} size="lg" variant="secondary" icon={<Camera size={20} color={c.ink} />} onPress={() => shoot('camera')} /> : null}
            <Button title={`Xong, gửi ${pages.length} tờ`} size="lg" pearl={KIEU_D} onPress={send} testID="receipt-send" />
          </> : <>
            <Button title="Chụp tờ 1" size="lg" pearl={KIEU_D ? Camera : undefined} icon={KIEU_D ? undefined : <Camera size={20} color={c.onNavy} />} onPress={() => shoot('camera')} testID="receipt-shoot" />
            <Button title="Chọn ảnh có sẵn" size="lg" variant="ghost" icon={<ImagePlus size={20} color={c.navy} />} onPress={() => shoot('library')} />
            <Text style={s.text}>Hóa đơn nhiều tờ: chụp hết từng tờ rồi bấm Xong.</Text>
          </>}
        </> : null}

        {step === 'busy' ? <StateView kind="loading" title={busyText} /> : null}

        {!H && step === 'pick' ? <>
          <Card style={s.gap}>
            <Text style={s.strong}>{rows.length ? 'Máy đọc được' : 'Máy chưa đọc được số tiền.'}</Text>
            {rows.map(([k, v]) => <View key={k} style={s.row}><Text style={s.text}>{k}</Text><Text style={s.strong}>{v}</Text></View>)}
          </Card>
          {line ? <>
            <Card style={s.gap} accessibilityLabel={`${lineText(line)}, ${line.description}`}>
              <Text style={s.strong}>{lineText(line)}</Text>
              <Text style={s.text} numberOfLines={2}>{line.description}</Text>
              <Text style={s.text}>{line.accountName}</Text>
            </Card>
            <Button title="Đúng, lưu" size="lg" pearl={KIEU_D ? Check : undefined} onPress={() => save(line)} testID="receipt-save" />
            <Button title="Không phải" size="lg" variant="secondary" onPress={() => (at + 1 < lines.length ? setAt(at + 1) : setLines([]))} />
          </> : <>
            <Text style={s.strong}>Không khớp dòng ACB nào.</Text>
            <Text style={s.text}>Gõ số tiền trên hóa đơn để tìm lại, hoặc để ảnh vào Chờ ghép.</Text>
            <TextInput style={s.input} value={typed} onChangeText={setTyped} keyboardType="number-pad" maxLength={15} placeholder="Số tiền, ví dụ 8500000"
              placeholderTextColor={c.inkSubtle} accessibilityLabel="Số tiền trên hóa đơn" />
            <Button title="Tìm theo số tiền này" size="lg" variant="secondary" onPress={search} />
            <Button title="Để vào Chờ ghép" size="lg" pearl={KIEU_D} onPress={waiting} testID="receipt-wait" />
          </>}
        </> : null}

        {!H && step === 'done' ? <>
          <Text style={[s.strong, { color: c.successText }]} accessibilityRole="alert">{done}</Text>
          <Button title="Chụp hóa đơn khác" size="lg" pearl={KIEU_D ? Camera : undefined} onPress={reset} />
        </> : null}
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: sp.md, paddingTop: sp.xs, paddingBottom: 120, gap: sp.s3 },
  gap: { gap: sp.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: sp.sm },
  text: H ? { ...T.body, color: B.mute } : { ...t.bodyLg, color: c.inkMuted },
  strong: H ? { ...T.title, color: B.ink } : { ...t.h3, color: c.ink },
  error: H ? { ...T.strong, color: B.bad } : { ...t.h3, color: c.dangerText },
  box: H ? { ...T.strong, color: B.hue.plain.on, backgroundColor: B.hue.plain.bg, padding: 20, borderRadius: 32, overflow: 'hidden' }
    : { ...t.bodyLg, color: c.ink, backgroundColor: c.navyTint, padding: sp.s3, borderRadius: theme.radius.control },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm },
  thumb: { width: 96, height: 128, borderRadius: H ? 24 : theme.radius.control, backgroundColor: c.surfaceSunken },
  input: H ? { ...T.title, color: B.ink, minHeight: 72, borderWidth: 3, borderColor: B.fieldLine, borderRadius: 28, paddingHorizontal: 18, backgroundColor: B.field, fontVariant: ['tabular-nums'] }
    : { ...t.bodyLg, color: c.ink, minHeight: 52, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: sp.s3, backgroundColor: c.surface },
});
