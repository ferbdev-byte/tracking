'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/auth';
import { type Department, type Team } from '@/lib/organizationApi';
import { type Account } from './accountsLogic';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const BASE = `${API_URL}/api/v1/admin/shift-plans`;

/** B116 GĐ2: ca làm. Admin đặt giờ vào, giờ ra, giờ nghỉ, ngày làm; gán ca cho một người, một tổ hoặc một phòng. */
export const DAY_LABELS: [number, string][] = [[1, 'T2'], [2, 'T3'], [3, 'T4'], [4, 'T5'], [5, 'T6'], [6, 'T7'], [7, 'CN']];

export interface ShiftPlan {
  id: string;
  name: string;
  start: string;
  end: string;
  breakStart: string | null;
  breakEnd: string | null;
  lateGraceMinutes: number;
  days: number[];
  isDefault: boolean;
  isActive: boolean;
  version: number;
}
interface Assignment { id: string; shiftPlanId: string; userId: string | null; teamId: string | null; departmentId: string | null }
type TargetKind = 'userId' | 'teamId' | 'departmentId';

const EMPTY = { name: '', start: '08:00', end: '17:30', breakStart: '11:30', breakEnd: '13:00', lateGraceMinutes: 15, days: [1, 2, 3, 4, 5, 6], isDefault: false };

export function describePlan(p: Pick<ShiftPlan, 'start' | 'end' | 'breakStart' | 'breakEnd' | 'lateGraceMinutes' | 'days'>) {
  const days = DAY_LABELS.filter(([d]) => p.days.includes(d)).map(([, l]) => l).join(', ');
  const rest = p.breakStart && p.breakEnd ? `, nghỉ ${p.breakStart} đến ${p.breakEnd}` : '';
  return `${p.start} đến ${p.end}${rest}. Trễ sau ${p.lateGraceMinutes} phút. Làm ${days}.`;
}

