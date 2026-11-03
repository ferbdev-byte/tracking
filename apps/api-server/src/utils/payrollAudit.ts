import { sanitizeAuditMetadata } from './auditLogger';

/** Audit actions that expose salary or financial data; never shown to the technical IT role. */
export const PAYROLL_AUDIT_ACTIONS = [
  'PAYROLL_PERIOD_CREATE',
  'PAYROLL_PERIOD_UPDATE',
  'PAYROLL_PERIOD_DELETE',
  'PAYROLL_PERIOD_PUBLISH',
  'PAYROLL_PERIOD_PUBLISH_SALARY',
  'PAYROLL_PERIOD_REVOKE',
  'PAYROLL_PERIOD_REOPEN',
  'PAYROLL_RUN_PREPARED',
  'PAYROLL_SLIP_UPSERT',
  'PAYROLL_SLIP_DELETE',
  'PAYROLL_SLIP_VIEW',
  'PAYROLL_TIMESHEET_IMPORT',
  'PAYROLL_ITEM_MANUAL_OVERRIDE',
  'PAYROLL_ITEM_OVERRIDE_RESET',
  'PAYROLL_SALARY_FILES_UPLOAD',
  'PAYROLL_SALARY_FILE_ASSIGN',
  'PAYROLL_SALARY_FILE_PREVIEW',
  'PAYROLL_SALARY_FILE_REPLACE',
  'PAYROLL_SALARY_SLIP_SAVE',
  'PAYROLL_SALARY_SLIPS_BATCH_SAVE',
  'PAYROLL_CHANGE_REJECTED',
  'SALARY_PROFILE_DELETE',
  'ACCOUNTING_PARTY_CREATE',
  'ACCOUNTING_PARTY_UPDATE',
  'ACCOUNTING_ACCOUNT_CREATE',
  'ACCOUNTING_ACCOUNT_UPDATE',
  'BANK_CONNECTION_CREATE',
  'BANK_CONNECTION_ACTIVATE',
  'BANK_CONNECTION_PAUSE',
  'BANK_CONNECTION_RESUME',
  'BANK_CONNECTION_REVOKE',
  'BANK_CONNECTION_SHARE_SCOPE',
  'BANK_CONNECTION_VERIFY_LIVE',
  'BANK_FUNDING_CONFIRM',
  'BANK_FUNDING_REJECT',
  'ACCOUNTING_BANK_IMPORT',
  'ACCOUNTING_BANK_CLASSIFY',
  'PAYROLL_ADJUSTMENT_REQUEST',
  'PAYROLL_ADJUSTMENT_APPROVE',
  'PAYROLL_ADJUSTMENT_REJECT',
  'PAYROLL_ADJUSTMENT_CANCEL',
  'SALARY_PROFILES_IMPORT'
];

/** Prefixes that mark an audit action as salary/financial, so new actions are covered without editing a list. */
export const FINANCIAL_AUDIT_PREFIXES = ['PAYROLL_', 'SALARY_', 'ACCOUNTING_'];
export const isFinancialAuditAction = (action: string): boolean =>
  PAYROLL_AUDIT_ACTIONS.includes(action) || FINANCIAL_AUDIT_PREFIXES.some((p) => action.startsWith(p));

export interface PayrollAuditActor {
  id: string;
  role?: string | null;
  ip?: string | null;
}

export interface PayrollAuditEntry {
  action: string;
  resourceType: string;
  resourceId?: string | null;
  reason?: string | null;
  before?: unknown;
  after?: unknown;
  result?: 'SUCCESS' | 'REJECTED';
  extra?: Record<string, unknown>;
}

/** JSON-safe copy: BigInt becomes a decimal string so money is never rounded or dropped. */
export function toAuditSafe(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(toAuditSafe);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, toAuditSafe(v)]));
  }
  return value;
}

/**
 * Writes the audit row through the caller's transaction client, so the business change and its
 * audit record commit or roll back together. A failure here intentionally aborts the change.
 */
export async function writePayrollAuditInTx(
  tx: any,
  organizationId: string,
  actor: PayrollAuditActor,
  entry: PayrollAuditEntry
): Promise<void> {
  let role = actor.role ?? null;
  if (!role) {
    const user = await tx.user.findUnique({ where: { id: actor.id }, select: { role: true } });
    role = user?.role ?? null;
  }
  await tx.auditLog.create({
    data: {
      organizationId,
      actorUserId: actor.id,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId ?? null,
      metadata: sanitizeAuditMetadata(
        toAuditSafe({
          role,
          result: entry.result ?? 'SUCCESS',
          reason: entry.reason ?? null,
          before: entry.before,
          after: entry.after,
          ...entry.extra
        })
      ),
      ipAddress: actor.ip ?? null
    }
  });
}
