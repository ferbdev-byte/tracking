'use client';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';
import { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SalaryRunAdjustment, SalaryRunPreview, requestSalaryRun } from '@/lib/payrollRunApi';
import { formatVND, bulkUpsertSalaryProfilesApi } from '@/lib/payrollApi';
import PayrollReceipt from './PayrollReceipt';
const columns = [{ key: 'overtime', label: 'Tiền tăng ca' }, { key: 'attendanceBonus', label: 'Thưởng' }, { key: 'support', label: 'Hỗ trợ' }, { key: 'deduction', label: 'Khấu trừ' }] as const;
export default function PayrollPreparation({ periodId, onClose, onPublish, onSent, inline = false, onLoaded }: {
 onLoaded?: (data: SalaryRunPreview) => void; inline?: boolean; periodId: string; onClose: () => void; onSaved: () => void;
 onPublish?: (slipIds: string[]) => Promise<unknown>; onSent?: () => void;
}) {
 const [preview, setPreview] = useState<SalaryRunPreview | null>(null);
 const [edits, setEdits] = useState<SalaryRunAdjustment[]>([]);
 const [selected, setSelected] = useState<string[]>([]);
 const [dirty, setDirty] = useState(false);
 const [busy, setBusy] = useState(true);
  const motionScope = useRef<HTMLDivElement>(null);
  useSurfaceMotion(motionScope, !busy, periodId);
 const [error, setError] = useState('');
 const [refresh, setRefresh] = useState(0);
 const [editingRate, setEditingRate] = useState('');
 const [rates, setRates] = useState({baseSalary:0,positionBonus:0,responsibilityBonus:0});
 const [showAdjustments, setShowAdjustments] = useState(false);
 const [receipt, setReceipt] = useState('');
 const [confirming, setConfirming] = useState(false);
 const [results, setResults] = useState<Record<string, string>>({});
 useEffect(() => {
  const controller = new AbortController(); setBusy(true);
  requestSalaryRun(periodId, { mode: 'preview', adjustments: edits }, controller.signal).then(data => {
   if (controller.signal.aborted || !('rows' in data)) return;
   setPreview(data); onLoaded?.(data); setEdits(data.rows.flatMap(row => row.adjustments ? [row.adjustments] : [])); setDirty(false); setSelected([]); setConfirming(false);
  }).catch(e => { if (!controller.signal.aborted) setError(e.message); }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
  return () => controller.abort();
 }, [periodId, refresh]);
 const allRows = [...(preview?.rows || []), ...(preview?.publishedRows || [])];
 const eligible = preview?.canPrepare === false ? [] : (preview?.rows.filter(row => !row.error && !(row.totalIncome === 0 && (row.actualWorkDays || 0) > 0) && results[row.slipId] !== 'Đã gửi') || []);
 const selectedRows = eligible.filter(row => selected.includes(row.slipId));
 const total = selectedRows.reduce((sum, row) => sum + (row.netSalary || 0), 0);
 const canSend = !!onPublish && !!preview?.supportsSelection && !busy && !dirty && !editingRate && selectedRows.length > 0;
 const recalculate = async () => {
  if (busy) return; setBusy(true); setConfirming(false); setError('');
  try { const data = await requestSalaryRun(periodId, { mode: 'preview', adjustments: edits }); if ('rows' in data) { setPreview(data); onLoaded?.(data); setEdits(data.rows.flatMap(row => row.adjustments ? [row.adjustments] : [])); setDirty(false); } }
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
   setResults(old => ({ ...old, ...Object.fromEntries(ids.map(id => [id, 'Đã gửi'])) })); setSelected([]); onSent?.(); setRefresh(value => value + 1);
  } catch (e) {
   setResults(old => ({ ...old, ...Object.fromEntries(ids.map(id => [id, saved ? 'Cần kiểm tra trạng thái gửi' : 'Chưa gửi'])) }));
   setError((saved ? 'Đã lưu nhưng chưa xác nhận gửi thành công. Tải lại để kiểm tra trước khi gửi lại. ' : '') + (e instanceof Error ? e.message : 'Không thể gửi.')); setRefresh(value => value + 1);
  } finally { setBusy(false); setConfirming(false); }
 };
 const saveRates = async () => {
  const person = allRows.find(row => row.slipId === editingRate);
  if (!person?.employeeCode || busy) return;
  if (Object.values(rates).some(value => !Number.isSafeInteger(value) || value < 0 || value > 1e12) || Object.values(rates).reduce((a,b)=>a+b,0) <= 0) { setError('Nhập mức lương tháng lớn hơn 0, bằng số nguyên VND không âm.'); return; }
  setBusy(true); setError(''); setConfirming(false);
  try { const result = await bulkUpsertSalaryProfilesApi([{employeeCode:person.employeeCode,...rates}]); if(result.data.matchedCount !== 1 || result.data.errors.length) throw new Error(result.data.errors[0]?.reason || 'Chưa lưu được mức lương.'); setEditingRate(''); setRefresh(value=>value+1); }
  catch(e) { setError(e instanceof Error ? e.message : 'Không thể lưu mức lương.'); }
  finally { setBusy(false); }
 };
 const row = allRows.find(item => item.slipId === receipt);
 const content = <section ref={motionScope} data-fp-motion-scope role={inline ? undefined : 'dialog'} aria-modal={inline ? undefined : true} aria-labelledby="salary-list-title" className={`w-full ${inline ? '' : 'max-w-[1500px] max-h-[94vh]'} flex flex-col rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] overflow-hidden`}>
  <header className="p-5 border-b border-[var(--fp-border)] flex justify-between gap-4"><div><p className="fp-eyebrow">EXCEL → DANH SÁCH NHÂN VIÊN → CHỌN NGƯỜI → PHÁT PHIẾU</p><h2 data-fp-motion="heading" id="salary-list-title" className="text-xl font-bold mt-2">Danh sách công & lương</h2><p className="text-sm text-[var(--fp-text-secondary)] mt-2">{preview?.periodName} · Tích đúng người cần gửi. Người không được tích sẽ không nhận phiếu.</p></div>{!inline && <button type="button" disabled={busy} onClick={onClose} className="px-4 py-2 border rounded-xl self-start">Đóng</button>}</header>
  <div className="overflow-auto p-4 flex-1 min-h-0">
   {error && <p role="alert" className="p-3 mb-4 rounded-xl bg-red-500/10 text-red-300">{error}</p>}
   {preview && !preview.supportsSelection && <p role="alert" className="p-3 mb-4 text-amber-300">Chức năng phát phiếu theo người đang được cập nhật. Vui lòng thử lại sau; chưa có phiếu nào được gửi.</p>}
   {busy && <p role="status" className="mb-3">Đang xử lý…</p>}
   <div className="flex flex-wrap justify-between gap-3 mb-4 text-sm"><span>{allRows.length} nhân viên · {preview?.publishedRows?.length || 0} đã gửi · Đã chọn {selectedRows.length} người · Tổng {formatVND(total)}</span><div className="flex gap-4"><button type="button" disabled={busy} aria-pressed={showAdjustments} onClick={() => setShowAdjustments(value => !value)} className="text-orange-300 underline">{showAdjustments ? 'Ẩn khoản tiền bổ sung' : 'Sửa tăng ca / thưởng / khấu trừ'}</button></div></div>
   <div className="overflow-x-auto border border-[var(--fp-border)] rounded-xl"><table className={`w-full ${showAdjustments ? 'min-w-[1100px]' : 'min-w-[720px]'} text-xs text-left`}><thead><tr className="border-b border-[var(--fp-border)]"><th className="p-3"><input type="checkbox" aria-label="Chọn tất cả nhân viên đủ dữ liệu" disabled={busy || !eligible.length} checked={eligible.length > 0 && eligible.every(person => selected.includes(person.slipId))} onChange={e => { setSelected(e.target.checked ? eligible.map(person => person.slipId) : []); setConfirming(false); }} /></th><th>Nhân viên</th><th>Ngày công</th><th>Tăng ca (giờ)</th><th>Mức lương tháng</th><th>Khoản thêm / trừ</th>{showAdjustments && columns.map(col => <th key={col.key}>{col.label} (đ)</th>)}<th>Thực lãnh</th><th>Trạng thái</th></tr></thead><tbody>
    {allRows.map(person => { const edit = edits.find(item => item.slipId === person.slipId); return <tr key={person.slipId} className="border-b border-[var(--fp-border)]"><td className="p-3"><input type="checkbox" aria-label={`Chọn ${person.name}`} disabled={busy || !eligible.some(item => item.slipId === person.slipId)} checked={selected.includes(person.slipId)} onChange={e => { setSelected(old => e.target.checked ? [...old, person.slipId] : old.filter(id => id !== person.slipId)); setConfirming(false); }} /></td><td className="p-3"><button type="button" onClick={() => setReceipt(receipt === person.slipId ? '' : person.slipId)} className="text-orange-300 text-left font-semibold">{person.name}</button><p>{person.employeeCode}</p>{person.warnings?.map(message => <p key={message} className="text-amber-300 max-w-56 mt-1">{message}</p>)}{!person.error && person.totalIncome === 0 && (person.actualWorkDays || 0) > 0 && <p className="text-amber-300 max-w-56 mt-1">Lương theo công đang 0 đ. Kiểm tra mức lương trước khi gửi.</p>}{person.error && <><p className="text-red-300 max-w-52">{person.error}</p></>}</td><td>{person.actualWorkDays ?? '—'}</td><td>{person.overtimeHours}</td><td className="p-2">{person.salaryStatus === 'PUBLISHED' ? 'Đã chốt trên phiếu' : person.monthlyRates && Object.values(person.monthlyRates).some(value=>value>0) ? formatVND(Object.values(person.monthlyRates).reduce((a,b)=>a+b,0)) : <span className="text-amber-300">Chưa thiết lập</span>}{person.salaryStatus !== 'PUBLISHED' && <button type="button" disabled={busy || preview?.canPrepare === false} onClick={()=>{setEditingRate(person.slipId);setRates({baseSalary:person.monthlyRates?.['Lương cơ bản']||0,positionBonus:person.monthlyRates?.['Thưởng công việc']||0,responsibilityBonus:person.monthlyRates?.['Lương trách nhiệm']||0});setConfirming(false);}} className="block text-orange-300 underline mt-2">{person.monthlyRates && Object.values(person.monthlyRates).some(value=>value>0) ? 'Sửa mức lương' : 'Bổ sung mức lương'}</button>}{editingRate === person.slipId && <div className="space-y-2 mt-3 min-w-52">{([{key:'baseSalary',label:'Lương cơ bản'},{key:'positionBonus',label:'Thưởng công việc'},{key:'responsibilityBonus',label:'Lương trách nhiệm'}] as const).map(field=><label key={field.key} className="block">{field.label}<input aria-label={`${field.label} ${person.name}`} inputMode="numeric" disabled={busy} value={rates[field.key].toLocaleString('vi-VN')} onChange={e=>{const raw=e.target.value.replace(/[.\s]/g,'');if(/^\d*$/.test(raw)&&Number.isSafeInteger(Number(raw)))setRates(old=>({...old,[field.key]:Number(raw)}));}} className="block w-full p-2 mt-1 bg-[var(--fp-bg-base)] border rounded-lg"/></label>)}<p className="text-[var(--fp-text-secondary)]">Lưu một lần, dùng lại các tháng sau.</p><div className="flex gap-2"><button type="button" disabled={busy} onClick={()=>void saveRates()} className="px-3 py-2 bg-[var(--fp-accent)] rounded-lg">Lưu mức lương</button><button type="button" disabled={busy} onClick={()=>setEditingRate('')} className="px-3 py-2 border rounded-lg">Hủy sửa</button></div></div>}</td><td>{person.error ? '—' : `+${formatVND(person.totalOther || 0)} / −${formatVND(person.totalDeduction || 0)}`}</td>{showAdjustments && columns.map(col => <td key={col.key} className="p-2"><input aria-label={`${col.label} ${person.name}`} inputMode="numeric" disabled={busy || !edit || person.salaryStatus === 'PUBLISHED' || preview?.canPrepare === false} value={(edit?.[col.key] || 0).toLocaleString('vi-VN')} onChange={e => { const raw = e.target.value.replace(/[.\s]/g, ''); const value = Number(raw || 0); if (!/^\d*$/.test(raw) || !Number.isSafeInteger(value) || value > 1e12) { setError('Nhập số tiền VND nguyên không âm.'); return; } setEdits(old => old.map(item => item.slipId === person.slipId ? { ...item, [col.key]: value } : item)); setDirty(true); setConfirming(false); }} className="w-24 p-2 rounded-lg bg-[var(--fp-bg-base)] border border-[var(--fp-border)]" /></td>)}<td className="font-semibold">{person.error ? 'Chưa tính được' : person.netSalary == null ? 'Chưa tính được' : formatVND(person.netSalary)}</td><td>{person.salaryStatus === 'PUBLISHED' ? 'Đã gửi' : results[person.slipId] || (person.error ? 'Cần bổ sung' : 'Chưa gửi')}</td></tr>; })}
   </tbody></table></div>
   {!busy && preview && !allRows.length && <p className="p-6 text-center">Không còn phiếu nháp để gửi trong kỳ này. Xem trạng thái đã gửi ở chi tiết kỳ.</p>}
   {Object.entries(results).filter(([, status]) => status === 'Đã gửi').length > 0 && <p role="status" className="mt-4 text-emerald-300">Đã phát hành {Object.values(results).filter(status => status === 'Đã gửi').length} phiếu trong lần làm việc này. Kế toán chuyển tiền thủ công sau đó.</p>}
   {row && !row.error && preview && <div className="max-w-xl mt-5"><PayrollReceipt row={row} month={preview.month} year={preview.year} /></div>}
  </div>
  <footer className="p-4 border-t border-[var(--fp-border)] flex flex-wrap gap-3 items-center justify-end"><span className="text-xs mr-auto text-[var(--fp-text-secondary)]">{dirty ? 'Đã sửa tiền: bấm Tính lại trước khi phát phiếu.' : '8 giờ = 1 công · chuẩn 28 công · tiền chuyển thủ công.'}</span><button type="button" disabled={busy} onClick={() => void recalculate()} className="px-4 py-3 border rounded-xl">Tính lại số tiền</button>{confirming ? <div className="flex flex-wrap items-center gap-3"><strong>Gửi {selectedRows.length} phiếu · {formatVND(total)}?</strong><button type="button" disabled={busy} onClick={() => setConfirming(false)} className="px-3 py-2 border rounded-xl">Hủy</button><button type="button" disabled={!canSend} onClick={() => void send()} className="px-4 py-3 bg-[var(--fp-accent)] rounded-xl disabled:opacity-40">Xác nhận gửi đúng người đã chọn</button></div> : <button type="button" disabled={!canSend} onClick={() => setConfirming(true)} className="px-5 py-3 bg-[var(--fp-accent)] rounded-xl disabled:opacity-40">Phát phiếu cho {selectedRows.length} người đã chọn</button>}</footer>
 </section>;
 return inline ? content : createPortal(<div className="fixed inset-0 z-[9500] bg-black/80 p-3 md:p-6 flex items-center justify-center">{content}</div>, document.body);
}
