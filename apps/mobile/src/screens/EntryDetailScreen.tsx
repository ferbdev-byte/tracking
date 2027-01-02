import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Camera, ImagePlus, FileText } from 'lucide-react-native';
import ScreenReveal from '../components/ui/ScreenReveal';
import { Button, Card, Chip, ScreenHeader, StateView } from '../components/ui';
import { formatVnTime } from '../components/DatePickerModal';
import { theme, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { pickReceiptPhoto, sendError } from '../utils/receiptPhoto';
import { vnd } from '../api/finance';
import { dayLabel } from '../api/salaryAdvance';
import { attachPhoto, downloadDocument, EntryDoc, EntryGoods, entryStateText, EntryView, getEntry, groupDigits, KIND_TEXT, quantityText } from '../api/accountingEntry';
import { bloomLook as B } from '../theme/bloom';
import { BloomKey, T } from '../components/look/bloom';
import { DESK_H as H, Field } from '../components/look/bloomDesk';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270-3): "Chụp chứng từ" is the screen's pearl button, on its own row above "Chọn ảnh"
const KIEU_D = UI_KIEU === 'd';
// Hướng H (B270-3o): the record heads the screen as the field of the one main colour, its amount large; "Chụp chứng từ"
// is the one solid key, "Chọn ảnh" the plain one under it.
const MAX_DOCS = 5;
// files the phone does not open itself (Giai đoạn 4: an Excel or Word file from the document inbox can be a record's document)
const OTHER_KIND: Record<string, string> = {
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word',
};

/** One receipt: images open in place after an authenticated download (never a public link); PDFs are named, opened on the web. */
export function DocRow({ doc }: { doc: EntryDoc }) {
  const [uri, setUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const image = doc.mime.startsWith('image/');
  const open = async () => {
    if (uri) { setUri(null); return; }
    setBusy(true); setError(null);
    try { setUri(await downloadDocument(doc)); } catch (e) { setError(sendError(e, 'Chưa mở được chứng từ')); } finally { setBusy(false); }
  };
  return (
    <View style={s.gap}>
      <View style={s.row}>
        <FileText size={18} color={c.inkMuted} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.strong} numberOfLines={1}>{doc.name}</Text>
          <Text style={s.hint}>Tải lên {formatVnTime(doc.createdAt)}</Text>
        </View>
        {image ? <Button title={uri ? 'Ẩn' : 'Xem'} variant="ghost" size="sm" onPress={open} loading={busy} accessibilityLabel={`${uri ? 'Ẩn' : 'Xem'} chứng từ ${doc.name}`} /> : <Text style={s.hint}>{OTHER_KIND[doc.mime] || 'Tệp'} · mở trên web</Text>}
      </View>
      {uri ? <Image source={{ uri }} style={s.preview} resizeMode="contain" accessibilityLabel={`Ảnh chứng từ ${doc.name}`} /> : null}
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}

/** What was sold or bought (09/11/2026): each line at the price of its own day, and their sum (= the record's amount). */
export function GoodsList({ goods, kind }: { goods: EntryGoods[]; kind: string }) {
  const total = goods.reduce((n, g) => n + BigInt(g.amount || '0'), BigInt(0)).toString();
  return (
    <>
      <Text style={s.section} accessibilityRole="header">Hàng hóa {['INCOME', 'RECEIVABLE'].includes(kind) ? 'bán' : 'mua'} ({goods.length})</Text>
      <Card style={s.gap}>
        {goods.map((g, i) => (
          <View key={i} style={[s.goodsRow, i > 0 && s.goodsLine]} accessible
            accessibilityLabel={`${g.name}, ${quantityText(g.quantity)} ${g.unit}, đơn giá ${groupDigits(g.unitPrice)} đồng, thành tiền ${groupDigits(g.amount)} đồng`}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.strong}>{g.name}</Text>
              <Text style={s.hint}>{quantityText(g.quantity)} {g.unit} × {groupDigits(g.unitPrice)} đ/{g.unit}</Text>
            </View>
            <Text style={s.money}>{groupDigits(g.amount)} đ</Text>
          </View>
        ))}
        <View style={[s.goodsRow, s.goodsLine]}>
          <Text style={[s.strong, { flex: 1 }]}>Tổng</Text>
          <Text style={s.money}>{groupDigits(total)} đ</Text>
        </View>
      </Card>
    </>
  );
}

