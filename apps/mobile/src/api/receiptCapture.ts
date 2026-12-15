/**
 * Chụp hóa đơn (B116 GĐ1): the phone's calls for one receipt. Each page goes to the company's document inbox (the same
 * POST /files as "Lưu chờ gắn sau", marked as an invoice), the server reads it and lists the ACB lines it could pay for, and
 * "Đúng, lưu" pairs every page with the line. The server keeps every rule (who sees which lines, one line per photo).
 */
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
const BASE = `${API_URL}/api/v1/accounting`;
const auth = async () => ({ Authorization: `Bearer ${await getAuthToken()}` });

export interface Reading { kind: string; amount: string | null; date: string | null; seller: string | null; reference: string | null }
export interface AcbLine { id: string; accountName: string; date: string; amount: string; description: string; reference: string; entryId: string | null }

/** One page of the receipt into the inbox; the same photo twice is stored once (the server answers `already`). */
export async function uploadReceiptPage(uri: string): Promise<{ id: string; already: boolean }> {
  const form = new FormData();
  form.append('source', 'MOBILE');
  form.append('kind', 'INVOICE');
  form.append('file', { uri, name: 'hoa-don.jpg', type: 'image/jpeg' } as any);
  const r = await axios.post(`${BASE}/files`, form, { headers: { ...(await auth()), 'Content-Type': 'multipart/form-data' }, timeout: 120000 });
  return r.data;
}
/** What the machine read on one page, and the ACB lines with that amount near that date. */
export async function readReceipt(fileId: string): Promise<{ reading: Reading; matches: AcbLine[] }> {
  const r = await axios.post(`${BASE}/files/${encodeURIComponent(fileId)}/scan`, {}, { headers: await auth(), timeout: 60000 });
  return { reading: r.data?.reading, matches: r.data?.matches || [] };
}
/** The ACB lines for an amount the person typed (when the machine could not read it). */
export async function findLines(amount: string, date?: string | null): Promise<AcbLine[]> {
  const r = await axios.get(`${BASE}/receipt-matches`, { headers: await auth(), params: { amount, ...(date ? { date } : {}) }, timeout: 30000 });
  return r.data?.data || [];
}
/** "Đúng, lưu": this page is the receipt of this line. Pressing again changes nothing. */
export async function pairReceipt(fileId: string, lineId: string): Promise<{ already: boolean; entryId: string | null; documentId: string | null }> {
  const r = await axios.post(`${BASE}/files/${encodeURIComponent(fileId)}/pair`, { lineId }, { headers: await auth(), timeout: 30000 });
  return r.data;
}
