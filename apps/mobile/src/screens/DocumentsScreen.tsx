import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Image, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Camera, ImagePlus } from 'lucide-react-native';
import ScreenReveal from '../components/ui/ScreenReveal';
import { Button, Card, ScreenHeader, StateView } from '../components/ui';
import { formatVnTime } from '../components/DatePickerModal';
import { theme, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { pickReceiptPhoto, sendError } from '../utils/receiptPhoto';
import { getMissingDocuments, MissingDoc, vnd } from '../api/finance';
import { dayLabel } from '../api/salaryAdvance';
import { attachPhoto, getInboxFiles, InboxFile, linkInboxFile, saveToInbox } from '../api/accountingEntry';
import { bloomLook as B } from '../theme/bloom';
import { BloomDock, BloomKey, T } from '../components/look/bloom';
import { DESK_H as H, plainBlock } from '../components/look/bloomDesk';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270-3): "Gửi chứng từ" is the screen's pearl button, so "Chụp ảnh" steps down to a secondary; the
// rows of a list are cut by a strip of the ground colour.
const KIEU_D = UI_KIEU === 'd';

/** A row that can be chosen (one of a list). */
function Option({ on, label, title, sub, right, onPress, line }: { on: boolean; label: string; title: string; sub: string; right?: string; onPress: () => void; line: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} style={[s.item, line && s.line, on && s.itemOn]}>
      <View style={[s.radio, on && s.radioOn]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.strong, H && on && hs.on]} numberOfLines={1}>{title}</Text>
        <Text style={[s.hint, H && on && hs.onMute]} numberOfLines={1}>{sub}</Text>
      </View>
      {right ? <Text style={[s.money, H && on && hs.on]}>{right}</Text> : null}
    </Pressable>
  );
}
/** A list or a notice: a card, in H a pane of glass (B270o 75e28243). */
function Part({ children, tight }: { children: React.ReactNode; tight?: boolean }) {
  return H ? <View style={[hs.part, tight && hs.tight]}>{children}</View> : <Card padding={tight ? 'xs' : undefined}>{children}</Card>;
}

/**
 * Chụp chứng từ (Giai đoạn 3–4), the owner's example: an expense was recorded on the web without its receipt. On the phone:
 * take the photo (or pick one) → choose the record → Gửi. Not sure which record yet: "Lưu chờ gắn sau" keeps the photo in the
 * company's document inbox, to be attached later here or on the web. Success is shown only after the server stored the file.
 */
