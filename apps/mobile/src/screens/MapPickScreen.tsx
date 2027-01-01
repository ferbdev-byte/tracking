import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { theme, UI_KIEU } from '../theme';
import { Button, ScreenHeader } from '../components/ui';
import LeafletMap from '../components/map/LeafletMap';
import { loadPlaces } from '../components/tracking/PlaceHint';
import { mapPlaces } from './TeamMapScreen';
import { Place } from '../utils/places';
import { bloomLook as B } from '../theme/bloom';
import { BloomKey, T } from '../components/look/bloom';
import { DESK_H as H, plainBlock } from '../components/look/bloomDesk';
import { tx } from '../components/desk/desk';

/** Chọn điểm cần đến on the map: tap to drop the pin, name it, return it to Giao việc. */
export default function MapPickScreen({ navigation }: any) {
  const [places, setPlaces] = useState<Place[]>([]);
  const [center, setCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [pick, setPick] = useState<{ lat: number; lng: number } | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPlaces().then(setPlaces);
    // Only a centre for the map, read from the phone's last known fix; nothing is sent.
    Location.getLastKnownPositionAsync({}).then(p => { if (p) setCenter({ lat: p.coords.latitude, lng: p.coords.longitude }); }).catch(() => {});
  }, []);

  const done = () => {
    if (!pick) return setError('Chạm lên bản đồ để chọn điểm.');
    if (!name.trim()) return setError('Đặt tên cho điểm, ví dụ "Đại lý Minh Phát".');
    navigation.navigate({ name: 'AssignTask', params: { pickedPoint: { name: name.trim(), latitude: pick.lat, longitude: pick.lng, nonce: Date.now() } }, merge: true });
  };

  const map = <LeafletMap style={{ flex: 1 }} options={{ places: mapPlaces(places), pick, pickMode: true, center }} onPick={p => { setPick(p); setError(null); }} />;
  // H: the map sits in a round frame of glass, the name and the key on one pane under it
  const controls = <>
    <TextInput style={s.input} value={name} onChangeText={t => { setName(t); setError(null); }} maxLength={120} placeholder="Tên điểm, ví dụ: Đại lý Minh Phát" placeholderTextColor={theme.colors.inkSubtle} accessibilityLabel="Tên điểm cần đến" />
    {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : <Text style={s.hint}>{pick ? `Đã chọn ${pick.lat.toFixed(5)}, ${pick.lng.toFixed(5)}` : 'Vùng xanh là điểm làm việc đã khai báo.'}</Text>}
    {H ? <BloomKey big label="Dùng điểm này" onPress={done} a11y="Dùng điểm này cho việc đang giao" />
      : <Button title="Dùng điểm này" size="lg" variant="accent" pearl={UI_KIEU === 'd'} onPress={done} accessibilityLabel="Dùng điểm này cho việc đang giao" />}
  </>;
  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="MapPick" title="Chọn điểm cần đến" subtitle="Chạm lên bản đồ để đặt điểm" onBack={() => navigation.goBack()} />
      <View style={s.body}>
        {H ? <View style={hs.frame}>{map}</View> : map}
        {H ? <View style={hs.plate}>{controls}</View> : controls}
      </View>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.screenGround },
  body: { flex: 1, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.lg, gap: theme.spacing.sm },
  input: H ? tx.input : { ...theme.typography.body, color: theme.colors.ink, minHeight: 48, borderWidth: 1, borderColor: theme.colors.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, backgroundColor: theme.colors.surface },
  hint: H ? { ...T.small, color: B.mute, paddingHorizontal: 6 } : { ...theme.typography.caption, color: theme.colors.inkMuted },
  error: H ? { ...T.strong, color: B.bad, paddingHorizontal: 6 } : { ...theme.typography.bodyStrong, color: theme.colors.dangerText },
});
const hs = StyleSheet.create({
  frame: { flex: 1, borderRadius: 36, overflow: 'hidden', ...B.glass },
  plate: { borderRadius: 36, padding: 12, gap: 10, ...plainBlock },
});
