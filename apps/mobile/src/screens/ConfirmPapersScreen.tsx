import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import ScreenReveal from '../components/ui/ScreenReveal';
import { Button, ScreenHeader, StateView } from '../components/ui';
import PaperCheck from '../components/PaperCheck';
import { theme, UI_HUONG, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { sendError } from '../utils/receiptPhoto';
import { confirmPaper, confirmPapers, listPapers, Paper, savedText, sure } from '../api/papers';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270-3): with a paper on screen the pearl is PaperCheck's own "Đúng, lưu"; only the empty state's "Xong" takes one here
const KIEU_D = UI_KIEU === 'd';

/** Kế toán (đề xuất B240f): the papers the machine read, one at a time; the ones read with no doubt can be saved together. */
export default function ConfirmPapersScreen({ navigation }: any) {
  const [papers, setPapers] = useState<Paper[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => { return listPapers().then(setPapers).catch(e => { setError(sendError(e, 'Chưa tải được giấy tờ')); setPapers([]); }); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const top = useRef<ScrollView>(null);
  const run = async (job: () => Promise<string>) => {
    if (busy) return;
    setBusy(true); setError(null);
    // back to the top after either result: the notice and the next paper start there, the button was at the bottom.
    // The list is loaded again before the notice and the buttons: a paper just saved never shows as still waiting.
    try { const text = await job(); hapticFeedback.success(); await load(); setNotice(text); } catch (e) { setError(sendError(e, 'Chưa lưu được')); } finally { setBusy(false); top.current?.scrollTo({ y: 0, animated: true }); }
  };
  const first = papers?.[0];
  const sureOnes = (papers || []).filter(sure);
  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="ConfirmPapers" title="Xác nhận giấy tờ" subtitle={papers?.length ? `Còn ${papers.length} tờ máy đã đọc` : undefined} onBack={() => navigation.goBack()} />
      <ScrollView ref={top} contentContainerStyle={s.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {notice ? <Text style={s.notice} accessibilityRole="alert">{notice}</Text> : null}
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        {papers === null ? <StateView kind="loading" title="Đang tải giấy tờ…" />
          : !first ? <View style={s.gap}><Text style={s.big}>Hết giấy tờ chờ xác nhận.</Text><Button title="Xong" size="lg" pearl={KIEU_D && UI_HUONG !== 'h'} onPress={() => navigation.goBack()} /></View>
          : <>
            <PaperCheck key={first.id} paper={first} accountant busy={busy} onSave={p => run(async () => savedText(await confirmPaper(p), true))} />
            {sureOnes.length > 1 ? <Button title={`Đúng hết (${sureOnes.length} tờ)`} variant="secondary" size="lg" disabled={busy}
              onPress={() => run(async () => `Đã lưu ${(await confirmPapers(sureOnes.map(p => p.id))).saved} tờ vào hồ sơ.`)}
              accessibilityLabel={`Đúng hết, lưu ${sureOnes.length} tờ máy đọc chắc chắn`} accessibilityHint="Tờ có ô màu vàng không lưu theo cách này" /> : null}
          </>}
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: sp.md, paddingTop: sp.xs, paddingBottom: 120, gap: sp.s3 },
  gap: { gap: sp.s3 },
  big: { ...t.bodyLg, fontSize: 19, lineHeight: 27, color: c.ink },
  notice: { ...t.bodyStrong, fontSize: 17, color: c.successText },
  error: { ...t.bodyStrong, fontSize: 17, color: c.dangerText },
});
