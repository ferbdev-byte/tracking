'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/auth';
import { type Account } from './accountsLogic';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const ADMIN = `${API_URL}/api/v1/admin`;

/** B116 GĐ2: công trình (vùng có tâm và bán kính), ai làm ở công trình nào, và các lần vào ca ở ngoài công trình. */
interface Site { id: string; name: string; centerLat: number | null; centerLng: number | null; radius: number | null; isActive: boolean }
interface Check { attendanceId: string; fullName: string | null; username: string | null; siteName: string | null; startTime: string | null; distanceMeters: number | null; reviewedAt: string | null }

const EMPTY = { name: '', lat: '', lng: '', radius: '200' };

/** Checks the site form; returns the body for the geofence API or the reason it cannot be saved. */
export function siteBody(f: typeof EMPTY): { ok: true; body: { name: string; centerLat: number; centerLng: number; radius: number } } | { ok: false; error: string } {
  const name = f.name.trim();
  const lat = Number(f.lat.replace(',', '.')), lng = Number(f.lng.replace(',', '.')), radius = Number(f.radius);
  if (!name) return { ok: false, error: 'Nhập tên công trình.' };
  if (!f.lat.trim() || !Number.isFinite(lat) || lat < -90 || lat > 90 || !f.lng.trim() || !Number.isFinite(lng) || lng < -180 || lng > 180) return { ok: false, error: 'Vĩ độ, kinh độ chưa đúng. Chép từ Google Maps, ví dụ 10.0123 và 105.0789.' };
  if (!Number.isInteger(radius) || radius < 20 || radius > 5000) return { ok: false, error: 'Bán kính từ 20 đến 5000 mét.' };
  return { ok: true, body: { name, centerLat: lat, centerLng: lng, radius } };
}

