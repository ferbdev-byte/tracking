'use client';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';
import { useEffect, useState, useRef } from 'react';
import { SalaryRunAdjustment, SalaryRunPreview, requestSalaryRun } from '@/lib/payrollRunApi';
import { formatVND } from '@/lib/payrollApi';
import PayrollReceipt from './PayrollReceipt';
import SalaryProfileImportModal from './SalaryProfileImportModal';
const columns = [{ key: 'overtime', label: 'Tiền tăng ca' }, { key: 'attendanceBonus', label: 'Thưởng đủ ngày' }, { key: 'support', label: 'Hỗ trợ khác' }, { key: 'deduction', label: 'Khấu trừ kỳ này' }] as const;
export default function PayrollPreparation({ periodId, onClose, onSaved, onPublish, onSent }: {
    periodId: string;
    onClose: () => void;
    onSaved: () => void;
    onPublish?: () => Promise<unknown>;
    onSent?: () => void;
}) {
    const [phase, setPhase] = useState<'edit' | 'review' | 'done'>('edit');
    const [profileOpen, setProfileOpen] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const [sentCount, setSentCount] = useState(0);
    const [preview, setPreview] = useState<SalaryRunPreview | null>(null);
    const [edits, setEdits] = useState<SalaryRunAdjustment[]>([]);
    const [dirty, setDirty] = useState(false);
    const [busy, setBusy] = useState(true);
    const motionScope = useRef<HTMLDivElement>(null);
    useSurfaceMotion(motionScope, !busy, periodId);
    const [error, setError] = useState('');
    const [selected, setSelected] = useState('');
    const [confirmed, setConfirmed] = useState(false);
    useEffect(() => {
        setBusy(true);
        const controller = new AbortController();
        requestSalaryRun(periodId, { mode: 'preview', adjustments: edits }, controller.signal).then(data => {
            if (controller.signal.aborted || !('rows' in data))
                return;
            setPreview(data);
            setDirty(false); setConfirmed(false);
            setEdits(data.rows.flatMap(row => row.adjustments ? [row.adjustments] : []));
            setSelected(data.rows[0]?.slipId || '');
        }).catch(e => { if (!controller.signal.aborted)
            setError(e.message); }).finally(() => { if (!controller.signal.aborted)
            setBusy(false); });
        return () => controller.abort();
    }, [periodId, refresh]);
    const run = async (save: boolean, send = false) => {
        let savedDraft = false;
        if (busy || save && (!preview?.ready || dirty || !confirmed) || send && phase !== 'review')
            return;
        setBusy(true);
        setError('');
        try {
            const result = await requestSalaryRun(periodId, { mode: save ? 'save' : 'preview', adjustments: edits, ...(save ? { revision: preview!.revision, confirm: true as const } : {}) });
            if ('rows' in result) {
                setPreview(result);
                setEdits(result.rows.flatMap(row => row.adjustments ? [row.adjustments] : []));
                setDirty(false);
                setConfirmed(false);
            }
            else {
                savedDraft = true;
                if (send && onPublish) {
                    const result = await onPublish();
                    if (result && typeof result === 'object' && 'missingFileSlipCount' in result && Number(result.missingFileSlipCount) > 0) throw new Error('Có nhân viên chưa đủ dữ liệu. Kiểm tra trạng thái từng phiếu trước khi gửi lại.');
                    setSentCount(result && typeof result === 'object' && 'newlyPublishedCount' in result ? Number(result.newlyPublishedCount) : preview!.rows.length);
                    setPhase('done'); onSent?.();
                } else { onSaved(); onClose(); }
            }
        }
        catch (e) {
            setError((savedDraft ? 'Đã lưu phiếu nháp nhưng chưa xác nhận gửi thành công. Kiểm tra trạng thái kỳ trước khi gửi lại. ' : '') + (e instanceof Error ? e.message : 'Không thể lưu.'));
            setConfirmed(false);
            if (savedDraft) setRefresh(value => value + 1);
        }
        finally {
            setBusy(false);
        }
    };
    const row = preview?.rows.find(item => item.slipId === selected);
    const total = preview?.rows.reduce((sum, item) => sum + (item.netSalary || 0), 0) || 0;
    if (profileOpen) return <SalaryProfileImportModal onClose={() => setProfileOpen(false)} onSuccess={() => { setProfileOpen(false); setBusy(true); setRefresh(value => value + 1); }} />;
    return <div className="fixed inset-0 z-[9500] bg-black/75 p-3 md:p-6 flex items-center justify-center" onKeyDown={event => { if (event.key === 'Escape' && !busy)
        onClose(); }}>
    <section ref={motionScope} data-fp-motion-scope role="dialog" aria-modal="true" aria-labelledby="salary-preparation-title" className="w-full max-w-[1450px] max-h-[94vh] flex flex-col overflow-hidden rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-2xl">
      <header className="p-5 border-b border-[var(--fp-border)] flex justify-between items-start gap-4"><div><p className="fp-eyebrow">{phase === 'edit' ? 'BƯỚC 2 / KIỂM TRA BẢNG LƯƠNG' : phase === 'review' ? 'BƯỚC 3 / XEM TRƯỚC & GỬI' : 'BƯỚC 4 / HOÀN TẤT'}</p><h2 data-fp-motion="heading" id="salary-preparation-title" className="text-xl font-semibold mt-1">{phase === 'edit' ? 'Kiểm tra bảng lương của tháng' : phase === 'review' ? 'Xem phiếu và xác nhận người nhận' : 'Phiếu lương đã được phát hành'}</h2><p className="text-xs text-[var(--fp-text-secondary)] mt-2">Chuẩn {preview ? `${preview.standardWorkDays} công (số ngày trong tháng − 4)` : '= số ngày trong tháng − 4'} · 8 giờ/công · tăng ca và thưởng do kế toán nhập. Không tự suy thưởng từ tổng giờ.</p></div><button disabled={busy} onClick={onClose} className="px-3 py-2 border border-[var(--fp-border)] rounded-lg text-sm">Đóng</button></header>
      <div className="overflow-y-auto p-4 md:p-5 flex-1 min-h-0">
        {!!error && <p role="alert" className="p-3 mb-4 border border-red-500/30 bg-red-500/10 text-red-300 rounded-xl text-sm">{error}</p>}
        {!preview && busy && <p role="status" className="p-10 text-center text-sm">Đang lấy công và mức lương…</p>}
        {phase === 'done' && <section role="status" className="p-8 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-center"><h3 className="text-2xl font-bold">Đã phát hành {sentCount} phiếu lương</h3><p className="mt-3">Nhân viên xem phiếu trong app, tại đúng tháng đã gửi.</p><p className="mt-3 text-amber-300">Tiếp theo: kế toán chuyển tiền thủ công và đối chiếu giao dịch ngân hàng. Hệ thống không chuyển tiền, chưa ghi nhận đã thanh toán.</p></section>}
        {phase !== 'done' && preview && <><div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-5"><div className="min-w-0"><div className="flex justify-between gap-3 mb-3 text-sm"><span>{preview.rows.length} nhân viên · {preview.periodName}</span><strong>Tổng dự kiến: {formatVND(total)}</strong></div>
          {phase === 'edit' && <><p className="text-sm text-[var(--fp-text-secondary)] mb-3">Kiểm tra công từ Excel. Chỉ nhập thêm tiền tăng ca, thưởng, hỗ trợ hoặc khấu trừ nếu có.</p>{preview.rows.some(person => person.error) && <div role="alert" className="mb-4 p-4 border border-red-500/30 rounded-xl"><strong>Cần bổ sung dữ liệu trước khi tính lương</strong><p className="text-sm mt-2">Xem lý do ở dòng nhân viên. Nếu thiếu mức lương, bổ sung hồ sơ một lần; các tháng sau dùng lại.</p><button type="button" disabled={busy} onClick={() => setProfileOpen(true)} className="mt-3 px-4 py-2 border rounded-lg">Bổ sung mức lương ngay tại đây</button></div>}<div className="overflow-x-auto rounded-xl border border-[var(--fp-border)]"><table className="w-full min-w-[780px] text-xs text-left"><thead className="bg-[var(--fp-bg-base)] text-[var(--fp-text-secondary)]"><tr><th className="p-3">Nhân viên / công</th><th className="p-3 text-right">Lương theo công</th>{columns.map(col => <th key={col.key} className="p-3">{col.label}<span className="block text-[10px] font-normal mt-1">VND · kế toán duyệt</span></th>)}<th className="p-3 text-right">Thực lãnh</th></tr></thead><tbody>{preview.rows.map(person => {
                const edit = edits.find(item => item.slipId === person.slipId);
                return <tr key={person.slipId} className={`border-t border-[var(--fp-border)] ${selected === person.slipId ? 'bg-orange-500/5' : ''}`}><td className="p-2 min-w-36"><button onClick={() => setSelected(person.slipId)} className="text-left font-semibold text-[var(--fp-accent)] hover:underline">{person.name}</button><p className="text-[var(--fp-text-muted)] mt-1">{person.employeeCode} · quy đổi {person.actualWorkDays ?? '—'} công</p><p className="text-[var(--fp-text-muted)]">Tính lương {person.paidWorkDays ?? '—'}/{preview.standardWorkDays} công · {person.overtimeHours} giờ tăng ca</p>{person.error && <p className="text-red-300 mt-2">{person.error}</p>}{person.warnings?.map(message => <p key={message} className="text-amber-300 mt-2 max-w-60">{message}</p>)}</td><td className="p-3 text-right tabular-nums">{person.totalIncome == null ? '—' : formatVND(person.totalIncome)}</td>{columns.map(col => <td key={col.key} className="p-2"><input aria-label={`${col.label} ${person.name}`} type="text" inputMode="numeric" disabled={busy || !edit} value={(edit?.[col.key] ?? 0).toLocaleString('vi-VN')} onChange={event => { const raw = event.target.value.replace(/[.\s]/g, '');
                                                const value = Number(raw || 0);
                                                if (!/^\d*$/.test(raw) || !Number.isSafeInteger(value) || value > 1_000_000_000_000) { setError('Nhập số tiền VND nguyên không âm, ví dụ 500.000; tối đa 1.000.000.000.000.'); setConfirmed(false); return; }
                                                setError(''); setEdits(old => old.map(item => item.slipId === person.slipId ? { ...item, [col.key]: value } : item)); setDirty(true); setConfirmed(false); }} className="w-22 p-2 rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-base)] focus:outline-none focus:border-[var(--fp-accent)]"/></td>)}<td className="p-3 text-right font-semibold tabular-nums">{person.netSalary == null ? '—' : formatVND(person.netSalary)}</td></tr>;
            })}</tbody></table></div>
          <p className="text-xs text-[var(--fp-text-secondary)] mt-3 leading-relaxed">Các khoản khác đã có như hỗ trợ T07, tạm ứng, giảm trừ và khoản chỉnh tay được giữ lại. Chọn tên nhân viên để xem toàn bộ phiếu. Sửa số tiền rồi bấm “Cập nhật xem trước” trước khi lưu.</p>
          </>}
          {phase === 'review' && <><p className="text-sm mb-3">Kiểm tra tên và thực lãnh của tất cả người nhận. Bấm tên để xem phiếu chi tiết.</p><ul className="divide-y divide-[var(--fp-border)]">{preview.rows.map(person => <li key={person.slipId} className="py-3 flex justify-between gap-4"><button type="button" onClick={() => setSelected(person.slipId)} className="text-orange-300 text-left">{person.name} · {person.employeeCode}</button><strong>{formatVND(person.netSalary || 0)}</strong></li>)}</ul>
          <label className="flex items-start gap-3 my-5 text-sm"><input type="checkbox" checked={confirmed} disabled={busy || dirty || !preview.ready} onChange={event => setConfirmed(event.target.checked)} className="mt-1 accent-orange-500"/><span>Tôi đã đối chiếu công chuẩn {preview.standardWorkDays}, các khoản tiền và cảnh báo. Tôi đồng ý gửi phiếu lương cho danh sách trên; tiền được kế toán chuyển thủ công sau đó.</span></label></>}
        </div><aside>{row && !row.error && <PayrollReceipt row={row} month={preview.month} year={preview.year} standardWorkDays={preview.standardWorkDays}/>}</aside></div></>}
      </div>
      <footer className="p-4 border-t border-[var(--fp-border)] flex flex-wrap gap-3 justify-end items-center">
        {phase === 'edit' && <><span className="text-xs text-[var(--fp-text-secondary)] mr-auto">{dirty ? 'Bạn đã sửa tiền. Cần tính lại trước khi tiếp tục.' : 'Bước này chỉ kiểm tra, chưa gửi cho nhân viên.'}</span><button disabled={busy} onClick={() => void run(false)} className="px-4 py-2.5 border rounded-xl">{busy ? 'Đang xử lý…' : 'Tính lại số tiền'}</button><button disabled={busy || dirty || !preview?.ready || !preview.rows.length} onClick={() => { setConfirmed(false); setPhase('review'); }} className="px-5 py-2.5 bg-[var(--fp-accent)] text-white rounded-xl disabled:opacity-40">Tiếp: Xem trước & gửi →</button></>}
        {phase === 'review' && <><button disabled={busy} onClick={() => { setPhase('edit'); setConfirmed(false); }} className="px-4 py-2.5 border rounded-xl">← Quay lại sửa</button><button disabled={busy || dirty || !preview?.ready || !confirmed} onClick={() => void run(true)} className="px-4 py-2.5 border rounded-xl disabled:opacity-40">Lưu {preview?.rows.length || 0} phiếu nháp</button>{onPublish && <button disabled={busy || dirty || !preview?.ready || !confirmed} onClick={() => void run(true, true)} className="px-5 py-2.5 bg-[var(--fp-accent)] text-white rounded-xl disabled:opacity-40">{busy ? 'Đang lưu và gửi…' : `Tạo & gửi ${preview?.rows.length || 0} phiếu về app`}</button>}</>}
        {phase === 'done' && <button type="button" onClick={onClose} className="px-5 py-2.5 bg-[var(--fp-accent)] text-white rounded-xl">Hoàn tất, về kỳ lương</button>}
      </footer>
    </section>
  </div>;
}
