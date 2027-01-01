import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import axios from 'axios';
import { Check, Search, MapPin, X, Map as MapIcon } from 'lucide-react-native';
import { getAuthToken } from '../services/TokenStorage';
import { theme, UI_KIEU } from '../theme';
import { Button, Card, ScreenHeader, StateView, Skeleton, Sheet, errorStatus } from '../components/ui';
import { loadPlaces } from '../components/tracking/PlaceHint';
import { Place } from '../utils/places';
import { hapticFeedback } from '../utils/haptics';
import { createTasks, dueFromChoice, DueChoice, NewPoint, TASK_POINTS_MAX } from '../api/tasks';
import { inShift, unitLabel, TeamEmployee } from '../utils/teamToday';
import { bloomLook as B } from '../theme/bloom';
import { BloomDock, BloomKey, T } from '../components/look/bloom';
import { DESK_H as H, plainBlock } from '../components/look/bloomDesk';
import { Key, Keys, tx } from '../components/desk/desk';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
const nameOf = (e: TeamEmployee) => e.fullName || e.name || e.username || 'Nhân viên';

/** People the manager can assign to: the same /admin/employees list (and scope) the Đội tab uses. */
export function pickable(list: TeamEmployee[], query: string): TeamEmployee[] {
  const q = query.trim().toLowerCase();
  return list
    .filter(e => !q || [nameOf(e), e.username, e.department, e.team].some(v => v && String(v).toLowerCase().includes(q)))
    .sort((a, b) => Number(inShift(b)) - Number(inShift(a)) || nameOf(a).localeCompare(nameOf(b), 'vi'));
}

/** A work place as a task point: its centre (circle) or the average of its polygon corners. */
export function placePoint(p: Place): NewPoint | null {
  if (p.centerLat != null && p.centerLng != null) return { name: p.name, latitude: p.centerLat, longitude: p.centerLng };
  if (p.polygon?.length) return { name: p.name, latitude: p.polygon.reduce((s, q) => s + q[1], 0) / p.polygon.length, longitude: p.polygon.reduce((s, q) => s + q[0], 0) / p.polygon.length };
  return null;
}
export function addPoint(list: NewPoint[], p: NewPoint | null): NewPoint[] {
  if (!p || list.length >= TASK_POINTS_MAX) return list;
  if (list.some(x => x.name === p.name && Math.abs(x.latitude - p.latitude) < 1e-6 && Math.abs(x.longitude - p.longitude) < 1e-6)) return list;
  return [...list, p];
}

export function submitLabel(n: number) { return n > 1 ? `Giao cho ${n} người` : 'Giao việc'; }

