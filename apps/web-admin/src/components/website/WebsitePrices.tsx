"use client";
import { useCallback, useEffect, useState } from "react";
import { authFetch } from "@/lib/auth";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import {
  TREND_LABEL, TREND_ORDER, describePriceHistory, parseMoney, priceRange, vnd,
  type PriceHistory, type PriceRow, type Trend,
} from "./websiteLogic";
import "../calm/calm-primitives.css";
import "./website.css";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const FIELD_LABEL: Record<string, string> = { category: "nhóm", material: "tên phế liệu", priceMin: "giá thấp", priceMax: "giá cao", unit: "đơn vị", trend: "xu hướng" };

async function call(path: string, init?: RequestInit) {
  const res = await authFetch(`${API}/api/v1/website${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Chưa thực hiện được."), { code: data.code as string | undefined, fields: data.fields as string[] | undefined });
  return data;
}

type Form = { category: string; material: string; priceMin: string; priceMax: string; unit: string; trend: Trend; isActive: boolean };
const BLANK: Form = { category: "", material: "", priceMin: "", priceMax: "", unit: "vnđ/kg", trend: "stable", isActive: true };
const toForm = (p: PriceRow): Form => ({ category: p.category, material: p.material, priceMin: vnd(p.priceMin), priceMax: vnd(p.priceMax), unit: p.unit, trend: p.trend, isActive: p.isActive });
const TREND_TONE = { up: "ok", stable: "mute", down: "warn" } as const;

/**
 * The market list on the site's home page. The public site shows the name, group, unit and trend of each active line, never the numbers;
 * the numbers are for the owner and are kept with their history.
 */
export default function WebsitePrices() {
  const [rows, setRows] = useState<PriceRow[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; isNew: boolean } | null>(null);
  const [loaded, setLoaded] = useState<{ price: PriceRow; history: PriceHistory[] } | null>(null);
  const [form, setForm] = useState<Form>(BLANK);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadList = useCallback(async () => {
    try { setRows((await call("/prices")).rows); setListError(null); } catch (e: any) { setListError(e.message); }
  }, []);
  useEffect(() => { void loadList(); }, [loadList]);

  const loadOne = useCallback(async (id: string) => {
    try { const data = await call(`/prices/${id}`); setLoaded(data); setForm(toForm(data.price)); setError(null); } catch (e: any) { setLoaded(null); setError(e.message); }
  }, []);
  useEffect(() => { if (open && !open.isNew) void loadOne(open.id); }, [open, loadOne]);

  function startNew() { setOpen({ id: crypto.randomUUID(), isNew: true }); setLoaded(null); setForm(BLANK); setError(null); }
  const edit = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  const min = parseMoney(form.priceMin), max = parseMoney(form.priceMax);
  const problem = !form.category.trim() ? "Nhập nhóm (ví dụ: Kim loại)." : !form.material.trim() ? "Nhập tên phế liệu." : min === null || max === null ? "Nhập giá bằng số, đơn vị đồng." : max < min ? "Giá cao phải từ giá thấp trở lên." : !form.unit.trim() ? "Nhập đơn vị." : null;
  const unchanged = !open?.isNew && !!loaded && JSON.stringify(form) === JSON.stringify(toForm(loaded.price));

  /** One press = one write; a new line carries the id it got when the form opened, so a second press cannot add a second line. */
  async function save() {
    if (!open || busy || problem || min === null || max === null) return;
    setBusy(true); setError(null);
    const body = { category: form.category, material: form.material, priceMin: min, priceMax: max, unit: form.unit, trend: form.trend, isActive: form.isActive };
    try {
      if (open.isNew) { await call("/prices", { method: "POST", body: JSON.stringify({ id: open.id, ...body }) }); setOpen({ id: open.id, isNew: false }); }
      else if (loaded) { await call(`/prices/${open.id}`, { method: "PATCH", body: JSON.stringify({ version: loaded.price.version, ...body }) }); await loadOne(open.id); }
      await loadList();
    } catch (e: any) {
      if (e.code === "STALE_VERSION") { setError("Dòng giá vừa được cập nhật ở nơi khác. Đã tải lại bản mới nhất, hãy xem rồi lưu lại."); if (!open.isNew) await loadOne(open.id); }
      else if (e.code === "INVALID" && e.fields?.length) setError("Kiểm tra lại: " + e.fields.map((f: string) => FIELD_LABEL[f] ?? f).join(", ") + ".");
      else setError(e.message);
    } finally { setBusy(false); }
  }

  return (
    <div className="web-wrap">
      <div className="web-head">
        <div>
          <h1 className="web-title">Bảng giá</h1>
          <p className="web-sub">Danh sách thị trường trên trang chủ. Web chỉ hiện tên, nhóm và xu hướng; con số giá chỉ bạn xem được ở đây.</p>
        </div>
        <button type="button" className="calm-btn calm-btn--primary" onClick={startNew}>Thêm dòng giá</button>
      </div>

      {listError ? <StateBlock kind="error" message={listError} onAction={() => void loadList()} />
        : !rows ? <StateBlock kind="loading" lines={4} />
        : (
          <div className={`web-grid${open ? " web-grid--split" : ""}`}>
            <div className="web-list">
              {rows.length === 0 && <StateBlock kind="empty" message="Chưa có dòng giá nào. Bấm “Thêm dòng giá” để bắt đầu." />}
              {rows.map((row) => (
                <button key={row.id} type="button" className="web-row" aria-current={row.id === open?.id} onClick={() => { setOpen({ id: row.id, isNew: false }); setLoaded(null); }}>
                  <span className="web-row-top"><span className="web-row-name">{row.material}</span><Chip tone={row.isActive ? TREND_TONE[row.trend] : "mute"}>{row.isActive ? TREND_LABEL[row.trend] : "Đang ẩn"}</Chip></span>
                  <span className="web-muted">{row.category} · {priceRange(row.priceMin, row.priceMax)} {row.unit}</span>
                </button>
              ))}
            </div>

            {open && (
              <section className="web-panel" aria-label="Dòng giá">
                {error && <p className="web-error" role="alert">{error}</p>}
                {!open.isNew && !loaded ? (!error && <StateBlock kind="loading" lines={3} />) : (
                  <>
                    <h2>{open.isNew ? "Dòng giá mới" : "Sửa dòng giá"}</h2>
                    <label className="web-muted" htmlFor="price-category">Nhóm</label>
                    <input id="price-category" className="web-field" maxLength={80} value={form.category} onChange={(e) => edit({ category: e.target.value })} />
                    <label className="web-muted" htmlFor="price-material">Tên phế liệu</label>
                    <input id="price-material" className="web-field" maxLength={120} value={form.material} onChange={(e) => edit({ material: e.target.value })} />
                    <label className="web-muted" htmlFor="price-min">Giá thấp (đồng)</label>
                    <input id="price-min" className="web-field" inputMode="numeric" value={form.priceMin} onChange={(e) => edit({ priceMin: e.target.value })} />
                    <label className="web-muted" htmlFor="price-max">Giá cao (đồng)</label>
                    <input id="price-max" className="web-field" inputMode="numeric" value={form.priceMax} onChange={(e) => edit({ priceMax: e.target.value })} />
                    <label className="web-muted" htmlFor="price-unit">Đơn vị</label>
                    <input id="price-unit" className="web-field" maxLength={20} value={form.unit} onChange={(e) => edit({ unit: e.target.value })} />
                    <div className="web-filters" role="group" aria-label="Xu hướng">
                      {TREND_ORDER.map((t) => <button key={t} type="button" className="web-filter" aria-pressed={form.trend === t} onClick={() => edit({ trend: t })}>{TREND_LABEL[t]}</button>)}
                    </div>
                    <label className="web-muted"><input type="checkbox" checked={form.isActive} onChange={(e) => edit({ isActive: e.target.checked })} /> Hiện trên web</label>
                    {problem && <p className="web-muted">{problem}</p>}
                    <div className="web-actions">
                      <button type="button" className="calm-btn calm-btn--primary" disabled={busy || !!problem || unchanged} onClick={() => void save()}>{open.isNew ? "Thêm dòng giá" : "Lưu thay đổi"}</button>
                    </div>
                    {loaded && loaded.history.length > 0 && (
                      <ul className="web-history" aria-label="Lịch sử đổi giá">
                        {[...loaded.history].reverse().map((h) => <li key={h.id}><span className="web-muted">{new Date(h.createdAt).toLocaleString("vi-VN")}</span> · {describePriceHistory(h)}</li>)}
                      </ul>
                    )}
                  </>
                )}
              </section>
            )}
          </div>
        )}
    </div>
  );
}
