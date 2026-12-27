import { authFetch } from './auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export type PayrollStatus = 'DRAFT' | 'PUBLISHED' | 'REVOKED';
export type PayrollItemGroup = 'INCOME' | 'OTHER' | 'DEDUCTION';

export interface PayrollUser {
  id: string;
  fullName: string | null;
  employeeCode: string | null;
  department?: string | null;
  position?: string | null;
  avatarUrl?: string | null;
  username?: string;
}

export interface PayrollItemDetail {
  id: string;
  slipId: string;
  group: PayrollItemGroup;
  name: string;
  amount: number;
  order: number;
  note: string | null;
  isManualOverride?: boolean;
  overrideNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PayrollSlipItem {
  id: string;
  organizationId: string;
  periodId: string;
  userId: string;
  status: PayrollStatus;
  salaryStatus?: PayrollStatus;
  salaryPublishedAt?: string | null;
  salaryPublishedById?: string | null;
  salaryFileUrl?: string | null;
  salaryFileType?: string | null;
  hasSalaryFile?: boolean;
  hasSalaryProfile?: boolean;
  autoCalculatedAt?: string | null;
  standardWorkDays: number | null;
  actualWorkDays: number | null;
  overtimeHours: number | null;
  leaveDays?: number | null;
  leaveHours?: number | null;
  remainingAdvance: number;
  totalIncome: number;
  totalOther: number;
  totalDeduction: number;
  netSalary: number;
  note: string | null;
  publishedAt: string | null;
  publishedById: string | null;
  revokedAt: string | null;
  revokedById: string | null;
  createdAt: string;
  updatedAt: string;
  user?: PayrollUser;
  items?: PayrollItemDetail[];
}

export interface PayrollStatusHistoryItem {
  id: string;
  fromStatus: PayrollStatus;
  toStatus: PayrollStatus;
  actorId: string;
  reason: string | null;
  createdAt: string;
  actor?: {
    id: string;
    fullName: string | null;
    username: string;
  };
}

export interface PayrollPeriodSummary {
  id: string;
  organizationId: string;
  name: string;
  month: number;
  year: number;
  status: PayrollStatus;
  salaryStatus?: PayrollStatus;
  salaryPublishedAt?: string | null;
  salaryPublishedById?: string | null;
  note: string | null;
  createdById: string;
  publishedAt: string | null;
  publishedById: string | null;
  revokedAt: string | null;
  revokedById: string | null;
  createdAt: string;
  updatedAt: string;
  slipCount: number;
  creator?: { id: string; fullName: string | null; username: string };
  publisher?: { id: string; fullName: string | null; username: string };
  salaryPublisher?: { id: string; fullName: string | null; username: string };
  revoker?: { id: string; fullName: string | null; username: string };
}

export interface PayrollPeriodDetail extends PayrollPeriodSummary {
  slips: PayrollSlipItem[];
  statusHistories?: PayrollStatusHistoryItem[];
}

export interface NegativeSalarySlipDetail {
  slipId: string;
  userId: string;
  employeeCode: string;
  fullName: string;
  netSalary: number;
}

export class PayrollApiError extends Error {
  status: number;
  code?: string;
  details?: any;
  isForbidden: boolean;
  isConflict: boolean;
  isNotFound: boolean;
  isBadRequest: boolean;