/**
 * Một hồ sơ trên điện thoại (Giai đoạn 3): the same record the web shows — what, who, how much, its state words — and its
 * receipts. The accountant can photograph a receipt and attach it here; editing and corrections stay on the web.
 */
export default function EntryDetailScreen({ navigation, route }: any) {
  const id: string = route?.params?.id || '';
  const [view, setView] = useState<EntryView | null | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [sendErr, setSendErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setView(await getEntry(id)); setError(null); } catch (e) { setError(e); } finally { setRefreshing(false); }
  }, [id]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const add = async (source: 'camera' | 'library') => {
    setNotice(null); setSendErr(null);
    const r = await pickReceiptPhoto(source);
    if (!r) return;
    if ('error' in r) { setSendErr(r.error); return; }
    setBusy(true);
    try {
      await attachPhoto(id, r.uri);
      hapticFeedback.success();
      setNotice('Đã lưu chứng từ vào hồ sơ. Web Kế toán thấy ngay.');
      await load();
    } catch (e) { setSendErr(sendError(e, 'Chưa gửi được chứng từ')); } finally { setBusy(false); }
  };

  const e = view?.entry;
  const state = e ? entryStateText(e) : null;
  const canAdd = !!e && e.status !== 'CANCELLED' && (view?.documents.length || 0) < MAX_DOCS;
  const k = B.hue.violet;
  // what the record is, how much, its state words: a card in D, the violet field in H
  const head = e && state ? <>
    <Text style={[s.amount, H && { color: k.on }, H && vnd(e.amount).length > 12 && hs.amountLong]} accessibilityLabel={`Số tiền ${vnd(e.amount)}`}>{vnd(e.amount)}</Text>
    <Text style={[s.body, H && { color: k.on }]}>{e.party} · {dayLabel(e.date)}</Text>
    <View style={[s.row, { flexWrap: 'wrap' }]}>
      <Chip label={state.record} tone={e.status === 'APPROVED' ? 'ok' : e.status === 'CANCELLED' ? 'mute' : 'warn'} />
      <Chip label={state.money} tone={Number(e.paid) > 0 ? 'ok' : 'warn'} />
      {!view!.documents.length && ['EXPENSE', 'PAYABLE', 'TRANSFER_OUT'].includes(e.kind) ? <Chip label="Thiếu chứng từ" tone="warn" /> : null}
    </View>
    {Number(e.remaining) > 0 && Number(e.paid) > 0 ? <Text style={[s.hint, H && { color: k.mute }]}>Còn lại {vnd(e.remaining)}.</Text> : null}
    {!view!.documents.length && e.missingDocumentReason ? <Text style={[s.hint, H && { color: k.mute }]}>Lý do chưa có chứng từ: {e.missingDocumentReason}</Text> : null}
  </> : null;

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="EntryDetail" title={e?.title || 'Hồ sơ'} subtitle={e ? KIND_TEXT[e.kind] || e.kind : undefined} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={c.navy} />}>
        {view === undefined && !error ? <StateView kind="loading" title="Đang tải hồ sơ…" />
          : error && !view ? <StateView kind="error" error={error} title="Chưa tải được hồ sơ" onRetry={() => { setError(null); setView(undefined); void load(); }} />
          : view === null ? <StateView kind="empty" title="Không tìm thấy hồ sơ" message="Hồ sơ không còn hoặc thuộc công ty khác." action={{ label: 'Quay lại', onPress: () => navigation.goBack() }} />
          : e && state ? <>
            {H ? <Field hue="violet">{head}</Field> : <Card style={s.gap}>{head}</Card>}

            {view!.goods.length ? <GoodsList goods={view!.goods} kind={e.kind} /> : null}

            <Text style={s.section} accessibilityRole="header">Chứng từ ({view!.documents.length})</Text>
            {notice ? H ? <Field hue="plain"><Text style={[T.strong, { color: B.hue.plain.on }]} accessibilityRole="alert">{notice}</Text></Field>
              : <Text style={[s.strong, { color: c.successText }]} accessibilityRole="alert">{notice}</Text> : null}
            {view!.documents.length ? <Card style={s.gap}>{view!.documents.map(d => <DocRow key={d.id} doc={d} />)}</Card>
              : <Card><Text style={s.body}>Chưa có chứng từ nào.</Text></Card>}
            {canAdd && H ? (
              <View style={s.gap}>
                <BloomKey big icon={Camera} label="Chụp chứng từ" onPress={() => add('camera')} loading={busy} disabled={busy} />
                <BloomKey tone="plain" icon={ImagePlus} label="Chọn ảnh" onPress={() => add('library')} disabled={busy} />
              </View>
            ) : canAdd ? (
              <View style={KIEU_D ? s.gap : s.row}>
                <Button title="Chụp chứng từ" pearl={KIEU_D ? Camera : undefined} style={KIEU_D ? undefined : { flex: 1 }} icon={KIEU_D ? undefined : <Camera size={18} color={c.onNavy} />} onPress={() => add('camera')} loading={busy} disabled={busy} />
                <Button title="Chọn ảnh" variant="secondary" style={KIEU_D ? undefined : { flex: 1 }} icon={<ImagePlus size={18} color={c.ink} />} onPress={() => add('library')} disabled={busy} />
              </View>
            ) : <Text style={s.hint}>{e.status === 'CANCELLED' ? 'Hồ sơ đã hủy: không thêm chứng từ.' : `Mỗi hồ sơ tối đa ${MAX_DOCS} chứng từ.`}</Text>}
            {sendErr ? <Text style={s.error} accessibilityRole="alert">{sendErr}</Text> : null}
            <Text style={s.hint}>Sửa nội dung, ghi thêm tiền, quyết toán hoặc điều chỉnh: làm trên web Kế toán.</Text>
          </> : null}
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: sp.md, paddingTop: sp.xs, paddingBottom: 120, gap: sp.s3 },
  gap: { gap: sp.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  section: H ? { ...T.title, color: B.ink, marginTop: sp.sm } : { ...t.sectionTitle, color: c.ink, marginTop: sp.sm },
  // D: the figure role carries its own face, so no weight is set on top of it
  amount: H ? { ...T.money, color: B.ink, fontVariant: ['tabular-nums'] }
    : KIEU_D ? { ...t.figureLg, color: c.ink } : { fontSize: 28, lineHeight: 36, fontWeight: '600', color: c.ink, fontVariant: ['tabular-nums'] },
  body: H ? { ...T.strong, color: B.ink } : { ...t.body, color: c.ink },
  strong: H ? { ...T.strong, color: B.ink } : { ...t.bodyStrong, color: c.ink },
  hint: H ? { ...T.body, color: B.mute } : { ...t.caption, color: c.inkMuted },
  error: H ? { ...T.strong, color: B.bad } : { ...t.bodyStrong, color: c.dangerText },
  preview: { width: '100%', height: 320, borderRadius: theme.radius.control, backgroundColor: c.surfaceSunken },
  money: { ...t.bodyStrong, color: c.ink, fontVariant: ['tabular-nums'] },
  goodsRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, paddingVertical: sp.xs },
  goodsLine: { borderTopWidth: KIEU_D ? 2 : StyleSheet.hairlineWidth, borderTopColor: KIEU_D ? c.canvas : c.line, paddingTop: sp.sm },
});

// H only (B270-3o): a long amount steps down a size (the web build does not shrink text to fit)
const hs = StyleSheet.create({
  amountLong: { fontSize: 34, lineHeight: 40 },
});