// B121: "20:21 ngày 17/12" (toLocaleString gave "20:21 17-12", read as a range)
export const when = (iso: string | null) => {
  if (!iso) return '';
  // Viet Nam has no daylight saving: +7 h, then read the UTC fields (vi-VN dates print "17-12" in some ICU builds)
  const d = new Date(new Date(iso).getTime() + 7 * 3600_000), two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())} ngày ${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}`;
};

export function SitesPanel({ accounts }: { accounts: Account[] }) {
  const [sites, setSites] = useState<Site[]>([]);
  const [assigned, setAssigned] = useState<Record<string, string>>({});
  const [checks, setChecks] = useState<Check[]>([]);
  const [form, setForm] = useState<typeof EMPTY & { id?: string }>(EMPTY);
  const [person, setPerson] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [s, a, c] = await Promise.all([authFetch(`${ADMIN}/geofences`), authFetch(`${ADMIN}/site-assignments`), authFetch(`${ADMIN}/site-checks`)]);
    if (!s.ok || !a.ok || !c.ok) { setMessage({ ok: false, text: 'Chưa tải được công trình. Thử lại sau.' }); return; }
    setSites(((await s.json()) as Site[]).filter((x) => x.isActive));
    setAssigned(Object.fromEntries(((await a.json()).rows || []).map((r: { userId: string; geofenceId: string }) => [r.userId, r.geofenceId])));
    setChecks((await c.json()).rows || []);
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
    const checked = siteBody(form);
    if (!checked.ok) { setMessage({ ok: false, text: checked.error }); return; }
    const ok = form.id
      ? await send(`${ADMIN}/geofences/${form.id}`, 'PUT', checked.body, 'Đã lưu công trình.')
      : await send(`${ADMIN}/geofences`, 'POST', checked.body, 'Đã thêm công trình.');
    if (ok) setForm(EMPTY);
  };

  const waiting = checks.filter((c) => !c.reviewedAt);

  return (
    <section className="calm-org-card calm-org-card--pad calm-org-stack" aria-labelledby="cong-trinh-title">
      <div>
        <h3 id="cong-trinh-title" className="calm-org-h3">Công trình</h3>
        <p className="calm-org-note">Người được gán công trình vào ca ở ngoài bán kính vẫn vào ca được. Lần đó hiện ở danh sách bên dưới để bạn xem lại.</p>
      </div>

      {message && <p role="status" className={`calm-org-alert ${message.ok ? 'calm-org-alert--ok' : 'calm-org-alert--danger'}`}>{message.text}</p>}

      <div className="calm-org-stack">
        <h4 className="calm-org-label">Vào ca ngoài công trình ({waiting.length} lần chưa xem)</h4>
        {checks.length === 0 && <p className="calm-org-note">Chưa có lần nào.</p>}
        <ul className="calm-org-stack" aria-label="Vào ca ngoài công trình">
          {checks.map((c) => (
            <li key={c.attendanceId} className="calm-org-row calm-org-row--between">
              <div className="calm-org-grow">
                <strong>{c.fullName || c.username}</strong> vào ca lúc {when(c.startTime)}, ở ngoài {c.siteName || 'công trình đã xoá'}
                {c.distanceMeters != null && <span>, cách khoảng {c.distanceMeters} m</span>}
              </div>
              {c.reviewedAt
                ? <span className="calm-org-cap">Đã xem</span>
                : <button type="button" className="calm-btn calm-btn--sm" disabled={busy} onClick={() => send(`${ADMIN}/site-checks/${c.attendanceId}/review`, 'PUT', {}, 'Đã đánh dấu đã xem.')}>Đã xem</button>}
            </li>
          ))}
        </ul>
      </div>

      <div className="calm-org-stack">
        <h4 className="calm-org-label">Gán công trình</h4>
        <div className="calm-org-row">
          <label className="calm-org-field">
            <span className="calm-org-label">Người</span>
            <select className="calm-org-input" value={person} onChange={(e) => setPerson(e.target.value)}>
              <option value="">Chọn...</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.fullName || a.username}</option>)}
            </select>
          </label>
          <label className="calm-org-field">
            <span className="calm-org-label">Công trình</span>
            <select className="calm-org-input" value={assigned[person] || ''} disabled={!person || busy}
              onChange={(e) => send(`${ADMIN}/site-assignments`, 'PUT', { userId: person, geofenceId: e.target.value || null }, 'Đã gán công trình.')}>
              <option value="">Không gán (không kiểm vị trí lúc vào ca)</option>
              {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>
      </div>

      <ul className="calm-org-stack" aria-label="Danh sách công trình">
        {sites.map((s) => (
          <li key={s.id} className="calm-org-row calm-org-row--between">
            <div className="calm-org-grow">
              <strong>{s.name}</strong>
              <div className="calm-org-note">{s.centerLat != null && s.centerLng != null ? `Tâm ${s.centerLat}, ${s.centerLng}` : 'Vẽ theo vùng trên bản đồ'}{s.radius ? `, bán kính ${s.radius} m` : ''}</div>
            </div>
            <button type="button" className="calm-btn calm-btn--sm" disabled={busy}
              onClick={() => setForm({ id: s.id, name: s.name, lat: s.centerLat == null ? '' : String(s.centerLat), lng: s.centerLng == null ? '' : String(s.centerLng), radius: String(s.radius ?? 200) })}>Sửa</button>
          </li>
        ))}
      </ul>

      <form onSubmit={save} className="calm-org-stack" aria-labelledby="cong-trinh-form">
        <h4 id="cong-trinh-form" className="calm-org-label">{form.id ? `Sửa công trình "${form.name}"` : 'Thêm công trình'}</h4>
        <div className="calm-org-row">
          <label className="calm-org-field calm-org-grow">
            <span className="calm-org-label">Tên công trình</span>
            <input className="calm-org-input" value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ví dụ: Bãi phế liệu Rạch Giá" />
          </label>
          <label className="calm-org-field">
            <span className="calm-org-label">Vĩ độ</span>
            <input className="calm-org-input" inputMode="decimal" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} placeholder="10.0123" />
          </label>
          <label className="calm-org-field">
            <span className="calm-org-label">Kinh độ</span>
            <input className="calm-org-input" inputMode="decimal" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} placeholder="105.0789" />
          </label>
          <label className="calm-org-field">
            <span className="calm-org-label">Bán kính (mét)</span>
            <input type="number" min={20} max={5000} className="calm-org-input" value={form.radius} onChange={(e) => setForm({ ...form, radius: e.target.value })} />
          </label>
        </div>
        <p className="calm-org-cap">Mở Google Maps, nhấn giữ vào giữa công trình, chép hai số hiện ra vào ô Vĩ độ và Kinh độ.</p>
        <div className="calm-org-actions">
          <button type="submit" className="calm-btn calm-btn--primary" disabled={busy}>{form.id ? 'Lưu công trình' : 'Thêm công trình'}</button>
          {form.id && <button type="button" className="calm-btn" onClick={() => setForm(EMPTY)}>Thôi sửa</button>}
        </div>
      </form>
    </section>
  );
}

export default SitesPanel;