  constructor(status: number, message: string, code?: string, details?: any) {
    super(message);
    this.name = 'PayrollApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.isForbidden = status === 403;
    this.isConflict = status === 409;
    this.isNotFound = status === 404;
    this.isBadRequest = status === 400;
  }
}

/**
 * Định dạng tiền tệ VND với dấu chấm ngăn cách hàng nghìn và hậu tố đ
 * Ví dụ: 15000000 -> 15.000.000 đ, -500000 -> -500.000 đ
 */
export function formatVND(amount: number | null | undefined): string {
  if (amount == null || isNaN(Number(amount))) return '0 đ';
  const val = Math.round(Number(amount));
  return val.toLocaleString('vi-VN').replace(/,/g, '.') + ' đ';
}

async function handleResponse<T>(res: Response, defaultErrorMsg: string): Promise<T> {
  if (res.ok) {
    const json = await res.json();
    return (json.data !== undefined ? json.data : json) as T;
  }

  let errorMessage: string | undefined;
  let errorCode: string | undefined;
  let errorDetails: any;

  try {
    const text = await res.text();
    try {
      const errorJson = JSON.parse(text);
      if (errorJson && typeof errorJson.error === 'string') {
        errorMessage = errorJson.error;
      } else if (errorJson && typeof errorJson.message === 'string') {
        errorMessage = errorJson.message;
      }
      if (errorJson?.code) {
        errorCode = errorJson.code;
      }
      if (errorJson?.details) {
        errorDetails = errorJson.details;
      }
    } catch {
      // Không phải JSON: strip HTML tag, nếu ngắn (<300 ký tự) dùng làm message
      const cleanText = text.replace(/<[^>]*>?/gm, '').trim();
      if (cleanText && cleanText.length < 300) {
        errorMessage = cleanText;
      }
    }
  } catch {
    // Không đọc được body
  }

  if (!errorMessage) {
    if (res.status === 404) {
      errorMessage = 'Endpoint chưa tồn tại trên server (HTTP 404). Backend API có thể chưa cập nhật route import-timesheet.';
    } else if (res.status === 403) {
      errorMessage = 'Bạn không có quyền thực hiện thao tác này (Chỉ SUPER_ADMIN).';
    } else if (res.status >= 500) {
      errorMessage = `Máy chủ gặp lỗi nội bộ (HTTP ${res.status}).`;
    } else {
      errorMessage = `${defaultErrorMsg} (HTTP ${res.status})`;
    }
  }

  throw new PayrollApiError(res.status, errorMessage, errorCode, errorDetails);
}

// ==========================================
// CÁC HÀM GỌI API CHO QUẢN TRỊ BẢNG LƯƠNG
// ==========================================

type PeriodFilter = { year?: number; status?: PayrollStatus | 'ALL' };

/** B255: địa chỉ danh sách kỳ lương theo bộ lọc; trang Kỳ lương và lib/routeData (đọc trước khi bấm menu) dùng chung. */
export function payrollPeriodsUrl(filter?: PeriodFilter): string {
  const params = new URLSearchParams();
  if (filter?.year) params.append('year', String(filter.year));
  if (filter?.status && filter.status !== 'ALL') params.append('status', filter.status);

  const query = params.toString() ? `?${params.toString()}` : '';
  return `${API_URL}/api/v1/admin/payroll/periods${query}`;
}

/** `read`: cách gọi mạng (mặc định authFetch); trang Kỳ lương truyền bản có giữ 30 s của lib/operationalCache (B255). */
export async function getPayrollPeriods(filter?: PeriodFilter, read: (url: string) => Promise<Response> = authFetch): Promise<PayrollPeriodSummary[]> {
  const res = await read(payrollPeriodsUrl(filter));
  return handleResponse<PayrollPeriodSummary[]>(res, 'Không thể tải danh sách kỳ lương');
}

export async function createPayrollPeriod(data: {
  month: number;
  year: number;
  name: string;
  note?: string;
}): Promise<PayrollPeriodSummary> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/periods`, {
    method: 'POST',
    body: JSON.stringify(data)
  });
  return handleResponse<PayrollPeriodSummary>(res, 'Không thể khởi tạo kỳ lương');
}

export async function getPayrollPeriodDetail(id: string): Promise<PayrollPeriodDetail> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/periods/${id}`);
  return handleResponse<PayrollPeriodDetail>(res, 'Không thể tải chi tiết kỳ lương');
}

export async function updatePayrollPeriod(
  id: string,
  data: { name?: string; note?: string }
): Promise<PayrollPeriodSummary> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/periods/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  });
  return handleResponse<PayrollPeriodSummary>(res, 'Không thể cập nhật kỳ lương');
}