export default function DocumentsScreen({ navigation }: any) {
  const [uri, setUri] = useState('');
  const [fileId, setFileId] = useState<string | null>(null);
  const [list, setList] = useState<MissingDoc[] | null>(null);
  const [listError, setListError] = useState<unknown>(null);
  const [inbox, setInbox] = useState<InboxFile[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setList(await getMissingDocuments()); setListError(null); } catch (e) { setListError(e); setList(prev => prev || []); } finally { setRefreshing(false); }
    setInbox(await getInboxFiles().catch(() => []));
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const pick = async (source: 'camera' | 'library') => {
    setError(null); setNotice(null);
    const r = await pickReceiptPhoto(source);
    if (!r) return;
    if ('error' in r) setError(r.error); else { setUri(r.uri); setFileId(null); }
  };
  const record = () => (list || []).find(d => d.id === chosen);
  const send = async () => {
    if ((!uri && !fileId) || !chosen || busy) return;
    const title = record()?.title || 'đã chọn';
    setBusy(true); setError(null);
    try {
      if (fileId) {
        const r = await linkInboxFile(fileId, chosen);
        setNotice(r.already ? `Chứng từ này đã gắn với hồ sơ “${title}” từ trước.` : `Đã gắn chứng từ vào hồ sơ “${title}”. Web Kế toán thấy ngay.`);
      } else {
        await attachPhoto(chosen, uri);
        setNotice(`Đã lưu chứng từ vào hồ sơ “${title}”. Web Kế toán thấy ngay.`);
      }
      hapticFeedback.success();
      setUri(''); setFileId(null); setChosen(null);
      await load();
    } catch (e) { setError(sendError(e, 'Chưa gửi được chứng từ')); } finally { setBusy(false); }
  };
  const keepForLater = async () => {
    if (!uri || busy) return;
    setBusy(true); setError(null);
    try {
      const r = await saveToInbox(uri);
      hapticFeedback.success();
      setNotice(r.already ? 'Ảnh này đã có trong hộp chứng từ chờ gắn.' : 'Đã lưu vào hộp chứng từ chờ gắn. Gắn vào hồ sơ sau, ở đây hoặc trên web (Chứng từ & dữ liệu).');
      setUri('');
      await load();
    } catch (e) { setError(sendError(e, 'Chưa lưu được chứng từ')); } finally { setBusy(false); }
  };
  const fromInbox = inbox.find(f => f.id === fileId);

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="Documents" title="Chụp chứng từ" subtitle="Chụp ảnh, chọn hồ sơ, bấm Gửi" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={c.navy} />}>
        {notice ? <Text style={[s.strong, { color: c.successText }]} accessibilityRole="alert">{notice}</Text> : null}

        <Text style={s.section} accessibilityRole="header">1. Ảnh chứng từ</Text>
        {uri ? (
          <View style={s.gap}>
            <Image source={{ uri }} style={s.preview} resizeMode="cover" accessibilityLabel="Ảnh chứng từ sẽ gửi" />
            <View style={s.row}>
              <Button title="Chụp lại" variant="ghost" size="sm" onPress={() => pick('camera')} disabled={busy} />
              <Button title="Lưu chờ gắn sau" variant="secondary" size="sm" onPress={keepForLater} loading={busy && !chosen} disabled={busy}
                accessibilityHint="Lưu ảnh vào hộp chứng từ của công ty, gắn vào hồ sơ sau" />
            </View>
          </View>
        ) : fromInbox ? (
          <View style={s.picked}>
            <Text style={[s.strong, { flex: 1 }]} numberOfLines={1}>Đã chọn chứng từ chờ gắn: {fromInbox.name}</Text>
            <Button title="Bỏ chọn" variant="ghost" size="sm" onPress={() => setFileId(null)} />
          </View>
        ) : H ? (
          <View style={s.gap}>
            <BloomKey big icon={Camera} label="Chụp ảnh" onPress={() => void pick('camera')} />
            <BloomKey tone="plain" icon={ImagePlus} label="Chọn ảnh" onPress={() => void pick('library')} />
          </View>
        ) : (
          <View style={s.row}>
            <Button title="Chụp ảnh" variant={KIEU_D ? 'secondary' : 'primary'} style={{ flex: 1 }} icon={<Camera size={18} color={KIEU_D ? c.ink : c.onNavy} />} onPress={() => pick('camera')} />
            <Button title="Chọn ảnh" variant="secondary" style={{ flex: 1 }} icon={<ImagePlus size={18} color={c.ink} />} onPress={() => pick('library')} />
          </View>
        )}
        {inbox.length && !uri ? (
          <>
            <Text style={s.hint}>Hoặc chọn chứng từ đã lưu chờ gắn ({inbox.length}):</Text>
            <Part tight>{inbox.slice(0, 10).map((f, i) => (
              <Option key={f.id} on={f.id === fileId} line={i > 0} onPress={() => setFileId(f.id)} label={`Chứng từ chờ gắn ${f.name}, lưu lúc ${formatVnTime(f.createdAt)}`}
                title={f.name} sub={`${f.uploadedByName} · ${formatVnTime(f.createdAt)}${f.source === 'MOBILE' ? ' · từ điện thoại' : ''}`} />
            ))}</Part>
          </>
        ) : null}

        <Text style={s.section} accessibilityRole="header">2. Hồ sơ cần gắn{list ? ` (${list.length} đang thiếu chứng từ)` : ''}</Text>
        {list === null ? <StateView kind="loading" skeletonRows={3} title="Đang tải hồ sơ thiếu chứng từ…" />
          : listError && !list.length ? <StateView kind="error" error={listError} title="Chưa tải được hồ sơ thiếu chứng từ" onRetry={() => { setList(null); void load(); }} />
          : !list.length ? <Part><Text style={[s.strong, { color: H ? B.good : c.successText }]}>Không có hồ sơ nào thiếu chứng từ.</Text><Text style={s.hint}>Thêm chứng từ cho hồ sơ khác: mở hồ sơ đó rồi bấm “Chụp chứng từ”.</Text></Part>
          : <Part tight>{list.map((d, i) => (
            <Option key={d.id} on={d.id === chosen} line={i > 0} onPress={() => setChosen(d.id)} label={`${d.title}, ${d.party}, ${vnd(d.amount)}, ngày ${dayLabel(d.date)}`}
              title={d.title} sub={`${d.party} · ${dayLabel(d.date)}`} right={vnd(d.amount, false)} />
          ))}</Part>}

        {error && !H ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        {H ? null : <Button title={busy ? 'Đang gửi…' : fileId ? 'Gắn vào hồ sơ' : 'Gửi chứng từ'} size="lg" pearl={KIEU_D} onPress={send} loading={busy && !!chosen} disabled={busy || (!uri && !fileId) || !chosen}
          accessibilityHint="Lưu chứng từ vào hồ sơ đã chọn" />}
        {!H && ((!uri && !fileId) || !chosen) ? <Text style={s.hint}>{!uri && !fileId ? 'Chụp hoặc chọn ảnh trước.' : 'Chọn hồ sơ cần gắn, hoặc bấm “Lưu chờ gắn sau”.'}</Text> : null}
        <Text style={s.hint}>Chứng từ lưu riêng tư trong hệ thống của công ty, chỉ Kế toán và chủ xem được. Chưa lưu lên Google Drive; chưa có bản sao trên máy.</Text>
      </ScrollView>
      {/* H: Gửi floats on the plate at the foot, with what it still waits for (or what went wrong) right above it */}
      {H ? <BloomDock>
        {error ? <Text style={[s.error, hs.dockText]} accessibilityRole="alert">{error}</Text>
          : (!uri && !fileId) || !chosen ? <Text style={[s.hint, hs.dockText]}>{!uri && !fileId ? 'Chụp hoặc chọn ảnh trước.' : 'Chọn hồ sơ cần gắn, hoặc bấm “Lưu chờ gắn sau”.'}</Text> : null}
        <BloomKey big label={busy ? 'Đang gửi…' : fileId ? 'Gắn vào hồ sơ' : 'Gửi chứng từ'} onPress={() => void send()} loading={busy && !!chosen} disabled={busy || (!uri && !fileId) || !chosen}
          hint="Lưu chứng từ vào hồ sơ đã chọn" />
      </BloomDock> : null}
    </SafeAreaView></ScreenReveal>
  );
}

