/**
 * Kế toán on the phone: accounting figures, the payroll-adjustment decision (owner 04/11/2026) and, since Giai đoạn 3,
 * the missing-receipt list. Recording money and receipts lives in api/accountingEntry.ts and api/salaryAdvance.ts.
 * Server rules stay the server's: /accounting/* is ACCOUNTANT + SUPER_ADMIN; approving/rejecting an adjustment is
 * SUPER_ADMIN only and never your own request (POST /admin/payroll/adjustments/:id/approve|reject).
 */
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { share } from './cacheFirst';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
const auth = async () => ({ Authorization: `Bearer ${await getAuthToken()}` });
export const FINANCE_ROLES = ['ACCOUNTANT', 'SUPER_ADMIN'];

export interface CashRow { direction: 'IN' | 'OUT'; method: string; amount: string }
export interface OpenFigures { review: number; adjustments: number; payment: number; advanceBalance: string; overdue: number; receivable: string; payable: string }
export interface TaskGroup { id: string; title: string; hint: string; owner: string; total: number; items: { id: string; title: string; party?: string | null; amount?: string | null }[] }
export interface Adjustment {
  id: string; status: string; reason: string; requestedById: string; originalNetSalary: number; deltaNetSalary: number; proposedNetSalary: number;
  createdAt: string; employeeName?: string | null; periodName?: string | null; requesterName?: string | null;
}

export async function getCashBalance(): Promise<string | null> {
  const r = await axios.get(`${API_URL}/api/v1/accounting/cashbook/balance`, { headers: await auth(), timeout: 30000 });
  return r.data?.balance ?? null;
}
export async function getMonthSummary(month: string): Promise<{ cash: CashRow[]; open: OpenFigures | null }> {
  const r = await axios.get(`${API_URL}/api/v1/accounting/summary`, { headers: await auth(), params: { month }, timeout: 30000 });
  return { cash: r.data?.cash || [], open: r.data?.open || null };
}
export async function getAccountingTasks(): Promise<TaskGroup[]> {
  const r = await axios.get(`${API_URL}/api/v1/accounting/tasks`, { headers: await auth(), timeout: 30000 });
  return r.data?.groups || [];
}
export async function getPendingAdjustments(): Promise<Adjustment[]> {
  const r = await axios.get(`${API_URL}/api/v1/admin/payroll/adjustments`, { headers: await auth(), params: { status: 'PENDING' }, timeout: 30000 });
  return r.data?.data || [];
}
export async function decideAdjustment(id: string, decision: 'approve' | 'reject', note?: string) {
  const r = await axios.post(`${API_URL}/api/v1/admin/payroll/adjustments/${encodeURIComponent(id)}/${decision}`, note ? { note } : {}, { headers: await auth(), timeout: 30000 });
  return r.data?.data;
}

// ---------- pure helpers ----------
export const monthKey = (now = Date.now()) => { const d = new Date(now + 7 * 3600000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
/** Thu / chi of the month across cash and bank (reversals already netted by the server). */
export function cashTotals(rows: CashRow[]) {
  return rows.reduce((t, r) => (r.direction === 'IN' ? { ...t, in: t.in + num(r.amount) } : { ...t, out: t.out + num(r.amount) }), { in: 0, out: 0 });
}
/** 248350000 → "248.350.000 ₫" (dots, no decimals, like the web). */
export const vnd = (v: unknown, unit = true) => `${Math.round(num(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${unit ? ' ₫' : ''}`;
export const signedVnd = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${vnd(Math.abs(v), false)}`;
export const REJECT_MIN = 5;
export function rejectError(note: string) { return note.trim().length < REJECT_MIN ? `Ghi lý do từ chối (ít nhất ${REJECT_MIN} ký tự).` : null; }
/** Who may press Duyệt/Từ chối on this request: SUPER_ADMIN, not the requester (the server enforces it too). */
export const canDecide = (a: Pick<Adjustment, 'requestedById'>, me: { id: string | null; role: string | null }) => me.role === 'SUPER_ADMIN' && !!me.id && a.requestedById !== me.id;

// ---------- Giai đoạn 3: the "Kế toán" tab ----------
/** Same count as "Việc hôm nay" on the web: work still to do (an adjustment waiting for the owner is information, not a task). */
export const openTaskCount = (groups: TaskGroup[]) => groups.filter(g => g.id !== 'PAYROLL_ADJUSTMENT_WAITING').reduce((n, g) => n + (Number(g.total) || 0), 0);
export interface MissingDoc { id: string; kind: string; title: string; party: string; amount: string; date: string; status: string; missingDocumentReason: string }
/** Records that need a receipt and have none yet (newest first, at most 50). */
export async function getMissingDocuments(): Promise<MissingDoc[]> {
  const r = await axios.get(`${API_URL}/api/v1/accounting/documents/missing`, { headers: await auth(), timeout: 30000 });
  return r.data?.data || [];
}

/** Cache keys shared by Hôm nay and the Kế toán hub (api/cacheFirst), one set per signed-in user. */
export const hubKey = (userId: string | null | undefined, part: string) => `acct:${userId || '-'}:${part}`;
/** The ACB balance is the SUPER_ADMIN's (owner decision 06/11/2026; the server answers 403 to anyone else). */
export const seesBalance = (role: string | null | undefined) => role === 'SUPER_ADMIN';
/** Warms the Kế toán hub (this month's figures; the balance for the SUPER_ADMIN only) in the background once Hôm nay has its own data. */
export function prefetchHub(userId: string | null | undefined, role?: string | null) {
  const month = monthKey();
  if (seesBalance(role)) share(hubKey(userId, 'balance'), getCashBalance).catch(() => {});
  share(hubKey(userId, `summary:${month}`), () => getMonthSummary(month)).catch(() => {});
}
