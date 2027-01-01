import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable } from 'react-native';
import { Plus } from 'lucide-react-native';
import { Button } from './ui';
import { formatDay } from './DatePickerModal';
import { theme, UI_KIEU } from '../theme';
import { MOI, Key, tx, look } from './desk/desk';
import { digitsOf, getRecentGoods, groupDigits } from '../api/accountingEntry';
import { GOODS_UNITS, MAX_GOODS_LINES, emptyRow, goodsProblems, goodsTotal, lastPrice, lineAmount, sideOf, tonnes, type GoodsRow, type RecentGoods } from '../accounting/goodsForm';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270-3): a goods line is a mist card with no outline; the fields and unit pills in it take the ground colour
const KIEU_D = UI_KIEU === 'd';
const onCard = KIEU_D ? c.canvas : c.surface;
// a no-break space keeps "đ" on the line of its number
const money = (digits: string) => `${groupDigits(digits)} đ`;

/**
 * "Hàng hóa (số kg × đơn giá)" on a sale or a purchase, the app's version of the web's GoodsEditor (09/11/2026). Optional:
 * without lines the amount is typed as before; with lines the amount is their sum. Typing a known item (or tapping it in the
 * list) fills its last selling or buying price and shows that price's date, so "hôm nay 15k, mai 16k" is one tap.
 */
