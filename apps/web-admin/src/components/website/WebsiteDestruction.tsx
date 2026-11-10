"use client";
import { useCallback, useEffect, useState } from "react";
import { authFetch } from "@/lib/auth";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import {
  JOB_STATUS_LABEL, JOB_STATUS_ORDER, JOB_STATUS_TONE, SERVICE_SUGGESTIONS, canComplete, httpsLinkProblem, jobsPath, nextJobStatus,
  type JobList, type JobRow, type JobStatus,
} from "./websiteLogic";
import "../calm/calm-primitives.css";
import "./website.css";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const FIELD_LABEL: Record<string, string> = { clientName: "tên khách hàng", serviceType: "dịch vụ", status: "trạng thái", videoUrl: "đường dẫn video", certificateUrl: "đường dẫn giấy chứng nhận" };

async function call(path: string, init?: RequestInit) {
  const res = await authFetch(`${API}/api/v1/website${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Chưa thực hiện được."), { code: data.code as string | undefined, fields: data.fields as string[] | undefined });
  return data;
}

type Form = { clientName: string; serviceType: string; videoUrl: string; certificateUrl: string };
const BLANK: Form = { clientName: "", serviceType: SERVICE_SUGGESTIONS[0], videoUrl: "", certificateUrl: "" };
const toForm = (j: JobRow): Form => ({ clientName: j.clientName, serviceType: j.serviceType, videoUrl: j.videoUrl ?? "", certificateUrl: j.certificateUrl ?? "" });
const sameForm = (a: Form, b: Form) => (Object.keys(a) as (keyof Form)[]).every((k) => a[k].trim() === b[k].trim());

/**
 * Document-destruction jobs. The owner records a job and gets a code to give the customer; the customer looks it up on the public site
 * and sees the status, the video and the certificate, never the client's name. The code is made by the server.
 */
export default function WebsiteDestruction() {
  const [filter, setFilter] = useState<JobStatus | "ALL">("ALL");
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [list, setList] = useState<JobList | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; isNew: boolean } | null>(null);
  const [loaded, setLoaded] = useState<JobRow | null>(null);
  const [form, setForm] = useState<Form>(BLANK);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadList = useCallback(async () => {
    try { setList(await call(jobsPath(filter, page, search))); setListError(null); } catch (e: any) { setListError(e.message); }
  }, [filter, page, search]);
  useEffect(() => { void loadList(); }, [loadList]);

  const loadJob = useCallback(async (id: string) => {
    try { const { job } = await call(`/destruction/${id}`); setLoaded(job); setForm(toForm(job)); setError(null); } catch (e: any) { setLoaded(null); setError(e.message); }
  }, []);
  useEffect(() => { if (open && !open.isNew) void loadJob(open.id); }, [open, loadJob]);

  function startNew() { setOpen({ id: crypto.randomUUID(), isNew: true }); setLoaded(null); setForm(BLANK); setError(null); setCopied(false); }
  const edit = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  const videoProblem = httpsLinkProblem(form.videoUrl), certProblem = httpsLinkProblem(form.certificateUrl);
  const problem = !form.clientName.trim() ? "Nhập tên khách hàng." : !form.serviceType.trim() ? "Nhập dịch vụ." : videoProblem ? `Video: ${videoProblem}` : certProblem ? `Giấy chứng nhận: ${certProblem}` : null;
  const unchanged = !open?.isNew && !!loaded && sameForm(form, toForm(loaded));

  /** One press = one write; a new job carries the id it got when the form opened, so a second press cannot make a second job or code. */
  async function save(status?: JobStatus) {
    if (!open || busy || problem) return;
    setBusy(true); setError(null);
    try {
      if (open.isNew) {
        await call("/destruction", { method: "POST", body: JSON.stringify({ id: open.id, clientName: form.clientName, serviceType: form.serviceType }) });
        setOpen({ id: open.id, isNew: false });
      } else if (loaded) {
        const changes = sameForm(form, toForm(loaded)) ? {} : { clientName: form.clientName, serviceType: form.serviceType, videoUrl: form.videoUrl.trim() || null, certificateUrl: form.certificateUrl.trim() || null };
        await call(`/destruction/${open.id}`, { method: "PATCH", body: JSON.stringify({ version: loaded.version, ...changes, ...(status ? { status } : {}) }) });
        await loadJob(open.id);
      }
      await loadList();
    } catch (e: any) {
      if (e.code === "STALE_VERSION") { setError("Hồ sơ vừa được cập nhật ở nơi khác. Đã tải lại bản mới nhất, hãy xem rồi lưu lại."); if (!open.isNew) await loadJob(open.id); }
      else if (e.code === "INVALID" && e.fields?.length) setError("Kiểm tra lại: " + e.fields.map((f: string) => FIELD_LABEL[f] ?? f).join(", ") + ".");
      else setError(e.message);
    } finally { setBusy(false); }
  }

  async function copyCode() {
    if (!loaded) return;
    try { await navigator.clipboard.writeText(loaded.code); setCopied(true); } catch { setCopied(false); }
  }

  const counts = list?.counts;
  const total = counts ? JOB_STATUS_ORDER.reduce((n, s) => n + counts[s], 0) : 0;
  const status = loaded?.status;
  const upNext = status ? nextJobStatus(status) : null;

  return (
    <div className="web-wrap">
      <div className="web-head">
        <div>
          <h1 className="web-title">Tiêu hủy tài liệu</h1>
          <p className="web-sub">Mỗi hồ sơ có một mã tra cứu để gửi cho khách. Khách nhập mã trên web để xem tiến độ, video và giấy chứng nhận; tên khách không hiện ra ngoài.</p>
        </div>
        <button type="button" className="calm-btn calm-btn--primary" onClick={startNew}>Tạo hồ sơ mới</button>
      </div>

      <form className="web-actions" role="search" onSubmit={(e) => { e.preventDefault(); setPage(0); setSearch(q); }}>
        <input className="web-field" style={{ maxWidth: 320 }} placeholder="Tìm theo mã hoặc tên khách" aria-label="Tìm theo mã hoặc tên khách" value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} />
        <button type="submit" className="calm-btn calm-btn--sm">Tìm</button>
      </form>

      <div className="web-filters" role="group" aria-label="Lọc theo trạng thái">
        <button type="button" className="web-filter" aria-pressed={filter === "ALL"} onClick={() => { setFilter("ALL"); setPage(0); }}>Tất cả{counts ? ` (${total})` : ""}</button>
        {JOB_STATUS_ORDER.map((s) => (
          <button key={s} type="button" className="web-filter" aria-pressed={filter === s} onClick={() => { setFilter(s); setPage(0); }}>{JOB_STATUS_LABEL[s]}{counts ? ` (${counts[s]})` : ""}</button>
        ))}
      </div>

      {listError ? <StateBlock kind="error" message={listError} onAction={() => void loadList()} />
        : !list ? <StateBlock kind="loading" lines={4} />
        : (
          <div className={`web-grid${open ? " web-grid--split" : ""}`}>
            <div className="web-list">
              {list.rows.length === 0 && <StateBlock kind="empty" message={filter === "ALL" && !search ? "Chưa có hồ sơ nào. Bấm “Tạo hồ sơ mới” để bắt đầu." : "Không có hồ sơ nào khớp."} />}
              {list.rows.map((row) => (
                <button key={row.id} type="button" className="web-row" aria-current={row.id === open?.id} onClick={() => { setOpen({ id: row.id, isNew: false }); setLoaded(null); setCopied(false); }}>
                  <span className="web-row-top"><span className="web-row-name">{row.clientName}</span><Chip tone={JOB_STATUS_TONE[row.status]}>{JOB_STATUS_LABEL[row.status]}</Chip></span>
                  <span className="web-muted">{row.code} · {row.serviceType} · {new Date(row.createdAt).toLocaleDateString("vi-VN")}</span>
                </button>
              ))}
              {(page > 0 || list.hasMore) && (
                <div className="web-actions">
                  <button type="button" className="calm-btn calm-btn--sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Trang trước</button>
                  <button type="button" className="calm-btn calm-btn--sm" disabled={!list.hasMore} onClick={() => setPage(page + 1)}>Trang sau</button>
                </div>
              )}
            </div>

            {open && (
              <section className="web-panel" aria-label="Hồ sơ tiêu hủy">
                {error && <p className="web-error" role="alert">{error}</p>}
                {!open.isNew && !loaded ? (!error && <StateBlock kind="loading" lines={3} />) : (
                  <>
                    <div className="web-row-top">
                      <h2>{open.isNew ? "Hồ sơ mới" : "Hồ sơ tiêu hủy"}</h2>
                      {status && <Chip tone={JOB_STATUS_TONE[status]}>{JOB_STATUS_LABEL[status]}</Chip>}
                    </div>
                    {loaded && (
                      <>
                        <p className="web-muted" style={{ margin: 0 }}>Mã tra cứu gửi cho khách</p>
                        <div className="web-key" aria-label="Mã tra cứu">{loaded.code}</div>
                        <div className="web-actions"><button type="button" className="calm-btn calm-btn--sm" onClick={() => void copyCode()}>{copied ? "Đã sao chép" : "Sao chép mã"}</button></div>
                      </>
                    )}
                    <label className="web-muted" htmlFor="job-client">Tên khách hàng (chỉ bạn thấy)</label>
                    <input id="job-client" className="web-field" maxLength={160} value={form.clientName} onChange={(e) => edit({ clientName: e.target.value })} />
                    <label className="web-muted" htmlFor="job-service">Dịch vụ</label>
                    <input id="job-service" className="web-field" list="job-services" maxLength={80} value={form.serviceType} onChange={(e) => edit({ serviceType: e.target.value })} />
                    <datalist id="job-services">{SERVICE_SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
                    {open.isNew ? (
                      <p className="web-muted">Mã tra cứu sẽ hiện ngay sau khi tạo. Đường dẫn video và giấy chứng nhận thêm sau, khi đã có.</p>
                    ) : (
                      <>
                        <label className="web-muted" htmlFor="job-video">Đường dẫn video tiêu hủy (https://…)</label>
                        <input id="job-video" className="web-field" maxLength={600} value={form.videoUrl} onChange={(e) => edit({ videoUrl: e.target.value })} />
                        <label className="web-muted" htmlFor="job-cert">Đường dẫn giấy chứng nhận (https://…)</label>
                        <input id="job-cert" className="web-field" maxLength={600} value={form.certificateUrl} onChange={(e) => edit({ certificateUrl: e.target.value })} />
                      </>
                    )}
                    {problem && <p className="web-muted">{problem}</p>}

                    <div className="web-actions">
                      {open.isNew && <button type="button" className="calm-btn calm-btn--primary" disabled={busy || !!problem} onClick={() => void save()}>Tạo hồ sơ và lấy mã</button>}
                      {!open.isNew && upNext && (upNext !== "COMPLETED" || canComplete(form.certificateUrl)) && (
                        <button type="button" className="calm-btn calm-btn--primary" disabled={busy || !!problem} onClick={() => void save(upNext)}>{JOB_STATUS_LABEL[upNext]}</button>
                      )}
                      {!open.isNew && <button type="button" className="calm-btn" disabled={busy || !!problem || unchanged} onClick={() => void save()}>Lưu thay đổi</button>}
                    </div>
                    {!open.isNew && status === "DESTROYED" && !canComplete(form.certificateUrl) && <p className="web-muted">Dán đường dẫn giấy chứng nhận để chuyển sang “Hoàn tất”.</p>}
                    {!open.isNew && status && (
                      <div className="web-actions" role="group" aria-label="Đổi trạng thái khác">
                        {JOB_STATUS_ORDER.filter((s) => s !== status && s !== upNext && (s !== "COMPLETED" || canComplete(form.certificateUrl))).map((s) => (
                          <button key={s} type="button" className="calm-btn calm-btn--sm" disabled={busy || !!problem} onClick={() => void save(s)}>{JOB_STATUS_LABEL[s]}</button>
                        ))}
                      </div>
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
