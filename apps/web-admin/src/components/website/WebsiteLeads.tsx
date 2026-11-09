"use client";
import { useCallback, useEffect, useState } from "react";
import { authFetch } from "@/lib/auth";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import {
  STATUS_LABEL, STATUS_ORDER, STATUS_TONE, SOURCE_LABEL, contactLine, describeHistory, leadsPath, nextStatus, phoneLabel, sinceLabel,
  type Lead, type LeadHistory, type LeadList, type LeadStatus, type StatusFilter,
} from "./websiteLogic";
import "../calm/calm-primitives.css";
import "./website.css";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function call(path: string, init?: RequestInit) {
  const res = await authFetch(`${API}/api/v1/website${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Chưa thực hiện được."), { code: data.code as string | undefined });
  return data;
}

/** The owner's inbox for requests for advice that visitors send from the public site. */
export default function WebsiteLeads() {
  const [filter, setFilter] = useState<StatusFilter>("ALL");
  const [page, setPage] = useState(0);
  const [list, setList] = useState<LeadList | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ lead: Lead; history: LeadHistory[] } | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const loadList = useCallback(async () => {
    try { setList(await call(leadsPath(filter, page))); setListError(null); }
    catch (e: any) { setListError(e.message); }
  }, [filter, page]);
  useEffect(() => { void loadList(); }, [loadList]);

  const loadDetail = useCallback(async (id: string) => {
    try { const data = await call(`/leads/${id}`); setDetail(data); setNote(data.lead.note ?? ""); setDetailError(null); }
    catch (e: any) { setDetail(null); setDetailError(e.message); }
  }, []);
  useEffect(() => { if (openId) void loadDetail(openId); else setDetail(null); }, [openId, loadDetail]);

  /** One change at a time; the version the screen showed goes with it, so a stale screen cannot overwrite someone else's change. */
  async function change(body: Record<string, unknown>) {
    if (!detail || busy) return;
    setBusy(true); setDetailError(null);
    try {
      await call(`/leads/${detail.lead.id}`, { method: "PATCH", body: JSON.stringify({ version: detail.lead.version, ...body }) });
      await Promise.all([loadDetail(detail.lead.id), loadList()]);
    } catch (e: any) {
      setDetailError(e.code === "STALE_VERSION" ? "Yêu cầu vừa được cập nhật ở nơi khác. Đã tải lại bản mới nhất, hãy thử lại." : e.message);
      await loadDetail(detail.lead.id);
    } finally { setBusy(false); }
  }

  const lead = detail?.lead;
  const upNext = lead ? nextStatus(lead.status) : null;
  const counts = list?.counts;
  const total = counts ? STATUS_ORDER.reduce((n, s) => n + counts[s], 0) : 0;

  return (
    <div className="web-wrap">
      <div className="web-head">
        <div>
          <h1 className="web-title">Yêu cầu tư vấn</h1>
          <p className="web-sub">Khách gửi từ form trên web. Mở một yêu cầu để gọi, báo giá và ghi chú.</p>
        </div>
      </div>

      <div className="web-filters" role="group" aria-label="Lọc theo trạng thái">
        <button type="button" className="web-filter" aria-pressed={filter === "ALL"} onClick={() => { setFilter("ALL"); setPage(0); setOpenId(null); }}>Tất cả{counts ? ` (${total})` : ""}</button>
        {STATUS_ORDER.map((s) => (
          <button key={s} type="button" className="web-filter" aria-pressed={filter === s} onClick={() => { setFilter(s); setPage(0); setOpenId(null); }}>
            {STATUS_LABEL[s]}{counts ? ` (${counts[s]})` : ""}
          </button>
        ))}
      </div>

      {listError ? <StateBlock kind="error" message={listError} onAction={() => void loadList()} />
        : !list ? <StateBlock kind="loading" lines={4} />
        : (
          <div className={`web-grid${openId ? " web-grid--split" : ""}`}>
            <div className="web-list">
              {list.rows.length === 0 && <StateBlock kind="empty" message={filter === "ALL" ? "Chưa có yêu cầu nào. Khi web được nối vào, yêu cầu của khách sẽ hiện ở đây." : "Không có yêu cầu nào ở trạng thái này."} />}
              {list.rows.map((row) => (
                <button key={row.id} type="button" className="web-row" aria-current={row.id === openId} onClick={() => setOpenId(row.id)}>
                  <span className="web-row-top">
                    <span className="web-row-name">{row.name}</span>
                    <Chip tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Chip>
                  </span>
                  <span className="web-muted">{contactLine(row)}{row.service ? ` · ${row.service}` : ""}</span>
                  <span className="web-muted">{sinceLabel(row.createdAt)}{row.assignedName ? ` · ${row.assignedName}` : ""}</span>
                </button>
              ))}
              {(page > 0 || list.hasMore) && (
                <div className="web-actions">
                  <button type="button" className="calm-btn calm-btn--sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Trang trước</button>
                  <button type="button" className="calm-btn calm-btn--sm" disabled={!list.hasMore} onClick={() => setPage(page + 1)}>Trang sau</button>
                </div>
              )}
            </div>

            {openId && (
              <section className="web-panel" aria-label="Chi tiết yêu cầu">
                {detailError && <p className="web-error" role="alert">{detailError}</p>}
                {!lead ? (!detailError && <StateBlock kind="loading" lines={3} />) : (
                  <>
                    <div className="web-row-top">
                      <h2>{lead.name}</h2>
                      <Chip tone={STATUS_TONE[lead.status]}>{STATUS_LABEL[lead.status]}</Chip>
                    </div>
                    <dl className="web-facts">
                      {lead.phone && <><dt>Điện thoại</dt><dd><a href={`tel:${lead.phone}`}>{phoneLabel(lead.phone)}</a></dd></>}
                      {lead.email && <><dt>Email</dt><dd>{lead.email}</dd></>}
                      {lead.company && <><dt>Đơn vị</dt><dd>{lead.company}</dd></>}
                      {lead.service && <><dt>Dịch vụ</dt><dd>{lead.service}</dd></>}
                      <dt>Nguồn</dt><dd>{SOURCE_LABEL[lead.source] ?? lead.source}</dd>
                      <dt>Gửi lúc</dt><dd>{new Date(lead.createdAt).toLocaleString("vi-VN")}</dd>
                      <dt>Phụ trách</dt><dd>{lead.assignedName ?? "Chưa giao"}</dd>
                    </dl>
                    {lead.message && <p className="web-message">{lead.message}</p>}

                    <div className="web-actions" role="group" aria-label="Đổi trạng thái">
                      {upNext && <button type="button" className="calm-btn calm-btn--primary" disabled={busy} onClick={() => void change({ status: upNext })}>{STATUS_LABEL[upNext]}</button>}
                      {STATUS_ORDER.filter((s) => s !== lead.status && s !== upNext).map((s) => (
                        <button key={s} type="button" className="calm-btn calm-btn--sm" disabled={busy} onClick={() => void change({ status: s })}>{STATUS_LABEL[s]}</button>
                      ))}
                    </div>
                    <div className="web-actions">
                      <button type="button" className="calm-btn calm-btn--sm" disabled={busy} onClick={() => void change({ assignedTo: lead.assignedTo ? null : "me" })}>{lead.assignedTo ? "Bỏ phụ trách" : "Giao cho tôi"}</button>
                    </div>

                    <label className="web-muted" htmlFor="lead-note">Ghi chú nội bộ</label>
                    <textarea id="lead-note" className="web-field" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
                    <div className="web-actions">
                      <button type="button" className="calm-btn calm-btn--sm" disabled={busy || note === lead.note} onClick={() => void change({ note })}>Lưu ghi chú</button>
                    </div>

                    <ul className="web-history" aria-label="Lịch sử">
                      {detail!.history.map((h) => <li key={h.id}><span className="web-muted">{new Date(h.createdAt).toLocaleString("vi-VN")}</span> · {describeHistory(h)}</li>)}
                    </ul>
                  </>
                )}
              </section>
            )}
          </div>
        )}
    </div>
  );
}
