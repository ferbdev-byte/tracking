'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/auth';
import { type CompanyWifiRow, shortBssid, wifiForLabel } from './companyWifiLogic';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const WIFI_URL = `${API_URL}/api/v1/admin/company-wifi`;

/** B254: Wi-Fi công ty. Người vào ca khi đang nối Wi-Fi này được tính là có mặt ở công ty, kể cả khi GPS trong nhà yếu. Thêm Wi-Fi làm trên điện thoại. */
export function CompanyWifiPanel() {
  const [rows, setRows] = useState<CompanyWifiRow[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await authFetch(WIFI_URL).catch(() => null);
    if (!res || !res.ok) { setMessage({ ok: false, text: res?.status === 403 ? 'Chỉ quản trị mới xem được Wi-Fi công ty.' : 'Chưa tải được Wi-Fi công ty. Thử lại sau.' }); return; }
    setRows((await res.json()).rows || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const remove = async (row: CompanyWifiRow) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await authFetch(`${WIFI_URL}/${row.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setMessage({ ok: false, text: data.error || 'Chưa xóa được. Thử lại sau.' }); return; }
      setMessage({ ok: true, text: `Đã xóa Wi-Fi "${row.name}".` });
      await load();
    } catch {
      setMessage({ ok: false, text: 'Mất kết nối. Kiểm tra mạng rồi thử lại.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="calm-org-card calm-org-card--pad calm-org-stack" aria-labelledby="wifi-cty-title">
      <div>
        <h3 id="wifi-cty-title" className="calm-org-h3">Wi-Fi công ty</h3>
        <p className="calm-org-note">Người bấm Vào ca khi đang nối Wi-Fi này được tính là có mặt ở công ty, dù GPS trong nhà yếu. Để thêm: mở app khi đang ở công ty, vào Tôi, Cài đặt &amp; tài khoản, chọn "Lưu Wi-Fi này là Wi-Fi công ty".</p>
      </div>
      {message && <p role="status" className={`calm-org-alert ${message.ok ? 'calm-org-alert--ok' : 'calm-org-alert--danger'}`}>{message.text}</p>}
      {rows.length === 0 && !message && <p className="calm-org-note">Chưa lưu Wi-Fi nào.</p>}
      <ul className="calm-org-stack" aria-label="Danh sách Wi-Fi công ty">
        {rows.map((r) => (
          <li key={r.id} className="calm-org-row calm-org-row--between">
            <div className="calm-org-grow">
              <strong>{r.name}</strong>
              <div className="calm-org-note">Mạng {r.ssid}, bộ phát {shortBssid(r.bssid)}, dùng cho: {wifiForLabel(r.forRole)}</div>
            </div>
            <button type="button" className="calm-btn calm-btn--sm" disabled={busy} onClick={() => remove(r)}>Xóa</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default CompanyWifiPanel;
