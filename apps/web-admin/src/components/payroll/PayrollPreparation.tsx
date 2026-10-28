'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { SalaryRunAdjustment, SalaryRunPreview, requestSalaryRun } from '@/lib/payrollRunApi';
import { formatVND } from '@/lib/payrollApi';
import SalaryProfileImportModal from './SalaryProfileImportModal';
import PayrollReceipt from './PayrollReceipt';
const columns = [{ key: 'overtime', label: 'Tiền tăng ca' }, { key: 'attendanceBonus', label: 'Thưởng' }, { key: 'support', label: 'Hỗ trợ' }, { key: 'deduction', label: 'Khấu trừ' }] as const;
export default function PayrollPreparation({ periodId, onClose, onPublish, onSent }: {
 periodId: string; onClose: () => void; onSaved: () => void;
 onPublish?: (slipIds: string[]) => Promise<unknown>; onSent?: () => void;
}) {
 const [preview, setPreview] = useState<SalaryRunPreview | null>(null);
 const [edits, setEdits] = useState<SalaryRunAdjustment[]>([]);
 const [selected, setSelected] = useState<string[]>([]);
 const [dirty, setDirty] = useState(false);
 const [busy, setBusy] = useState(true);
 const [error, setError] = useState('');
 const [refresh, setRefresh] = useState(0);
 const [profileOpen, setProfileOpen] = useState(false);
 const [showAdjustments, setShowAdjustments] = useState(false);
 const [receipt, setReceipt] = useState('');
 const [confirming, setConfirming] = useState(false);
 const [results, setResults] = useState<Record<string, string>>({});
 useEffect(() => {
  const controller = new AbortController(); setBusy(true);
  requestSalaryRun(periodId, { mode: 'preview', adjustments: edits }, controller.signal).then(data => {
   if (controller.signal.aborted || !('rows' in data)) return;
   setPreview(data); setEdits(data.rows.flatMap(row => row.adjustments ? [row.adjustments] : [])); setDirty(false); setSelected([]); setConfirming(false);
  }).catch(e => { if (!controller.signal.aborted) setError(e.message); }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
  return () => controller.abort();
 }, [periodId, refresh]);
 const eligible = preview?.rows.filter(row => !row.error && results[row.slipId] !== 'Đã gửi') || [];
 const selectedRows = eligible.filter(row => selected.includes(row.slipId));
 const total = selectedRows.reduce((sum, row) => sum + (row.netSalary || 0), 0);
 const canSend = !!onPublish && !!preview?.supportsSelection && !busy && !dirty && selectedRows.length > 0;
 const recalculate = async () => {
  if (busy) return; setBusy(true); setConfirming(false); setError('');
  try { const data = await requestSalaryRun(periodId, { mode: 'preview', adjustments: edits }); if ('rows' in data) { setPreview(data); setEdits(data.rows.flatMap(row => row.adjustments ? [row.adjustments] : [])); setDirty(false); } }
  catch (e) { setError(e instanceof Error ? e.message : 'Không thể tính lại.'); } finally { setBusy(false); }
 };
 const send = async () => {
  if (!canSend || !confirming || !onPublish || !preview) return;
  const ids = selectedRows.map(row => row.slipId); setBusy(true); setError('');
  let saved = false;
  try {
   await requestSalaryRun(periodId, { mode: 'save', selectedSlipIds: ids, adjustments: edits, revision: preview.revision, confirm: true }); saved = true;
   const result = await onPublish(ids);
   if (result && typeof result === 'object' && 'missingSlips' in result && Number(result.missingSlips) > 0) throw Error('Có phiếu chưa đủ dữ liệu. Kiểm tra lại trạng thái.');
   setResults(old => ({ ...old, ...Object.fromEntries(ids.map(id => [id, 'Đã gửi'])) })); setSelected([]); onSent?.(); if (ids.length < preview.rows.length) setRefresh(value => value + 1); else { setPreview({ ...preview, rows: [] }); setEdits([]); }
  } catch (e) {
   setResults(old => ({ ...old, ...Object.fromEntries(ids.map(id => [id, saved ? 'Cần kiểm tra trạng thái gửi' : 'Chưa gửi'])) }));
   setError((saved ? 'Đã lưu nhưng chưa xác nhận gửi thành công. Tải lại để kiểm tra trước khi gửi lại. ' : '') + (e instanceof Error ? e.message : 'Không thể gửi.')); setRefresh(value => value + 1);
  } finally { setBusy(false); setConfirming(false); }
 };
 if (profileOpen) return createPortal(<SalaryProfileImportModal onClose={() => setProfileOpen(false)} onSuccess={() => { setProfileOpen(false); setRefresh(value => value + 1); }} />, document.body);
 const row = preview?.rows.find(item => item.slipId === receipt);
 return createPortal(<div className="fixed inset-0 z-[9500] bg-black/80 p-3 md:p-6 flex items-center justify-center"><section role="dialog" aria-modal="true" aria-labelledby="salary-list-title" className="w-full max-w-[1500px] max-h-[94vh] flex flex-col rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] overflow-hidden">
  <header className="p-5 border-b border-[var(--fp-border)] flex justify-between gap-4"><div><p className="fp-eyebrow">EXCEL → DANH SÁCH NHÂN VIÊN → CHỌN NGƯỜI → PHÁT PHIẾU</p><h2 id="salary-list-title" className="text-xl font-bold mt-2">Chọn nhân viên để phát phiếu lương</h2><p className="text-sm text-[var(--fp-text-secondary)] mt-2">{preview?.periodName} · Tích đúng người cần gửi. Người không được tích sẽ không nhận phiếu.</p></div><button type="button" disabled={busy} onClick={onClose} className="px-4 py-2 border rounded-xl self-start">Đóng</button></header>
  <div className="overflow-auto p-4 flex-1 min-h-0">
   {error && <p role="alert" className="p-3 mb-4 rounded-xl bg-red-500/10 text-red-300">{error}</p>}
   {preview && !preview.supportsSelection && <p role="alert" className="p-3 mb-4 text-amber-300">Chức năng phát phiếu theo người đang được cập nhật. Vui lòng thử lại sau; chưa có phiếu nào được gửi.</p>}
   {busy && <p role="status" className="mb-3">Đang xử lý…</p>}
   <div className="flex flex-wrap justify-between gap-3 mb-4 text-sm"><span>{preview?.rows.length || 0} phiếu chưa gửi · Đã chọn {selectedRows.length} người · Tổng {formatVND(total)}</span><div className="flex gap-4"><button type="button" disabled={busy} aria-pressed={showAdjustments} onClick={() => setShowAdjustments(value => !value)} className="text-orange-300 underline">{showAdjustments ? 'Ẩn khoản tiền bổ sung' : 'Sửa tăng ca / thưởng / khấu trừ'}</button><button type="button" disabled={busy} onClick={() => setProfileOpen(true)} className="text-orange-300 underline">Bổ sung / sửa mức lương</button></div></div>
   <div className="overflow-x-auto border border-[var(--fp-border)] rounded-xl"><table className={`w-full ${showAdjustments ? 'min-w-[1100px]' : 'min-w-[720px]'} text-xs text-left`}><thead><tr className="border-b border-[var(--fp-border)]"><th className="p-3"><input type="checkbox" aria-label="Chọn tất cả nhân viên đủ dữ liệu" disabled={busy || !eligible.length} checked={eligible.length > 0 && eligible.every(person => selected.includes(person.slipId))} onChange={e => { setSelected(e.target.checked ? eligible.map(person => person.slipId) : []); setConfirming(false); }} /></th><th>Nhân viên</th><th>Ngày công</th><th>Tăng ca (giờ)</th><th>Lương theo công</th>{showAdjustments && columns.map(col => <th key={col.key}>{col.label} (đ)</th>)}<th>Thực lãnh</th><th>Trạng thái</th></tr></thead><tbody>
    {preview?.rows.map(person => { const edit = edits.find(item => item.slipId === person.slipId); return <tr key={person.slipId} className="border-b border-[var(--fp-border)]"><td className="p-3"><input type="checkbox" aria-label={`Chọn ${person.name}`} disabled={busy || !!person.error || results[person.slipId] === 'Đã gửi'} checked={selected.includes(person.slipId)} onChange={e => { setSelected(old => e.target.checked ? [...old, person.slipId] : old.filter(id => id !== person.slipId)); setConfirming(false); }} /></td><td className="p-3"><button type="button" onClick={() => setReceipt(receipt === person.slipId ? '' : person.slipId)} className="text-orange-300 text-left font-semibold">{person.name}</button><p>{person.employeeCode}</p>{person.warnings?.map(message => <p key={message} className="text-amber-300 max-w-56 mt-1">{message}</p>)}{!person.error && person.totalIncome === 0 && (person.actualWorkDays || 0) > 0 && <p className="text-amber-300 max-w-56 mt-1">Lương theo công đang 0 đ. Kiểm tra mức lương trước khi gửi.</p>}{person.error && <><p className="text-red-300 max-w-52">{person.error}</p><button type="button" disabled={busy} onClick={() => setProfileOpen(true)} className="underline text-orange-300 mt-2">Bổ sung mức lương</button></>}</td><td>{person.actualWorkDays ?? '—'}</td><td>{person.overtimeHours}</td><td>{person.totalIncome == null ? '—' : formatVND(person.totalIncome)}</td>{showAdjustments && columns.map(col => <td key={col.key} className="p-2"><input aria-label={`${col.label} ${person.name}`} inputMode="numeric" disabled={busy || !edit} value={(edit?.[col.key] || 0).toLocaleString('vi-VN')} onChange={e => { const raw = e.target.value.replace(/[.\s]/g, ''); const value = Number(raw || 0); if (!/^\d*$/.test(raw) || !Number.isSafeInteger(value) || value > 1e12) { setError('Nhập số tiền VND nguyên không âm.'); return; } setEdits(old => old.map(item => item.slipId === person.slipId ? { ...item, [col.key]: value } : item)); setDirty(true); setConfirming(false); }} className="w-24 p-2 rounded-lg bg-[var(--fp-bg-base)] border border-[var(--fp-border)]" /></td>)}<td className="font-semibold">{person.netSalary == null ? '—' : formatVND(person.netSalary)}</td><td>{results[person.slipId] || (person.error ? 'Thiếu dữ liệu' : 'Chưa gửi')}</td></tr>; })}
   </tbody></table></div>
   {!busy && preview && !preview.rows.length && <p className="p-6 text-center">Không còn phiếu nháp để gửi trong kỳ này. Xem trạng thái đã gửi ở chi tiết kỳ.</p>}
   {Object.entries(results).filter(([, status]) => status === 'Đã gửi').length > 0 && <p role="status" className="mt-4 text-emerald-300">Đã phát hành {Object.values(results).filter(status => status === 'Đã gửi').length} phiếu trong lần làm việc này. Kế toán chuyển tiền thủ công sau đó.</p>}
   {row && !row.error && preview && <div className="max-w-xl mt-5"><PayrollReceipt row={row} month={preview.month} year={preview.year} /></div>}
  </div>
  <footer className="p-4 border-t border-[var(--fp-border)] flex flex-wrap gap-3 items-center justify-end"><span className="text-xs mr-auto text-[var(--fp-text-secondary)]">{dirty ? 'Đã sửa tiền: bấm Tính lại trước khi phát phiếu.' : '8 giờ = 1 công · chuẩn 28 công · tiền chuyển thủ công.'}</span><button type="button" disabled={busy} onClick={() => void recalculate()} className="px-4 py-3 border rounded-xl">Tính lại số tiền</button>{confirming ? <div className="flex flex-wrap items-center gap-3"><strong>Gửi {selectedRows.length} phiếu · {formatVND(total)}?</strong><button type="button" disabled={busy} onClick={() => setConfirming(false)} className="px-3 py-2 border rounded-xl">Hủy</button><button type="button" disabled={!canSend} onClick={() => void send()} className="px-4 py-3 bg-[var(--fp-accent)] rounded-xl disabled:opacity-40">Xác nhận gửi đúng người đã chọn</button></div> : <button type="button" disabled={!canSend} onClick={() => setConfirming(true)} className="px-5 py-3 bg-[var(--fp-accent)] rounded-xl disabled:opacity-40">Phát phiếu cho {selectedRows.length} người đã chọn</button>}</footer>
 </section></div>, document.body);
}
