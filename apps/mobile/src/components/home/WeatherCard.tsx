import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useIsFocused } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CloudSun, MapPin } from 'lucide-react-native';
import { canCollectLocation } from '../../services/ShiftPrivacy';
import { coarseWeatherArea, DEFAULT_WEATHER_AREA, fetchWeather, readWeather, saveWeather, WeatherData, WEATHER_INTERVAL, weatherDescription } from '../../services/Weather';
import { Button, Card, Chip, Sheet } from '../ui';
import { theme } from '../../theme';

export default function WeatherCard({ ownerId }: { ownerId?: string }) {
  const focused = useIsFocused();
  const [data, setData] = useState<WeatherData | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [, setAuto] = useState(false), [ask, setAsk] = useState(false);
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
  return <Card><View style={s.stack}>
    <View style={s.row}>
      <Text style={[s.title, { flex: 1 }]} accessibilityRole="header">Thời tiết</Text>
      <Button title="Nơi tôi đang ở" variant="secondary" size="sm" disabled={busy} icon={<MapPin size={16} color={c.navy} />} onPress={() => setAsk(true)} accessibilityHint="Mở hộp hỏi cập nhật thời tiết theo vị trí một lần" />
    </View>
    <View style={s.row}>
      <CloudSun size={36} color={c.navy} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.area}>{data?.area.name || DEFAULT_WEATHER_AREA.name}</Text>
        <Text style={s.sub} accessibilityRole={busy && !first ? 'progressbar' : undefined}>{first ? weatherDescription(first.symbol) : busy ? 'Đang tải thời tiết…' : 'Chưa có dữ liệu thời tiết'}</Text>
      </View>
      {first && <Text style={s.temperature}>{Math.round(first.temperature)}°C</Text>}
      {busy && <ActivityIndicator color={c.navy} accessibilityLabel="Đang tải thời tiết" />}
    </View>
    {stale && <Chip label="Dữ liệu cũ · chưa cập nhật được" tone="warn" />}
    {!!message && <Text accessibilityRole="alert" style={s.alert}>{message}</Text>}
    <Text style={s.note}>Tự cập nhật tối đa 15 phút/lần; trong ca và trong khung GPS dùng vị trí đã làm tròn ~5 km, ngoài khung dùng khu vực mặc định hoặc khu vực đã lưu.</Text>
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://api.met.no/doc/License')} style={s.link}><Text style={s.linkText}>MET Norway · CC BY 4.0</Text></Pressable>
    <Sheet visible={ask} onClose={() => setAsk(false)} title="Thời tiết nơi bạn đang ở" closeLabel="Hủy cập nhật thời tiết">
      <View style={s.stack}>
        <Text style={s.sub}>Lấy vị trí một lần, làm tròn khoảng 5 km rồi gửi tới MET Norway để xem dự báo. Không lưu lộ trình hoặc gửi vị trí này lên dashboard.</Text>
        <View style={s.row}>
          <Button title="Hủy" variant="secondary" style={{ flex: 1 }} onPress={() => setAsk(false)} />
          <Button title="Cập nhật một lần" style={{ flex: 1 }} onPress={() => { setAsk(false); trigger.current(); }} />
        </View>
      </View>
    </Sheet>
  </View></Card>;
}
const c = theme.colors, t = theme.typography;
const s = StyleSheet.create({
  stack: { gap: theme.spacing.s3 }, row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3 },
  title: { ...t.sectionTitle, color: c.ink }, area: { ...t.bodyStrong, color: c.ink }, sub: { ...t.body, color: c.inkMuted }, note: { ...t.caption, color: c.inkSubtle },
  temperature: { ...t.figureLg, color: c.ink },
  alert: { ...t.body, color: c.dangerText, backgroundColor: c.dangerTint, padding: theme.spacing.s3, borderRadius: theme.radius.control },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }, linkText: { ...t.caption, color: c.navy, textDecorationLine: 'underline' },
});
