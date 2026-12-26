/** B254: Wi-Fi công ty. Pure helpers for the admin list. */
export interface CompanyWifiRow { id: string; ssid: string; bssid: string; name: string; forRole: string; createdAt?: string }

const FOR_LABEL: Record<string, string> = { ALL: 'Tất cả', OFFICE: 'Văn phòng', ACCOUNTANT: 'Kế toán' };

/** Who the Wi-Fi is for, in words. An unknown value is shown as it is, never hidden. */
export const wifiForLabel = (forRole: string) => FOR_LABEL[forRole] ?? forRole;

/** The router address is shown shortened: enough to tell two routers apart, not the whole hardware address. */
export const shortBssid = (bssid: string) => (bssid.length === 17 ? `…${bssid.slice(-8)}` : bssid);
