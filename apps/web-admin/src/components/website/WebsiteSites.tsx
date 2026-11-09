"use client";
import { useCallback, useEffect, useState } from "react";
import { authFetch } from "@/lib/auth";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import { KEY_INSTRUCTIONS, sinceLabel, type Site } from "./websiteLogic";
import "../calm/calm-primitives.css";
import "./website.css";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function call(path: string, init?: RequestInit) {
  const res = await authFetch(`${API}/api/v1/website${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Chưa thực hiện được.");
  return data;
}

/** The websites allowed to send requests, and the key each one uses. A key is shown once, right after it is made. */
export default function WebsiteSites() {
  const [sites, setSites] = useState<Site[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("baolongscrap.vn");
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<{ name: string; key: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try { setSites((await call("/sites")).data); setError(null); } catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function act(run: () => Promise<{ key?: string } | void>, siteName: string) {
    if (busy) return;
    setBusy(true); setError(null); setCopied(false);
    try {
      const out = await run();
      if (out && out.key) setShown({ name: siteName, key: out.key }); else setShown(null);
      await load();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  const create = () => act(() => call("/sites", { method: "POST", body: JSON.stringify({ name }) }), name);
  const rotate = (s: Site) => {
    if (!window.confirm(`Tạo khóa mới cho ${s.name}? Khóa cũ sẽ ngừng dùng được ngay.`)) return;
    return act(() => call(`/sites/${s.id}/rotate`, { method: "POST" }), s.name);
  };
  const toggle = (s: Site) => act(() => call(`/sites/${s.id}/active`, { method: "POST", body: JSON.stringify({ active: !s.isActive }) }), s.name);

  async function copy() {
    if (!shown) return;
    try { await navigator.clipboard.writeText(shown.key); setCopied(true); } catch { setCopied(false); }
  }

  return (
    <div className="web-wrap">
      <div className="web-head">
        <div>
          <h1 className="web-title">Kết nối web</h1>
          <p className="web-sub">Mỗi web có một khóa riêng để gửi yêu cầu tư vấn về đây. Khóa chỉ gửi được yêu cầu, không đọc được gì của hệ thống.</p>
        </div>
      </div>

      {error && <p className="web-error" role="alert">{error}</p>}

      {shown && (
        <section className="web-panel" aria-label="Khóa mới" role="status">
          <h2>Khóa của {shown.name}</h2>
          <p className="web-key">{shown.key}</p>
          <div className="web-actions">
            <button type="button" className="calm-btn calm-btn--primary" onClick={() => void copy()}>{copied ? "Đã sao chép" : "Sao chép khóa"}</button>
            <button type="button" className="calm-btn calm-btn--sm" onClick={() => setShown(null)}>Tôi đã lưu khóa</button>
          </div>
          <ol className="web-steps">{KEY_INSTRUCTIONS.map((line) => <li key={line}>{line}</li>)}</ol>
        </section>
      )}

      {!sites ? (error ? null : <StateBlock kind="loading" lines={2} />) : (
        <div className="web-list">
          {sites.length === 0 && <StateBlock kind="empty" message="Chưa có web nào. Tạo kết nối đầu tiên ở bên dưới." />}
          {sites.map((s) => (
            <div key={s.id} className="web-panel">
              <div className="web-row-top">
                <h2>{s.name}</h2>
                <Chip tone={s.isActive ? "ok" : "mute"}>{s.isActive ? "Đang bật" : "Đã tắt"}</Chip>
              </div>
              <p className="web-muted">Khóa bắt đầu bằng <strong>{s.keyPrefix}…</strong> · {s.lastUsedAt ? `dùng gần nhất ${sinceLabel(s.lastUsedAt)}` : "chưa được dùng"}{s.rotatedAt ? ` · đổi khóa ${sinceLabel(s.rotatedAt)}` : ""}</p>
              <div className="web-actions">
                <button type="button" className="calm-btn calm-btn--sm" disabled={busy} onClick={() => void rotate(s)}>Tạo khóa mới</button>
                <button type="button" className="calm-btn calm-btn--sm" disabled={busy} onClick={() => void toggle(s)}>{s.isActive ? "Tắt" : "Bật lại"}</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <section className="web-panel" aria-label="Thêm web">
        <h2>Thêm web</h2>
        <label className="web-muted" htmlFor="site-name">Tên web</label>
        <input id="site-name" className="web-field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <div className="web-actions">
          <button type="button" className="calm-btn calm-btn--primary" disabled={busy || name.trim().length === 0} onClick={() => void create()}>Tạo kết nối và khóa</button>
        </div>
      </section>
    </div>
  );
}