export async function deletePayrollPeriod(id: string): Promise<{ id: string }> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/periods/${id}`, {
    method: 'DELETE'
  });
  return handleResponse<{ id: string }>(res, 'Không thể xóa kỳ lương');
}

export async function publishPayrollPeriod(id: string): Promise<{
  periodId: string;
  status: PayrollStatus;
  publishedSlipCount: number;
  publishedAt: string;
}> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/periods/${id}/publish`, {
    method: 'POST'
  });
  return handleResponse<{
    periodId: string;
    status: PayrollStatus;
    publishedSlipCount: number;
    publishedAt: string;
  }>(res, 'Không thể phát hành kỳ lương');
}

export async function revokePayrollPeriod(
  id: string,
  reason: string
): Promise<{
  periodId: string;
  status: PayrollStatus;
  reason: string;
  revokedAt: string;
}> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/periods/${id}/revoke`, {
    method: 'POST',
    body: JSON.stringify({ reason })
  });
  return handleResponse<{
    periodId: string;
    status: PayrollStatus;
    reason: string;
    revokedAt: string;
  }>(res, 'Không thể thu hồi kỳ lương');
}

export async function reopenPayrollPeriod(
  id: string,
  reason?: string
): Promise<{
  periodId: string;
  status: PayrollStatus;
  reopenedAt: string;
}> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/periods/${id}/reopen`, {
    method: 'POST',
    body: JSON.stringify({ reason })
  });
  return handleResponse<{
    periodId: string;
    status: PayrollStatus;
    reopenedAt: string;
  }>(res, 'Không thể mở lại kỳ lương');
}

export async function upsertPayrollSlip(
  periodId: string,
  data: {
    userId: string;
    standardWorkDays?: number | null;
    actualWorkDays?: number | null;
    overtimeHours?: number | null;
    remainingAdvance?: number | null;
    note?: string | null;
    items?: Array<{
      group: PayrollItemGroup;
      name: string;
      amount: number;
      order?: number;
      note?: string;
    }>;
  }
): Promise<PayrollSlipItem> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/periods/${periodId}/slips`, {
    method: 'POST',
    body: JSON.stringify(data)
  });
  return handleResponse<PayrollSlipItem>(res, 'Không thể lưu bảng công nhân viên');
}

export async function getPayrollSlipDetail(slipId: string): Promise<PayrollSlipItem> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/slips/${slipId}`);
  return handleResponse<PayrollSlipItem>(res, 'Không thể tải chi tiết bảng công');
}

