import { authFetch } from './auth';
export interface SalaryRunAdjustment {
    slipId: string;
    overtime: number;
    attendanceBonus: number;
    support: number;
    deduction: number;
}
export interface SalaryRunItem {
    id?: string;
    name: string;
    group: 'INCOME' | 'OTHER' | 'DEDUCTION';
    amount: number;
    isManualOverride: boolean;
}
export interface SalaryRunRow {
    slipId: string;
    salaryStatus?: 'DRAFT' | 'PUBLISHED' | 'REVOKED';
    employeeCode: string | null;
    name: string;
    position: string | null;
    actualWorkDays: number | null;
    overtimeHours: number;
    sourceStandardWorkDays: number | null;
    error: string | null;
    remainingAdvance?: number;
    paidWorkDays?: number;
    monthlyRates?: Record<string, number>;
    items?: SalaryRunItem[];
    adjustments?: SalaryRunAdjustment;
    warnings?: string[];
    totalIncome?: number;
    totalOther?: number;
    totalDeduction?: number;
    netSalary?: number;
}
export interface SalaryRunPreview {
    periodStatus?: 'DRAFT' | 'PUBLISHED' | 'REVOKED';
    salaryStatus?: 'DRAFT' | 'PUBLISHED' | 'REVOKED';
    supportsSelection?: boolean;
    canPrepare?: boolean;
    publishedRows?: SalaryRunRow[];
    revision: string;
    standardWorkDays: number;
    periodName: string;
    month: number;
    year: number;
    rows: SalaryRunRow[];
    ready: boolean;
}
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export async function requestSalaryRun(periodId: string, body: {
    mode: 'preview' | 'save';
    selectedSlipIds?: string[];
    adjustments: SalaryRunAdjustment[];
    revision?: string;
    confirm?: true;
}, signal?: AbortSignal): Promise<SalaryRunPreview | {
    savedCount: number;
}> {
    const res = await authFetch(`${API}/api/v1/admin/payroll/periods/${periodId}/prepare-salary`, { method: 'POST', body: JSON.stringify(body), signal });
    const result = await res.json();
    if (!res.ok)
        throw new Error(result.error || 'Không thể chuẩn bị phiếu lương.');
    return result.data;
}
