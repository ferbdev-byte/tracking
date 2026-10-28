'use client';
import { useEffect, useState } from 'react';
import { SalaryRunAdjustment, SalaryRunPreview, requestSalaryRun } from '@/lib/payrollRunApi';
import { formatVND } from '@/lib/payrollApi';
import PayrollReceipt from './PayrollReceipt';
const columns = [{ key: 'overtime', label: 'Tiền tăng ca' }, { key: 'attendanceBonus', label: 'Thưởng đủ ngày' }, { key: 'support', label: 'Hỗ trợ khác' }, { key: 'deduction', label: 'Khấu trừ kỳ này' }] as const;
export default function PayrollPreparation({ periodId, onClose, onSaved, onPublish, onSent }: {
    periodId: string;
    onClose: () => void;
    onSaved: () => void;
    onPublish?: () => Promise<unknown>;
    onSent?: () => void;
}) {
    const [preview, setPreview] = useState<SalaryRunPreview | null>(null);
    const [edits, setEdits] = useState<SalaryRunAdjustment[]>([]);
    const [dirty, setDirty] = useState(false);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState('');
    const [selected, setSelected] = useState('');
    const [confirmed, setConfirmed] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        requestSalaryRun(periodId, { mode: 'preview', adjustments: [] }, controller.signal).then(data => {
            if (controller.signal.aborted || !('rows' in data))
                return;
            setPreview(data);
            setEdits(data.rows.flatMap(row => row.adjustments ? [row.adjustments] : []));
            setSelected(data.rows[0]?.slipId || '');
        }).catch(e => { if (!controller.signal.aborted)
            setError(e.message); }).finally(() => { if (!controller.signal.aborted)
            setBusy(false); });
        return () => controller.abort();
    }, [periodId]);
    const run = async (save: boolean, send = false) => {
        let savedDraft = false;
        if (busy || save && (!preview?.ready || dirty || !confirmed))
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
                if (send && onPublish) { await onPublish(); onSent?.(); }
                else onSaved();
                onClose();
            }
        }
        catch (e) {
            setError((savedDraft ? 'Đã lưu phiếu nháp nhưng chưa xác nhận gửi thành công. Kiểm tra trạng thái kỳ trước khi gửi lại. ' : '') + (e instanceof Error ? e.message : 'Không thể lưu.'));
            setConfirmed(false);
        }
        finally {
            setBusy(false);
        }
    };
    const row = preview?.rows.find(item => item.slipId === selected);
    const total = preview?.rows.reduce((sum, item) => sum + (item.netSalary || 0), 0) || 0;
    return <div className="fixed inset-0 z-[9500] bg-black/75 p-3 md:p-6 flex items-center justify-center" onKeyDown={event => { if (event.key === 'Escape' && !busy)
        onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="salary-preparation-title" className="w-full max-w-[1450px] max-h-[94vh] flex flex-col overflow-hidden rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-2xl">
      <header className="p-5 border-b border-[var(--fp-border)] flex justify-between items-start gap-4"><div><p className="fp-eyebrow">BƯỚC 2 / KIỂM TRA & TÍNH LƯƠNG</p><h2 id="salary-preparation-title" className="text-xl font-semibold mt-1">Kiểm tra số tiền trước khi gửi phiếu.</h2><p className="text-xs text-[var(--fp-text-secondary)] mt-2">Chuẩn 28 công · 8 giờ/công · tăng ca và thưởng do kế toán nhập. Không tự suy thưởng từ tổng giờ.</p></div><button disabled={busy} onClick={onClose} className="px-3 py-2 border border-[var(--fp-border)] rounded-lg text-sm">Đóng</button></header>
      <div className="overflow-y-auto p-4 md:p-5 flex-1 min-h-0">
        {!!error && <p role="alert" className="p-3 mb-4 border border-red-500/30 bg-red-500/10 text-red-300 rounded-xl text-sm">{error}</p>}
        {!preview && busy && <p role="status" className="p-10 text-center text-sm">Đang lấy công và mức lương…</p>}
        {preview && <><div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-5"><div className="min-w-0"><div className="flex justify-between gap-3 mb-3 text-sm"><span>{preview.rows.length} nhân viên · {preview.periodName}</span><strong>Tổng dự kiến: {formatVND(total)}</strong></div>
          <div className="overflow-x-auto rounded-xl border border-[var(--fp-border)]"><table className="w-full min-w-[780px] text-xs text-left"><thead className="bg-[var(--fp-bg-base)] text-[var(--fp-text-secondary)]"><tr><th className="p-3">Nhân viên / công</th><th className="p-3 text-right">Lương theo công</th>{columns.map(col => <th key={col.key} className="p-3">{col.label}<span className="block text-[10px] font-normal mt-1">VND · kế toán duyệt</span></th>)}<th className="p-3 text-right">Thực lãnh</th></tr></thead><tbody>{preview.rows.map(person => {
                const edit = edits.find(item => item.slipId === person.slipId);
                return <tr key={person.slipId} className={`border-t border-[var(--fp-border)] ${selected === person.slipId ? 'bg-orange-500/5' : ''}`}><td className="p-2 min-w-36"><button onClick={() => setSelected(person.slipId)} className="text-left font-semibold text-[var(--fp-accent)] hover:underline">{person.name}</button><p className="text-[var(--fp-text-muted)] mt-1">{person.employeeCode} · quy đổi {person.actualWorkDays ?? '—'} công</p><p className="text-[var(--fp-text-muted)]">Tính lương {person.paidWorkDays ?? '—'}/28 công · {person.overtimeHours} giờ tăng ca</p>{person.error && <p className="text-red-300 mt-2">{person.error}</p>}{person.warnings?.map(message => <p key={message} className="text-amber-300 mt-2 max-w-60">{message}</p>)}</td><td className="p-3 text-right tabular-nums">{person.totalIncome == null ? '—' : formatVND(person.totalIncome)}</td>{columns.map(col => <td key={col.key} className="p-2"><input aria-label={`${col.label} ${person.name}`} type="text" inputMode="numeric" disabled={busy || !edit} value={(edit?.[col.key] ?? 0).toLocaleString('vi-VN')} onChange={event => { const raw = event.target.value.replace(/[.\s]/g, '');
                                                const value = Number(raw || 0);
                                                if (!/^\d*$/.test(raw) || !Number.isSafeInteger(value) || value > 1_000_000_000_000) { setError('Nhập số tiền VND nguyên không âm, ví dụ 500.000; tối đa 1.000.000.000.000.'); setConfirmed(false); return; }
                                                setError(''); setEdits(old => old.map(item => item.slipId === person.slipId ? { ...item, [col.key]: value } : item)); setDirty(true); setConfirmed(false); }} className="w-22 p-2 rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-base)] focus:outline-none focus:border-[var(--fp-accent)]"/></td>)}<td className="p-3 text-right font-semibold tabular-nums">{person.netSalary == null ? '—' : formatVND(person.netSalary)}</td></tr>;
            })}</tbody></table></div>
          <p className="text-xs text-[var(--fp-text-secondary)] mt-3 leading-relaxed">Các khoản khác đã có như hỗ trợ T07, tạm ứng, giảm trừ và khoản chỉnh tay được giữ lại. Chọn tên nhân viên để xem toàn bộ phiếu. Sửa số tiền rồi bấm “Cập nhật xem trước” trước khi lưu.</p>
          <label className="flex items-start gap-3 my-5 text-sm"><input type="checkbox" checked={confirmed} disabled={busy || dirty || !preview.ready} onChange={event => setConfirmed(event.target.checked)} className="mt-1 accent-orange-500"/><span>Tôi đã đối chiếu công chuẩn 28, các khoản tiền và cảnh báo. Nút Lưu nháp chỉ lưu; nút Tạo & gửi sẽ gửi phiếu về app cho nhân viên.</span></label>
        </div><aside>{row && !row.error && <PayrollReceipt row={row} month={preview.month} year={preview.year}/>}</aside></div></>}
      </div>
      <footer className="p-4 border-t border-[var(--fp-border)] flex flex-wrap gap-3 justify-end items-center"><span className="text-xs text-amber-300 mr-auto">{dirty ? 'Số tiền đã sửa chưa được tính lại.' : 'Chọn Lưu nháp để giữ lại, hoặc Tạo & gửi để nhân viên nhận phiếu trên app.'}</span><button disabled={busy} onClick={() => void run(false)} className="px-4 py-2.5 border border-[var(--fp-border)] rounded-xl text-sm disabled:opacity-40">{busy ? 'Đang xử lý…' : 'Cập nhật xem trước'}</button><button disabled={busy || dirty || !preview?.ready || !confirmed} onClick={() => void run(true)} className="px-4 py-2.5 bg-[var(--fp-accent)] text-white rounded-xl text-sm font-semibold disabled:opacity-40">Lưu {preview?.rows.length || 0} phiếu nháp</button>{onPublish && <button disabled={busy || dirty || !preview?.ready || !confirmed} onClick={() => void run(true, true)} className="px-4 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold disabled:opacity-40">Tạo & gửi {preview?.rows.length || 0} phiếu về app</button>}</footer>
    </section>
  </div>;
}
