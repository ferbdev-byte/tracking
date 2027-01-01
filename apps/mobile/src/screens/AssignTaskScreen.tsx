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
        <Text style={s.name} numberOfLines={1}>{name}</Text>
        <Text style={s.hint} numberOfLines={1}>{sub}</Text>
      </View>
      <View style={[s.box, on && s.boxOn]}>{on ? <Check size={14} color={c.onNavy} strokeWidth={3} /> : null}</View>
    </TouchableOpacity>
  );
}

const DUE: [DueChoice, string][] = [['today', 'Hôm nay'], ['tomorrow', 'Ngày mai'], ['none', 'Không có hạn']];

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
        <Card style={s.gap}><Stack>
          <Text style={s.label} nativeID="lbl-name">Việc cần làm</Text>
          <TextInput style={s.input} value={name} onChangeText={setName} placeholder="Ví dụ: Chụp kệ hàng siêu thị Co.op" placeholderTextColor={c.inkSubtle} maxLength={200} accessibilityLabelledBy="lbl-name" accessibilityLabel="Việc cần làm" />
          <Text style={s.label} nativeID="lbl-desc">Ghi chú cho người làm <Text style={s.hint}>(không bắt buộc)</Text></Text>
          <TextInput style={[s.input, { minHeight: 84, textAlignVertical: 'top' }]} value={desc} onChangeText={setDesc} multiline maxLength={1000} placeholder="Cần làm gì, gặp ai, chú ý gì" placeholderTextColor={c.inkSubtle} accessibilityLabel="Ghi chú cho người làm" />
        </Stack></Card>

        <Card style={s.gap}><Stack>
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
        </Stack></Card>

        <Card style={s.gap}><Stack>
          <Text style={s.label} accessibilityRole="header">Hạn</Text>
          <View style={s.pills} accessibilityRole="radiogroup">
            {DUE.map(([k, l]) => (
              <TouchableOpacity key={k} onPress={() => { hapticFeedback.selection(); setDue(k); }} style={[s.pill, due === k && s.pillOn]} accessibilityRole="radio" accessibilityState={{ selected: due === k }} aria-selected={due === k}>
                <Text style={[s.pillText, due === k && s.pillTextOn]}>{l}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {due !== 'none' ? <>
            <Text style={s.label} nativeID="lbl-time">Trước giờ</Text>
            <TextInput style={[s.input, { fontVariant: ['tabular-nums'] }]} value={time} onChangeText={setTime} keyboardType="numbers-and-punctuation" maxLength={5} accessibilityLabel="Hạn trước giờ, dạng giờ phút" />
          </> : null}
        </Stack></Card>

        <Card style={s.gap}><Stack>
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
            <View style={s.pointBtns}>
              {places.length ? <Button title="Điểm làm việc" variant="secondary" size="sm" style={{ flex: 1 }} icon={<MapPin size={16} color={c.navy} />} onPress={() => setPlaceSheet(true)} accessibilityLabel="Thêm từ điểm làm việc" /> : null}
              <Button title="Chọn trên bản đồ" variant="secondary" size="sm" style={{ flex: 1 }} icon={<MapIcon size={16} color={c.navy} />} onPress={() => navigation.navigate('MapPick')} accessibilityLabel="Chọn điểm trên bản đồ" />
            </View>
          ) : null}
          <Text style={s.hint}>Người làm thấy các điểm theo thứ tự, bấm "Đã đến" ở từng điểm và mở chỉ đường.</Text>
        </Stack></Card>

        <Card>
          <View style={s.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Cần ảnh khi báo xong</Text>
              <Text style={s.hint}>Người làm phải chụp ít nhất 1 ảnh.</Text>
            </View>
            <Switch value={photo} onValueChange={setPhoto} accessibilityLabel="Cần ảnh khi báo xong" trackColor={{ true: c.successText, false: c.borderControl }} />
          </View>
        </Card>

        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        <Button title={submitLabel(picked.size)} size="lg" variant="accent" pearl={KIEU_D} onPress={submit} loading={busy} accessibilityLabel={submitLabel(picked.size)} />
      </ScrollView>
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
// ui/Card keeps the `gap` of its `style` on the outer layer, away from the children: D stacks them in a box of its own (the other looks keep the old spacing)
const Stack = ({ children }: { children: React.ReactNode }) => (KIEU_D ? <View style={s.gap}>{children}</View> : <>{children}</>);
const onCard = KIEU_D ? c.canvas : c.surface;
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  content: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: 120, gap: theme.spacing.s3 },
  gap: { gap: theme.spacing.s3 },
  label: { ...theme.typography.bodyStrong, color: c.ink },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  error: { ...theme.typography.bodyStrong, color: c.dangerText },
  input: { ...theme.typography.body, color: c.ink, minHeight: 48, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, paddingVertical: theme.spacing.sm, backgroundColor: onCard },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm },
  search: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, minHeight: 48, backgroundColor: onCard },
  searchInput: { flex: 1, ...theme.typography.body, color: c.ink, paddingVertical: theme.spacing.sm },
  pick: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 56, paddingHorizontal: theme.spacing.s3, paddingVertical: theme.spacing.sm, borderRadius: KIEU_D ? 16 : theme.radius.control, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, backgroundColor: onCard },
  pickOn: { borderColor: c.navy, backgroundColor: c.navyTint },
  // the list of work places is on the white sheet, not on a card
  pickOnSheet: { backgroundColor: c.surface },
  av: { width: 36, height: 36, borderRadius: KIEU_D ? 18 : 14, backgroundColor: KIEU_D ? c.surface : c.navyTint, alignItems: 'center', justifyContent: 'center' },
  avText: { ...theme.typography.bodyStrong, color: c.navy },
  name: { ...theme.typography.bodyStrong, color: c.ink },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: c.borderControl, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: c.navy, borderColor: c.navy },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  pill: { minHeight: 44, paddingHorizontal: theme.spacing.md, borderRadius: theme.radius.full, borderWidth: KIEU_D ? 0 : 1, borderColor: c.borderControl, backgroundColor: onCard, justifyContent: 'center' },
  pillOn: { backgroundColor: c.navy, borderColor: c.navy },
  pillText: { ...theme.typography.bodyStrong, color: c.ink },
  pillTextOn: { color: c.onNavy },
  point: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 52, paddingHorizontal: theme.spacing.sm, borderRadius: KIEU_D ? 16 : theme.radius.control, backgroundColor: KIEU_D ? c.canvas : c.surfaceSunken },
  pointNo: { width: 28, height: 28, borderRadius: KIEU_D ? 14 : 10, backgroundColor: c.navy, alignItems: 'center', justifyContent: 'center' },
  pointNoText: { ...theme.typography.captionBold, color: c.onNavy },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pointBtns: { flexDirection: 'row', gap: theme.spacing.sm },
});
