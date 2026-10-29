'use client';
import { useRef, useState } from 'react';
import { authFetch, getToken } from '@/lib/auth';
import type { Department, Team } from '@/lib/organizationApi';

export default function AccountAssignmentEditor({ account, departments, teams, onSaved }: {
  account: { id: string; fullName?: string; username: string; departmentId?: string | null; teamId?: string | null };
  departments: Department[]; teams: Team[]; onSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [departmentId, setDepartmentId] = useState('');
  const [teamId, setTeamId] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function save() {
    if (busy) return;
    if (teamId && !teams.some(t => t.id === teamId && t.departmentId === departmentId)) { setError('Đội phải thuộc phòng đã chọn.'); return; }
    const token = getToken(); setBusy(true); setError('');
    try {
      const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
      const response = await authFetch(`${api}/api/v1/admin/accounts/${encodeURIComponent(account.id)}/profile`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ departmentId: departmentId || null, teamId: teamId || null, department: null }), signal: AbortSignal.timeout(15000) });
      if (token !== getToken()) return;
      if (!response.ok) throw Error('Chưa lưu được phân công. Kiểm tra quyền và thử tải lại.');
      dialog.current?.close(); onSaved();
    } catch { setError('Chưa lưu được phân công. Kiểm tra quyền, kết nối và thử lại.'); }
    finally { setBusy(false); }
  }
  return <>
    <button type="button" className="mt-1 text-xs text-orange-400 hover:underline" onClick={() => { setDepartmentId(account.departmentId || ''); setTeamId(account.teamId || ''); setError(''); dialog.current?.showModal(); }}>Đổi phòng/đội</button>
    <dialog ref={dialog} aria-labelledby={`assignment-${account.id}`} onCancel={event => { if (busy) event.preventDefault(); }} className="m-auto w-[min(460px,95vw)] rounded-2xl border border-slate-700 bg-[#131b25] p-6 text-slate-100 backdrop:bg-black/60">
      <h2 id={`assignment-${account.id}`} className="text-lg font-bold">Phòng ban & đội nhóm</h2>
      <p className="my-3 text-sm text-slate-300">{account.fullName || account.username}. Thao tác này không đổi role hoặc người phụ trách.</p>
      <label className="block text-sm">Phòng ban<select className="my-2 block w-full rounded-lg bg-slate-800 p-3" disabled={busy} value={departmentId} onChange={e => { setDepartmentId(e.target.value); setTeamId(''); }}><option value="">Chưa gán phòng</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      <label className="block text-sm">Đội nhóm<select className="my-2 block w-full rounded-lg bg-slate-800 p-3" disabled={busy || !departmentId} value={teamId} onChange={e => setTeamId(e.target.value)}><option value="">Chưa gán đội</option>{teams.filter(t => t.departmentId === departmentId).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <p className="text-xs text-slate-400">Chuyển phòng có thể thay đổi người quản lý được phép xem nhân viên này. Kiểm tra phòng và đội trước khi lưu.</p>
      {error && <p role="alert" className="my-3 text-sm text-red-400">{error}</p>}
      <div className="mt-5 flex justify-end gap-3"><button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Hủy</button><button type="button" disabled={busy} onClick={() => void save()} className="rounded-lg bg-orange-500 px-4 py-2 font-semibold text-black">{busy ? 'Đang lưu…' : 'Lưu phòng/đội'}</button></div>
    </dialog>
  </>;
}
