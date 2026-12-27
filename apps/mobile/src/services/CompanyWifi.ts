import NetInfo from '@react-native-community/netinfo';
import axios from 'axios';
import { getAuthToken } from './TokenStorage';

/**
 * B254: chấm công bằng Wi-Fi công ty. The phone reads the Wi-Fi it is on with netinfo (already installed, location permission
 * already asked), so this works over the air on the current runtime: no native package. It reads only the network name and the
 * router's hardware address (BSSID). It never reads the Wi-Fi password or the phone's IP.
 */
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';

export const WIFI_HINT = 'Bật vị trí để nhận Wi-Fi công ty.';
export type WifiReading = { onWifi: boolean; ssid: string | null; bssid: string | null };
const NONE: WifiReading = { onWifi: false, ssid: null, bssid: null };
// Android shows these when it hides the real address.
const HIDDEN = new Set(['00:00:00:00:00:00', '02:00:00:00:00:00']);

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Pure: what a netinfo state says about the Wi-Fi. A hidden address counts as unreadable. */
export function wifiFrom(state: any): WifiReading {
  if (!state || state.type !== 'wifi' || state.isConnected === false) return NONE;
  const bssid = text(state.details?.bssid)?.toLowerCase().replace(/-/g, ':') ?? null;
  const ssid = text(state.details?.ssid);
  return { onWifi: true, ssid: ssid && ssid.toLowerCase() !== '<unknown ssid>' ? ssid : null, bssid: bssid && !HIDDEN.has(bssid) ? bssid : null };
}

/** The Wi-Fi now, from a state already fetched or a fresh read (2 s at most). Never throws. */
export async function readWifi(state?: any): Promise<WifiReading> {
  try {
    if (state) return wifiFrom(state);
    return wifiFrom(await Promise.race([NetInfo.fetch(), new Promise<null>((r) => setTimeout(() => r(null), 2000))]));
  } catch {
    return NONE;
  }
}

/** One line when the phone is on Wi-Fi but Android hides the address (location service off). */
export function wifiHint(r: WifiReading): string | null {
  return r.onWifi && !r.bssid ? WIFI_HINT : null;
}

/** The part of the Vào ca request that carries the Wi-Fi; empty when there is nothing readable. */
export function wifiBody(r: WifiReading): { wifi?: { bssid: string; ssid: string | null } } {
  return r.bssid ? { wifi: { bssid: r.bssid, ssid: r.ssid } } : {};
}

export type WifiFor = 'ALL' | 'OFFICE' | 'ACCOUNTANT';

/** Admin at the company: save the Wi-Fi this phone is on. The server allows SUPER_ADMIN, IT and ADMIN only. */
export async function saveThisWifi(forRole: WifiFor = 'ALL'): Promise<{ ok: boolean; message: string }> {
  const r = await readWifi();
  if (!r.onWifi) return { ok: false, message: 'Điện thoại chưa nối Wi-Fi. Nối Wi-Fi công ty rồi bấm lại.' };
  if (!r.bssid || !r.ssid) return { ok: false, message: WIFI_HINT };
  try {
    const token = await getAuthToken();
    await axios.post(`${API_URL}/api/v1/admin/company-wifi`, { ssid: r.ssid, bssid: r.bssid, name: r.ssid, forRole }, { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 });
    return { ok: true, message: `Đã lưu Wi-Fi "${r.ssid}" là Wi-Fi công ty.` };
  } catch (e: any) {
    return { ok: false, message: e?.response?.data?.error || 'Chưa lưu được. Thử lại sau.' };
  }
}
