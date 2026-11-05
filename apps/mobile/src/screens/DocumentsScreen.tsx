import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Image, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Camera, ImagePlus } from 'lucide-react-native';
import ScreenReveal from '../components/ui/ScreenReveal';
import { Button, Card, ScreenHeader, StateView } from '../components/ui';
import { theme } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { pickReceiptPhoto, sendError } from '../utils/receiptPhoto';
import { getMissingDocuments, MissingDoc, vnd } from '../api/finance';
import { dayLabel } from '../api/salaryAdvance';
import { attachPhoto } from '../api/accountingEntry';

const c = theme.colors, t = theme.typography, sp = theme.spacing;

/**
 * Chụp chứng từ (Giai đoạn 3), the owner's example: an expense was recorded on the web without its receipt. On the phone:
 * take the photo (or pick one) → choose the record → Gửi. Success is shown only after the server stored the file; the web
 * shows the same file on that record right away. Records that already have receipts take more from their own screen.
 */
export default function DocumentsScreen({ navigation }: any) {
  const [uri, setUri] = useState('');
  const [list, setList] = useState<MissingDoc[] | null>(null);
  const [listError, setListError] = useState<unknown>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setList(await getMissingDocuments()); setListError(null); } catch (e) { setListError(e); setList(prev => prev || []); } finally { setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const pick = async (source: 'camera' | 'library') => {
    setError(null); setNotice(null);
    const r = await pickReceiptPhoto(source);
    if (!r) return;
    if ('error' in r) setError(r.error); else setUri(r.uri);
  };
  const send = async () => {
    if (!uri || !chosen || busy) return;
    const record = (list || []).find(d => d.id === chosen);
    setBusy(true); setError(null);
    try {
      await attachPhoto(chosen, uri);
      hapticFeedback.success();
      setNotice(`Đã lưu chứng từ vào hồ sơ “${record?.title || 'đã chọn'}”. Web Kế toán thấy ngay.`);
      setUri(''); setChosen(null);
      await load();
    } catch (e) { setError(sendError(e, 'Chưa gửi được chứng từ')); } finally { setBusy(false); }
  };

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader title="Chụp chứng từ" subtitle="Chụp ảnh, chọn hồ sơ, bấm Gửi" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={c.navy} />}>
        {notice ? <Text style={[s.strong, { color: c.successText }]} accessibilityRole="alert">{notice}</Text> : null}

        <Text style={s.section} accessibilityRole="header">1. Ảnh chứng từ</Text>
        {uri ? (
          <View style={s.gap}>
            <Image source={{ uri }} style={s.preview} resizeMode="cover" accessibilityLabel="Ảnh chứng từ sẽ gửi" />
            <Button title="Chụp lại" variant="ghost" size="sm" onPress={() => pick('camera')} disabled={busy} />
          </View>
        ) : (
          <View style={s.row}>
            <Button title="Chụp ảnh" style={{ flex: 1 }} icon={<Camera size={18} color={c.onNavy} />} onPress={() => pick('camera')} />
            <Button title="Chọn ảnh" variant="secondary" style={{ flex: 1 }} icon={<ImagePlus size={18} color={c.ink} />} onPress={() => pick('library')} />
          </View>
        )}

        <Text style={s.section} accessibilityRole="header">2. Hồ sơ cần gắn{list ? ` (${list.length} đang thiếu chứng từ)` : ''}</Text>
        {list === null ? <StateView kind="loading" skeletonRows={3} title="Đang tải hồ sơ thiếu chứng từ…" />
          : listError && !list.length ? <StateView kind="error" error={listError} title="Chưa tải được hồ sơ thiếu chứng từ" onRetry={() => { setList(null); void load(); }} />
          : !list.length ? <Card><Text style={[s.strong, { color: c.successText }]}>Không có hồ sơ nào thiếu chứng từ.</Text><Text style={s.hint}>Thêm chứng từ cho hồ sơ khác: mở hồ sơ đó rồi bấm “Chụp chứng từ”.</Text></Card>
          : <Card padding="xs">{list.map((d, i) => {
            const on = d.id === chosen;
            return (
              <Pressable key={d.id} onPress={() => setChosen(d.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                accessibilityLabel={`${d.title}, ${d.party}, ${vnd(d.amount)}, ngày ${dayLabel(d.date)}`} style={[s.item, i > 0 && s.line, on && s.itemOn]}>
                <View style={[s.radio, on && s.radioOn]} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.strong} numberOfLines={1}>{d.title}</Text>
                  <Text style={s.hint} numberOfLines={1}>{d.party} · {dayLabel(d.date)}</Text>
                </View>
                <Text style={s.money}>{vnd(d.amount, false)}</Text>
              </Pressable>
            );
          })}</Card>}

        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        <Button title={busy ? 'Đang gửi…' : 'Gửi chứng từ'} size="lg" onPress={send} loading={busy} disabled={busy || !uri || !chosen}
          accessibilityHint="Lưu ảnh vào hồ sơ đã chọn" />
        {!uri || !chosen ? <Text style={s.hint}>{!uri ? 'Chụp hoặc chọn ảnh trước.' : 'Chọn hồ sơ cần gắn.'}</Text> : null}
        <Text style={s.hint}>Ảnh lưu riêng tư trong hệ thống của công ty, chỉ Kế toán và chủ xem được. Chưa lưu lên Google Drive.</Text>
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  content: { paddingHorizontal: sp.md, paddingTop: sp.xs, paddingBottom: 120, gap: sp.s3 },
  gap: { gap: sp.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  section: { ...t.sectionTitle, color: c.ink, marginTop: sp.sm },
  strong: { ...t.bodyStrong, color: c.ink },
  hint: { ...t.caption, color: c.inkMuted },
  error: { ...t.bodyStrong, color: c.dangerText },
  money: { ...t.bodyStrong, color: c.ink, fontVariant: ['tabular-nums'] },
  preview: { width: '100%', height: 260, borderRadius: theme.radius.card, backgroundColor: c.surfaceSunken },
  item: { flexDirection: 'row', alignItems: 'center', gap: sp.s3, minHeight: 60, paddingHorizontal: sp.s3, paddingVertical: sp.sm },
  itemOn: { backgroundColor: c.navyTint },
  line: { borderTopWidth: 1, borderTopColor: c.line },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: c.borderControl },
  radioOn: { borderColor: c.navy, borderWidth: 6 },
});