// Hướng H (B270-3o): the two ways to get the photo are big keys, each list is a pane of glass whose rows are 72 tall and
// turn the main violet when chosen, and Gửi chứng từ floats at the foot
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: sp.md, paddingTop: sp.xs, paddingBottom: H ? 200 : 120, gap: sp.s3 },
  gap: { gap: sp.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  section: H ? { ...T.title, color: B.ink, marginTop: sp.sm } : { ...t.sectionTitle, color: c.ink, marginTop: sp.sm },
  strong: H ? { ...T.strong, color: B.ink } : { ...t.bodyStrong, color: c.ink },
  hint: H ? { ...T.small, color: B.mute } : { ...t.caption, color: c.inkMuted },
  error: H ? { ...T.strong, color: B.bad } : { ...t.bodyStrong, color: c.dangerText },
  money: H ? { ...T.strong, color: B.ink, fontVariant: ['tabular-nums'] } : { ...t.bodyStrong, color: c.ink, fontVariant: ['tabular-nums'] },
  preview: { width: '100%', height: 260, borderRadius: H ? 28 : theme.radius.card, backgroundColor: c.surfaceSunken },
  picked: H ? { flexDirection: 'row', alignItems: 'center', gap: sp.sm, padding: 16, borderRadius: 28, ...plainBlock }
    : { flexDirection: 'row', alignItems: 'center', gap: sp.sm, padding: sp.s3, borderRadius: theme.radius.control, backgroundColor: c.navyTint },
  item: H ? { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 24 }
    : { flexDirection: 'row', alignItems: 'center', gap: sp.s3, minHeight: 60, paddingHorizontal: sp.s3, paddingVertical: sp.sm },
  itemOn: { backgroundColor: H ? B.hue.violet.bg : c.navyTint },
  line: H ? { marginTop: 6 } : KIEU_D ? { borderTopWidth: 3, borderTopColor: c.canvas } : { borderTopWidth: 1, borderTopColor: c.line },
  radio: H ? { width: 28, height: 28, borderRadius: 14, borderWidth: 3, borderColor: B.fieldLine } : { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: c.borderControl },
  radioOn: H ? { borderColor: B.hue.violet.on, borderWidth: 9 } : { borderColor: c.navy, borderWidth: 6 },
});
const hs = StyleSheet.create({
  part: { borderRadius: 32, padding: 16, gap: 8, ...plainBlock },
  tight: { padding: 6, gap: 0 },
  on: { color: B.hue.violet.on },
  onMute: { color: B.hue.violet.mute },
  // the plate is see-through glass: words on it stand on a solid pill, or the page behind shows through them
  dockText: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: B.field, overflow: 'hidden' },
});
