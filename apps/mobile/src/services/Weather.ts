import AsyncStorage from '@react-native-async-storage/async-storage';
export const DEFAULT_WEATHER_AREA = { latitude: 10, longitude: 105.1, name: 'Rạch Giá' };
export const WEATHER_INTERVAL = 15 * 60 * 1000;
export interface WeatherArea { latitude: number; longitude: number; name: string }
export interface WeatherData { area: WeatherArea; fetchedAt: number; expiresAt: number; hours: { time: string; temperature: number; rain: number; wind: number; symbol: string }[] }
export function coarseWeatherArea(latitude: number, longitude: number): WeatherArea {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw Error('Vị trí không hợp lệ');
  return { latitude: Number((Math.round(latitude * 20) / 20).toFixed(2)), longitude: Number((Math.round(longitude * 20) / 20).toFixed(2)), name: 'Khu vực gần bạn' };
}
export function weatherDescription(symbol: string) {
  if (symbol.includes('thunder')) return 'Có thể có dông';
  if (symbol.includes('rain') || symbol.includes('sleet')) return 'Có mưa';
  if (symbol.includes('snow')) return 'Có tuyết';
  if (symbol.includes('fog')) return 'Sương mù';
  if (symbol.includes('cloud')) return 'Nhiều mây';
  if (symbol.includes('clear') || symbol.includes('fair')) return 'Trời quang';
  return 'Dự báo khu vực';
}
export function parseWeather(raw: any, area: WeatherArea, now: number, expiry: number): WeatherData {
  const hours = raw?.properties?.timeseries?.filter((row: any) => Date.parse(row.time) >= now - 3600000).slice(0, 6).map((row: any) => {
    const detail = row.data?.instant?.details, next = row.data?.next_1_hours;
    if (!Number.isFinite(detail?.air_temperature) || !Number.isFinite(detail?.wind_speed)) throw Error('Dữ liệu thời tiết chưa đầy đủ');
    return { time: row.time, temperature: detail.air_temperature, wind: detail.wind_speed * 3.6, rain: Number.isFinite(next?.details?.precipitation_amount) ? next.details.precipitation_amount : 0, symbol: next?.summary?.symbol_code || '' };
  });
  if (!hours?.length) throw Error('Chưa có dự báo');
  return { area, fetchedAt: now, expiresAt: Math.max(now + WEATHER_INTERVAL, expiry || 0), hours };
}
const key = (owner: string) => `weather_area_v1_${owner}`;
export async function readWeather(owner: string): Promise<WeatherData | null> {
  try { const value = JSON.parse(await AsyncStorage.getItem(key(owner)) || 'null'); return value && Number.isFinite(value.fetchedAt) && Array.isArray(value.hours) && value.hours.length && value.area ? value : null; } catch { return null; }
}
export async function fetchWeather(area: WeatherArea, signal: AbortSignal): Promise<WeatherData> {
  const res = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${area.latitude.toFixed(2)}&lon=${area.longitude.toFixed(2)}`, {
    signal, headers: { 'User-Agent': 'FieldPulse/1.0 (https://github.com/ferbdev-byte/tracking)', Accept: 'application/json' },
  });
  if (!res.ok) throw Error('Chưa tải được thời tiết');
  return parseWeather(await res.json(), area, Date.now(), Date.parse(res.headers.get('Expires') || ''));
}
export async function saveWeather(owner: string, data: WeatherData) { await AsyncStorage.setItem(key(owner), JSON.stringify(data)); }
