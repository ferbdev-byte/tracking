import axios from 'axios';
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
}

export function formatVND(amount: number | null | undefined): string {
  if (amount == null || isNaN(amount)) return '0 ₫';
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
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

