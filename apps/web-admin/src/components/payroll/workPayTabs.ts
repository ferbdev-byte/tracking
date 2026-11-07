/**
 * Công & Lương, giao diện mới (07/11/2026), same idea as the accounting redesign: every part has a colour, an icon and one line saying
 * what it is for, and a pay period shows which of its four steps it is on. Pure data and rules only (no React), so they can be tested
 * without a browser. URLs, roles and buttons do not change.
 */

export type WorkPayTabId = 'month' | 'payroll';
export type Colour = { color: string; tint: string };

/** The two areas. "Kiểm tra chấm công" is hidden from the ACCOUNTANT and "Lập & gửi lương" needs canViewPayroll, as before. */
export const WORK_PAY_TABS: Record<WorkPayTabId, Colour & { hint: string }> = {
  month: { hint: 'Giờ làm, đi trễ, quên kết thúc ca: ghi từ app', color: '#185FA5', tint: '#E6F1FB' },
  payroll: { hint: 'Nhập Excel công, lập phiếu lương, gửi nhân viên', color: '#0F6E56', tint: '#E1F5EE' },
};
/** "Cần xác nhận" inside Kiểm tra chấm công: amber, like every "needs a look" figure on the web. */
export const REVIEW_COLOUR: Colour = { color: '#854F0B', tint: '#FAEEDA' };

export type StepId = 'import' | 'prepare' | 'publish' | 'pay';
export const STEPS: Record<StepId, Colour & { n: number; label: string }> = {
  import: { n: 1, label: 'Nhập công Excel', color: '#185FA5', tint: '#E6F1FB' },
  prepare: { n: 2, label: 'Lập phiếu lương', color: '#0F6E56', tint: '#E1F5EE' },
  publish: { n: 3, label: 'SUPER_ADMIN duyệt và phát hành', color: '#534AB7', tint: '#EEEDFE' },
  pay: { n: 4, label: 'Chuyển tiền cho nhân viên', color: '#854F0B', tint: '#FAEEDA' },
};
export const STEP_ORDER: StepId[] = ['import', 'prepare', 'publish', 'pay'];
export const REVOKED_COLOUR: Colour = { color: '#A32D2D', tint: '#FCEBEB' };

type Status = 'DRAFT' | 'PUBLISHED' | 'REVOKED' | string;
export type PeriodFacts = {
  /** Bảng công (the period itself). */
  status: Status;
  /** Phiếu lương. */
  salaryStatus?: Status | null;
  slipCount: number;
  /** Payslips with a salary profile or an attached file (the page's own count). */
  readySalaryCount?: number;
};

export type StepState = 'done' | 'current' | 'todo';
export type PeriodStep = Colour & { id: StepId; n: number; label: string; state: StepState; detail: string };

/**
 * The four steps of one pay period and where it stands. Step 4 (paying people) happens outside the system, so it is never shown as
 * done: the page only says where to record it. Nothing here claims money has moved.
 */
export function periodSteps(p: PeriodFacts, viewerIsOwner: boolean): PeriodStep[] {
  const ready = Math.max(0, Math.min(p.readySalaryCount ?? 0, p.slipCount));
  const salaryOut = p.salaryStatus === 'PUBLISHED';
  const done: Record<StepId, boolean> = {
    import: p.slipCount > 0,
    prepare: salaryOut || (p.slipCount > 0 && ready === p.slipCount),
    publish: salaryOut,
    pay: false,
  };
  const detail: Record<StepId, string> = {
    import: p.slipCount > 0 ? `${p.slipCount} nhân viên trong kỳ` : 'Chưa có bảng công: bấm Nhập Excel chấm công',
    prepare: p.slipCount === 0 ? 'Sau khi có bảng công' : salaryOut ? 'Đã xong' : `${ready}/${p.slipCount} phiếu sẵn sàng`,
    publish: salaryOut ? 'Nhân viên đã thấy phiếu lương trên app' : viewerIsOwner ? 'Bạn kiểm tra rồi bấm Phát hành phiếu lương' : 'Chờ SUPER_ADMIN kiểm tra và phát hành',
    pay: salaryOut ? 'Chuyển khoản ngoài hệ thống, rồi ghi ở Kế toán › Trả lương' : 'Sau khi phát hành phiếu lương',
  };
  const current = p.status === 'REVOKED' ? null : STEP_ORDER.find((id) => !done[id]) ?? null;
  return STEP_ORDER.map((id) => ({
    id,
    ...STEPS[id],
    state: done[id] ? 'done' : id === current ? 'current' : 'todo',
    detail: detail[id],
  }));
}

/**
 * One short stage for a row in the list of periods. The list carries no count of ready payslips, so a draft with payslips reads
 * "Bước 2–3" (the period page shows which of the two).
 */
export function periodStage(p: PeriodFacts): Colour & { step: string | null; label: string } {
  if (p.status === 'REVOKED') return { step: null, label: 'Đã thu hồi', ...REVOKED_COLOUR };
  if (p.slipCount === 0) return { step: 'Bước 1/4', label: 'Chưa có bảng công', color: STEPS.import.color, tint: STEPS.import.tint };
  if (p.salaryStatus === 'PUBLISHED') return { step: 'Bước 4/4', label: 'Đã gửi phiếu, chờ chuyển tiền', color: STEPS.pay.color, tint: STEPS.pay.tint };
  return { step: 'Bước 2–3/4', label: 'Lập phiếu, chờ phát hành', color: STEPS.prepare.color, tint: STEPS.prepare.tint };
}
