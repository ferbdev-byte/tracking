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
