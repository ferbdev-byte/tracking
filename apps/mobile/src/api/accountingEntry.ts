/**
 * Kế toán trên điện thoại (Giai đoạn 3): one record, its receipts, and the one-screen quick entry.
 * Every call goes to the same /accounting API as the web, so a record made or photographed on the phone is the record the web
 * shows. The server keeps every rule (roles, organisation, versions, duplicates); this file only sends what the person chose.
 */
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuthToken } from '../services/TokenStorage';
import type { LineParty } from '../accounting/quickLine';
import type { QuickRecord } from '../accounting/quickLinePlan';
import { goodsBody, goodsProblems, goodsTotal, type GoodsRow, type RecentGoods } from '../accounting/goodsForm';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
const BASE = `${API_URL}/api/v1/accounting`;
const auth = async () => ({ Authorization: `Bearer ${await getAuthToken()}` });

export interface EntryDoc { id: string; name: string; mime: string; createdAt: string }
export interface EntrySnapshot {
  id: string; kind: string; title: string; party: string; amount: string; paid: string; remaining: string; date: string;
  status: string; version: number; documents: number; missingDocumentReason: string; approvedBy: string | null; createdBy: string;
}
/** One goods line of a sale or purchase as the server keeps it ("1000" / "1234.5" kg, prices and amounts in đồng). */
export interface EntryGoods { name: string; unit: string; quantity: string; unitPrice: string; amount: string }
export interface EntryView { entry: EntrySnapshot; documents: EntryDoc[]; goods: EntryGoods[] }
export interface BankAccount { id: string; name: string }

/** The record as the web shows it, or null when it does not exist (yet) in this organisation. */
export async function getEntry(id: string): Promise<EntryView | null> {
  try {
    const r = await axios.get(`${BASE}/entries/${encodeURIComponent(id)}`, { headers: await auth(), timeout: 30000 });
    return { entry: r.data?.entry, documents: r.data?.documents || [], goods: Array.isArray(r.data?.goods) ? r.data.goods : [] };
  } catch (e: any) {
    if (e?.response?.status === 404) return null;
    throw e;
  }
}

/** A receipt photo (JPEG from the camera or the library) attached to the record at the version the person is looking at. */
export async function uploadEntryPhoto(id: string, uri: string, version: number) {
  const form = new FormData();
  form.append('version', String(version));
  form.append('file', { uri, name: 'chung-tu.jpg', type: 'image/jpeg' } as any);
  await axios.post(`${BASE}/entries/${encodeURIComponent(id)}/documents`, form, {
    headers: { ...(await auth()), 'Content-Type': 'multipart/form-data' }, timeout: 120000,
  });
}

/** Attach a photo to a record: reads the current version first, so a record changed on the web is never overwritten blindly. */
export async function attachPhoto(id: string, uri: string) {
  const view = await getEntry(id);
  if (!view) throw new Error('Không tìm thấy hồ sơ. Tải lại danh sách.');
  await uploadEntryPhoto(id, uri, view.entry.version);
}

// ---------- hộp chứng từ chờ gắn (Giai đoạn 4) ----------
export interface InboxFile { id: string; name: string; mime: string; size: number; source: string; createdAt: string; uploadedByName: string }
/** A receipt photo kept for later: stored once in the company's database, attached to a record afterwards (here or on the web). */
export async function saveToInbox(uri: string): Promise<{ id: string; name: string; already: boolean }> {
  const form = new FormData();
  form.append('source', 'MOBILE');
  form.append('file', { uri, name: 'chung-tu.jpg', type: 'image/jpeg' } as any);
  const r = await axios.post(`${BASE}/files`, form, { headers: { ...(await auth()), 'Content-Type': 'multipart/form-data' }, timeout: 120000 });
  return r.data;
}
/** Files still waiting for a record, newest first. */
export async function getInboxFiles(): Promise<InboxFile[]> {
  const r = await axios.get(`${BASE}/files`, { headers: await auth(), timeout: 30000 });
  return r.data?.data || [];
}
/** Attach a waiting file to a record at the version the server has now; the same file twice on one record changes nothing. */
export async function linkInboxFile(fileId: string, entryId: string): Promise<{ already: boolean }> {
  const view = await getEntry(entryId);
  if (!view) throw new Error('Không tìm thấy hồ sơ. Tải lại danh sách.');
  const r = await axios.post(`${BASE}/files/${encodeURIComponent(fileId)}/link`, { entryId, version: view.entry.version }, { headers: await auth(), timeout: 30000 });
  return r.data;
}

