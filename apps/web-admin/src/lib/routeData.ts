/**
 * B255: the first reads of a page start when its menu item is pressed (side rail, bottom bar), so they run while the page's
 * code loads; the page then gets the same answers from lib/operationalCache instead of asking again. Each address and keep
 * time is the one the page reads with (MoneyFlow; useWorklistCount and useScrap in AccountingShell; PayrollPeriods), and only
 * for the roles that page reads it for, so this never sends a request the page would not send itself.
 */
import { canViewPayroll, getUserInfo } from './auth';
import { getTodayDateStringGMT7 } from './dateUtils';
import { operationalFetch, peekOperationalCache } from './operationalCache';
import { payrollPeriodsUrl } from './payrollApi';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const accounting = (path: string) => `${API}/api/v1/accounting${path}`;

/** The reads [address, keep ms] the page at `href` starts with for `role`; none for other pages and roles. */
export function routeReads(href: string, role: string | null | undefined): Array<[string, number]> {
  if (/[?#]/.test(href)) return []; // an address naming a screen or a tab may read other things
  if ((href === '/accounting' || href === '/accounting/dong-tien') && (role === 'ACCOUNTANT' || role === 'SUPER_ADMIN')) {
    const reads: Array<[string, number]> = [[accounting('/context'), 60_000], [accounting('/tasks'), 30_000]];
    // the bare /accounting opens Dòng tiền unless the scrap trade is on (AccountingWorkspace), so Dòng tiền's read goes too
    if (href === '/accounting/dong-tien' || peekOperationalCache<{ scrap?: boolean }>(accounting('/context'))?.scrap !== true) reads.push([accounting('/flow'), 30_000]);
    return reads;
  }
  // Công & Lương opens on the payroll tab for those who may see payroll (WorkPayWorkspace), on this month (Vietnam time)
  if ((href === '/timesheets' || href === '/payroll') && canViewPayroll(role)) return [[payrollPeriodsUrl({ year: Number(getTodayDateStringGMT7().slice(0, 4)) }), 30_000]];
  return [];
}

/** Start the reads of the page at `href`. A failed read is not kept, so the page asks again and shows its own message. */
export function warmRouteData(href: string): void {
  for (const [url, keepMs] of routeReads(href, getUserInfo()?.role)) void operationalFetch(url, undefined, keepMs).catch(() => {});
}
