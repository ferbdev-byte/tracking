"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authFetch, getToken } from "@/lib/auth";
import { money, dateLabel, inputStyle, buttonStyle, primaryStyle } from "./types";
import { requestAccountingEntry } from "./AccountingShell";
import { StateBlock } from "../calm/StateBlock";
import { Chip } from "../calm/Chip";
import { ACCEPT, fileStates, InboxFile, kindLabel, precheck, sizeLabel, uploadSummary } from "./documentInboxLogic";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Record_ = { id: string; title: string; party: string; amount: string; date: string };

async function call(path: string, init: RequestInit = {}) {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/accounting${path}`, init);
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || "Chưa xử lý được. Tải lại để kiểm tra.");
  return data;
}

/** Choose the record a file belongs to: records still missing a receipt first, or search this month's records. */
function LinkPicker({ file, onClose, onLinked }: { file: InboxFile; onClose: () => void; onLinked: (msg: string) => void }) {
  const [missing, setMissing] = useState<Record_[] | null>(null);
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<Record_[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { call("/documents/missing").then((d) => setMissing(d.data)).catch(() => setMissing([])); }, []);
  useEffect(() => {
    if (!search.trim()) { setFound(null); return; }
    const month = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 7);
    const t = setTimeout(() => {
      call(`/entries?month=${month}&module=overview&filter=ALL&page=0&search=${encodeURIComponent(search.trim())}`)
        .then((d) => setFound(d.data.filter((e: any) => e.status !== "CANCELLED")))
        .catch(() => setFound([]));
    }, 300);
    return () => clearTimeout(t);
  }, [search]);
  async function link(r: Record_) {
    setBusy(r.id); setError("");
    try {
      const view = await call(`/entries/${r.id}`);
      const out = await call(`/files/${file.id}/link`, { method: "POST", body: JSON.stringify({ entryId: r.id, version: view.entry.version }) });
      onLinked(out.already ? `“${file.name}” đã gắn với “${r.title}” từ trước.` : `Đã gắn “${file.name}” vào hồ sơ “${r.title}”.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Chưa gắn được."); } finally { setBusy(""); }
  }
  const rows = found ?? missing;
  return (
    <div className="acct-card space-y-2" role="dialog" aria-label={`Gắn ${file.name} vào hồ sơ`}>
      <div className="flex flex-wrap items-center gap-3">
        <strong className="acct-strong">Gắn “{file.name}” vào hồ sơ</strong>
        <button type="button" className={buttonStyle} onClick={onClose}>Đóng</button>
      </div>
      <input className={inputStyle} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm hồ sơ tháng này theo nội dung hoặc người" aria-label="Tìm hồ sơ" />
      <p className="acct-caption">{found ? `Kết quả tìm trong tháng này (${found.length})` : "Hồ sơ đang thiếu chứng từ"}</p>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {rows === null ? <StateBlock kind="loading" title="Đang tải hồ sơ…" lines={2} />
        : !rows.length ? <p className="acct-caption">Không có hồ sơ phù hợp.</p>
        : (
          <ul className="acct-list text-sm">
            {rows.slice(0, 20).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-1">
                <span className="flex-1">{r.title} · {r.party} · {money(r.amount)}{r.date ? ` · ${dateLabel(String(r.date).slice(0, 10))}` : ""}</span>
                <button type="button" className={primaryStyle} disabled={!!busy} onClick={() => void link(r)}>{busy === r.id ? "Đang gắn…" : "Gắn vào hồ sơ này"}</button>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}

/**
 * Hộp chứng từ chờ gắn (Giai đoạn 4): drop receipts, invoices, Excel or Word files here first and attach them to records later.
 * Each file is stored once in the company's database; one file can belong to several records without a second copy.
 */
export default function DocumentInbox() {
  const router = useRouter();
  const [files, setFiles] = useState<InboxFile[] | null>(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [linking, setLinking] = useState<InboxFile | null>(null);
  const load = useCallback(async () => {
    try { setFiles((await call(`/files${all ? "?status=all" : ""}`)).data); } catch (e) { setFiles([]); setError(e instanceof Error ? e.message : "Chưa tải được hộp chứng từ."); }
  }, [all]);
  useEffect(() => { void load(); }, [load]);

  async function upload(list: FileList) {
    setBusy(true); setError(""); setNotice("");
    const results: { name: string; ok: boolean; already?: boolean; error?: string }[] = [];
    for (const f of Array.from(list).slice(0, 10)) {
      const problem = precheck(f);
      if (problem) { results.push({ name: f.name, ok: false, error: problem }); continue; }
      try {
        const body = new FormData();
        body.append("file", f);
        const r = await call("/files", { method: "POST", body });
        results.push({ name: f.name, ok: true, already: r.already });
      } catch (e) { results.push({ name: f.name, ok: false, error: e instanceof Error ? e.message : "Chưa lưu được." }); }
    }
    const s = uploadSummary(results);
    setNotice(s.text);
    if (s.failed.length) setError(s.failed.map((x) => x.error).join(" "));
    setBusy(false);
    await load();
  }
  async function open(f: InboxFile) {
    try {
      const res = await authFetch(`${API}/api/v1/accounting/files/${f.id}`);
      if (!res.ok) throw Error((await res.json().catch(() => ({}))).error || "Chưa mở được tệp.");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url; a.download = f.name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { setError(e instanceof Error ? e.message : "Chưa mở được tệp."); }
  }

  return (
    <section className="acct-card space-y-3" aria-labelledby="inbox-title">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="inbox-title" className="acct-h3 flex-1">Hộp chứng từ chờ gắn</h2>
        <label className="acct-check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Xem cả tệp đã gắn</label>
      </div>
      <p className="acct-muted text-sm leading-6">Có hóa đơn, biên nhận, bảng kê Excel hay hợp đồng Word mà chưa biết thuộc hồ sơ nào? Tải lên đây trước, gắn vào hồ sơ sau. Ảnh chụp từ điện thoại bằng “Lưu chờ gắn sau” cũng nằm ở đây. Mỗi tệp chỉ lưu một lần; một tệp gắn được nhiều hồ sơ.</p>
      <label className="acct-label">Thêm tệp (ảnh JPG/PNG, PDF, Excel .xlsx, Word .docx; tối đa 5 MB mỗi tệp)
        <input aria-label="Thêm tệp vào hộp chứng từ" type="file" multiple accept={ACCEPT} disabled={busy} className={`${inputStyle} py-2`} onChange={(e) => { if (e.target.files?.length) void upload(e.target.files); e.target.value = ""; }} />
      </label>
      {notice && <p role="status" className="acct-notice">{notice}</p>}
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {linking && <LinkPicker file={linking} onClose={() => setLinking(null)} onLinked={(msg) => { setNotice(msg); setLinking(null); void load(); }} />}
      {files === null ? <StateBlock kind="loading" title="Đang tải hộp chứng từ…" lines={2} />
        : files.length === 0 ? <p className="acct-caption">{all ? "Chưa có tệp nào." : "Không có tệp nào đang chờ gắn."}</p>
        : (
          <div className="acct-table-wrap">
            <table className="acct-table">
              <thead><tr>{["Tệp", "Loại", "Người tải · lúc", "Trạng thái", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {files.map((f) => (
                  <tr key={f.id}>
                    <td>{f.name}<div className="acct-caption">{sizeLabel(f.size)}{f.source === "MOBILE" ? " · từ điện thoại" : ""}</div></td>
                    <td>{kindLabel(f.mime)}</td>
                    <td className="whitespace-nowrap">{f.uploadedByName}<div className="acct-caption">{new Date(f.createdAt).toLocaleString("vi-VN")}</div></td>
                    <td>
                      <div className="flex flex-wrap gap-1">{fileStates(f).map((st) => <Chip key={st.label} tone={st.done ? "ok" : "mute"}>{st.label}</Chip>)}</div>
                      {f.links.map((l) => <div key={l.entryId}><button type="button" className="acct-link" onClick={() => { requestAccountingEntry(l.entryId); router.push("/accounting"); }}>{l.title}</button></div>)}
                    </td>
                    <td className="whitespace-nowrap">
                      <button type="button" className={buttonStyle} onClick={() => void open(f)}>Mở</button>{" "}
                      <button type="button" className={primaryStyle} onClick={() => setLinking(f)}>Gắn vào hồ sơ</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      <p className="acct-caption">Tệp lưu riêng tư trong database của công ty; chỉ Kế toán và SUPER_ADMIN xem được. Google Drive, Google Docs: chưa kết nối, chưa lưu bản sao nào lên Google. Sao lưu offline (ổ SSD) chưa có xác nhận nên chưa ghi là đã sao lưu.</p>
    </section>
  );
}
