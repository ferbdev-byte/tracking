import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuthToken } from '../services/TokenStorage';
import { saveToInbox } from './accountingEntry';

const API_URL =
  process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined'
    ? process.env.EXPO_PUBLIC_API_URL
    : 'https://tracking-ih70.onrender.com';
const auth = async () => ({ Authorization: `Bearer ${await getAuthToken()}` });

/**
 * Chụp giấy tờ (B240f): the phone sends the scanned pages, the server reads them (Gemini, like the
 * receipt scan) and answers the paper's type and fields. Nobody types: the person only says "Đúng, lưu" or taps a wrong
 * field. Văn phòng files papers by type and never sees the cash book or the bank; kế toán confirms the money and the ACB
 * match. Server: /api/v1/papers (B252b); every page is in the old paper inbox too, so nothing depends on the reading.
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

/** Server page paths (/api/v1/accounting/files/<id>, opened by kế toán only) become full addresses; the phone's own pictures stay. */
const pageUri = (u: string) => (u.startsWith('/') ? `${API_URL}${u}` : u);

export async function sendPaper(id: string, pages: string[]): Promise<Paper> {
  const form = new FormData();
  form.append('id', id);
  pages.forEach((uri, i) => form.append('pages', { uri, name: `trang-${i + 1}.jpg`, type: 'image/jpeg' } as any));
  const r = await axios.post(`${API_URL}/api/v1/papers`, form, { headers: { ...(await auth()), 'Content-Type': 'multipart/form-data' }, timeout: 60000 });
  // checked beside the pictures just taken: văn phòng may not open the stored files
  return { ...r.data, pages };
}
/**
 * One paper to the machine. A server without /papers (404: an older server, e.g. after a rollback) takes the pages into the
 * old paper inbox instead, so the paper still reaches kế toán; the answer is null then, nothing was read.
 */
export async function deliverPaper(id: string, pages: string[]): Promise<Paper | null> {
  try { return await sendPaper(id, pages); }
  catch (e: any) {
    if (e?.response?.status !== 404) throw e;
    for (const uri of pages) await saveToInbox(uri);
    return null;
  }
}
/** The machine could not read the paper, but the server says its pages are already in the inbox: nothing to send again. */
export const notRead = (e: any) => e?.response?.data?.code === 'NOT_READ';
export async function listPapers(): Promise<Paper[]> {
  const r = await axios.get(`${API_URL}/api/v1/papers`, { headers: await auth(), params: { status: 'READ' }, timeout: 30000 });
  return Array.isArray(r.data?.data) ? r.data.data.map((p: Paper) => ({ ...p, pages: (p.pages || []).map(pageUri) })) : [];
}
/** Saving twice is harmless: the server keys the paper by its id and answers the stored one again. The ACB line goes with it. */
export async function confirmPaper(p: Paper): Promise<Paper> {
  const r = await axios.post(`${API_URL}/api/v1/papers/${encodeURIComponent(p.id)}/confirm`, { kind: p.kind, fields: p.fields, lineId: p.match?.lineId }, { headers: await auth(), timeout: 30000 });
  return r.data;
}
export async function confirmPapers(ids: string[]): Promise<{ saved: number }> {
  const r = await axios.post(`${API_URL}/api/v1/papers/confirm`, { ids }, { headers: await auth(), timeout: 60000 });
  return r.data;
}

/** A batch saves only the papers the machine read with no doubt; a yellow field always gets a look first. */
export const sure = (p: Paper) => p.unsure.length === 0;
export function savedText(p: Paper, accountant: boolean) {
  // văn phòng's paper with money: kept, and kế toán files it
  if (p.status !== 'SAVED') return `Đã lưu hồ sơ · Chờ kế toán xác nhận: ${KIND_LABEL[p.kind]}`;
  const where = `Đã lưu hồ sơ · Đã xếp vào: ${KIND_LABEL[p.kind]}`;
  return accountant && p.match ? `${where} · Đã ghép với dòng ACB ${p.match.text}` : where;
}

// No network: the pages wait on the phone, copied out of the camera's cache (Android may clear it) like
// accounting/receiptFlow.keepReceipt, and go out by themselves when Hôm nay opens with a connection, with the id made at the scan.
const KEPT = 'papers_kept_v1';
const DIR = 'giay-to-cho-gui/';
const files = () => require('expo-file-system/legacy');
type Kept = { id: string; pages: string[]; userId?: string | null };
const keptList = async (): Promise<Kept[]> => { try { return JSON.parse((await AsyncStorage.getItem(KEPT)) || '[]'); } catch { return []; } };
// a shared phone: a kept paper goes out only under the login that scanned it (like receiptFlow)
const me = async (): Promise<string | null> => { try { return JSON.parse((await AsyncStorage.getItem('user')) || 'null')?.id || null; } catch { return null; } };
const forget = async (uris: string[]) => { for (const uri of uris) await files().deleteAsync(uri, { idempotent: true }).catch(() => {}); };
export async function keepPaper(k: { id: string; pages: string[] }) {
  const fs = files();
  const dir = `${fs.documentDirectory}${DIR}`;
  await fs.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const pages: string[] = [];
  for (let i = 0; i < k.pages.length; i++) {
    const to = `${dir}${k.id}-${i + 1}.jpg`;
    if (k.pages[i] !== to) await fs.copyAsync({ from: k.pages[i], to });
    pages.push(to);
  }
  await AsyncStorage.setItem(KEPT, JSON.stringify([...(await keptList()).filter(x => x.id !== k.id), { id: k.id, pages, userId: await me() }]));
  await forget(k.pages.filter(u => !pages.includes(u)));
}
let running: Promise<number> | null = null;
/** Send the kept papers, one run at a time. No network, signed out or a busy server: stop and keep the rest for next time. */
export function sendKeptPapers(): Promise<number> {
  running ??= sendKept().finally(() => { running = null; });
  return running;
}
async function sendKept() {
  const done: string[] = [];
  const userId = await me();
  for (const k of (await keptList()).filter(x => !x.userId || x.userId === userId)) {
    try { await deliverPaper(k.id, k.pages); }
    catch (e: any) {
      const status = e?.response?.status;
      if (!notRead(e)) {
        if (!status || status === 401 || status === 429 || status >= 500) break;
        continue; // refused (it would be refused again): kept on the phone, the others still go
      }
    }
    done.push(k.id);
    await forget(k.pages);
  }
  // a paper kept while this ran stays in the list
  if (done.length) await AsyncStorage.setItem(KEPT, JSON.stringify((await keptList()).filter(x => !done.includes(x.id))));
  return done.length;
}
export const keptCount = async () => (await keptList()).length;
/** How many kept papers this login would send (the same filter as sendKept). */
export const keptCountFor = async (userId: string | null) => (await keptList()).filter(x => !x.userId || x.userId === userId).length;
