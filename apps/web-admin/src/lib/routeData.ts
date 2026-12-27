/**
 * B255: the first reads of a page start before the page asks: shortly after sign-in for every main section (warmMainSections,
 * AppShell), when the pointer rests on or presses its menu item (side rail, bottom bar), so they run while the page's code
 * loads; the page then gets the same answers from lib/operationalCache instead of waiting. Each address and keep time is the
 * one the page reads with (useRealtimeTracking, leaves, reports, accounts, MoneyFlow, AccountingShell, PayrollPeriods), and
 * only for the roles that page reads it for, so this never asks for anything the page itself would not.
 */
import { canViewPayroll, getUserInfo } from './auth';
import { getTodayDateStringGMT7 } from './dateUtils';
import { operationalFetch, peekOperationalCache } from './operationalCache';
import { payrollPeriodsUrl } from './payrollApi';
import { reportPresetDates } from './reportReview';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const accounting = (path: string) => `${API}/api/v1/accounting${path}`;
const admin = (path: string) => `${API}/api/v1/admin${path}`;
const oneOf = (role: string | null | undefined, ...roles: string[]) => !!role && roles.includes(role);

/** The reads [address, keep ms] the page at `href` starts with for `role`; none for other pages and roles. */
export function routeReads(href: string, role: string | null | undefined): Array<[string, number]> {
  if (/[?#]/.test(href)) return []; // an address naming a screen or a tab may read other things
  // Bảng điều khiển (useRealtimeTracking), Đơn nghỉ phép, Báo cáo (this week, by person) and Tài khoản: the roles their menu
  // item is shown to (config/navItems) that may open the web admin
  if (href === '/' && oneOf(role, 'SUPER_ADMIN', 'ADMIN', 'IT')) return [[admin('/employees'), 10_000], [admin('/dashboard'), 10_000], [admin('/geofences'), 30_000]];
  if (href === '/leaves' && oneOf(role, 'SUPER_ADMIN', 'ADMIN')) return [[`${API}/api/v1/leaves`, 30_000]];
  if (href === '/reports' && oneOf(role, 'SUPER_ADMIN', 'ADMIN')) {
    const { from, to } = reportPresetDates('this_week', getTodayDateStringGMT7());
    return [[admin(`/reports/summary?from=${from}&to=${to}&groupBy=user`), 30_000]];
  }
  if (href === '/accounts' && oneOf(role, 'SUPER_ADMIN', 'ADMIN')) return [[admin('/accounts'), 30_000], [admin('/departments'), 30_000], [admin('/teams'), 30_000]];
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

const MAIN_SECTIONS = ['/', '/accounting', '/timesheets', '/leaves', '/reports', '/accounts'];
/** B255: shortly after sign-in (AppShell), the first reads of every main section the person may open; a read still kept is not sent again.
 * Kế toán opens Dòng tiền unless the scrap trade is on (its reads then include /flow): that page's code is fetched too (router.prefetch). */
export function warmMainSections(prefetchPage?: (href: string) => void): void {
  for (const href of MAIN_SECTIONS) warmRouteData(href);
  if (prefetchPage && routeReads('/accounting', getUserInfo()?.role).some(([url]) => url === accounting('/flow'))) prefetchPage('/accounting/dong-tien');
}
