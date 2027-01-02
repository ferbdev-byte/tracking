import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import uuid from 'react-native-uuid';
import { Camera } from 'lucide-react-native';
import ScreenReveal from '../components/ui/ScreenReveal';
import { AnimatedCheck, Button, ScreenHeader } from '../components/ui';
import PaperCheck from '../components/PaperCheck';
import { theme, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { sendError } from '../utils/receiptPhoto';
import { scanPaper } from '../services/paperScanner';
import { confirmPaper, deliverPaper, keepPaper, notRead, Paper, savedText } from '../api/papers';
import { roleGroups } from '../navigation/roleGroups';
import { T } from '../components/look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270): the step's one main action is the pearl button
type Step = { at: 'scan' } | { at: 'read' } | { at: 'check'; paper: Paper } | { at: 'saved'; text: string } | { at: 'kept' } | { at: 'idle'; error?: string };

/**
 * Chụp giấy tờ (đề xuất B240f): the scanner opens at once; the machine reads the paper; the person checks it beside its
 * picture and says "Đúng, lưu". No typing unless a field is wrong. Without a network the pages wait on the phone.
 */
export default function ScanPaperScreen({ navigation }: any) {
  const [step, setStep] = useState<Step>({ at: 'scan' });
  const [accountant, setAccountant] = useState(false);
  const [busy, setBusy] = useState(false);
  const idRef = useRef('');

  const scan = useCallback(async () => {
    setStep({ at: 'scan' });
    const r = await scanPaper();
    if (!r) { setStep({ at: 'idle' }); return; }
    if ('error' in r) { setStep({ at: 'idle', error: r.error }); return; }
    idRef.current = String(uuid.v4());
    setStep({ at: 'read' });
    try {
      const paper = await deliverPaper(idRef.current, r.pages);
      // null: a server without /papers took the pages into the old paper inbox
      setStep(paper ? { at: 'check', paper } : { at: 'saved', text: 'Đã gửi cho kế toán.' });
    } catch (e: any) {
      // the machine could not read it, but the pages are with kế toán already: the server's own words, nothing to do again
      if (notRead(e)) { setStep({ at: 'saved', text: e.response.data.error }); return; }
      if (e?.response) { setStep({ at: 'idle', error: sendError(e, 'Máy chưa đọc được giấy này') }); return; }
      await keepPaper({ id: idRef.current, pages: r.pages }).catch(() => {});
      setStep({ at: 'kept' });
    }
  }, []);

  useEffect(() => {
    AsyncStorage.getItem('user').then(u => setAccountant(roleGroups(JSON.parse(u || 'null')?.role).includes('accounting'))).catch(() => {});
    void scan();
  }, [scan]);

  const save = async (p: Paper) => {
    if (busy) return;
    setBusy(true);
    try { const saved = await confirmPaper(p); hapticFeedback.success(); setStep({ at: 'saved', text: savedText(saved, accountant) }); }
    catch (e) { setStep({ at: 'idle', error: sendError(e, 'Chưa lưu được giấy tờ') }); }
    finally { setBusy(false); }
  };

  const again = <Button title="Chụp tờ khác" size="lg" pearl={KIEU_D && Camera} icon={<Camera size={22} color={c.onNavy} />} onPress={scan} />;
  // D: it stands in the mist tile, like the line after a save
  const kept = <Text style={s.big} accessibilityRole="alert">Chưa có mạng. Giấy đã giữ trong máy, có mạng sẽ tự gửi.</Text>;
  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="ScanPaper" title="Chụp giấy tờ" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {step.at === 'scan' || step.at === 'read' ? (
          <View style={s.center} accessibilityLiveRegion="polite">
            <ActivityIndicator size="large" color={c.ink} />
            <Text style={s.big}>{step.at === 'scan' ? 'Đang mở máy quét…' : 'Máy đang đọc giấy…'}</Text>
          </View>
        ) : step.at === 'check' ? (
          <PaperCheck paper={step.paper} accountant={accountant} busy={busy} onSave={save} />
        ) : step.at === 'saved' ? (
          <View style={s.gap}>
            <View style={s.center}><AnimatedCheck size={64} color={UI_KIEU === 'd' && UI_HUONG === 'h' ? B.key.bg : undefined} /><Text style={s.big} accessibilityRole="alert">{step.text}</Text></View>
            {again}
            <Button title="Xong" variant="secondary" size="lg" onPress={() => navigation.goBack()} />
          </View>
        ) : step.at === 'kept' ? (
          <View style={s.gap}>
            {KIEU_D ? <View style={s.center}>{kept}</View> : kept}
            {again}
            <Button title="Xong" variant="secondary" size="lg" onPress={() => navigation.goBack()} />
          </View>
        ) : (
          <View style={s.gap}>
            {step.error ? <Text style={s.error} accessibilityRole="alert">{step.error}</Text> : null}
            <Button title="Chụp giấy tờ" size="lg" pearl={KIEU_D && Camera} icon={<Camera size={22} color={c.onNavy} />} onPress={scan} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: sp.md, paddingTop: sp.xs, paddingBottom: 120, gap: sp.s3 },
  gap: { gap: sp.s3 },
  // D: what the machine is doing, and what it did, stand in a mist tile
  center: { alignItems: 'center', gap: sp.s3, paddingVertical: sp.lg, ...(KIEU_D ? { paddingVertical: sp.xl, paddingHorizontal: sp.md, borderRadius: theme.radius.card, backgroundColor: c.surface } : null) },
  big: { ...t.bodyLg, fontSize: 19, lineHeight: 27, color: c.ink, textAlign: 'center' },
  error: { ...t.bodyStrong, fontSize: 17, color: c.dangerText },
  // hướng H (B270-2o): what the machine is doing and what it did stand on the soft tint round 44, the words in the title size
  ...(UI_KIEU === 'd' && UI_HUONG === 'h' ? {
    content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 120, gap: 16 },
    gap: { gap: 14 },
    center: { alignItems: 'center', gap: 14, paddingVertical: 32, paddingHorizontal: 20, borderRadius: 44, backgroundColor: B.tint },
    big: { ...T.title, color: B.ink, textAlign: 'center' },
    error: { ...T.strong, color: B.bad },
  } as const : {}),
});
