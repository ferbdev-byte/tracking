'use client';
import { useEffect, useRef, useState } from 'react';
import { authFetch, getToken, logoutCurrentSession } from '@/lib/auth';
interface Session { id: string; deviceLabel: string; createdAt: string; lastSeenAt: string; isCurrent: boolean }
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export default function MySessionsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<Session[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState(''), [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!open) { dialog.current?.close(); return; }
    dialog.current?.showModal(); setRows([]); setError(''); setConfirmId(''); setBusy(true);
    const controller = new AbortController(), token = getToken();
    void authFetch(`${API}/api/v1/auth/me/sessions`, { signal: controller.signal }).then(async res => {
      if (!res.ok) throw Error('Phiên chưa tải được; kiểm tra kết nối hoặc cập nhật server.');
      const data = await res.json();
      if (!controller.signal.aborted && token === getToken()) setRows(Array.isArray(data.data) ? data.data : []);
    }).catch(() => { if (!controller.signal.aborted) setError('Chưa tải được phiên. Vui lòng thử lại.'); }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [open, refresh]);
  async function revoke(row: Session) {
    if (busy) return;
    const token = getToken(); setBusy(true); setError('');
    try {
      const res = await authFetch(`${API}/api/v1/auth/me/sessions/${encodeURIComponent(row.id)}`, { method: 'DELETE', signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw Error('revoke');
      if (token !== getToken()) return;
      if (row.isCurrent) { await logoutCurrentSession(); window.location.href = '/login'; }
      else { setConfirmId(''); setRefresh(n => n + 1); }
    } catch { setError('Chưa xác nhận thu hồi. Tải lại để kiểm tra trước khi thử tiếp.'); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} onCancel={onClose} aria-labelledby="my-sessions-title" className="m-auto max-h-[85vh] w-[min(640px,95vw)] overflow-auto rounded-2xl border border-slate-700 bg-[#131b25] p-6 text-slate-100 backdrop:bg-black/70">
    <div className="flex items-center justify-between gap-3"><h2 id="my-sessions-title" className="text-lg font-bold">Thiết bị & phiên đăng nhập</h2><button type="button" aria-label="Đóng danh sách phiên" onClick={onClose}>Đóng</button></div>
    <p className="my-4 text-sm text-slate-300">Chỉ phiên của bạn, tối đa 50 phiên còn hạn. Phiên cũ xuất hiện khi kết nối lại; tên thiết bị không phải xác minh danh tính.</p>
    <button type="button" disabled={busy} className="text-sm text-orange-400" onClick={() => setRefresh(n => n + 1)}>Tải lại</button>
    {busy && <p role="status" className="my-3">Đang xử lý…</p>}{error && <p role="alert" className="my-3 text-red-400">{error}</p>}
    {!busy && !error && !rows.length && <p className="my-3">Chưa có phiên được ghi nhận.</p>}
    <div className="my-4 space-y-3">{rows.map(row => <article key={row.id} className="rounded-xl border border-slate-700 p-4">
      <h3 className="font-semibold break-words">{row.deviceLabel}{row.isCurrent ? ' · Máy này' : ''}</h3>
      <p className="my-2 text-sm text-slate-400">Ghi nhận: {new Date(row.createdAt).toLocaleString('vi-VN')}<br />Hoạt động gần nhất: {new Date(row.lastSeenAt).toLocaleString('vi-VN')}</p>
      {confirmId === row.id ? <div className="flex gap-4"><button type="button" disabled={busy} onClick={() => setConfirmId('')}>Hủy</button><button type="button" disabled={busy} onClick={() => void revoke(row)} className="text-red-400">Xác nhận đăng xuất phiên này</button></div> : <button type="button" disabled={busy} onClick={() => setConfirmId(row.id)} className="text-sm text-orange-400">Đăng xuất phiên này</button>}
    </article>)}</div>
  </dialog>;
}