export async function deletePayrollSlip(slipId: string): Promise<{ id: string }> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/slips/${slipId}`, {
    method: 'DELETE'
  });
  return handleResponse<{ id: string }>(res, 'Không thể xóa bảng công');
}

/**
 * Tính công chuẩn mặc định theo số ngày trong tháng trừ 2
 * - Tháng 31 ngày: 29 công
 * - Tháng 30 ngày: 28 công
 * - Tháng 2 năm thường (28 ngày): 26 công
 * - Tháng 2 năm nhuận (29 ngày): 27 công
 */
export function getDefaultStandardWorkDays(year: number, month: number): number {
  if (!year || !month) return 26;
  // Owner rule 2026-11-03: days in month minus 4 Sundays (same as components/payroll/standardWorkDays.ts).
  const daysInMonth = new Date(year, month, 0).getDate();
  return Math.max(1, daysInMonth - 4);
}

export interface EffectiveWorkDaysResult {
  standardWorkDays: number;
  actualWorkDays: number | null;
  effectiveWorkDays: number | null;
  isOverStandard: boolean;
  overDays: number;
}

/**
 * Quy tắc tính ngày công:
 * 1. Công chuẩn mặc định = số ngày trong tháng - 2 (nếu phiếu hoặc file không có cột Công chuẩn).
 * 2. Khi hiển thị/tính lương: ngày công tính lương = min(actualWorkDays, standardWorkDays).
 * 3. actualWorkDays lưu đúng nguyên vẹn trong DB, chỉ cắt lúc tính/hiển thị.
 * 4. Cảnh báo "công thực tế > công chuẩn" chỉ mang tính thông tin (phần vượt chi trả qua tăng ca).
 */
export function calculateEffectiveWorkDays(
  actualWorkDays: number | null | undefined,
  standardWorkDays: number | null | undefined,
  year?: number,
  month?: number
): EffectiveWorkDaysResult {
  const std = (standardWorkDays != null && !isNaN(Number(standardWorkDays)))
    ? Number(standardWorkDays)
    : (year && month ? getDefaultStandardWorkDays(year, month) : 26);

  const act = (actualWorkDays != null && !isNaN(Number(actualWorkDays)))
    ? Number(actualWorkDays)
    : null;

  if (act == null) {
    return {
      standardWorkDays: std,
      actualWorkDays: null,
      effectiveWorkDays: null,
      isOverStandard: false,
      overDays: 0
    };
  }

  const effective = Math.min(act, std);
  const isOver = act > std;
  const overDays = isOver ? Number((act - std).toFixed(2)) : 0;

  return {
    standardWorkDays: std,
    actualWorkDays: act,
    effectiveWorkDays: effective,
    isOverStandard: isOver,
    overDays
  };
}

export interface ImportTimesheetRowInput {
  employeeCode: string;
  fullName?: string;
  standardWorkDays?: number | null;
  actualWorkDays?: number | null;
  overtimeHours?: number | null;
  leaveDays?: number | null;
  leaveHours?: number | null;
}

export interface ImportTimesheetResult {
  periodId: string;
  periodName: string;
  month: number;
  year: number;
  isNewPeriod: boolean;
  totalRows: number;
  matchedCount: number;
  unmatchedCount: number;
  unmatchedRows: Array<{
    employeeCode: string;
    fullName?: string;
    reason: string;
  }>;
}

export async function importTimesheetApi(
  month: number,
  year: number,
  rows: ImportTimesheetRowInput[]
): Promise<ImportTimesheetResult> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/import-timesheet`, {
    method: 'POST',
    body: JSON.stringify({ month, year, rows })
  });
  return handleResponse<ImportTimesheetResult>(res, 'Không thể nhập bảng chấm công');
}

/**
 * Chuẩn hóa tên kỳ ở tầng hiển thị: thay "Bảng lương" -> "Bảng công"
 */
export function formatPeriodName(name?: string | null): string {
  if (!name) return '';
  return name.replace(/bảng lương|bang luong/gi, 'Bảng công');
}

export interface UploadSalaryFilesResult {
  periodId: string;
  totalFiles: number;
  matchedCount: number;
  unmatchedCount: number;
  matched: Array<{
    slipId: string;
    userId: string;
    employeeCode: string;
    fullName: string | null;
    fileName: string;
    fileType: string;
    storagePath: string;
  }>;
  unmatchedFiles: Array<{
    fileName: string;
    fileType: string;
    tempPath: string;
  }>;
}

// Field names exactly as PayrollService.publishSalaryPeriod returns them.
export interface PublishSalaryPeriodResult {
  periodId: string;
  salaryStatus: PayrollStatus;
  publishedSlipCount: number;
  newlyPublishedCount: number;
  missingFileSlipCount: number;
  alreadyPublished: boolean;
}

// Raw shape from PayrollService.uploadSalaryFiles; mapped to UploadSalaryFilesResult for the modal.
interface UploadSalaryFilesServerResult {
  totalFiles: number;
  matchedCount: number;
  unmatchedCount: number;
  matchedResults: Array<{ slipId: string; userId: string; employeeCode: string; fullName: string | null; filename: string; objectKey: string; mimeType: string }>;
  unmatchedFiles: Array<{ fileKey: string; originalName: string; mimeType: string }>;
}

