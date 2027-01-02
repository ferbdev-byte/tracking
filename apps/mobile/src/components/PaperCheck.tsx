import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Image, Pressable, TextInput } from 'react-native';
import { Button } from './ui';
import { theme, UI_KIEU } from '../theme';
import { FIELDS, KIND_LABEL, Paper, PaperField, PaperKind } from '../api/papers';
import { getAuthToken } from '../services/TokenStorage';
import { T } from './look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270)
const KINDS = Object.keys(KIND_LABEL) as PaperKind[];

/**
 * One read paper beside its picture (đề xuất B240f): the amount and the type stand next to the image, the other fields
 * below. A field the machine is not sure of is yellow. Tapping a field fixes it (the only typing left, and only when the
 * machine was wrong); "Đúng, lưu" is the one button.
 */
export default function PaperCheck({ paper, accountant, busy, onSave }: { paper: Paper; accountant: boolean; busy: boolean; onSave: (p: Paper) => void }) {
  const [draft, setDraft] = useState(paper);
  const [editing, setEditing] = useState<PaperField | 'kind' | null>(null);
  const unsure = (k: PaperField) => draft.unsure.includes(k);
  const set = (k: PaperField, v: string) => setDraft(d => ({ ...d, fields: { ...d.fields, [k]: v }, unsure: d.unsure.filter(x => x !== k) }));
  const amount = draft.fields.amount;
  // a page kept on the server (kế toán's list) opens with the person's sign-in; a picture just taken is on the phone
  const page = draft.pages[0] || '';
  const remote = /^https?:/.test(page);
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => { if (remote) getAuthToken().then(setToken).catch(() => {}); }, [remote]);
  return (
    <View style={s.wrap}>
      <View style={s.top}>
        {remote && !token ? <View style={s.image} /> : (
          <Image source={remote ? { uri: page, headers: { Authorization: `Bearer ${token}` } } : { uri: page }} style={s.image} resizeMode="contain" accessibilityLabel="Ảnh giấy tờ" />
        )}
        <View style={s.side}>
          <Pressable onPress={() => setEditing(editing === 'kind' ? null : 'kind')} accessibilityRole="button" accessibilityLabel={`Loại giấy: ${KIND_LABEL[draft.kind]}. Chạm để đổi`} style={s.kind}>
            <Text style={s.label}>Loại giấy</Text>
            <Text style={s.kindText}>{KIND_LABEL[draft.kind]}</Text>
          </Pressable>
          {amount != null && amount !== '' ? (
            <Pressable onPress={() => setEditing('amount')} accessibilityRole="button" accessibilityLabel={`Số tiền ${amount}${unsure('amount') ? ', máy chưa chắc' : ''}. Chạm để sửa`} style={[s.amountBox, unsure('amount') && s.unsure]}>
              <Text style={s.label}>Số tiền</Text>
              <Text style={s.amount} numberOfLines={1} adjustsFontSizeToFit>{amount}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {editing === 'kind' ? (
        <View style={s.kinds}>
          {KINDS.map(k => <Button key={k} title={KIND_LABEL[k]} variant={k === draft.kind ? 'primary' : 'secondary'} onPress={() => { setDraft(d => ({ ...d, kind: k })); setEditing(null); }} />)}
        </View>
      ) : null}
      {FIELDS.filter(f => f.key !== 'amount' || editing === 'amount').map(f => (
        <Pressable key={f.key} onPress={() => setEditing(f.key)} accessibilityRole="button" style={[s.row, unsure(f.key) && s.unsure]}
          accessibilityLabel={`${f.label}: ${draft.fields[f.key] || 'trống'}${unsure(f.key) ? ', máy chưa chắc' : ''}. Chạm để sửa`}>
          <Text style={s.label}>{f.label}{unsure(f.key) ? ' · máy chưa chắc' : ''}</Text>
          {editing === f.key ? (
            <TextInput autoFocus defaultValue={draft.fields[f.key] || ''} onEndEditing={e => { set(f.key, e.nativeEvent.text); setEditing(null); }}
              onSubmitEditing={e => { set(f.key, e.nativeEvent.text); setEditing(null); }} style={s.input} accessibilityLabel={`Sửa ${f.label}`}
              keyboardType={f.key === 'amount' ? 'numeric' : 'default'} returnKeyType="done" />
          ) : <Text style={s.value}>{draft.fields[f.key] || '—'}</Text>}
        </Pressable>
      ))}
      {accountant && draft.match ? <Text style={s.match}>Khớp dòng ACB: {draft.match.text}</Text> : null}
      <Button title={busy ? 'Đang lưu…' : 'Đúng, lưu'} variant="accent" size="lg" pearl={KIEU_D} onPress={() => onSave(draft)} loading={busy} disabled={busy}
        accessibilityHint={draft.unsure.length ? (UI_KIEU === 'd' && UI_HUONG === 'h' ? 'Còn ô viền tím máy chưa chắc, xem lại rồi lưu' : 'Còn ô màu vàng máy chưa chắc, xem lại rồi lưu') : 'Lưu giấy tờ này vào hồ sơ'} />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: sp.s3 },
  top: { flexDirection: 'row', gap: sp.s3 },
  image: { width: '46%', height: 240, borderRadius: theme.radius.card, backgroundColor: KIEU_D ? c.surface : c.surfaceSunken },
  side: { flex: 1, gap: sp.s3 },
  // D: the cards' corners are 28 px, so the words stand 16 px in from the sides
  kind: { padding: sp.s3, paddingHorizontal: KIEU_D ? sp.md : sp.s3, borderRadius: theme.radius.card, backgroundColor: c.surface, minHeight: 56 },
  kindText: { ...t.bodyStrong, fontSize: 18, color: c.ink },
  amountBox: { padding: sp.s3, paddingHorizontal: KIEU_D ? sp.md : sp.s3, borderRadius: theme.radius.card, backgroundColor: c.surface, minHeight: 56 },
  amount: { ...t.figure, color: c.ink },
  kinds: { gap: sp.xs },
  row: { padding: sp.s3, paddingHorizontal: KIEU_D ? sp.md : sp.s3, borderRadius: theme.radius.card, backgroundColor: c.surface, minHeight: 56 },
  unsure: { backgroundColor: c.warningTint, borderWidth: 2, borderColor: c.warningText },
  label: { ...t.caption, color: c.inkMuted },
  value: { ...t.bodyLg, color: c.ink },
  // D: this field only shows while it is typed in, so it wears the action colour (he-thong.md 7.5)
  input: { ...t.bodyLg, color: c.ink, borderBottomWidth: 2, borderColor: KIEU_D ? c.navy : c.ink, paddingVertical: 4 },
  match: { ...t.bodyStrong, fontSize: 17, color: c.successText },
  // hướng H (B270-2o): the picture and every field on quiet blocks round 28, the amount in the title size; no word under 15.
  // One family of colour (owner 02/01 02:44): a field the machine is not sure of is the tint inside a violet rim, not yellow.
  ...(UI_KIEU === 'd' && UI_HUONG === 'h' ? {
    wrap: { gap: 14 },
    top: { flexDirection: 'row', gap: 14 },
    image: { width: '46%', height: 240, borderRadius: 28, backgroundColor: B.hue.plain.bg, ...B.glass },
    side: { flex: 1, gap: 14 },
    kind: { padding: 16, borderRadius: 28, backgroundColor: B.hue.plain.bg, ...B.glass, minHeight: 64 },
    kindText: { ...T.key, color: B.ink },
    amountBox: { padding: 16, borderRadius: 28, backgroundColor: B.hue.plain.bg, ...B.glass, minHeight: 64 },
    amount: { ...T.title, color: B.ink, fontVariant: ['tabular-nums'] },
    kinds: { gap: 8 },
    row: { padding: 16, borderRadius: 28, backgroundColor: B.hue.plain.bg, ...B.glass, minHeight: 64 },
    unsure: { backgroundColor: B.tint, borderWidth: 3, borderColor: B.key.bg },
    label: { ...T.small, color: B.mute },
    value: { ...T.strong, color: B.ink },
    input: { ...T.strong, color: B.ink, borderBottomWidth: 3, borderColor: B.key.bg, paddingVertical: 4 },
    match: { ...T.strong, color: B.good },
  } as const : {}),
});