// ---------- chưa gửi xong: a quick entry that lost the connection is kept on this phone to finish later ----------
const UNSENT_KEY = 'acct_unsent_v1';
export interface Unsent { userId: string; form: QuickForm; ids: { entryId: string; payId: string }; savedAt: number }
async function readUnsent(): Promise<Unsent[]> {
  try { const list = JSON.parse((await AsyncStorage.getItem(UNSENT_KEY)) || '[]'); return Array.isArray(list) ? list : []; } catch { return []; }
}
async function writeUnsent(list: Unsent[]) {
  await AsyncStorage.setItem(UNSENT_KEY, JSON.stringify(list.slice(0, 20)));
}
/** Only the signed-in person's own unfinished entries (another account on the same phone never sees them). */
export async function loadUnsent(userId: string | null): Promise<Unsent[]> {
  return userId ? (await readUnsent()).filter(u => u.userId === userId) : [];
}
export async function keepUnsent(item: Unsent) {
  const list = (await readUnsent()).filter(u => u.ids.entryId !== item.ids.entryId);
  await writeUnsent([item, ...list]);
}
export async function dropUnsent(entryId: string) {
  await writeUnsent((await readUnsent()).filter(u => u.ids.entryId !== entryId));
}
/** A kept photo can be cleared from the phone's cache meanwhile: then the entry goes on without it (saved as "bổ sung sau"). */
export async function photoStillThere(uri: string): Promise<boolean> {
  if (!uri) return false;
  try {
    const FileSystem = require('expo-file-system/legacy');
    return !!(await FileSystem.getInfoAsync(uri))?.exists;
  } catch { return false; }
}
/** No answer from the server at all (no network, timeout): worth keeping to finish later. A refusal is not. */
export const isConnectionError = (e: any) => !e?.response;

/** Active bank accounts the owner declared as company books: the only accounts a transfer can be recorded through. */
export async function getCompanyBankAccounts(): Promise<BankAccount[]> {
  const r = await axios.get(`${BASE}/accounts`, { headers: await auth(), timeout: 30000 });
  return (r.data?.data || []).filter((a: any) => a.type === 'BANK' && a.isActive && a.bookTreatment === 'COMPANY').map((a: any) => ({ id: a.id, name: a.name }));
}

/** Download one receipt into the app cache with the signed-in token (never a public link) and return the local file. */
export async function downloadDocument(doc: EntryDoc): Promise<string> {
  const FileSystem = require('expo-file-system/legacy');
  const ext = doc.mime === 'image/png' ? 'png' : doc.mime === 'application/pdf' ? 'pdf' : 'jpg';
  const target = `${FileSystem.cacheDirectory}chung-tu-${doc.id}.${ext}`;
  const r = await FileSystem.downloadAsync(`${BASE}/documents/${encodeURIComponent(doc.id)}`, target, { headers: await auth() });
  if (r?.status !== 200) throw new Error(r?.status === 404 ? 'Không tìm thấy chứng từ.' : `Máy chủ trả ${r?.status}.`);
  return r.uri;
}

