/**
 * Biến động ACB (07/11/2026): the movements of the account the accountant keeps, arriving by themselves (SePay), and the one
 * press that settles a line. Same /accounting API as the web; the server decides who sees what (keeper only, no balances) and
 * keeps one record per line whatever the client sends twice.
 */
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { normalizeFeed, type BankFeed, type ConfirmBody, type ConfirmResult } from '../accounting/bankFeed';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
const BASE = `${API_URL}/api/v1/accounting`;
const auth = async () => ({ Authorization: `Bearer ${await getAuthToken()}` });

/** The kept account(s), their lines (Chờ xác nhận / Máy đã nhận / Đã ghi) and the counts. Empty when nothing is kept. */
export async function getBankFeed(accountId?: string): Promise<BankFeed> {
  const r = await axios.get(`${BASE}/bank/feed`, { headers: await auth(), ...(accountId ? { params: { accountId } } : {}), timeout: 30000 });
  return normalizeFeed(r.data);
}

/** One line settled: purpose (+ party, + "lần sau tự nhận"), and its record made from the line, in one server transaction. */
export async function confirmBankLine(lineId: string, body: ConfirmBody): Promise<ConfirmResult> {
  const r = await axios.post(`${BASE}/bank/${encodeURIComponent(lineId)}/confirm`, body, { headers: await auth(), timeout: 30000 });
  return r.data;
}
