import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const TERMS_VERSION = '2026-10-25.1';
export interface TermsReceipt { userId: string; version: string; acceptedAt: string | null }
export interface TermsDocument extends TermsReceipt { sections: Array<{ title: string; body: string }> }
const API = process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined' ? process.env.EXPO_PUBLIC_API_URL : 'https://tracking-ih70.onrender.com';
const key = (userId: string) => `terms_receipt:${userId}`;
export function hasTermsReceipt(value: unknown, userId: string): value is TermsReceipt {
  if (!value || typeof value !== 'object') return false;
  const receipt = value as TermsReceipt;
  return receipt.userId === userId && receipt.version === TERMS_VERSION && typeof receipt.acceptedAt === 'string' && Number.isFinite(Date.parse(receipt.acceptedAt));
}
export async function loadTerms(token: string, userId: string): Promise<TermsDocument> {
  try {
    const { data } = await axios.get<TermsDocument>(`${API}/api/v1/auth/terms`, { headers: { Authorization: `Bearer ${token}` }, timeout: 20000 });
    if (data.userId !== userId || data.version !== TERMS_VERSION || !Array.isArray(data.sections) || !data.sections.length || data.sections.some(s => typeof s.title !== 'string' || typeof s.body !== 'string')) throw new Error('INVALID_TERMS_DOCUMENT');
    if (hasTermsReceipt(data, userId)) await AsyncStorage.setItem(key(userId), JSON.stringify({ userId, version: data.version, acceptedAt: data.acceptedAt }));
    else await AsyncStorage.removeItem(key(userId));
    return data;
  } catch (error) {
    // Only a receipt previously acknowledged by the server allows offline reuse.
    if (axios.isAxiosError(error) && (!error.response || error.response.status >= 500)) {
      try { const cached: unknown = JSON.parse(await AsyncStorage.getItem(key(userId)) || 'null');
        if (hasTermsReceipt(cached, userId)) return { ...cached, sections: [] };
      } catch { /* Keep the gate closed when cache is missing or malformed. */ }
    }
    throw error;
  }
}
export async function acceptTerms(token: string, userId: string, version: string): Promise<TermsReceipt> {
  const { data } = await axios.post<TermsReceipt>(`${API}/api/v1/auth/terms/accept`, { accepted: true, version }, { headers: { Authorization: `Bearer ${token}` }, timeout: 20000 });
  if (!hasTermsReceipt(data, userId)) throw new Error('INVALID_TERMS_RECEIPT');
  await AsyncStorage.setItem(key(userId), JSON.stringify(data));
  return data;
}