// ---------- one-screen quick entry ----------
export type QuickKind = 'EXPENSE' | 'INCOME' | 'ADVANCE';
export type PayMethod = 'CASH' | 'BANK';
export interface QuickForm {
  kind: QuickKind;
  title: string;
  party: string;
  /** digits only */
  amount: string;
  date: string;
  paid: boolean;
  method: PayMethod | '';
  accountId: string;
  photoUri: string;
  /** What was sold or bought (09/11/2026), optional: with lines the amount is their sum. Never on an advance. */
  goods?: GoodsRow[];
}
/** A quantity as people read it: "1000.000" → "1.000", "1234.5" → "1.234,5" (thousands with ".", decimals with ","). */
export function quantityText(q: string): string {
  const [whole, frac = ''] = String(q).split('.');
  const f = frac.replace(/0+$/, '');
  return `${groupDigits(whole.replace(/^0+(?=\d)/, ''))}${f ? `,${f}` : ''}`;
}
/** The goods lines this form really carries: only a sale or a purchase has them (an entry kept before 09/11 has none). */
export const formGoods = (f: Pick<QuickForm, 'kind' | 'goods'>): GoodsRow[] => (f.kind === 'INCOME' || f.kind === 'EXPENSE' ? f.goods ?? [] : []);
/** Each item's last selling and buying price (the web's /goods/recent), offered as the default price of a goods line. */
export async function getRecentGoods(): Promise<RecentGoods[]> {
  const r = await axios.get(`${BASE}/goods/recent`, { headers: await auth(), timeout: 30000 });
  return Array.isArray(r.data?.data) ? r.data.data : [];
}
export const QUICK_TEXT: Record<QuickKind, { title: string; party: string; paid: string; unpaid: string; submit: string; placeholder: string }> = {
  EXPENSE: { title: 'Ghi khoản chi', party: 'Người nhận tiền', paid: 'Đã chi', unpaid: 'Chưa chi', submit: 'Ghi khoản chi', placeholder: 'Ví dụ: Mua dầu máy' },
  INCOME: { title: 'Ghi khoản thu', party: 'Người trả tiền', paid: 'Đã thu', unpaid: 'Chưa thu', submit: 'Ghi khoản thu', placeholder: 'Ví dụ: Khách trả tiền hàng' },
  ADVANCE: { title: 'Ứng tiền công việc', party: 'Nhân viên nhận ứng', paid: 'Đã đưa tiền', unpaid: 'Chưa đưa', submit: 'Ghi khoản ứng', placeholder: 'Ví dụ: Mua vật tư công trình' },
};
/** Same words as the web quick form: the expense is saved now and its receipt is added later. */
export const MISSING_DOCUMENT_LATER = 'Chưa có chứng từ khi ghi; bổ sung sau.';
export const digitsOf = (text: string) => text.replace(/\D/g, '').replace(/^0+/, '').slice(0, 12);
/** "3500000" → "3.500.000" */
export const groupDigits = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const vnToday = (now = Date.now()) => new Date(now + 25200000).toISOString().slice(0, 10);
/** Same format as the web: PT (money in) / PC (money out) - yyyymmdd - 6 characters of the request id, so a retry sends the same. */
export const paymentReference = (kind: QuickKind, payId: string, date: string) =>
  `${kind === 'INCOME' ? 'PT' : 'PC'}-${date.replace(/-/g, '')}-${payId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;

export type BankChoice = { state: 'none' } | { state: 'one'; account: BankAccount } | { state: 'many'; accounts: BankAccount[] };
export const bankChoice = (accounts: BankAccount[]): BankChoice =>
  accounts.length === 0 ? { state: 'none' } : accounts.length === 1 ? { state: 'one', account: accounts[0] } : { state: 'many', accounts };
/** The account a transfer goes through: the only one, the one chosen, or none (the record is saved, the money line waits). */
export const transferAccount = (bank: BankChoice | null, chosen: string) =>
  !bank || bank.state === 'none' ? null : bank.state === 'one' ? bank.account.id : bank.accounts.some(a => a.id === chosen) ? chosen : null;
/** Whether the payment line can be written now. */
export const canPayNow = (f: QuickForm, bank: BankChoice | null) => f.paid && (f.method === 'CASH' || (f.method === 'BANK' && !!transferAccount(bank, f.accountId)));

/** What still stops the button, in plain words (the server checks again). */
export function quickProblems(f: QuickForm, bank: BankChoice | null): string[] {
  const out: string[] = [];
  if (!f.title.trim()) out.push(f.kind === 'ADVANCE' ? 'Ghi mục đích ứng.' : 'Ghi nội dung khoản tiền.');
  else if (f.title.trim().length > 200) out.push('Nội dung tối đa 200 ký tự.');
  if (f.party.trim().length > 200) out.push('Tên người nhận/trả tối đa 200 ký tự.');
  if (f.kind === 'ADVANCE' && !f.party.trim()) out.push('Chọn nhân viên nhận ứng.');
  // goods lines: the web's words (entryForm.goodsProblem); the amount is their sum, so it is not asked separately
  const goods = formGoods(f);
  if (goods.length && Object.keys(goodsProblems(goods)).length) out.push('Điền đủ tên hàng, số lượng và đơn giá ở từng dòng hàng (hoặc bỏ dòng thừa).');
  else if (goods.length && goodsTotal(goods) !== f.amount) out.push('Số tiền phải bằng tổng các dòng hàng.');
  else if (goods.length && !/^[1-9]\d{0,11}$/.test(f.amount)) out.push('Tổng các dòng hàng phải lớn hơn 0 đ.');
  if (!goods.length && !/^[1-9]\d{0,11}$/.test(f.amount)) out.push('Nhập số tiền.');
  if (f.paid && !f.method) out.push('Chọn tiền mặt hay chuyển khoản.');
  if (f.paid && f.method === 'BANK' && bank?.state === 'many' && !transferAccount(bank, f.accountId)) out.push('Chọn tài khoản ngân hàng đã chuyển hoặc nhận tiền.');
  return out;
}

export type QuickStep = 'create' | 'photo' | 'post' | 'pay';
export const STEP_TEXT: Record<QuickStep, string> = { create: 'Lưu hồ sơ', photo: 'Tải ảnh chứng từ', post: 'Ghi nhận vào sổ', pay: 'Ghi tiền' };
/**
 * The steps still to do for this form, read from the record as the server has it now: a retry after a dropped connection
 * skips what was already written (the record, its photo, the recording, the payment) instead of doing it twice.
 */
export function quickSteps(entry: Pick<EntrySnapshot, 'status' | 'documents' | 'paid'> | null, f: Pick<QuickForm, 'photoUri'>, payNow: boolean): QuickStep[] {
  const todo: Record<QuickStep, boolean> = {
    create: !entry,
    photo: !!f.photoUri && !(entry && Number(entry.documents) > 0),
    post: !entry || ['DRAFT', 'REJECTED'].includes(entry.status),
    // a record waiting for the owner's approval ("Xin chi") gets its money line only after the owner approves it
    pay: payNow && !(entry && (Number(entry.paid || 0) > 0 || entry.status === 'SUBMITTED')),
  };
  return (['create', 'photo', 'post', 'pay'] as QuickStep[]).filter(step => todo[step]);
}

/**
 * "Ghi nhận" one record. Spending above the owner's limit (B116 GĐ1) cannot be recorded by the accountant: the server says
 * NEEDS_OWNER_APPROVAL and the phone sends "Xin chi" instead, as the web's button does. Returns true when it asked.
 */
async function postOrAsk(entryId: string, version: () => Promise<number>) {
  try {
    await axios.post(`${BASE}/entries/${entryId}/transition`, { action: 'POST', version: await version(), note: '' }, { headers: await auth(), timeout: 30000 });
    return false;
  } catch (e: any) {
    if (e?.response?.status !== 403 || e?.response?.data?.code !== 'NEEDS_OWNER_APPROVAL') throw e;
    await axios.post(`${BASE}/entries/${entryId}/transition`, { action: 'SUBMIT', version: await version(), note: '' }, { headers: await auth(), timeout: 30000 });
    return true;
  }
}

/**
 * Save the record in one go, in the order the server needs: record → photo → "ghi nhận" → payment. The ids come from the
 * screen (made once per form), so pressing again after a timeout continues where it stopped and never writes twice.
 */
export async function recordQuick(f: QuickForm, ids: { entryId: string; payId: string }, bank: BankChoice | null, onStep?: (step: QuickStep) => void) {
  const payNow = canPayNow(f, bank);
  const first = await getEntry(ids.entryId);
  const steps = quickSteps(first?.entry ?? null, f, payNow);
  let waitingOwner = first?.entry.status === 'SUBMITTED';
  const version = async () => {
    const v = await getEntry(ids.entryId);
    if (!v) throw new Error('Không tìm thấy hồ sơ vừa lưu. Tải lại rồi thử lại.');
    return v.entry.version;
  };
  for (const step of steps) {
    if (step === 'pay' && waitingOwner) break;
    onStep?.(step);
    if (step === 'create') {
      const party = f.party.trim();
      const goods = formGoods(f);
      await axios.post(`${BASE}/entries`, {
        id: ids.entryId, kind: f.kind, title: f.title.trim(), ...(party ? { party } : { noParty: true }), category: 'Khác',
        amount: f.amount, date: f.date, note: '', missingDocumentReason: f.kind === 'EXPENSE' && !f.photoUri ? MISSING_DOCUMENT_LATER : '',
        // the server checks again that the amount is the sum of the lines (and the database CHECK each line's amount)
        ...(goods.length ? { goods: goodsBody(goods) } : {}),
      }, { headers: await auth(), timeout: 30000 });
    } else if (step === 'photo') {
      await uploadEntryPhoto(ids.entryId, f.photoUri, await version());
    } else if (step === 'post') {
      waitingOwner = await postOrAsk(ids.entryId, version);
    } else {
      const accountId = f.method === 'BANK' ? transferAccount(bank, f.accountId) : null;
      await axios.post(`${BASE}/entries/${ids.entryId}/payments`, {
        id: ids.payId, version: await version(), amount: f.amount, date: f.date, method: f.method, reference: paymentReference(f.kind, ids.payId, f.date),
        note: '', bankBalanceAfter: '', ...(accountId ? { accountId } : {}),
      }, { headers: await auth(), timeout: 30000 });
    }
  }
  return { entryId: ids.entryId, paymentWaiting: f.paid && !payNow, waitingOwner };
}

/** State words, the same as the web: Bản nháp / Đã ghi nhận; Chưa chi / Đã chi (thu: Chưa thu / Đã thu). */
export function entryStateText(e: Pick<EntrySnapshot, 'kind' | 'status' | 'paid' | 'amount'>) {
  const record = e.status === 'APPROVED' ? 'Đã ghi nhận' : e.status === 'CANCELLED' ? 'Đã hủy' : e.status === 'SUBMITTED' ? 'Chờ duyệt' : e.status === 'REJECTED' ? 'Bị trả lại' : 'Bản nháp';
  const inward = ['INCOME', 'RECEIVABLE', 'TRANSFER_IN'].includes(e.kind);
  const word = e.kind === 'ADVANCE' ? ['Chưa đưa tiền', 'Đã đưa một phần', 'Đã đưa đủ'] : inward ? ['Chưa thu', 'Đã thu một phần', 'Đã thu đủ'] : ['Chưa chi', 'Đã chi một phần', 'Đã chi đủ'];
  const paid = Number(e.paid || 0), total = Number(e.amount || 0);
  return { record, money: paid <= 0 ? word[0] : paid < total ? word[1] : word[2] };
}
export const KIND_TEXT: Record<string, string> = {
  INCOME: 'Thu tiền', EXPENSE: 'Chi tiền', ADVANCE: 'Ứng tiền công việc', RECEIVABLE: 'Phải thu', PAYABLE: 'Phải trả', PAYROLL: 'Lương',
  TRANSFER_OUT: 'Chuyển tiền đi', TRANSFER_IN: 'Nhận tiền chuyển',
};

// ---------- Ghi nhanh (làm lại Kế toán, đợt 5): one typed line, the same steps as the quick entry ----------
/** Partners with how money last moved with them and their last group (read only; the web's /quick/context). */
export async function getQuickContext(): Promise<LineParty[]> {
  const r = await axios.get(`${BASE}/quick/context`, { headers: await auth(), timeout: 30000 });
  return Array.isArray(r.data?.parties) ? r.data.parties : [];
}
export interface PossibleDuplicate { id: string; title: string; amount: string; date: string; creatorName: string }
/** "Có thể đã nhập rồi": records with the same amount, day and partner (a warning only, as on the web). */
export async function duplicateCheck(r: Pick<QuickRecord, 'amount' | 'date' | 'partyId' | 'party'>): Promise<PossibleDuplicate[]> {
  const params: Record<string, string> = { amount: r.amount, date: r.date, ...(r.partyId ? { partyId: r.partyId } : { party: r.party }) };
  const res = await axios.get(`${BASE}/entries/duplicate-check`, { headers: await auth(), params, timeout: 30000 });
  return res.data?.data || [];
}
/** The records "Ghi nhanh" asks a document for, as the web form: saved now, the receipt added later. */
const NEEDS_DOCUMENT = ['EXPENSE', 'PAYABLE'];
/**
 * Save a "Ghi nhanh" record with the quick entry's own steps, in the order the server needs: record → "ghi nhận" → one
 * payment line when the money already moved. The ids are made once per line on the phone, and the steps still to do are
 * read from the server first, so pressing again after a dropped connection finishes the job and never writes twice.
 */
export async function recordQuickLine(r: QuickRecord, ids: { entryId: string; payId: string }, onStep?: (step: QuickStep) => void) {
  const payNow = r.paid && (r.method === 'CASH' || (r.method === 'BANK' && !!r.accountId));
  const first = await getEntry(ids.entryId);
  const steps = quickSteps(first?.entry ?? null, { photoUri: '' }, payNow);
  let waitingOwner = first?.entry.status === 'SUBMITTED';
  const version = async () => {
    const v = await getEntry(ids.entryId);
    if (!v) throw new Error('Không tìm thấy hồ sơ vừa lưu. Tải lại rồi thử lại.');
    return v.entry.version;
  };
  for (const step of steps) {
    if (step === 'pay' && waitingOwner) break;
    onStep?.(step);
    if (step === 'create') {
      await axios.post(`${BASE}/entries`, {
        id: ids.entryId, kind: r.kind, title: r.title.trim(),
        // a partner from the list goes by id; a chi/thu nobody in particular says so; an advance names the employee
        ...(r.partyId ? { partyId: r.partyId } : r.noParty ? { noParty: true } : { party: r.party.trim() }),
        category: r.category, workplace: '', amount: r.amount, date: r.date,
        dueDate: ['PAYABLE', 'RECEIVABLE'].includes(r.kind) ? r.dueDate : '', note: r.note,
        missingDocumentReason: NEEDS_DOCUMENT.includes(r.kind) ? MISSING_DOCUMENT_LATER : '',
      }, { headers: await auth(), timeout: 30000 });
    } else if (step === 'post') {
      waitingOwner = await postOrAsk(ids.entryId, version);
    } else if (step === 'pay') {
      await axios.post(`${BASE}/entries/${ids.entryId}/payments`, {
        id: ids.payId, version: await version(), amount: r.amount, date: r.date, method: r.method,
        reference: paymentReference(r.kind === 'INCOME' ? 'INCOME' : 'EXPENSE', ids.payId, r.date), note: '', bankBalanceAfter: '',
        ...(r.method === 'BANK' ? { accountId: r.accountId } : {}),
      }, { headers: await auth(), timeout: 30000 });
    }
  }
  return { entryId: ids.entryId, paid: payNow && !waitingOwner, waitingOwner };
}
