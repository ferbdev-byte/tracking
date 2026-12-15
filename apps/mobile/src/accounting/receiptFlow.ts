/**
 * Chụp hóa đơn (B116 GĐ1): the words of the receipt screen, and the queue that keeps a receipt on this phone when there is no
 * network. A kept receipt (its pages copied out of the phone's cache, and the ACB line when the push named one) is sent by
 * itself the next time the app opens Hôm nay or this screen with a network; the copies are deleted once the server has them.
 * Only the signed-in person's own receipts are sent or counted (another account on the same phone never sees them).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { pairReceipt, uploadReceiptPage, type AcbLine, type Reading } from '../api/receiptCapture';

/** At most this many pages per receipt: a record keeps 5 papers. */
export const MAX_PAGES = 5;
const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const money = (v: string | number | null | undefined) => `${group(String(v ?? '0').replace(/\D/g, '') || '0')} đ`;
/** "2026-12-18" → "18/12/2026". */
export const dayText = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : '');

/** What the machine read, as label/value rows; only what it really read. */
export function readingRows(r: Reading | null | undefined): [string, string][] {
  if (!r) return [];
  return [
    ...(r.amount ? [['Số tiền', money(r.amount)] as [string, string]] : []),
    ...(r.date ? [['Ngày', dayText(r.date)] as [string, string]] : []),
    ...(r.seller ? [['Người bán', r.seller] as [string, string]] : []),
  ];
}
/** "Khớp dòng ACB 18/12/2026 · tiền ra 8.500.000 đ" */
export const lineText = (l: Pick<AcbLine, 'date' | 'amount'>) => `Khớp dòng ACB ${dayText(l.date)} · tiền ra ${money(l.amount)}`;

// ---------- the queue ----------
const KEY = 'acct_receipt_queue_v1';
const DIR = 'hoa-don-cho-gui/';
export interface KeptReceipt { id: string; userId: string; pages: string[]; sent: string[]; lineId: string | null; savedAt: number }
const files = () => require('expo-file-system/legacy');
async function readAll(): Promise<KeptReceipt[]> {
  try { const list = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]'); return Array.isArray(list) ? list : []; } catch { return []; }
}
const writeAll = (list: KeptReceipt[]) => AsyncStorage.setItem(KEY, JSON.stringify(list));
/** Delete photos the server already has (or copies no longer needed); a photo already gone is fine. */
export async function forgetPhotos(uris: string[]) {
  for (const uri of uris) await files().deleteAsync(uri, { idempotent: true }).catch(() => {});
}

/** Keep a receipt to send later: its pages are copied out of the cache (the phone may clear it) and the cache copies deleted. */
export async function keepReceipt(userId: string, pages: string[], lineId: string | null, sent: string[] = [], now = Date.now()): Promise<KeptReceipt> {
  const fs = files();
  const id = `${now.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const dir = `${fs.documentDirectory}${DIR}`;
  await fs.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const kept: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    const to = `${dir}${id}-${i + 1}.jpg`;
    await fs.copyAsync({ from: pages[i], to });
    kept.push(to);
  }
  await forgetPhotos(pages);
  // pages the server already has (the connection dropped after them) are not sent again, only paired
  const item: KeptReceipt = { id, userId, pages: kept, sent, lineId, savedAt: now };
  await writeAll([...(await readAll()), item]);
  return item;
}

export async function keptCount(userId: string | null) {
  return userId ? (await readAll()).filter(q => q.userId === userId).length : 0;
}

let running: Promise<{ sent: number; left: number }> | null = null;
/** Send the person's kept receipts (one run at a time). No network: stop and keep the rest for next time. */
export function sendKept(userId: string | null) {
  if (!userId) return Promise.resolve({ sent: 0, left: 0 });
  running ??= send(userId).finally(() => { running = null; });
  return running;
}
async function send(userId: string) {
  let sent = 0;
  for (const item of (await readAll()).filter(q => q.userId === userId)) {
    try {
      const ids = [...item.sent];
      for (let i = ids.length; i < item.pages.length; i++) {
        ids.push((await uploadReceiptPage(item.pages[i])).id);
        // remember each page the server has, so a cut connection never sends it again
        await writeAll((await readAll()).map(q => (q.id === item.id ? { ...q, sent: ids } : q)));
      }
      // a refused pairing (the line was paired by someone else meanwhile) leaves the photo in "Chờ ghép": nothing is lost
      if (item.lineId) for (const fid of ids) await pairReceipt(fid, item.lineId).catch((e: any) => { if (!e?.response) throw e; });
      await forgetPhotos(item.pages);
      await writeAll((await readAll()).filter(q => q.id !== item.id));
      sent++;
    } catch (e: any) {
      if (!e?.response) break; // no network: try again next time
      // the server refused a page (not a photo, too big): keep it on the phone, go on with the others
    }
  }
  return { sent, left: await keptCount(userId) };
}
