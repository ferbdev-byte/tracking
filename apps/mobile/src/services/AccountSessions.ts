import axios from 'axios';
import { getAuthToken } from './TokenStorage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
export const sessionDeviceLabel = () => `FieldPulse ${Constants.expoConfig?.version || ''} · ${Platform.OS}`;
const API = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
export interface AccountSession { id: string; deviceLabel: string; createdAt: string; lastSeenAt: string; expiresAt: string; isCurrent: boolean }
export async function readAccountSessions(): Promise<AccountSession[]> {
  const token = await getAuthToken();
  if (!token) throw Error('Vui lòng đăng nhập lại.');
  const { data } = await axios.get(`${API}/api/v1/auth/me/sessions`, { headers: { Authorization: `Bearer ${token}`, 'X-Device-Label': sessionDeviceLabel() }, timeout: 10000 });
  if (await getAuthToken() !== token) throw Error('Phiên đã thay đổi.');
  return Array.isArray(data?.data) ? data.data : [];
}
export async function revokeAccountSession(id: string) {
  const token = await getAuthToken();
  if (!token) throw Error('Vui lòng đăng nhập lại.');
  await axios.delete(`${API}/api/v1/auth/me/sessions/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 });
}
export async function revokeCurrentServerSession(token: string): Promise<boolean> {
  try {
    await axios.post(`${API}/api/v1/auth/logout`, {}, { headers: { Authorization: `Bearer ${token}` }, timeout: 5000 });
    return true;
  } catch (error) { return axios.isAxiosError(error) && error.response?.status === 401; }
}
