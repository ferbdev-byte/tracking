import type { PayrollPeriodSummary } from './payrollApi';
// Memory only. Every view still revalidates with the server; a login change discards snapshots.
let actor: string | null = null;
const snapshots = new Map<string, PayrollPeriodSummary[]>();
export function readPayrollPeriodSnapshot(token: string | null, key: string) {
 if (actor !== token) { snapshots.clear(); actor = token; }
 return token ? snapshots.get(key) : undefined;
}
export function writePayrollPeriodSnapshot(token: string | null, key: string, rows: PayrollPeriodSummary[]) {
 if (token && token === actor) snapshots.set(key, rows);
}
export function clearPayrollPeriodSnapshots(token: string | null) {
 if (token === actor) snapshots.clear();
}
