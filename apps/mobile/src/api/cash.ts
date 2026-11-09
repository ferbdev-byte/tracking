/**
 * Tiền mặt theo sổ, "Nộp tiền mặt vào tài khoản" and "Rút tiền mặt từ tài khoản" on the phone (09/11/2026), the same API as the
 * web's cash card (components/accounting/CashOnHand.tsx). A deposit or a withdrawal is ONE internal transfer, never income or
 * expense. The transfer id is made once per form and sent again on every retry, so a second press or a dropped connection
 * never records it twice; the same amount within 7 days needs a reason (409 POSSIBLE_DUPLICATE). The server keeps every rule.
 */
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { cashMoveWords, type CashMoveKind } from '../accounting/cashMove';
import { transferAccount, type BankChoice } from './accountingEntry';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
const BASE = `${API_URL}/api/v1/accounting`;
const auth = async () => ({ Authorization: `Bearer ${await getAuthToken()}` });

export interface CashMoveRow { id: string; kind: CashMoveKind; date: string; amount: string; accountName: string | null; reference: string; seenOnBank: boolean }
export interface CashOnHand {
  balance: string; inToday: string; outToday: string; since: string | null; movements: number;
  /** Tiền mặt đầu kỳ: the cash counted at the start of day D (null = not declared); movements before D are not counted again. */
  opening?: { amount: string; date: string } | null; openingProblem?: string | null; beforeOpening?: number;
  lastDeposit: { date: string; amount: string } | null;
  deposits: CashMoveRow[];
}
export async function getCash(): Promise<CashOnHand> {
  const r = await axios.get(`${BASE}/cash`, { headers: await auth(), timeout: 30000 });
  return r.data?.data;
}
/** "Khai tiền mặt đầu kỳ" (SUPER_ADMIN; the server refuses anyone else). The same count and day again change nothing. */
export async function recordOpening(amount: string, date: string): Promise<CashOnHand> {
  const r = await axios.post(`${BASE}/cash/opening`, { amount, date }, { headers: await auth(), timeout: 30000 });
  return r.data?.data;
}

export interface CashMoveForm { id: string; amount: string; date: string; accountId: string; reference: string }
/** What still stops the button, in the web's words. The amount is typed from the slip, never pre-filled with the book figure. */
export function cashMoveProblems(kind: CashMoveKind, f: CashMoveForm, bank: BankChoice | null, today: string): string[] {
  const w = cashMoveWords(kind);
  const out: string[] = [];
  if (!/^[1-9]\d{0,11}$/.test(f.amount)) out.push(`Nhập số tiền ${w.verb}.`);
  if (!f.date || f.date > today) out.push(`Ngày ${w.verb} không được sau hôm nay.`);
  if (bank === null) out.push('Đang tải tài khoản ngân hàng…');
  else if (bank.state === 'none') out.push('Công ty chưa khai báo tài khoản ngân hàng trong sổ: chủ thiết lập ở web Kế toán › Thiết lập › Tài khoản & quỹ.');
  else if (bank.state === 'many' && !transferAccount(bank, f.accountId)) out.push(`Chọn tài khoản đã ${w.verb}.`);
  return out;
}
/** The body: the same id on every press; the account only when one is known; the reason only after the server asked for it. */
export function cashMoveBody(f: CashMoveForm, bank: BankChoice | null, duplicateReason?: string) {
  const accountId = transferAccount(bank, f.accountId);
  return {
    id: f.id, amount: f.amount, date: f.date, ...(accountId ? { accountId } : {}), reference: f.reference.trim(),
    ...(duplicateReason !== undefined ? { confirmDuplicate: true, duplicateReason: duplicateReason.trim() } : {}),
  };
}
export async function recordCashMove(kind: CashMoveKind, body: ReturnType<typeof cashMoveBody>): Promise<CashOnHand & { id: string; replay: boolean }> {
  const r = await axios.post(`${BASE}${cashMoveWords(kind).path}`, body, { headers: await auth(), timeout: 30000 });
  return r.data?.data;
}
/** The server found a deposit/withdrawal of the same amount within 7 days: ask whether this is another one, and why. */
export const isPossibleDuplicate = (e: any) => e?.response?.status === 409 && e?.response?.data?.code === 'POSSIBLE_DUPLICATE';