export function PersonPick({ emp, on, onToggle }: { emp: TeamEmployee; on: boolean; onToggle: () => void }) {
  const name = nameOf(emp);
  const sub = `${inShift(emp) ? 'Đang trong ca' : 'Chưa vào ca'} · ${unitLabel(emp)}`;
  return (
    <TouchableOpacity onPress={onToggle} style={[s.pick, on && s.pickOn]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${name}, ${sub}`}>
      <View style={s.av}><Text style={s.avText}>{name.charAt(0).toUpperCase()}</Text></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.name, H && on && hs.onPick]} numberOfLines={1}>{name}</Text>
        <Text style={[s.hint, H && on && hs.onPickMute]} numberOfLines={1}>{sub}</Text>
      </View>
      <View style={[s.box, on && s.boxOn]}>{on ? <Check size={H ? 20 : 14} color={H ? B.hue.violet.bg : c.onNavy} strokeWidth={3} /> : null}</View>
    </TouchableOpacity>
  );
}

const DUE: [DueChoice, string][] = [['today', 'Hôm nay'], ['tomorrow', 'Ngày mai'], ['none', 'Không có hạn']];
// H: each part of the form is a pane of glass instead of a card
const Part = ({ children, style }: { children: React.ReactNode; style?: object }) => H ? <View style={[hs.part, style]}>{children}</View> : <Card style={style}>{children}</Card>;

export default function AssignTaskScreen({ navigation, route }: any) {
  const [people, setPeople] = useState<TeamEmployee[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set(route?.params?.assigneeId ? [route.params.assigneeId] : []));
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [due, setDue] = useState<DueChoice>('today');
  const [time, setTime] = useState('17:00');
  const [photo, setPhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [points, setPoints] = useState<NewPoint[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [placeSheet, setPlaceSheet] = useState(false);
  useEffect(() => { loadPlaces().then(setPlaces); }, []);
  useEffect(() => {
    const p = route?.params?.pickedPoint;
    if (p) setPoints(prev => addPoint(prev, { name: p.name, latitude: p.latitude, longitude: p.longitude }));
  }, [route?.params?.pickedPoint?.nonce]);

  const load = async () => {
    setLoadError(null);
    try {
      const token = await getAuthToken();
      const res = await axios.get(`${API_URL}/api/v1/admin/employees`, { headers: { Authorization: `Bearer ${token}` }, timeout: 30000 });
      setPeople(Array.isArray(res.data) ? res.data : []);
    } catch (e) { setLoadError(e); setPeople([]); }
  };
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => pickable(people || [], query), [people, query]);
  const toggle = (id: string) => { hapticFeedback.selection(); setPicked(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; }); };

  const submit = async () => {
    setError(null);
    if (!name.trim()) return setError('Nhập việc cần làm.');
    if (!picked.size) return setError('Chọn ít nhất một người.');
    const d = dueFromChoice(due, time);
    if (d.error) return setError(d.error);
    setBusy(true);
    try {
      await createTasks({ name: name.trim(), description: desc.trim() || null, assigneeIds: [...picked], dueAt: d.dueAt, requirePhoto: photo, points });
      hapticFeedback.success?.();
      navigation.navigate('MainTabs', { screen: 'TasksTab', params: { view: 'assigned', refresh: Date.now() } });
    } catch (e: any) {
      const st = errorStatus(e);
      setError(e?.response?.data?.error || (st ? `Không giao được việc (máy chủ trả ${st}).` : 'Không có mạng. Kiểm tra kết nối rồi thử lại.'));
    } finally { setBusy(false); }
  };

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="AssignTask" title="Giao việc mới" subtitle="Người nhận được thông báo ngay" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Part style={s.gap}>
          <Text style={s.label} nativeID="lbl-name">Việc cần làm</Text>
          <TextInput style={s.input} value={name} onChangeText={setName} placeholder="Ví dụ: Chụp kệ hàng siêu thị Co.op" placeholderTextColor={c.inkSubtle} maxLength={200} accessibilityLabelledBy="lbl-name" accessibilityLabel="Việc cần làm" />
          <Text style={s.label} nativeID="lbl-desc">Ghi chú cho người làm <Text style={s.hint}>(không bắt buộc)</Text></Text>
          <TextInput style={[s.input, { minHeight: 84, textAlignVertical: 'top' }]} value={desc} onChangeText={setDesc} multiline maxLength={1000} placeholder="Cần làm gì, gặp ai, chú ý gì" placeholderTextColor={c.inkSubtle} accessibilityLabel="Ghi chú cho người làm" />
        </Part>

        <Part style={s.gap}>
          <View style={s.rowBetween}>
            <Text style={s.label} accessibilityRole="header">Giao cho</Text>
            <Text style={s.hint}>{picked.size ? `Đã chọn ${picked.size}` : 'Chưa chọn ai'}</Text>
          </View>
          <View style={s.search}>
            <Search size={18} color={c.inkMuted} />
            <TextInput style={s.searchInput} value={query} onChangeText={setQuery} placeholder="Tìm theo tên, phòng, đội" placeholderTextColor={c.inkSubtle} accessibilityLabel="Tìm người trong đội" />
          </View>
          {people === null ? [1, 2, 3].map(k => <Skeleton key={k} height={56} borderRadius={theme.radius.control} />)
            : loadError ? <StateView kind={errorStatus(loadError) === 403 ? 'noPermission' : 'error'} error={loadError} title="Không tải được danh sách đội" onRetry={load} />
            : shown.length === 0 ? <Text style={s.hint}>{query.trim() ? `Không có ai khớp "${query.trim()}".` : 'Chưa có ai trong phạm vi bạn quản lý.'}</Text>
            : shown.map(e => <PersonPick key={e.id} emp={e} on={picked.has(e.id)} onToggle={() => toggle(e.id)} />)}
          <Text style={s.hint}>Chọn nhiều người: mỗi người nhận một việc riêng. Kế toán không nhận việc trên app.</Text>
        </Part>

        <Part style={s.gap}>
          <Text style={s.label} accessibilityRole="header">Hạn</Text>
          {H ? <View accessibilityRole="radiogroup"><Keys>
            {DUE.map(([k, l]) => <Key key={k} role="radio" small haptic={false} on={due === k} label={l} onPress={() => { hapticFeedback.selection(); setDue(k); }} />)}
          </Keys></View> : <View style={s.pills} accessibilityRole="radiogroup">
            {DUE.map(([k, l]) => (
              <TouchableOpacity key={k} onPress={() => { hapticFeedback.selection(); setDue(k); }} style={[s.pill, due === k && s.pillOn]} accessibilityRole="radio" accessibilityState={{ selected: due === k }} aria-selected={due === k}>
                <Text style={[s.pillText, due === k && s.pillTextOn]}>{l}</Text>
              </TouchableOpacity>
            ))}
          </View>}
          {due !== 'none' ? <>
            <Text style={s.label} nativeID="lbl-time">Trước giờ</Text>
            <TextInput style={[s.input, { fontVariant: ['tabular-nums'] }]} value={time} onChangeText={setTime} keyboardType="numbers-and-punctuation" maxLength={5} accessibilityLabel="Hạn trước giờ, dạng giờ phút" />
          </> : null}
        </Part>

        <Part style={s.gap}>
          <View style={s.rowBetween}>
            <Text style={s.label} accessibilityRole="header">Điểm cần đến <Text style={s.hint}>(không bắt buộc)</Text></Text>
            <Text style={s.hint}>{points.length}/{TASK_POINTS_MAX}</Text>
          </View>
          {points.map((p, i) => (
            <View key={`${p.name}-${i}`} style={s.point}>
              <View style={s.pointNo}><Text style={s.pointNoText}>{i + 1}</Text></View>
              <View style={{ flex: 1, minWidth: 0 }}><Text style={s.name} numberOfLines={1}>{p.name}</Text><Text style={s.hint}>{p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}</Text></View>
              <TouchableOpacity onPress={() => setPoints(prev => prev.filter((_, j) => j !== i))} style={s.remove} accessibilityRole="button" accessibilityLabel={`Bỏ điểm ${p.name}`}><X size={18} color={c.inkMuted} /></TouchableOpacity>
            </View>
          ))}
          {points.length < TASK_POINTS_MAX ? (
            <View style={s.pointBtns}>{H ? <>
              {places.length ? <Key label="Điểm làm việc" a11y="Thêm từ điểm làm việc" left={<MapPin size={22} color={B.ink} />} onPress={() => setPlaceSheet(true)} /> : null}
              <Key label="Chọn trên bản đồ" a11y="Chọn điểm trên bản đồ" left={<MapIcon size={22} color={B.ink} />} onPress={() => navigation.navigate('MapPick')} />
            </> : <>
              {places.length ? <Button title="Điểm làm việc" variant="secondary" size="sm" style={s.pointBtn} icon={<MapPin size={16} color={c.navy} />} onPress={() => setPlaceSheet(true)} accessibilityLabel="Thêm từ điểm làm việc" /> : null}
              <Button title="Chọn trên bản đồ" variant="secondary" size="sm" style={s.pointBtn} icon={<MapIcon size={16} color={c.navy} />} onPress={() => navigation.navigate('MapPick')} accessibilityLabel="Chọn điểm trên bản đồ" />
            </>}</View>
          ) : null}
          <Text style={s.hint}>Người làm thấy các điểm theo thứ tự, bấm "Đã đến" ở từng điểm và mở chỉ đường.</Text>
        </Part>

        <Part>
          <View style={s.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Cần ảnh khi báo xong</Text>
              <Text style={s.hint}>Người làm phải chụp ít nhất 1 ảnh.</Text>
            </View>
            <Switch value={photo} onValueChange={setPhoto} accessibilityLabel="Cần ảnh khi báo xong" trackColor={{ true: H ? B.hue.violet.bg : c.successText, false: c.borderControl }} />
          </View>
        </Part>

        {error && !H ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        {H ? null : <Button title={submitLabel(picked.size)} size="lg" variant="accent" pearl={KIEU_D} onPress={submit} loading={busy} accessibilityLabel={submitLabel(picked.size)} />}
      </ScrollView>
      {/* H: Giao việc floats on the plate at the foot, what is missing said right above it (the form is longer than the screen) */}
      {H ? <BloomDock>
        {error ? <Text style={[s.error, hs.dockError]} accessibilityRole="alert">{error}</Text> : null}
        <BloomKey big label={submitLabel(picked.size)} onPress={() => void submit()} loading={busy} disabled={busy} a11y={submitLabel(picked.size)} />
      </BloomDock> : null}
      <Sheet visible={placeSheet} onClose={() => setPlaceSheet(false)} title="Thêm điểm làm việc">
        <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: theme.spacing.sm, paddingBottom: theme.spacing.md }}>
          {places.map(p => (
            <TouchableOpacity key={p.id} style={[s.pick, KIEU_D && s.pickOnSheet]} onPress={() => { setPoints(prev => addPoint(prev, placePoint(p))); setPlaceSheet(false); }} accessibilityRole="button" accessibilityLabel={`Thêm ${p.name}`}>
              <MapPin size={18} color={c.navy} /><Text style={[s.name, { flex: 1 }]}>{p.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </Sheet>
    </SafeAreaView></ScreenReveal>
  );
}

const c = theme.colors;
// Kiểu D · Vòng Ngọc (B270-3): every block is a mist card, so what sits inside it (fields, people, pills, points) is white
// with no outline; a chosen person turns pale lime; the submit button is the screen's pearl button.
const KIEU_D = UI_KIEU === 'd';
const onCard = KIEU_D ? c.canvas : c.surface;
// Hướng H (B270-3o): the parts are panes of glass; every person is a big row that turns the main violet when chosen, with
// a round tick; the deadline is three pill keys; the fields are the round inputs of the desk (tx.input)
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: H ? 176 : 120, gap: theme.spacing.s3 },
  gap: { gap: H ? 14 : theme.spacing.s3 },
  label: H ? { ...T.strong, fontSize: 19, lineHeight: 25, color: B.ink } : { ...theme.typography.bodyStrong, color: c.ink },
  hint: H ? { ...T.small, color: B.mute } : { ...theme.typography.caption, color: c.inkMuted },
  error: H ? { ...T.strong, color: B.bad } : { ...theme.typography.bodyStrong, color: c.dangerText },
  input: H ? tx.input : { ...theme.typography.body, color: c.ink, minHeight: 48, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, paddingVertical: theme.spacing.sm, backgroundColor: onCard },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm },
  search: H ? { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, borderRadius: 24, borderWidth: 3, borderColor: B.fieldLine, backgroundColor: B.float, paddingHorizontal: 18 }
    : { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, minHeight: 48, backgroundColor: onCard },
  searchInput: H ? { flex: 1, ...T.body, color: B.ink, paddingVertical: 10 } : { flex: 1, ...theme.typography.body, color: c.ink, paddingVertical: theme.spacing.sm },
  pick: H ? { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 28, backgroundColor: B.float }
    : { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 56, paddingHorizontal: theme.spacing.s3, paddingVertical: theme.spacing.sm, borderRadius: KIEU_D ? 16 : theme.radius.control, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, backgroundColor: onCard },
  pickOn: H ? { backgroundColor: B.hue.violet.bg } : { borderColor: c.navy, backgroundColor: c.navyTint },
  // the list of work places is on the white sheet, not on a card
  pickOnSheet: { backgroundColor: H ? B.hue.plain.bg : c.surface },
  av: H ? { width: 48, height: 48, borderRadius: 24, backgroundColor: B.tint, alignItems: 'center', justifyContent: 'center' }
    : { width: 36, height: 36, borderRadius: KIEU_D ? 18 : 14, backgroundColor: KIEU_D ? c.surface : c.navyTint, alignItems: 'center', justifyContent: 'center' },
  avText: H ? { ...T.key, color: B.ink } : { ...theme.typography.bodyStrong, color: c.navy },
  name: H ? { ...T.strong, color: B.ink } : { ...theme.typography.bodyStrong, color: c.ink },
  box: H ? { width: 36, height: 36, borderRadius: 18, borderWidth: 3, borderColor: B.fieldLine, alignItems: 'center', justifyContent: 'center' }
    : { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: c.borderControl, alignItems: 'center', justifyContent: 'center' },
  boxOn: H ? { backgroundColor: B.hue.violet.on, borderColor: B.hue.violet.on } : { backgroundColor: c.navy, borderColor: c.navy },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  pill: { minHeight: 44, paddingHorizontal: theme.spacing.md, borderRadius: theme.radius.full, borderWidth: KIEU_D ? 0 : 1, borderColor: c.borderControl, backgroundColor: onCard, justifyContent: 'center' },
  pillOn: { backgroundColor: c.navy, borderColor: c.navy },
  pillText: { ...theme.typography.bodyStrong, color: c.ink },
  pillTextOn: { color: c.onNavy },
  point: H ? { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 12, borderRadius: 24, backgroundColor: B.float }
    : { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 52, paddingHorizontal: theme.spacing.sm, borderRadius: KIEU_D ? 16 : theme.radius.control, backgroundColor: KIEU_D ? c.canvas : c.surfaceSunken },
  pointNo: H ? { width: 40, height: 40, borderRadius: 20, backgroundColor: B.hue.violet.bg, alignItems: 'center', justifyContent: 'center' }
    : { width: 28, height: 28, borderRadius: KIEU_D ? 14 : 10, backgroundColor: c.navy, alignItems: 'center', justifyContent: 'center' },
  pointNoText: H ? { ...T.strong, color: B.hue.violet.on } : { ...theme.typography.captionBold, color: c.onNavy },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  // D: one under the other. Side by side, "Chọn trên bản đồ" filled its half up to the edge and had no room left at text size A+
  pointBtns: { flexDirection: KIEU_D ? 'column' : 'row', gap: theme.spacing.sm },
  pointBtn: KIEU_D ? {} : { flex: 1 },
});
const hs = StyleSheet.create({
  part: { borderRadius: 36, padding: 20, ...plainBlock },
  onPick: { color: B.hue.violet.on },
  onPickMute: { color: B.hue.violet.mute },
  // the plate is see-through glass: words on it stand on a solid pill, or the page behind shows through them
  dockError: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: B.field, overflow: 'hidden' },
});