export function mapUploadSalaryFilesResult(periodId: string, raw: UploadSalaryFilesServerResult): UploadSalaryFilesResult {
  return {
    periodId,
    totalFiles: raw.totalFiles,
    matchedCount: raw.matchedCount,
    unmatchedCount: raw.unmatchedCount,
    matched: (raw.matchedResults || []).map((m) => ({ slipId: m.slipId, userId: m.userId, employeeCode: m.employeeCode, fullName: m.fullName, fileName: m.filename, fileType: m.mimeType, storagePath: m.objectKey })),
    unmatchedFiles: (raw.unmatchedFiles || []).map((f) => ({ fileName: f.originalName, fileType: f.mimeType, tempPath: f.fileKey })),
  };
}

export async function uploadSalaryFilesApi(
  periodId: string,
  files: File[]
): Promise<UploadSalaryFilesResult> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/periods/${periodId}/salary-files`, {
    method: 'POST',
    body: formData,
  });
  const raw = await handleResponse<UploadSalaryFilesServerResult>(res, 'Không thể tải lên file phiếu lương');
  return mapUploadSalaryFilesResult(periodId, raw);
}

export async function assignSalaryFileApi(
  periodId: string,
  data: {
    tempPath: string;
    fileName: string;
    fileType: string;
    userId?: string;
    slipId?: string;
  }
): Promise<{ slip: PayrollSlipItem }> {
  // Server route is /assign-salary-file and reads fileKey + mimeType (PayrollService.assignSalaryFile).
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/periods/${periodId}/assign-salary-file`, {
    method: 'POST',
    body: JSON.stringify({ fileKey: data.tempPath, mimeType: data.fileType, slipId: data.slipId, userId: data.userId }),
  });
  return handleResponse<{ slip: PayrollSlipItem }>(res, 'Không thể gán file phiếu lương');
}

export async function replaceSalarySlipFileApi(
  slipId: string,
  file: File
): Promise<{ slip: PayrollSlipItem }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/slips/${slipId}/salary-file`, {
    method: 'POST',
    body: formData,
  });
  return handleResponse<{ slip: PayrollSlipItem }>(res, 'Không thể thay file phiếu lương');
}

export async function getSalaryFilePreviewUrlApi(
  slipId: string
): Promise<{ url: string; mimeType: string | null; filename: string }> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/slips/${slipId}/salary-file-url`);
  return handleResponse<{ url: string; mimeType: string | null; filename: string }>(res, 'Không thể lấy URL xem trước phiếu lương');
}

