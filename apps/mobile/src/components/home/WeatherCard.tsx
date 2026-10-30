import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useIsFocused } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CloudSun, MapPin } from 'lucide-react-native';
import { canCollectLocation } from '../../services/ShiftPrivacy';
import { coarseWeatherArea, DEFAULT_WEATHER_AREA, fetchWeather, readWeather, saveWeather, WeatherData, WEATHER_INTERVAL, weatherDescription } from '../../services/Weather';
import { theme } from '../../theme';

export default function WeatherCard({ ownerId }: { ownerId?: string }) {
  const focused = useIsFocused();
  const [data, setData] = useState<WeatherData | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [, setAuto] = useState(false);
  const current = useRef<WeatherData | null>(null), running = useRef(false), lastRequest = useRef(0), generation = useRef(0), request = useRef<AbortController | null>(null);
  const trigger = useRef<() => void>(() => {});
  useEffect(() => {
    const gen = ++generation.current; current.current = null; setData(null); setMessage(''); setBusy(false); setAuto(false); lastRequest.current = 0; running.current = false;
    if (!ownerId || !focused) return;
    const valid = async () => { try { return generation.current === gen && AppState.currentState === 'active' && JSON.parse(await AsyncStorage.getItem('user') || 'null')?.id === ownerId; } catch { return false; } };
    async function update(manual = false) {
      if (running.current || !await valid()) return;
      running.current = true; setBusy(true);
      try {
        const allowed = await canCollectLocation(Date.now(), ownerId); setAuto(allowed);
        let area = current.current?.area || DEFAULT_WEATHER_AREA;
        if (manual || allowed) {
          const permission = manual ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
          if (permission.status !== 'granted') { if (manual) throw Error('Chưa được cấp quyền vị trí. Bạn vẫn có thể xem thời tiết Rạch Giá.'); }
          else {
            const location = manual ? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }) : await Location.getLastKnownPositionAsync({ maxAge: 120000, requiredAccuracy: 5000 });
            if (location) {
              area = coarseWeatherArea(location.coords.latitude, location.coords.longitude);
              if (!manual && !await canCollectLocation(Date.now(), ownerId)) return;
              if (!await valid()) return;
              const old = current.current;
              if (old && old.area.latitude === area.latitude && old.area.longitude === area.longitude) area = old.area;
              else {
                try { const [place] = await Location.reverseGeocodeAsync(area); area.name = place?.region || place?.subregion || place?.city || area.name; } catch { /* Coordinates still identify the forecast area approximately. */ }
              }
            } else if (manual) throw Error('Chưa lấy được vị trí. Thử lại ở nơi thoáng hơn.');
          }
        }
        if (!await valid() || (!manual && allowed && !await canCollectLocation(Date.now(), ownerId))) return;
        const old = current.current, now = Date.now();
        const same = old && old.area.latitude === area.latitude && old.area.longitude === area.longitude;
        if (now - lastRequest.current < WEATHER_INTERVAL || (old && now < old.expiresAt && same)) { if (manual) setMessage('Đang dùng dự báo gần nhất; dữ liệu được giới hạn tải để tiết kiệm mạng.'); return; }
        lastRequest.current = now;
        const controller = new AbortController(); request.current = controller;
        const timeout = setTimeout(() => controller.abort(), 12000);
        let next: WeatherData;
        try { next = await fetchWeather(area, controller.signal); } finally { clearTimeout(timeout); }
        if (!await valid()) return;
        current.current = next; setData(next); setMessage(''); await saveWeather(ownerId!, next).catch(() => {});
      } catch (error) { if (generation.current === gen) setMessage(error instanceof Error && manual ? error.message : 'Chưa tải được dữ liệu mới. Kiểm tra mạng rồi thử lại.'); }
      finally { if (generation.current === gen) { running.current = false; setBusy(false); } }
    }
    void readWeather(ownerId).then(cached => { if (generation.current === gen) { current.current = cached; lastRequest.current = cached?.fetchedAt || 0; setData(cached); void update(); } });
    const timer = setInterval(() => void update(), 60000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void update(); else request.current?.abort(); });
    trigger.current = () => void update(true);
    return () => { generation.current++; clearInterval(timer); listener.remove(); request.current?.abort(); trigger.current = () => {}; };
  }, [ownerId, focused]);
  const first = data?.hours[0], stale = data && Date.now() - data.fetchedAt > 3600000;
  return <View style={s.card}>
    <View style={s.row}>
      <CloudSun size={25} color={theme.colors.primary} />
      <View style={{ flex: 1 }}>
        <Text style={s.title}>{data?.area.name || 'Rạch Giá'}</Text>
        <Text style={s.sub}>{first ? weatherDescription(first.symbol) : busy ? 'Đang tải thời tiết…' : 'Chưa có dữ liệu thời tiết'}</Text>
        {stale && <Text style={[s.sub, { color: theme.colors.warning }]}>Dữ liệu cũ · chưa cập nhật được</Text>}
      </View>
      {first && <Text style={s.temperature}>{Math.round(first.temperature)}°C</Text>}
      {busy && <ActivityIndicator color={theme.colors.primary} />}
    </View>
    {!!message && <Text accessibilityRole="alert" style={[s.sub, { color: theme.colors.warning, marginVertical: 8 }]}>{message}</Text>}
    <View style={[s.row, { marginTop: 14 }]}><Pressable accessibilityRole="button" disabled={busy} onPress={() => Alert.alert('Thời tiết nơi bạn đang ở', 'Lấy vị trí một lần, làm tròn khoảng 5 km rồi gửi tới MET Norway để xem dự báo. Không lưu lộ trình hoặc gửi vị trí này lên dashboard.', [{ text: 'Hủy', style: 'cancel' }, { text: 'Cập nhật một lần', onPress: () => trigger.current() }])} style={s.button}><MapPin size={15} color={theme.colors.primary} /><Text style={s.action}>Nơi tôi đang ở</Text></Pressable><Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://api.met.no/doc/License')}><Text style={s.sub}>MET Norway · CC BY 4.0</Text></Pressable></View>
  </View>;
}
const s = StyleSheet.create({ card: { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 22, padding: 18, marginBottom: 18 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }, title: { color: theme.colors.textPrimary, fontSize: 14, fontWeight: '600' }, sub: { color: theme.colors.textSecondary, fontSize: 11, lineHeight: 17 }, temperature: { color: theme.colors.textPrimary, fontSize: 32, fontWeight: '600' }, button: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 'auto' }, action: { color: theme.colors.primary, fontSize: 12, fontWeight: '600' } });
