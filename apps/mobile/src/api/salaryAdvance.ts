import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';

const API_URL =
  process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined'
    ? process.env.EXPO_PUBLIC_API_URL
    : 'https://tracking-ih70.onrender.com';

/** One of MY salary advances (GET /salary-advances/mine returns only the signed-in employee's own). */
export interface MySalaryAdvance {
  id: string;
  amount: string;
  advanceDate: string;
  state: 'WAITING_TRANSFER' | 'TRANSFERRED' | 'RECONCILED' | 'PAYROLL_DONE' | string;
  transferredAt: string | null;
  payrollPeriodName: string | null;
}

/**
 * What each state means to the employee. "Kế toán đã ghi chuyển khoản" is what the accountant recorded — the app never says
 * "đã nhận tiền": nobody has confirmed the money arrived in the employee's account.
 */
export const ADVANCE_STATE_TEXT: Record<string, { label: string; tone: 'warn' | 'info' | 'ok' | 'mute'; detail: string }> = {
  WAITING_TRANSFER: { label: 'Chờ chuyển khoản', tone: 'warn', detail: 'Kế toán đã ghi nhận khoản ứng, đang chờ chuyển khoản.' },
  TRANSFERRED: { label: 'Đã ghi chuyển khoản', tone: 'info', detail: 'Kế toán đã ghi nhận chuyển khoản cho khoản này.' },
  RECONCILED: { label: 'Đã ghi chuyển khoản', tone: 'info', detail: 'Kế toán đã ghi nhận chuyển khoản; đã khớp sao kê ngân hàng của công ty.' },
  PAYROLL_DONE: { label: 'Đã trừ vào lương', tone: 'ok', detail: 'Đã trừ vào phiếu lương đã phát hành.' },
};

export const advanceStateText = (state: string) => ADVANCE_STATE_TEXT[state] ?? ADVANCE_STATE_TEXT.WAITING_TRANSFER;
export const formatDong = (amount: string | number) => `${Number(amount).toLocaleString('vi-VN')} đ`;
/** "2026-11-06" → "06/11/2026" */
export const dayLabel = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('/') : iso);

export async function getMySalaryAdvances(): Promise<MySalaryAdvance[]> {
  const token = await getAuthToken();
  const res = await axios.get(`${API_URL}/api/v1/salary-advances/mine`, { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 });
  return res.data?.data || [];
}

