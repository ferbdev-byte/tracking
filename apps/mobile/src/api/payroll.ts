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
