import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuthToken } from '../services/TokenStorage';

const API_URL =
  process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined'
    ? process.env.EXPO_PUBLIC_API_URL
    : 'https://tracking-ih70.onrender.com';

export interface PayrollSlipSummary {
  id: string;
  periodId: string;
  periodName: string;
  month: number;
  year: number;
  standardWorkDays: number | null;
  actualWorkDays: number | null;
  effectiveWorkDays: number | null;
  overDays: number;
  isOverStandard: boolean;
  leaveDays: number;
  leaveHours: number;
  overtimeHours: number | null;
  note: string | null;
  status: string;
  publishedAt: string | null;
}

export interface PayrollSlipDetail extends PayrollSlipSummary {
  user?: {
    id: string;
    fullName: string;
    employeeCode?: string;
    department?: string;
    position?: string;
  };
  period?: {
    id: string;
    name: string;
    month: number;
    year: number;
    status: string;
  };
}

export interface AppNotification {
  id: string;
  userId: string;
  organizationId: string;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  timestamp: string;
  /** What the notice is about (e.g. "SalaryAdvance" + its id), so tapping opens that record. Null for older notices. */
  resourceType?: string | null;
  resourceId?: string | null;
}

export function formatVND(amount: number | null | undefined): string {
  if (amount == null || isNaN(amount)) return '0 ₫';
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

// "MỚI" (MP-019/026/042): the newest slip differs from the last one opened. Keys are unchanged.
export const LAST_SEEN_PAYROLL_SLIP_KEY = 'last_seen_payroll_slip_id';
export const LAST_SEEN_SALARY_SLIP_KEY = 'last_seen_salary_slip_id';

/** Only opening the newest slip records it as seen, so opening an older one never re-arms "MỚI". */
export async function rememberSeenSlip(key: string, slipId: string, newestId: string | null | undefined): Promise<void> {
  if (slipId && slipId === newestId) await AsyncStorage.setItem(key, slipId).catch(() => {});
}

/** The period line under a slip title ("bảng lương" reads "Bảng công" on every pay screen). */
export function periodLine(periodName: string | null | undefined): string {
  return (periodName || '').replace(/bảng lương|bang luong/gi, 'Bảng công');
}

/** Server message of a failed request (`{ error }` from the payroll API, or `{ message }`). */
export function serverErrorText(error: unknown): string | undefined {
  const data = (error as { response?: { data?: { error?: unknown; message?: unknown } } })?.response?.data;
  const text = data?.error ?? data?.message;
  return typeof text === 'string' && text.trim() ? text : undefined;
}

export async function getMyPayrollSlips(): Promise<PayrollSlipSummary[]> {
  const token = await getAuthToken();
  const res = await axios.get(`${API_URL}/api/v1/payroll/my-slips`, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 15000,
  });
  return res.data?.data || [];
}

export async function getMyPayrollSlipDetail(slipId: string): Promise<PayrollSlipDetail> {
  const token = await getAuthToken();
  const res = await axios.get(`${API_URL}/api/v1/payroll/my-slips/${slipId}`, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 15000,
  });
  return res.data?.data;
}

export async function getMyNotifications(): Promise<AppNotification[]> {
  const token = await getAuthToken();
  const res = await axios.get(`${API_URL}/api/v1/notifications/my`, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 15000,
  });
  return res.data?.data || [];
}

export async function markNotificationRead(id: string): Promise<void> {
  const token = await getAuthToken();
  await axios.put(
    `${API_URL}/api/v1/notifications/${id}/read`,
    {},
    {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 10000,
    }
  );
}

export async function markAllNotificationsRead(): Promise<void> {
  const token = await getAuthToken();
  await axios.post(`${API_URL}/api/v1/notifications/read-all`, {}, { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 });
}

// ==========================================
// API & TYPES CHO PHIẾU LƯƠNG KẾ TOÁN (SALARY SLIPS)
// ==========================================

export interface SalaryItem {
  id: string;
  group: 'INCOME' | 'OTHER' | 'DEDUCTION';
  name: string;
  amount: number;
  order: number;
  note: string | null;
}

export interface SalarySlipSummary {
  id: string;
  periodId: string;
  periodName: string;
  month: number;
  year: number;
  salaryStatus: string;
  salaryPublishedAt: string | null;
  salaryFileUrl?: string | null;
  salaryFileType?: string | null;
  hasSalaryFile?: boolean;
  totalIncome?: number;
  totalOther?: number;
  totalDeduction?: number;
  netSalary?: number;
  remainingAdvance?: number;
  standardWorkDays?: number | null;
  actualWorkDays?: number | null;
  leaveDays?: number;
  leaveHours?: number;
  overtimeHours?: number | null;
  note?: string | null;
}

export interface SalarySlipDetail extends SalarySlipSummary {
  user?: {
    id: string;
    fullName: string;
    employeeCode?: string;
    department?: string;
    position?: string;
    avatarUrl?: string;
  };
  items?: SalaryItem[];
}

/**
 * MP-043: the server stores the MIME type (`application/pdf`, `image/jpeg`); a bare "pdf" or a
 * `.pdf` path is accepted too. Anything else that has a file is an image; no file = electronic slip.
 */
export type SalaryFileKind = 'pdf' | 'image' | 'none';
export const SALARY_FILE_LABEL: Record<SalaryFileKind, string> = { pdf: 'TÀI LIỆU PDF', image: 'ẢNH GỐC', none: 'ĐIỆN TỬ' };
export function salaryFileKind(slip: Pick<SalarySlipSummary, 'salaryFileType' | 'salaryFileUrl' | 'hasSalaryFile'>): SalaryFileKind {
  if (!(slip.hasSalaryFile ?? Boolean(slip.salaryFileUrl))) return 'none';
  const type = String(slip.salaryFileType || '').trim().toLowerCase();
  const path = String(slip.salaryFileUrl || '').toLowerCase().split('?')[0];
  return type === 'application/pdf' || type === 'pdf' || path.endsWith('.pdf') ? 'pdf' : 'image';
}

/**
 * Định dạng tiền cho phiếu lương kế toán:
 * Tiền dạng 1.234.567 đ
 * Khoản mục = 0 hiển thị "-"
 */
export function formatAccountingAmount(amount: number | null | undefined): string {
  if (amount == null || isNaN(amount) || amount === 0) return '-';
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

/**
 * Định dạng tiền tổng / thực lãnh nổi bật
 */
export function formatSalaryCurrency(amount: number | null | undefined): string {
  if (amount == null || isNaN(amount)) return '0 đ';
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

export async function getMySalarySlips(): Promise<SalarySlipSummary[]> {
  const token = await getAuthToken();
  const res = await axios.get(`${API_URL}/api/v1/payroll/my-salary-slips`, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 15000,
  });
  return res.data?.data || [];
}

export async function getMySalarySlipDetail(slipId: string): Promise<SalarySlipDetail> {
  const token = await getAuthToken();
  const res = await axios.get(`${API_URL}/api/v1/payroll/my-salary-slips/${slipId}`, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 15000,
  });
  return res.data?.data;
}