export default function GoodsLines({ kind, rows, onChange, disabled, showErrors }: {
  kind: string; rows: GoodsRow[]; onChange: (rows: GoodsRow[]) => void; disabled: boolean; showErrors: boolean;
}) {
  const [recent, setRecent] = useState<RecentGoods[]>([]);
  const [focus, setFocus] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    getRecentGoods().then(list => live && setRecent(list)).catch(() => undefined);
    return () => { live = false; };
  }, []);
  const problems = goodsProblems(rows);
  const total = goodsTotal(rows);
  const word = sideOf(kind) === 'sell' ? 'bán' : 'mua';
  const setRow = (i: number, patch: Partial<GoodsRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  /** A known item fills its unit and last price while the price is still empty (same rule as the web). */
  const pickName = (i: number, name: string) => {
    const last = lastPrice(recent, name, kind);
    setRow(i, { name, ...(last && !rows[i].unitPrice ? { unitPrice: last.price, unit: last.unit } : {}) });
  };

  // Hướng mới (B270-3, components/desk): each goods line is a ruled box; units, known items and "Dùng giá này" are keys
  if (MOI) {
    if (!rows.length) return (
      <View style={s.gapNew}>
        <Key label="Ghi theo hàng hóa (số kg × đơn giá)" disabled={disabled} onPress={() => onChange([emptyRow()])} a11y="Ghi theo hàng hóa: số kg nhân đơn giá" testID="goods-start" />
        <Text style={tx.mute}>Ví dụ {word} 1 tấn sắt giá 15.000 đ/kg: ghi 1.000 kg × 15.000 đ, số tiền tự tính 15.000.000 đ. Giá mỗi ngày lưu riêng theo từng lần {word}.</Text>
      </View>
    );
    return (
      <View style={s.gapNew} accessibilityLabel={`Hàng hóa ${word}`}>
        <Text style={tx.label}>Hàng hóa {word} (số tiền = tổng các dòng)</Text>
        {rows.map((r, i) => {
          const last = lastPrice(recent, r.name, kind);
          const amount = lineAmount(r);
          const bad = showErrors ? problems[i] : undefined;
          const typed = r.name.trim().toLowerCase();
          const offers = focus === i ? recent.filter(g => g.name.toLowerCase() !== typed && (!typed || g.name.toLowerCase().includes(typed))).slice(0, 4) : [];
          return (
            <View key={i} style={s.boxNew} accessibilityLabel={`Dòng hàng ${i + 1}`}>
              <View style={s.between}>
                <Text style={tx.strong}>Dòng {i + 1}</Text>
                {!disabled ? <Key small label="Bỏ dòng" onPress={() => onChange(rows.filter((_, j) => j !== i))} a11y={`Bỏ dòng hàng ${i + 1}`} /> : null}
              </View>
              <TextInput style={tx.input} value={r.name} onChangeText={name => pickName(i, name)} editable={!disabled} maxLength={100}
                onFocus={() => setFocus(i)} onBlur={() => setFocus(f => (f === i ? null : f))}
                placeholder="Tên hàng, ví dụ: Sắt phế liệu" placeholderTextColor={look.mute} accessibilityLabel={`Tên hàng dòng ${i + 1}`} testID={`goods-name-${i}`} />
              {offers.length ? (
                <View style={s.wrapNew}>
                  {offers.map(g => <Key key={g.name} small label={g.name} onPress={() => { pickName(i, g.name); setFocus(null); }} a11y={`Chọn ${g.name}`} style={s.wrapKey} />)}
                </View>
              ) : null}
              <View style={s.inline}>
                <TextInput style={[tx.input, s.flex]} value={r.quantity} onChangeText={quantity => setRow(i, { quantity })} editable={!disabled} maxLength={16}
                  keyboardType="decimal-pad" placeholder="1.000" placeholderTextColor={look.mute} accessibilityLabel={`Số lượng dòng ${i + 1}, ${r.unit}`} testID={`goods-qty-${i}`} />
                <Text style={[tx.label, s.unitNew]}>{r.unit}</Text>
              </View>
              <View style={s.wrapNew} accessibilityRole="radiogroup" accessibilityLabel={`Đơn vị dòng ${i + 1}`}>
                {GOODS_UNITS.map(u => <Key key={u} small role="radio" on={u === r.unit} label={u} onPress={() => !disabled && setRow(i, { unit: u })} style={s.wrapKey} />)}
              </View>
              {tonnes(r) || r.unit === 'kg' ? <Text style={tx.mute}>{tonnes(r) || '1 tấn = 1.000 kg'}</Text> : null}
              <View style={s.inline}>
                <TextInput style={[tx.input, s.flex]} value={groupDigits(r.unitPrice)} onChangeText={v => setRow(i, { unitPrice: digitsOf(v) })} editable={!disabled}
                  keyboardType="number-pad" placeholder="15.000" placeholderTextColor={look.mute} accessibilityLabel={`Đơn giá dòng ${i + 1}, đồng mỗi ${r.unit}`} testID={`goods-price-${i}`} />
                <Text style={[tx.label, s.unitNew]}>đ/{r.unit}</Text>
              </View>
              {last ? <>
                <Text style={tx.mute}>Lần {word} trước: {money(last.price)}/{last.unit} ({formatDay(last.date)})</Text>
                {last.price !== r.unitPrice && !disabled ? <Key small label="Dùng giá này" onPress={() => setRow(i, { unitPrice: last.price, unit: last.unit })}
                  a11y={`Dùng giá ${word} trước ${groupDigits(last.price)} đồng`} /> : null}
              </> : null}
              <View style={s.between}>
                <Text style={tx.mute}>Thành tiền</Text>
                <Text style={tx.amount} accessibilityLabel={`Thành tiền dòng ${i + 1}: ${amount ? `${groupDigits(amount)} đồng` : 'chưa đủ số'}`}>{amount ? money(amount) : '—'}</Text>
              </View>
              {bad ? <Text style={tx.bad} accessibilityRole="alert">{bad}</Text> : null}
            </View>
          );
        })}
        <View style={s.between}>
          <Text style={tx.strong}>Tổng</Text>
          <Text style={tx.amount} accessibilityLiveRegion="polite" accessibilityLabel={`Tổng các dòng hàng: ${total ? `${groupDigits(total)} đồng` : 'chưa đủ số'}`}>{total ? money(total) : 'chưa đủ số'}</Text>
        </View>
        <Key label="Thêm dòng hàng" disabled={disabled || rows.length >= MAX_GOODS_LINES} onPress={() => onChange([...rows, emptyRow(rows[rows.length - 1]?.unit)])} />
      </View>
    );
  }

  if (!rows.length) return (
    <View style={s.gap}>
      <Button title="Ghi theo hàng hóa (số kg × đơn giá)" variant="secondary" icon={<Plus size={18} color={c.ink} />} disabled={disabled}
        onPress={() => onChange([emptyRow()])} accessibilityLabel="Ghi theo hàng hóa: số kg nhân đơn giá" testID="goods-start" />
      <Text style={s.hint}>Ví dụ {word} 1 tấn sắt giá 15.000 đ/kg: ghi 1.000 kg × 15.000 đ, số tiền tự tính 15.000.000 đ. Giá mỗi ngày lưu riêng theo từng lần {word}.</Text>
    </View>
  );

  return (
    <View style={s.gap} accessibilityLabel={`Hàng hóa ${word}`}>
      <Text style={s.label}>Hàng hóa {word} (số tiền = tổng các dòng)</Text>
      {rows.map((r, i) => {
        const last = lastPrice(recent, r.name, kind);
        const amount = lineAmount(r);
        const bad = showErrors ? problems[i] : undefined;
        const typed = r.name.trim().toLowerCase();
        const offers = focus === i ? recent.filter(g => g.name.toLowerCase() !== typed && (!typed || g.name.toLowerCase().includes(typed))).slice(0, 4) : [];
        return (
          <View key={i} style={s.row} accessibilityLabel={`Dòng hàng ${i + 1}`}>
            <View style={s.between}>
              <Text style={s.strong}>Dòng {i + 1}</Text>
              {!disabled ? <Button title="Bỏ dòng" variant="ghost" size="sm" onPress={() => onChange(rows.filter((_, j) => j !== i))} accessibilityLabel={`Bỏ dòng hàng ${i + 1}`} /> : null}
            </View>
            <TextInput style={s.input} value={r.name} onChangeText={name => pickName(i, name)} editable={!disabled} maxLength={100}
              onFocus={() => setFocus(i)} onBlur={() => setFocus(f => (f === i ? null : f))}
              placeholder="Tên hàng, ví dụ: Sắt phế liệu" placeholderTextColor={c.inkSubtle} accessibilityLabel={`Tên hàng dòng ${i + 1}`} testID={`goods-name-${i}`} />
            {offers.length ? (
              <View style={s.offers}>
                {offers.map(g => (
                  <Pressable key={g.name} onPress={() => { pickName(i, g.name); setFocus(null); }} accessibilityRole="button" accessibilityLabel={`Chọn ${g.name}`}
                    style={({ pressed }) => [s.offer, pressed && { backgroundColor: c.surfaceSunken }]}>
                    <Text style={s.offerText}>{g.name}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <View style={s.inline}>
              <TextInput style={[s.input, s.flex]} value={r.quantity} onChangeText={quantity => setRow(i, { quantity })} editable={!disabled} maxLength={16}
                keyboardType="decimal-pad" placeholder="1.000" placeholderTextColor={c.inkSubtle} accessibilityLabel={`Số lượng dòng ${i + 1}, ${r.unit}`} testID={`goods-qty-${i}`} />
              <Text style={s.unit}>{r.unit}</Text>
            </View>
            <View style={s.units} accessibilityRole="radiogroup" accessibilityLabel={`Đơn vị dòng ${i + 1}`}>
              {GOODS_UNITS.map(u => {
                const on = u === r.unit;
                return (
                  <Pressable key={u} onPress={() => !disabled && setRow(i, { unit: u })} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={u}
                    style={[s.unitItem, on && s.unitOn]}>
                    <Text style={[s.unitText, on && { color: c.onNavy }]}>{u}</Text>
                  </Pressable>
                );
              })}
            </View>
            {tonnes(r) || r.unit === 'kg' ? <Text style={s.hint}>{tonnes(r) || '1 tấn = 1.000 kg'}</Text> : null}
            <View style={s.inline}>
              <TextInput style={[s.input, s.flex]} value={groupDigits(r.unitPrice)} onChangeText={v => setRow(i, { unitPrice: digitsOf(v) })} editable={!disabled}
                keyboardType="number-pad" placeholder="15.000" placeholderTextColor={c.inkSubtle} accessibilityLabel={`Đơn giá dòng ${i + 1}, đồng mỗi ${r.unit}`} testID={`goods-price-${i}`} />
              <Text style={s.unit}>đ/{r.unit}</Text>
            </View>
            {last ? (
              <View style={s.inline}>
                <Text style={[s.hint, s.flex]}>Lần {word} trước: {money(last.price)}/{last.unit} ({formatDay(last.date)})</Text>
                {last.price !== r.unitPrice && !disabled ? <Button title="Dùng giá này" variant="ghost" size="sm" onPress={() => setRow(i, { unitPrice: last.price, unit: last.unit })}
                  accessibilityLabel={`Dùng giá ${word} trước ${groupDigits(last.price)} đồng`} /> : null}
              </View>
            ) : null}
            <View style={s.between}>
              <Text style={s.hint}>Thành tiền</Text>
              <Text style={s.money} accessibilityLabel={`Thành tiền dòng ${i + 1}: ${amount ? `${groupDigits(amount)} đồng` : 'chưa đủ số'}`}>{amount ? money(amount) : '—'}</Text>
            </View>
            {bad ? <Text style={s.error} accessibilityRole="alert">{bad}</Text> : null}
          </View>
        );
      })}
      <View style={s.between}>
        <Text style={s.strong}>Tổng</Text>
        <Text style={s.money} accessibilityLiveRegion="polite" accessibilityLabel={`Tổng các dòng hàng: ${total ? `${groupDigits(total)} đồng` : 'chưa đủ số'}`}>{total ? money(total) : 'chưa đủ số'}</Text>
      </View>
      <Button title="Thêm dòng hàng" variant="ghost" size="sm" icon={<Plus size={16} color={c.navy} />} disabled={disabled || rows.length >= MAX_GOODS_LINES}
        onPress={() => onChange([...rows, emptyRow(rows[rows.length - 1]?.unit)])} style={{ alignSelf: 'flex-start' }} />
    </View>
  );
}

const s = StyleSheet.create({
  gap: { gap: sp.sm },
  row: KIEU_D ? { gap: sp.sm, padding: sp.md, borderRadius: theme.radius.card, backgroundColor: c.surface }
    : { gap: sp.sm, padding: sp.s3, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: sp.sm },
  inline: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  flex: { flex: 1, minWidth: 0 },
  label: { ...t.bodyStrong, color: c.ink, marginTop: sp.xs },
  strong: { ...t.bodyStrong, color: c.ink },
  hint: { ...t.caption, color: c.inkMuted },
  error: { ...t.bodyStrong, color: c.dangerText },
  money: { ...t.bodyStrong, color: c.ink, fontVariant: ['tabular-nums'] },
  input: { ...t.body, color: c.ink, minHeight: 48, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: sp.s3, backgroundColor: onCard },
  unit: { ...t.bodyStrong, color: c.inkMuted, minWidth: 40 },
  units: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.xs },
  unitItem: { minHeight: 44, minWidth: 52, paddingHorizontal: sp.s3, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: c.borderControl, backgroundColor: onCard, alignItems: 'center', justifyContent: 'center' },
  unitOn: { backgroundColor: c.navy, borderColor: c.navy },
  unitText: { ...t.bodyStrong, color: c.ink },
  offers: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.xs },
  offer: { minHeight: 44, paddingHorizontal: sp.s3, borderRadius: theme.radius.pill, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center' },
  offerText: { ...t.bodyStrong, color: c.navy },
  gapNew: { gap: 10 },
  boxNew: { gap: 10, padding: 14, borderWidth: 3, borderColor: look.rule },
  wrapNew: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wrapKey: { flexGrow: 1, minWidth: 72 },
  unitNew: { minWidth: 48 },
});