// ---------- the accountant's side (Kế toán › Ứng lương on the phone; same API as the web screen) ----------
const auth = async () => ({ Authorization: `Bearer ${await getAuthToken()}` });
export interface AdvanceEmployee { id: string; name: string; username: string; employeeCode: string | null; position: string | null; openAdvance: string }
export interface AdvanceRow {
  id: string; userId: string; entryId: string; amount: string; advanceDate: string; state: string; employeeName: string;
  employeeCode: string | null; transferredAt: string | null; inBooks: boolean;
  /** The office's note on the advance ("" when none); the employee's own list never has it. */
  note?: string;
}
/** Active accounts of the organisation, each with the advance not yet deducted by a published payslip. */
export async function getAdvanceEmployees(): Promise<AdvanceEmployee[]> {
  const res = await axios.get(`${API_URL}/api/v1/accounting/salary-advances/employees`, { headers: await auth(), timeout: 30000 });
  return res.data?.data || [];
}
/** The organisation's advances of one month (YYYY-MM), newest first. */
export async function getAdvances(month: string): Promise<AdvanceRow[]> {
  const res = await axios.get(`${API_URL}/api/v1/accounting/salary-advances`, { headers: await auth(), params: { month }, timeout: 30000 });
  return res.data?.data || [];
}
/** One confirmation for several employees; the same batchId sent again never creates a second advance. An optional note goes on each. */
export async function confirmAdvances(batchId: string, items: { userId: string; amount: string }[], note = '') {
  const body = { batchId, items: note.trim() ? items.map(i => ({ ...i, note: note.trim() })) : items };
  const res = await axios.post(`${API_URL}/api/v1/accounting/salary-advances/batch`, body, { headers: await auth(), timeout: 60000 });
  return res.data as { batchId: string; created: string[]; existing: string[]; notified: string[] };
}
/** Same reference as the web ("CK-UL-" + 8 characters of the advance id): pressing twice records one transfer. */
export const transferReference = (advanceId: string) => `CK-UL-${advanceId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
/** "Đã chuyển khoản": what the accountant did in the bank app; the system moves no money. */
export async function markAdvanceTransferred(advanceId: string) {
  const res = await axios.post(`${API_URL}/api/v1/accounting/salary-advances/${encodeURIComponent(advanceId)}/transfer`,
    { method: 'BANK', reference: transferReference(advanceId) }, { headers: await auth(), timeout: 30000 });
  return res.data as { id: string; already: boolean; notified: boolean; inBooks: boolean | null };
}
/** The people ticked with an amount (digits) above zero, in list order. */
export const advanceItems = (amounts: Record<string, string>) =>
  Object.entries(amounts).filter(([, v]) => /^[1-9]\d{0,11}$/.test(v)).map(([userId, amount]) => ({ userId, amount }));
export const advanceTotal = (amounts: Record<string, string>) => advanceItems(amounts).reduce((n, i) => n + Number(i.amount), 0);
/** B259: the employees' requests waiting for Duyệt or Từ chối, oldest first (the web's list). */
export interface AdvanceAsk { id: string; userId: string; employeeName: string; employeeCode: string | null; amount: string; note: string; createdAt: string }
export async function getAdvanceAsks(): Promise<AdvanceAsk[]> {
  const res = await axios.get(`${API_URL}/api/v1/accounting/salary-advances/requests`, { headers: await auth(), timeout: 30000 });
  return res.data?.data || [];
}
/** Duyệt: the usual advance waiting for the transfer, and the employee's notification; pressing twice approves once. */
export async function approveAdvanceAsk(id: string) {
  const res = await axios.post(`${API_URL}/api/v1/accounting/salary-advances/requests/${encodeURIComponent(id)}/approve`, {}, { headers: await auth(), timeout: 60000 });
  return res.data as { id: string; advanceId: string; already: boolean };
}
/** Từ chối with the reason the employee will read. */
export async function refuseAdvanceAsk(id: string, reason: string) {
  const res = await axios.post(`${API_URL}/api/v1/accounting/salary-advances/requests/${encodeURIComponent(id)}/refuse`, { reason: reason.trim() }, { headers: await auth(), timeout: 30000 });
  return res.data as { id: string; already: boolean };
}

// ---------- B259 (the owner, 27/12 16:05): the employee asks for an advance on the phone ----------
// The employee types the amount (whole đồng) and an optional note; there is no limit and no preset amount. The request waits
// in Cần làm of the accountant: Duyệt makes the usual advance waiting for the transfer, Từ chối needs a reason; the employee
// gets a notification either way. One request waits at a time: to change the amount, cancel it first. The same id sent again
// (lost answer, double tap) answers the first request. Asking moves no money (apps/api-server/src/routes/index.ts).
export interface MyAdvanceRequest {
  id: string;
  amount: string;
  note: string;
  status: 'WAITING' | 'APPROVED' | 'REFUSED' | 'CANCELLED' | string;
  createdAt: string;
  decidedAt: string | null;
  refuseReason: string | null;
  /** The advance's own state once approved (WAITING_TRANSFER, TRANSFERRED…). */
  advanceState: string | null;
}
/** My requests, newest first. */
export async function getMyAdvanceRequests(): Promise<MyAdvanceRequest[]> {
  const res = await axios.get(`${API_URL}/api/v1/salary-advances/mine/requests`, { headers: await auth(), timeout: 15000 });
  return res.data?.data || [];
}
export async function askAdvance(id: string, amount: string, note = '') {
  const body = { id, amount, ...(note.trim() ? { note: note.trim() } : {}) };
  const res = await axios.post(`${API_URL}/api/v1/salary-advances/mine/requests`, body, { headers: await auth(), timeout: 30000 });
  return res.data as { id: string; amount: string; status: string };
}
export async function cancelAdvanceRequest(id: string) {
  const res = await axios.post(`${API_URL}/api/v1/salary-advances/mine/requests/${encodeURIComponent(id)}/cancel`, {}, { headers: await auth(), timeout: 30000 });
  return res.data as { id: string; status: string; already: boolean };
}
export const requestStateText = (r: MyAdvanceRequest) =>
  r.status === 'WAITING' ? 'Chờ kế toán duyệt'
    : r.status === 'APPROVED' ? `Đã duyệt · ${advanceStateText(r.advanceState ?? '').label}`
      : r.status === 'REFUSED' ? `Không được duyệt. Lý do: ${r.refuseReason ?? ''}`
        : 'Bạn đã hủy';
