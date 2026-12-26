import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuthToken } from '../services/TokenStorage';

const API_URL =
  process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined'
    ? process.env.EXPO_PUBLIC_API_URL
    : 'https://tracking-ih70.onrender.com';
const auth = async () => ({ Authorization: `Bearer ${await getAuthToken()}` });

/**
 * Chụp giấy tờ (đề xuất B240f, chưa duyệt): the phone sends the scanned pages, the server reads them (Gemini, like the
 * receipt scan) and answers the paper's type and fields. Nobody types: the person only says "Đúng, lưu" or taps a wrong
 * field. Văn phòng files papers by type and never sees the cash book or the bank; kế toán confirms the money and the ACB
 * match. The /papers endpoints are a proposal: the server part comes only after the owner approves (the web demo answers).
 */
export type PaperKind = 'INVOICE' | 'RECEIPT' | 'PAYMENT' | 'BANK_SLIP' | 'CONTRACT' | 'MINUTES' | 'OTHER';
export const KIND_LABEL: Record<PaperKind, string> = {
  INVOICE: 'Hóa đơn', RECEIPT: 'Phiếu thu', PAYMENT: 'Phiếu chi', BANK_SLIP: 'Ủy nhiệm chi / Giấy nộp tiền', CONTRACT: 'Hợp đồng', MINUTES: 'Biên bản', OTHER: 'Giấy khác',
};
export type PaperField = 'date' | 'number' | 'party' | 'amount' | 'content';
export const FIELDS: { key: PaperField; label: string }[] = [
  { key: 'date', label: 'Ngày' }, { key: 'number', label: 'Số giấy' }, { key: 'party', label: 'Bên bán / mua' }, { key: 'amount', label: 'Số tiền' }, { key: 'content', label: 'Nội dung' },
];
export type Paper = {
  id: string; status: 'READ' | 'SAVED'; kind: PaperKind; pages: string[]; fields: Partial<Record<PaperField, string>>;
  /** Fields the machine is not sure of (handwriting, a blur): drawn yellow, never saved without a look. */
  unsure: PaperField[];
  /** The ACB line of the same amount (kế toán only; văn phòng never gets it). */
  match?: { lineId: string; text: string } | null;
  sentBy?: string | null;
};

export async function sendPaper(id: string, pages: string[]): Promise<Paper> {
  const form = new FormData();
  form.append('id', id);
  pages.forEach((uri, i) => form.append('pages', { uri, name: `trang-${i + 1}.jpg`, type: 'image/jpeg' } as any));
  const r = await axios.post(`${API_URL}/api/v1/papers`, form, { headers: { ...(await auth()), 'Content-Type': 'multipart/form-data' }, timeout: 60000 });
  return r.data;
}
export async function listPapers(): Promise<Paper[]> {
  const r = await axios.get(`${API_URL}/api/v1/papers`, { headers: await auth(), params: { status: 'READ' }, timeout: 30000 });
  return Array.isArray(r.data?.data) ? r.data.data : [];
}
/** Saving twice is harmless: the server keys the paper by its id and answers the stored one again. */
export async function confirmPaper(p: Paper): Promise<Paper> {
  const r = await axios.post(`${API_URL}/api/v1/papers/${encodeURIComponent(p.id)}/confirm`, { kind: p.kind, fields: p.fields }, { headers: await auth(), timeout: 30000 });
  return r.data;
}
export async function confirmPapers(ids: string[]): Promise<{ saved: number }> {
  const r = await axios.post(`${API_URL}/api/v1/papers/confirm`, { ids }, { headers: await auth(), timeout: 60000 });
  return r.data;
}

/** A batch saves only the papers the machine read with no doubt; a yellow field always gets a look first. */
export const sure = (p: Paper) => p.unsure.length === 0;
export function savedText(p: Paper, accountant: boolean) {
  const where = `Đã lưu hồ sơ · Đã xếp vào: ${KIND_LABEL[p.kind]}`;
  return accountant && p.match ? `${where} · Đã ghép với dòng ACB ${p.match.text}` : where;
}

// No network: the pages wait on the phone and go out by themselves when Hôm nay opens again with a connection.
// shortcut: keeps the camera's cache URIs, which Android may clear; copy them into documentDirectory like
// accounting/receiptFlow.keepReceipt before this ships.
const KEPT = 'papers_kept_v1';
type Kept = { id: string; pages: string[] };
const keptList = async (): Promise<Kept[]> => { try { return JSON.parse((await AsyncStorage.getItem(KEPT)) || '[]'); } catch { return []; } };
export async function keepPaper(k: Kept) {
  await AsyncStorage.setItem(KEPT, JSON.stringify([...(await keptList()).filter(x => x.id !== k.id), k]));
}
export async function sendKeptPapers(): Promise<number> {
  const list = await keptList();
  let sent = 0;
  for (const k of list) {
    try { await sendPaper(k.id, k.pages); sent += 1; } catch { break; }
  }
  if (sent) await AsyncStorage.setItem(KEPT, JSON.stringify(list.slice(sent)));
  return sent;
}
export const keptCount = async () => (await keptList()).length;
