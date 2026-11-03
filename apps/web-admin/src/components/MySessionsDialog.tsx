'use client';
import { useEffect, useRef, useState } from 'react';
import { authFetch, getToken, logoutCurrentSession } from '@/lib/auth';
import '@/components/calm/dialogs/calm-dialogs.css';
interface Session { id: string; deviceLabel: string; createdAt: string; lastSeenAt: string; isCurrent: boolean }
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
/**
 * Thiết bị & phiên đăng nhập (SH-230…233): <dialog> gốc; GET /auth/me/sessions khi mở, DELETE từng phiên (2 bước),
 * guard token === getToken(), abort phản hồi cũ; Esc qua onCancel. Giao diện Calm Enterprise (ShellDialogs › Thiết bị & phiên).
 */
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
  const formatTime = (value: string) => new Date(value).toLocaleString('vi-VN');
  return <dialog ref={dialog} onCancel={onClose} aria-labelledby="my-sessions-title" className="fp-calm calm-ses-dialog">
    <div className="calm-dlg-h">
      <h2 id="my-sessions-title" className="calm-dlg-title">Thiết bị & phiên đăng nhập</h2>
      <button type="button" disabled={busy} className="calm-dlg-btn calm-dlg-btn--sm" onClick={() => setRefresh(n => n + 1)}>Tải lại</button>
      <button type="button" className="calm-dlg-btn calm-dlg-btn--sm" aria-label="Đóng danh sách phiên" onClick={onClose}>Đóng</button>
    </div>
    <div className="calm-dlg-b">
      <p className="calm-dlg-muted" style={{ margin: 0 }}>Chỉ phiên của bạn, tối đa 50 phiên còn hạn. Phiên cũ xuất hiện khi kết nối lại; tên thiết bị không phải xác minh danh tính.</p>
      {busy && <div role="status" className="calm-dlg-status">Đang xử lý…</div>}
      {busy && !rows.length && <div aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><div className="calm-dlg-skeleton" style={{ width: '80%' }} /><div className="calm-dlg-skeleton" style={{ width: '60%' }} /></div>}
      {error && <div role="alert" className="calm-dlg-alert">{error}</div>}
      {!busy && !error && !rows.length && <div className="calm-dlg-empty">Chưa có phiên được ghi nhận.</div>}
      {rows.length > 0 && <div className="calm-ses-list">{rows.map(row => <article key={row.id} className="calm-ses">
        <div className="calm-ses-main">
          <h3 className="calm-ses-label" style={{ margin: 0, fontSize: 14, lineHeight: '20px' }}>{row.deviceLabel}{row.isCurrent ? ' · Máy này' : ''}</h3>
          <p className="calm-ses-meta" style={{ margin: 0 }}>Ghi nhận: {formatTime(row.createdAt)}</p>
          <p className="calm-ses-meta" style={{ margin: 0 }}>Hoạt động gần nhất: {formatTime(row.lastSeenAt)} <span className="calm-dlg-caption">(máy chủ cập nhật mỗi 5 phút)</span></p>
        </div>
        {confirmId === row.id
          ? <><button type="button" disabled={busy} className="calm-dlg-btn calm-dlg-btn--sm" onClick={() => setConfirmId('')}>Hủy</button><button type="button" disabled={busy} onClick={() => void revoke(row)} className="calm-dlg-btn calm-dlg-btn--sm calm-dlg-btn--danger-outline">Xác nhận đăng xuất phiên này</button></>
          : <button type="button" disabled={busy} onClick={() => setConfirmId(row.id)} className="calm-dlg-btn calm-dlg-btn--sm">Đăng xuất phiên này</button>}
      </article>)}</div>}
      {rows.length > 0 && <p className="calm-dlg-caption" style={{ margin: 0 }}>Thu hồi phiên "Máy này" sẽ đăng xuất máy này và chuyển về trang đăng nhập.</p>}
    </div>
  </dialog>;
}
