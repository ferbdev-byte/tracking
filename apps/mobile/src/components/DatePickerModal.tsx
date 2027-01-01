import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity } from 'react-native';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { theme, UI_KIEU } from '../theme';

const KIEU_D = UI_KIEU === 'd';

// Vietnam time (UTC+7, no DST) helpers shared by the work/leave/report/team screens, so "today"
// and every shown time are Vietnamese wall-clock values regardless of the device time zone.
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, '0');
const vnParts = (value: string | number | Date) => {
  const ms = new Date(value).getTime();
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms + VN_OFFSET_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), hh: d.getUTCHours(), mm: d.getUTCMinutes(), dow: d.getUTCDay() };
};
const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

/** YYYY-MM-DD of the Vietnamese calendar day containing `at`. */
export function vnDateKey(at: string | number | Date = Date.now()): string {
  const p = vnParts(at)!;
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}
/** "YYYY-MM-DD…" (a calendar date, e.g. a leave day stored at 00:00Z) → "dd/mm/yyyy". */
export function formatDay(value?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
}
/** Instant → "HH:mm" in Vietnam time; another VN day adds " dd/mm". */
export function formatVnTime(value?: string | number | Date | null, now: string | number | Date = Date.now()): string {
  if (value === null || value === undefined || value === '') return 'Chưa có';
  const p = vnParts(value);
  if (!p) return 'Chưa có';
  const time = `${pad(p.hh)}:${pad(p.mm)}`;
  return vnDateKey(value) === vnDateKey(now) ? time : `${time} ${pad(p.d)}/${pad(p.m)}`;
}
/** Instant → "dd/mm/yyyy" in Vietnam time. */
export function formatVnDate(value?: string | number | Date | null): string {
  const p = value ? vnParts(value) : null;
  return p ? `${pad(p.d)}/${pad(p.m)}/${p.y}` : '—';
}
/** "Thứ Ba, 03/11/2026" for a VN date key. */
export function formatVnWeekday(key: string = vnDateKey()): string {
  const [y, m, d] = key.split('-').map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${pad(d)}/${pad(m)}/${y}`;
}

interface DatePickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (date: string) => void; // YYYY-MM-DD
  minDate?: string; // YYYY-MM-DD
  /** Render the calendar in place (e.g. inside a Sheet) instead of in its own modal. */
  inline?: boolean;
  /** Which field the calendar is for, read out in the title ("Chọn ngày · Từ ngày"). */
  label?: string;
}

const DAYS_IN_WEEK = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default function DatePickerModal({ visible, onClose, onSelect, minDate, inline = false, label }: DatePickerModalProps) {
  const [month, setMonth] = useState(() => {
    const [y, m] = (minDate || vnDateKey()).split('-').map(Number);
    return { y, m: m - 1 };
  });
  if (!visible) return null;

  const daysInMonth = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
  const first = new Date(Date.UTC(month.y, month.m, 1)).getUTCDay();
  const offset = first === 0 ? 6 : first - 1; // Monday first
  const shift = (delta: number) => setMonth(({ y, m }) => ({ y: m + delta < 0 ? y - 1 : m + delta > 11 ? y + 1 : y, m: (m + delta + 12) % 12 }));

  const today = vnDateKey();
  const cells: React.ReactNode[] = [];
  for (let i = 0; i < offset; i++) cells.push(<View key={`empty-${i}`} style={styles.dayCell} />);
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${month.y}-${pad(month.m + 1)}-${pad(day)}`;
    const disabled = !!minDate && dateStr < minDate;
    const mark = KIEU_D && !disabled && dateStr === today; // D: today wears the pearl
    cells.push(
      <TouchableOpacity
        key={dateStr}
        style={styles.dayCell}
        onPress={() => { onSelect(dateStr); onClose(); }}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`Ngày ${day} tháng ${month.m + 1} năm ${month.y}${disabled ? ', không chọn được' : mark ? ', hôm nay' : ''}`}
        accessibilityState={{ disabled }}
      >
        {mark ? <View style={styles.today}><Text style={styles.todayText}>{day}</Text></View>
          : <Text style={[styles.dayText, disabled && styles.disabledText]}>{day}</Text>}
      </TouchableOpacity>
    );
  }

  const calendar = (
    <View style={[styles.panel, inline && styles.panelInline]}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">{label ? `Chọn ngày · ${label}` : 'Chọn ngày'}</Text>
        <TouchableOpacity onPress={onClose} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Đóng lịch chọn ngày">
          <X size={22} color={theme.colors.inkMuted} />
        </TouchableOpacity>
      </View>
      <View style={styles.monthSelector}>
        <TouchableOpacity onPress={() => shift(-1)} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Tháng trước">
          <ChevronLeft size={22} color={theme.colors.navy} />
        </TouchableOpacity>
        <Text style={styles.monthText}>Tháng {month.m + 1}, {month.y}</Text>
        <TouchableOpacity onPress={() => shift(1)} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Tháng sau">
          <ChevronRight size={22} color={theme.colors.navy} />
        </TouchableOpacity>
      </View>
      <View style={styles.weekDays}>
        {DAYS_IN_WEEK.map(day => <Text key={day} style={styles.weekDayText}>{day}</Text>)}
      </View>
      <View style={styles.grid}>{cells}</View>
      {minDate ? <Text style={styles.note}>Ngày trước {formatDay(minDate)} không chọn được.</Text> : null}
    </View>
  );

  if (inline) return calendar;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>{calendar}</View>
    </Modal>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: c.overlay, justifyContent: 'center', alignItems: 'center', padding: theme.spacing.md },
  // D: a dialog on the page's white with the sheet's corners and no line; inside a sheet it is a mist card
  panel: { backgroundColor: KIEU_D ? c.canvas : c.surface, borderRadius: KIEU_D ? theme.radius.sheet : theme.radius.card, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, width: '100%', padding: theme.spacing.md, ...theme.shadows.drawer },
  panelInline: { shadowOpacity: 0, elevation: 0, marginTop: theme.spacing.sm, ...(KIEU_D ? { backgroundColor: c.surface, borderRadius: theme.radius.card } : null) },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing.sm },
  title: { ...theme.typography.sectionTitle, color: c.ink, flex: 1 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.control },
  monthSelector: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing.sm },
  monthText: { ...theme.typography.bodyStrong, color: c.ink },
  weekDays: { flexDirection: 'row', borderBottomWidth: KIEU_D ? 0 : 1, borderBottomColor: c.line, paddingBottom: theme.spacing.sm, marginBottom: theme.spacing.xs },
  weekDayText: { flex: 1, textAlign: 'center', ...theme.typography.caption, color: c.inkMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: '14.28%', minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  dayText: { ...theme.typography.body, color: c.ink },
  disabledText: { color: c.inkSubtle, textDecorationLine: 'line-through' },
  today: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.pearl, alignItems: 'center', justifyContent: 'center' },
  todayText: { ...theme.typography.bodyStrong, color: c.onPearl },
  note: { ...theme.typography.caption, color: c.inkMuted, marginTop: theme.spacing.xs },
});
