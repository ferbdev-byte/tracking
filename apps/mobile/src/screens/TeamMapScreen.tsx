import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import axios from 'axios';
import { useFocusEffect } from '@react-navigation/native';
import { RefreshCw } from 'lucide-react-native';
import { getAuthToken } from '../services/TokenStorage';
import { theme, TAB_BAR_HEIGHT, UI_KIEU } from '../theme';
import { ScreenHeader, Sheet, StateView, errorStatus } from '../components/ui';
import LeafletMap from '../components/map/LeafletMap';
import EmployeeDetail from '../components/team/EmployeeDetail';
import { loadPlaces } from '../components/tracking/PlaceHint';
import { GROUP_COLOR, employeeStatusChip, isPrivacyHidden } from './ManagerDashboardScreen';
import { GROUP_LABEL, teamGroup, TeamEmployee } from '../utils/teamToday';
import { MapMarker, MapPlace } from '../utils/leafletHtml';
import { Place } from '../utils/places';
import { formatVnTime } from '../components/DatePickerModal';
import { bloomLook as B } from '../theme/bloom';
import { T } from '../components/look/bloom';
import { DESK_H as H, plainBlock } from '../components/look/bloomDesk';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
type Emp = TeamEmployee & { lastLocation?: { latitude: number; longitude: number } | null; lastSeen?: string | null };

/** Markers only for people the server returned a position for (it already drops privacy-paused ones). */
export function teamMarkers(list: Emp[]): MapMarker[] {
  return list
    .filter(e => e.lastLocation && Number.isFinite(e.lastLocation.latitude) && Number.isFinite(e.lastLocation.longitude) && !isPrivacyHidden(e as any))
    .map(e => {
      const name = e.fullName || e.name || e.username || 'Nhân viên';
      const g = teamGroup(e);
      return { id: e.id, lat: e.lastLocation!.latitude, lng: e.lastLocation!.longitude, label: name.split(' ').slice(-1)[0], color: GROUP_COLOR[g], sub: `${GROUP_LABEL[g]}${e.lastSeen ? ` · ${formatVnTime(e.lastSeen)}` : ''}` };
    });
}
export const mapPlaces = (p: Place[]): MapPlace[] => p.map(x => ({ name: x.name, lat: x.centerLat, lng: x.centerLng, radius: x.radius, polygon: x.polygon }));

export default function TeamMapScreen({ navigation }: any) {
  const [list, setList] = useState<Emp[] | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [detail, setDetail] = useState<Emp | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const token = await getAuthToken();
      const r = await axios.get(`${API_URL}/api/v1/admin/employees`, { headers: { Authorization: `Bearer ${token}` }, timeout: 30000 });
      setList(Array.isArray(r.data) ? r.data : []); setError(null); setAt(Date.now());
    } catch (e) { setError(e); setList(prev => prev || []); }
  }, []);
  useEffect(() => { loadPlaces().then(setPlaces); }, []);
  useFocusEffect(useCallback(() => {
    load();
    timer.current = setInterval(load, 30000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [load]));

  const markers = list ? teamMarkers(list) : [];
  const hidden = list ? list.length - markers.length : 0;
  const refresh = (
    <TouchableOpacity onPress={load} style={s.iconBtn} accessibilityRole="button" accessibilityLabel="Làm mới bản đồ"><RefreshCw size={H ? 24 : 20} color={theme.colors.ink} /></TouchableOpacity>
  );
  const map = error && !list?.length ? <StateView kind={errorStatus(error) === 403 ? 'noPermission' : 'error'} error={error} title="Không tải được vị trí đội" onRetry={load} />
    : <LeafletMap style={{ flex: 1 }} options={{ markers, places: mapPlaces(places) }} onOpen={id => setDetail(list?.find(e => e.id === id) || null)} />;

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="TeamMap" title="Bản đồ đội" subtitle={list ? `${markers.length} người đang hiện${hidden ? ` · ${hidden} không có vị trí` : ''}` : 'Đang tải…'} onBack={() => navigation.goBack()} right={refresh} />
      <View style={s.body}>
        {/* H: the map in a round frame of glass, what it shows said on a pane under it */}
        {H ? <View style={hs.frame}>{map}</View> : map}
        <Text style={[s.hint, H && hs.pane]}>Chỉ hiện người đang trong ca và trong giờ được ghi GPS; tự làm mới mỗi 30 giây{at ? ` · cập nhật ${formatVnTime(at)}` : ''}. Vùng xanh là điểm làm việc.</Text>
      </View>
      <Sheet visible={!!detail} onClose={() => setDetail(null)} title={detail ? (detail.fullName || detail.name || detail.username) : undefined}>
        {detail ? <EmployeeDetail emp={detail} chip={employeeStatusChip(detail as any)} hidden={isPrivacyHidden(detail as any)} /> : null}
      </Sheet>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.screenGround },
  body: { flex: 1, paddingHorizontal: theme.spacing.md, paddingBottom: TAB_BAR_HEIGHT + theme.spacing.sm, gap: theme.spacing.sm },
  hint: H ? { ...T.small, color: B.mute } : { ...theme.typography.caption, color: theme.colors.inkMuted },
  // Kiểu D (B270-3): a round button on the mist ground, no outline
  iconBtn: H ? { width: 56, height: 56, borderRadius: 28, backgroundColor: B.tint, justifyContent: 'center', alignItems: 'center' }
    : { width: 44, height: 44, borderRadius: UI_KIEU === 'd' ? 22 : theme.radius.control, borderWidth: UI_KIEU === 'd' ? 0 : 1, borderColor: theme.colors.line, backgroundColor: theme.colors.surface, justifyContent: 'center', alignItems: 'center' },
});
const hs = StyleSheet.create({
  frame: { flex: 1, borderRadius: 36, overflow: 'hidden', ...B.glass },
  pane: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 24, overflow: 'hidden', ...plainBlock },
});
