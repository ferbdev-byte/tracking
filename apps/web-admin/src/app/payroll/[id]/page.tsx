'use client';
import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { getUserInfo, canViewPayroll, canPreparePayroll, canManagePayroll } from '@/lib/auth';
import { publishSalaryPeriodApi } from '@/lib/payrollApi';
import type { SalaryRunPreview } from '@/lib/payrollRunApi';
import PayrollPreparation from '@/components/payroll/PayrollPreparation';
import TimesheetImportModal from '@/components/payroll/TimesheetImportModal';
import PayrollGuide from '@/components/payroll/PayrollGuide';
const subscribe = () => () => {};
export default function PayrollPeriodDetailPage() {
 const router = useRouter(); const params = useParams(); const periodId = params?.id as string;
 const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
 const user = hydrated ? getUserInfo() : null; const allowed = canViewPayroll(user?.role);
 const [period, setPeriod] = useState<SalaryRunPreview | null>(null);
 const [importOpen, setImportOpen] = useState(false); const [version, setVersion] = useState(0);
 if (!hydrated) return <p className="p-6">Đang xác thực…</p>;
 if (!allowed) return <p role="alert" className="p-6">Bạn không có quyền xem công và lương.</p>;
 return <main className="p-4 md:p-6 max-w-[1700px] mx-auto space-y-5">
  <Link href={period ? `/timesheets?month=${period.year}-${String(period.month).padStart(2,'0')}&tab=payroll` : '/timesheets?tab=payroll'} className="text-sm text-[var(--fp-text-secondary)]">← Chọn tháng khác</Link>
  <header className="flex flex-wrap justify-between items-start gap-4"><div><p className="fp-eyebrow">CÔNG & LƯƠNG</p><h1 className="text-2xl font-bold mt-2">{period ? `Lương tháng ${period.month}/${period.year}` : 'Công & Lương'}</h1><p className="text-sm text-[var(--fp-text-secondary)] mt-2">Nhập Excel → kiểm tra công và tiền → tích người nhận → phát phiếu.</p></div><div className="flex flex-wrap gap-3 items-center"><PayrollGuide section="detail" />{canManagePayroll(user?.role) && period?.periodStatus === 'DRAFT' && <button type="button" onClick={() => setImportOpen(true)} className="px-5 py-3 rounded-xl bg-[var(--fp-accent)] font-semibold">Nhập / cập nhật Excel</button>}</div></header>
  <PayrollPreparation key={`${periodId}:${version}`} periodId={periodId} inline onLoaded={setPeriod} onClose={() => {}} onSaved={() => {}} onPublish={ids => publishSalaryPeriodApi(periodId, ids)} />
  <details className="text-xs text-[var(--fp-text-secondary)] border border-[var(--fp-border)] rounded-xl p-4"><summary className="cursor-pointer">Thông tin quản trị kỳ</summary><p className="mt-3">{period?.periodName || 'Đang tải kỳ'} · {(period?.rows.length || 0) + (period?.publishedRows?.length || 0)} nhân viên · Bảng công: {period?.periodStatus === 'PUBLISHED' ? 'Đã gửi' : period?.periodStatus === 'REVOKED' ? 'Đã thu hồi' : 'Chưa gửi'}. Phiếu lương xem trạng thái tại từng dòng phía trên.</p><p className="mt-2">Phát phiếu không chuyển tiền ngân hàng. Kế toán chuyển tiền thủ công sau khi đối chiếu.</p></details>
  {period && <TimesheetImportModal open={importOpen} onClose={() => setImportOpen(false)} initialMonth={period.month} initialYear={period.year} standardWorkDays={28} onSuccess={importedId => { setImportOpen(false); if (importedId !== periodId) router.push(`/payroll/${importedId}`); else setVersion(value => value + 1); }} />}
 </main>;
}
