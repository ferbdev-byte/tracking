import { authFetch } from './auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export type FundTransactionType = 'IN' | 'OUT';

export interface FundCategory {
  id: string;
  type: FundTransactionType;
  name: string;
  code: string | null;
  isActive?: boolean;
  sortOrder?: number;
}

export interface FundUserSummary {
  id: string;
  fullName: string | null;
  username: string;
  employeeCode: string | null;
}

export interface FundTransaction {
  id: string;
  type: FundTransactionType;
  categoryId: string;
  category: FundCategory | null;
  categoryLabel: string;
  amount: number;
  transactionDate: string;
  description: string;
  recipientUserId: string | null;
  recipientName: string | null;
  recipient: FundUserSummary | null;
  bankBalanceAfter: number | null;
  balanceAfter: number | null;
  isMatched: boolean | null;
  mismatchAmount: number;
  hasProof: boolean;
  creator: FundUserSummary | null;
  createdAt: string;
  voidedAt: string | null;
  voidReason: string | null;
  voider: FundUserSummary | null;
}

export interface FundSummary {
  from: string | null;
  to: string | null;
  currentBalance: number;
  openingBalance: number;
  closingBalance: number;
  lastBankBalance: number | null;
  lastBankBalanceAt: string | null;
  lastBankSystemBalance: number | null; // số dư hệ thống tại đúng dòng có số dư NH gần nhất
  lastBankDiff: number | null;          // ngân hàng − hệ thống tại dòng đó
  totalIn: number;
  totalOut: number;
  totalsByCategory: Array<{ categoryId: string; name: string; type: FundTransactionType; total: number }>;
  mismatchCount: number;
  rangeMismatchCount: number;
}

export interface FundListResult {
  items: FundTransaction[];
  summary: FundSummary;
}

export interface CreateFundTransactionInput {
  type: FundTransactionType;
  categoryId: string;
  amount: number;
  transactionDate: string; // ISO
  description: string;
  recipientUserId?: string | null;
  recipientName?: string | null;
  bankBalanceAfter?: number | null;
  proof: File;
}

export class FundApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'FundApiError';
    this.status = status;
    this.code = code;
  }
}

async function handleResponse<T>(res: Response, defaultErrorMsg: string): Promise<T> {
  if (res.ok) {
    const json = await res.json();
    return (json.data !== undefined ? json.data : json) as T;
  }

  let errorMessage = '';
  let errorCode: string | undefined;
  try {
    const json = await res.json();
    if (typeof json?.error === 'string') errorMessage = json.error;
    if (json?.code) errorCode = json.code;
  } catch {
    // Không phải JSON
  }

  if (!errorMessage) {
    if (res.status === 403) errorMessage = 'Chỉ Kế toán hoặc Super Admin mới được truy cập sổ quỹ.';
    else if (res.status >= 500) errorMessage = `Máy chủ gặp lỗi nội bộ (HTTP ${res.status}).`;
    else errorMessage = `${defaultErrorMsg} (HTTP ${res.status})`;
  }
  throw new FundApiError(res.status, errorMessage, errorCode);
}

export async function getFundTransactions(filter: {
  from?: string;
  to?: string;
  type?: FundTransactionType;
  categoryId?: string;
  includeVoided?: boolean;
} = {}): Promise<FundListResult> {
  const params = new URLSearchParams();
  if (filter.from) params.set('from', filter.from);
  if (filter.to) params.set('to', filter.to);
  if (filter.type) params.set('type', filter.type);
  if (filter.categoryId) params.set('categoryId', filter.categoryId);
  if (filter.includeVoided !== undefined) params.set('includeVoided', String(filter.includeVoided));
  const query = params.toString();
  const res = await authFetch(`${API_URL}/api/v1/admin/fund/transactions${query ? `?${query}` : ''}`);
  return handleResponse<FundListResult>(res, 'Không thể tải sổ quỹ');
}

export async function createFundTransaction(input: CreateFundTransactionInput): Promise<FundTransaction> {
  const form = new FormData();
  form.append('type', input.type);
  form.append('categoryId', input.categoryId);
  form.append('amount', String(input.amount));
  form.append('transactionDate', input.transactionDate);
  form.append('description', input.description);
  if (input.recipientUserId) form.append('recipientUserId', input.recipientUserId);
  if (input.recipientName) form.append('recipientName', input.recipientName);
  if (input.bankBalanceAfter !== null && input.bankBalanceAfter !== undefined) {
    form.append('bankBalanceAfter', String(input.bankBalanceAfter));
  }
  form.append('proof', input.proof);

  const res = await authFetch(`${API_URL}/api/v1/admin/fund/transactions`, { method: 'POST', body: form });
  return handleResponse<FundTransaction>(res, 'Không thể ghi sổ quỹ');
}

export async function voidFundTransaction(id: string, reason: string): Promise<FundTransaction> {
  const res = await authFetch(`${API_URL}/api/v1/admin/fund/transactions/${encodeURIComponent(id)}/void`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
  return handleResponse<FundTransaction>(res, 'Không thể hủy giao dịch');
}

export async function getFundProofUrl(id: string): Promise<{ url: string; mimeType: string; expiresIn: number }> {
  const res = await authFetch(`${API_URL}/api/v1/admin/fund/transactions/${encodeURIComponent(id)}/proof-url`);
  return handleResponse(res, 'Không thể tải ảnh chứng từ');
}

export async function getFundRecipients(): Promise<FundUserSummary[]> {
  const res = await authFetch(`${API_URL}/api/v1/admin/fund/recipients`);
  return handleResponse<FundUserSummary[]>(res, 'Không thể tải danh sách nhân viên');
}

export async function getFundCategories(includeInactive = false): Promise<FundCategory[]> {
  const res = await authFetch(`${API_URL}/api/v1/admin/fund/categories${includeInactive ? '?includeInactive=true' : ''}`);
  return handleResponse<FundCategory[]>(res, 'Không thể tải hạng mục');
}

export async function createFundCategory(input: { type: FundTransactionType; name: string }): Promise<FundCategory> {
  const res = await authFetch(`${API_URL}/api/v1/admin/fund/categories`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return handleResponse<FundCategory>(res, 'Không thể thêm hạng mục');
}

export async function updateFundCategory(id: string, input: { name?: string; isActive?: boolean }): Promise<FundCategory> {
  const res = await authFetch(`${API_URL}/api/v1/admin/fund/categories/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return handleResponse<FundCategory>(res, 'Không thể cập nhật hạng mục');
}

/** Ngày YYYY-MM-DD theo giờ Việt Nam */
export function toDateStringGMT7(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** Tuần hiện tại (Thứ 2 → Chủ nhật) theo giờ Việt Nam */
export function getCurrentWeekRangeGMT7(now: Date = new Date()): { from: string; to: string } {
  const todayStr = toDateStringGMT7(now);
  const today = new Date(`${todayStr}T00:00:00+07:00`);
  const weekday = new Date(`${todayStr}T12:00:00Z`).getUTCDay(); // 0 = CN
  const diffToMonday = weekday === 0 ? -6 : 1 - weekday;
  const monday = new Date(today.getTime() + diffToMonday * 86400000);
  const sunday = new Date(monday.getTime() + 6 * 86400000);
  return { from: toDateStringGMT7(monday), to: toDateStringGMT7(sunday) };
}

export function getFundUserName(user: FundUserSummary | null | undefined): string {
  if (!user) return '';
  return user.fullName || user.username;
}
