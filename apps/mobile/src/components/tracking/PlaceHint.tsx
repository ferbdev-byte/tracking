import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MapPin } from 'lucide-react-native';
import { getAuthToken } from '../../services/TokenStorage';
import { theme } from '../../theme';
import { Place, placeAt, placeLine } from '../../utils/places';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
const CACHE = 'fieldpulse:places:v1';

/** Places from GET /places, cached for offline; an older server (404) or no places → []. */
export async function loadPlaces(): Promise<Place[]> {
  try {
    const token = await getAuthToken();
    const res = await axios.get(`${API_URL}/api/v1/places`, { headers: { Authorization: `Bearer ${token}` }, timeout: 20000 });
    const list: Place[] = res.data?.data || [];
    AsyncStorage.setItem(CACHE, JSON.stringify(list)).catch(() => {});
    return list;
  } catch {
    try { const raw = await AsyncStorage.getItem(CACHE); return raw ? JSON.parse(raw) : []; } catch { return []; }
  }
}

/** "Đang ở Văn phòng Rạch Giá" / "Ngoài điểm làm việc · gần nhất …". Only given a position while GPS may be read. */
export function PlaceHintView({ places, location }: { places: Place[]; location: { latitude: number; longitude: number; accuracy?: number | null } | null }) {
  if (!location || !places.length) return null;
  const line = placeLine(placeAt(location.latitude, location.longitude, places), location.accuracy);
  if (!line) return null;
  const color = line.tone === 'ok' ? theme.colors.successText : theme.colors.warningText;
  return (
    <View style={[s.row, { backgroundColor: line.tone === 'ok' ? theme.colors.successTint : theme.colors.warningTint }]} accessibilityRole="text" accessibilityLabel={line.text}>
      <MapPin size={18} color={color} />
      <Text style={[s.text, { color }]}>{line.text}</Text>
    </View>
  );
}

export default function PlaceHint({ location }: { location: { latitude: number; longitude: number; accuracy?: number | null } | null }) {
  const [places, setPlaces] = useState<Place[]>([]);
  useEffect(() => { let alive = true; loadPlaces().then(p => { if (alive) setPlaces(p); }); return () => { alive = false; }; }, []);
  return <PlaceHintView places={places} location={location} />;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.s3, paddingVertical: theme.spacing.sm, borderRadius: theme.radius.control },
  text: { ...theme.typography.bodyStrong, flex: 1 },
});