export async function publishSalaryPeriodApi(
  periodId: string
): Promise<PublishSalaryPeriodResult> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/periods/${periodId}/publish-salary`, {
    method: 'POST',
  });
  return handleResponse<PublishSalaryPeriodResult>(res, 'Không thể phát hành phiếu lương');
}

// ==========================================
// HỒ SƠ LƯƠNG NHÂN VIÊN
// ==========================================

export interface SalaryProfileEmployee {
  id: string | null;
  userId: string;
  employeeCode: string;
  fullName: string;
  department: string | null;
  position: string | null;
  avatarUrl: string | null;
  baseSalary: number;
  positionBonus: number;
  responsibilityBonus: number;
  totalSalary: number;
  note: string | null;
  hasProfile: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface BulkUpsertSalaryProfileRow {
  userId?: string;
  employeeCode?: string;
  baseSalary: number;
  positionBonus?: number;
  responsibilityBonus?: number;
  note?: string | null;
}

export interface BulkUpsertSalaryProfilesResult {
  created: number;
  updated: number;
  skipped: number;
  matchedCount: number;
  unmatchedCount: number;
  errors: Array<{ row: any; reason: string }>;
}

export interface PreviewSalaryProfileRow {
  rowNumber: number;
  employeeCode: string;
  fullName?: string;
  userId?: string;
  department?: string | null;
  position?: string | null;
  oldValues: {
    baseSalary: number;
    positionBonus: number;
    responsibilityBonus: number;
    note?: string | null;
  } | null;
  newValues: {
    baseSalary: number;
    positionBonus: number;
    responsibilityBonus: number;
    note?: string | null;
  };
  status: 'VALID' | 'EMPLOYEE_NOT_FOUND' | 'INVALID_NUMBER' | 'DUPLICATE_ROW';
  reason?: string | null;
}

export interface PreviewSalaryProfilesResult {
  totalRows: number;
  validCount: number;
  errorCount: number;
  rows: PreviewSalaryProfileRow[];
}

export async function getSalaryProfilesApi(options?: {
  search?: string;
  missingOnly?: boolean;
  department?: string;
}): Promise<{ data: SalaryProfileEmployee[]; total: number }> {
  const params = new URLSearchParams();
  if (options?.search) params.set('search', options.search);
  if (options?.missingOnly) params.set('missingOnly', 'true');
  if (options?.department) params.set('department', options.department);
  const query = params.toString() ? `?${params.toString()}` : '';
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/salary-profiles${query}`);
  const result = await handleResponse<SalaryProfileEmployee[] | { data: SalaryProfileEmployee[]; total?: number }>(res, 'Không thể lấy danh sách hồ sơ lương');
  if (Array.isArray(result)) return { data: result, total: result.length };
  if (!result || !Array.isArray(result.data)) throw new Error('Dữ liệu danh sách hồ sơ lương không hợp lệ. Vui lòng thử tải lại.');
  return { data: result.data, total: result.total ?? result.data.length };
}

export async function bulkUpsertSalaryProfilesApi(
  rows: BulkUpsertSalaryProfileRow[]
): Promise<{ data: BulkUpsertSalaryProfilesResult }> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/salary-profiles/bulk-upsert`, {
    method: 'POST',
    body: JSON.stringify({ rows }),
  });
  return { data: await handleResponse<BulkUpsertSalaryProfilesResult>(res, 'Không thể lưu hồ sơ lương') };
}

export async function previewSalaryProfilesApi(
  rows: Array<{ employeeCode: string; baseSalary?: any; positionBonus?: any; responsibilityBonus?: any; note?: string | null }>
): Promise<{ data: PreviewSalaryProfilesResult }> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/salary-profiles/preview`, {
    method: 'POST',
    body: JSON.stringify({ rows }),
  });
  return { data: await handleResponse<PreviewSalaryProfilesResult>(res, 'Không thể kiểm tra dữ liệu import') };
}

export async function importSalaryProfilesApi(
  rows: BulkUpsertSalaryProfileRow[]
): Promise<BulkUpsertSalaryProfilesResult> {
  const res = await bulkUpsertSalaryProfilesApi(rows);
  return res.data;
}

export async function deleteSalaryProfileApi(userId: string): Promise<{ data: { success: boolean } }> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/salary-profiles/${userId}`, {
    method: 'DELETE',
  });
  return { data: await handleResponse<{ success: boolean }>(res, 'Không thể xóa hồ sơ lương') };
}

export async function overridePayrollItemApi(
  slipId: string,
  itemId: string,
  amount: number,
  overrideNote?: string
): Promise<{ data: PayrollSlipItem }> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/slips/${slipId}/items/${itemId}/override`, {
    method: 'PATCH',
    body: JSON.stringify({ amount, overrideNote }),
  });
  return handleResponse<{ data: PayrollSlipItem }>(res, 'Không thể chỉnh sửa khoản mục');
}

export async function resetPayrollItemOverrideApi(
  slipId: string,
  itemId: string
): Promise<{ data: PayrollSlipItem }> {
  const res = await authFetch(`${API_URL}/api/v1/admin/payroll/slips/${slipId}/items/${itemId}/override`, {
    method: 'DELETE',
  });
  return handleResponse<{ data: PayrollSlipItem }>(res, 'Không thể reset khoản mục');
}