export function ShiftPlansPanel({ accounts, teams, departments }: { accounts: Account[]; teams: Team[]; departments: Department[] }) {
  const [plans, setPlans] = useState<ShiftPlan[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [form, setForm] = useState<typeof EMPTY & { id?: string; version?: number }>(EMPTY);
  const [kind, setKind] = useState<TargetKind>('userId');
  const [target, setTarget] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await authFetch(BASE);
    if (!res.ok) { setMessage({ ok: false, text: 'Chưa tải được danh sách ca. Thử lại sau.' }); return; }
    const data = await res.json();
    setPlans(data.plans || []);
    setAssignments(data.assignments || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const send = async (url: string, method: string, body: unknown, done: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await authFetch(url, { method, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setMessage({ ok: false, text: data.error || 'Chưa lưu được. Thử lại sau.' }); return false; }
      setMessage({ ok: true, text: done });
      await load();
      return true;
    } catch {
      setMessage({ ok: false, text: 'Mất kết nối. Kiểm tra mạng rồi thử lại.' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = { ...form, breakStart: form.breakStart || null, breakEnd: form.breakEnd || null };
    const ok = form.id
      ? await send(`${BASE}/${form.id}`, 'PUT', body, 'Đã lưu ca.')
      : await send(BASE, 'POST', body, 'Đã thêm ca.');
    if (ok) setForm(EMPTY);
  };

  const toggle = (p: ShiftPlan) => send(`${BASE}/${p.id}`, 'PUT', { ...p, isActive: !p.isActive }, p.isActive ? 'Đã ngừng dùng ca.' : 'Đã dùng lại ca.');

  const targets = kind === 'userId'
    ? accounts.map((a) => ({ id: a.id, name: a.fullName || a.username }))
    : (kind === 'teamId' ? teams : departments).map((t) => ({ id: t.id, name: t.name }));
  const current = assignments.find((a) => a[kind] === target)?.shiftPlanId || '';
  const activePlans = plans.filter((p) => p.isActive);

  return (
    <section className="calm-org-card calm-org-card--pad calm-org-stack" aria-labelledby="ca-lam-title">
      <div>
        <h3 id="ca-lam-title" className="calm-org-h3">Ca làm</h3>
        <p className="calm-org-note">Người chưa được gán ca tính theo ca mặc định: 08:00 đến 17:30, nghỉ trưa 11:30 đến 13:00, trễ sau 08:15, nghỉ Chủ nhật.</p>
      </div>

      {message && <p role="status" className={`calm-org-alert ${message.ok ? 'calm-org-alert--ok' : 'calm-org-alert--danger'}`}>{message.text}</p>}

      <ul className="calm-org-stack" aria-label="Danh sách ca">
        {plans.length === 0 && <li className="calm-org-note">Chưa có ca nào. Thêm ca ở ô bên dưới.</li>}
        {plans.map((p) => (
          <li key={p.id} className="calm-org-row calm-org-row--between">
            <div className="calm-org-grow">
              <strong>{p.name}</strong>{p.isDefault ? ' (ca chung của công ty)' : ''}{p.isActive ? '' : ' (đã ngừng dùng)'}
              <div className="calm-org-note">{describePlan(p)}</div>
            </div>
            <div className="calm-org-actions">
              <button type="button" className="calm-btn calm-btn--sm" disabled={busy}
                onClick={() => setForm({ id: p.id, version: p.version, name: p.name, start: p.start, end: p.end, breakStart: p.breakStart || '', breakEnd: p.breakEnd || '', lateGraceMinutes: p.lateGraceMinutes, days: p.days, isDefault: p.isDefault })}>Sửa</button>
              <button type="button" className="calm-btn calm-btn--sm" disabled={busy} onClick={() => toggle(p)}>{p.isActive ? 'Ngừng dùng' : 'Dùng lại'}</button>
            </div>
          </li>
        ))}
      </ul>

      <form onSubmit={save} className="calm-org-stack" aria-labelledby="ca-lam-form">
        <h4 id="ca-lam-form" className="calm-org-label">{form.id ? `Sửa ca "${form.name}"` : 'Thêm ca'}</h4>
        <label className="calm-org-field">
          <span className="calm-org-label">Tên ca</span>
          <input className="calm-org-input" value={form.name} maxLength={60} required onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ví dụ: Ca sáng công trình" />
        </label>
        <div className="calm-org-row">
          {([['start', 'Giờ vào'], ['end', 'Giờ ra'], ['breakStart', 'Nghỉ từ'], ['breakEnd', 'Nghỉ đến']] as const).map(([key, label]) => (
            <label key={key} className="calm-org-field">
              <span className="calm-org-label">{label}</span>
              <input type="time" className="calm-org-input" value={form[key]} required={key === 'start' || key === 'end'} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
            </label>
          ))}
          <label className="calm-org-field">
            <span className="calm-org-label">Trễ sau (phút)</span>
            <input type="number" min={0} max={240} className="calm-org-input" value={form.lateGraceMinutes} onChange={(e) => setForm({ ...form, lateGraceMinutes: Number(e.target.value) })} />
          </label>
        </div>
        <p className="calm-org-cap">Không có giờ nghỉ thì để trống hai ô nghỉ. Ca qua đêm chưa hỗ trợ.</p>
        <fieldset className="calm-org-fieldset">
          <legend className="calm-org-label">Ngày làm</legend>
          <div className="calm-org-row">
            {DAY_LABELS.map(([d, label]) => (
              <label key={d} className="calm-org-check">
                <input type="checkbox" checked={form.days.includes(d)} onChange={(e) => setForm({ ...form, days: e.target.checked ? [...form.days, d].sort() : form.days.filter((x) => x !== d) })} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="calm-org-check">
          <input type="checkbox" checked={form.isDefault} onChange={(e) => setForm({ ...form, isDefault: e.target.checked })} />
          Dùng làm ca chung cho người chưa được gán ca
        </label>
        <div className="calm-org-actions">
          <button type="submit" className="calm-btn calm-btn--primary" disabled={busy}>{form.id ? 'Lưu ca' : 'Thêm ca'}</button>
          {form.id && <button type="button" className="calm-btn" onClick={() => setForm(EMPTY)}>Thôi sửa</button>}
        </div>
      </form>

      <div className="calm-org-stack">
        <h4 className="calm-org-label">Gán ca</h4>
        <p className="calm-org-cap">Ca của người đứng trước ca của tổ, ca của tổ đứng trước ca của phòng.</p>
        <div className="calm-org-row">
          <label className="calm-org-field">
            <span className="calm-org-label">Gán cho</span>
            <select className="calm-org-input" value={kind} onChange={(e) => { setKind(e.target.value as TargetKind); setTarget(''); }}>
              <option value="userId">Một người</option>
              <option value="teamId">Một tổ</option>
              <option value="departmentId">Một phòng</option>
            </select>
          </label>
          <label className="calm-org-field">
            <span className="calm-org-label">{kind === 'userId' ? 'Người' : kind === 'teamId' ? 'Tổ' : 'Phòng'}</span>
            <select className="calm-org-input" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Chọn...</option>
              {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <label className="calm-org-field">
            <span className="calm-org-label">Ca</span>
            <select className="calm-org-input" value={current} disabled={!target || busy}
              onChange={(e) => send(`${BASE}/assign`, 'PUT', { [kind]: target, shiftPlanId: e.target.value || null }, 'Đã gán ca.')}>
              <option value="">Không gán riêng (theo tổ, phòng hoặc ca chung)</option>
              {activePlans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        </div>
      </div>
    </section>
  );
}

export default ShiftPlansPanel;
