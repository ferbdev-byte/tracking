"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authFetch, getToken } from "@/lib/auth";
import { money, dateLabel, inputStyle, buttonStyle, primaryStyle, smallStyle } from "./types";
import { requestAccountingEntry } from "./AccountingShell";
import { StateBlock } from "../calm/StateBlock";
import { Chip } from "../calm/Chip";
import {
  ACCEPT, DOC_KINDS, NO_FILTERS, docKindLabel, expiryWord, fileStates, guessKind, kindLabel, libraryQuery, opensInBrowser, precheck, sizeLabel, uploadSummary,
  PAPER_FIELDS, PAPER_KINDS, paperSavedText, surePapers,
  type DocKind, type LibraryFilters, type LibraryItem, type PaperKind, type ReadPaper,
} from "./documentInboxLogic";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Record_ = { id: string; title: string; party: string; amount: string; date: string };
type Party = { id: string; name: string };

async function call(path: string, init: RequestInit = {}, base = "/api/v1/accounting") {
  const token = getToken();
  const res = await authFetch(`${API}${base}${path}`, init);
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data.error || "Chưa xử lý được. Tải lại để kiểm tra."), { status: res.status });
  return data;
}

/** Open a stored file: the tab first (a tab opened after waiting for the network is blocked as a pop-up), then the file in it. */
async function showFile(path: string, name: string, inBrowser: boolean) {
  const tab = inBrowser ? window.open("", "_blank") : null;
  try {
    const res = await authFetch(`${API}${path}`);
    if (!res.ok) throw Error((await res.json().catch(() => ({}))).error || "Chưa mở được tệp.");
    const url = URL.createObjectURL(await res.blob());
    if (tab) tab.location.href = url;
    else { const a = document.createElement("a"); a.href = url; a.download = name; a.click(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { tab?.close(); throw e; }
}

/** Choose the record a file belongs to: records still missing a receipt first, or search this month's records. */
function LinkPicker({ file, onClose, onLinked }: { file: { id: string; name: string }; onClose: () => void; onLinked: (msg: string) => void }) {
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
 * Tải bộ hồ sơ (bước 3): the papers of a filter as one ZIP with a table of contents (00-MUC-LUC.csv). The server checks the
 * size first (at most 200 files, 80 MB) and logs who took which bundle; this only saves the file it sends.
 */
export async function downloadBundle(query: string) {
  const res = await authFetch(`${API}/api/v1/accounting/library/bundle${query}`);
  if (!res.ok) throw Error((await res.json().catch(() => ({}))).error || "Chưa tải được bộ hồ sơ.");
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") || "")?.[1] || "bo-ho-so.zip";
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Pick one of the company's partners (UBND xã, nơi xử lý…) by typing part of its name; "Bỏ chọn" clears it. */
export function PartySelect({ value, onChange, label }: { value: Party | null; onChange: (p: Party | null) => void; label: string }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Party[]>([]);
  useEffect(() => {
    if (value || !open) return;
    const t = setTimeout(() => {
      call(`/parties?limit=20&q=${encodeURIComponent(q.trim())}`).then((d) => setOptions(d.data || [])).catch(() => setOptions([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q, value, open]);
  if (value)
    return (
      <span className="flex flex-wrap items-center gap-2">
        <Chip tone="ok">{value.name}</Chip>
        <button type="button" className={smallStyle} onClick={() => { onChange(null); setQ(""); }} aria-label={`Bỏ chọn ${value.name}`}>Bỏ chọn</button>
      </span>
    );
  return (
    <span className="block">
      <input className={inputStyle} value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 200)}
        placeholder="Gõ vài chữ của tên rồi bấm chọn" aria-label={label} />
      {open && options.length > 0 && (
        <span className="flex flex-wrap gap-1 pt-1">
          {options.slice(0, 6).map((p) => <button key={p.id} type="button" className={smallStyle} onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange({ id: p.id, name: p.name }); setOpen(false); }}>{p.name}</button>)}
        </span>
      )}
      {/* a typed name is not kept: only a chosen partner is (it was silently dropped before) */}
      {q.trim() && (
        <span className="acct-hint block">
          {options.length > 0 ? "Bấm một tên trong danh sách để chọn. Chữ vừa gõ không được lưu nếu chưa bấm chọn." : `Chưa có “${q.trim()}” trong danh sách đối tác nên chưa chọn được. Để trống thì lưu là không có đối tác.`}
        </span>
      )}
    </span>
  );
}

/** Change what a stored file says about itself: kind, partner, date on the paper, note. Never the file itself. */
function DescribeForm({ item, onClose, onSaved }: { item: LibraryItem; onClose: () => void; onSaved: (msg: string) => void }) {
  const [kind, setKind] = useState<DocKind>(item.kind ?? "OTHER");
  const [party, setParty] = useState<Party | null>(item.partyId ? { id: item.partyId, name: item.partyName || "Đối tác" } : null);
  const [docDate, setDocDate] = useState(item.docDate ?? "");
  const [note, setNote] = useState(item.note ?? "");
  const [contractId, setContractId] = useState(item.contractId ?? "");
  const [expiresAt, setExpiresAt] = useState(item.expiresAt ?? "");
  const [contracts, setContracts] = useState<{ id: string; code: string; partyId: string; partyName: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { call("/contracts").then((d) => setContracts(d.data || [])).catch(() => setContracts([])); }, []);
  const choices = contracts.filter((c) => !party || c.partyId === party.id || c.id === contractId);
  async function save() {
    setBusy(true); setError("");
    try {
      const out = await call(`/files/${item.id}`, { method: "PATCH", body: JSON.stringify({ kind, partyId: party?.id ?? "", docDate, note, contractId, expiresAt }) });
      onSaved(out.already ? `“${item.name}”: không có gì thay đổi.` : `Đã lưu thông tin “${item.name}”.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Chưa lưu được."); } finally { setBusy(false); }
  }
  return (
    <div className="acct-card space-y-2" role="dialog" aria-label={`Thông tin ${item.name}`}>
      <strong className="acct-strong">Thông tin “{item.name}”</strong>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="acct-label">Loại tài liệu
          <select className={inputStyle} value={kind} onChange={(e) => setKind(e.target.value as DocKind)}>{DOC_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>
        </label>
        <label className="acct-label">Ngày trên giấy
          <input type="date" className={inputStyle} value={docDate} onChange={(e) => setDocDate(e.target.value)} />
        </label>
        <div className="acct-label">Đối tác<PartySelect value={party} onChange={setParty} label="Đối tác của tài liệu" /></div>
        <label className="acct-label">Ghi chú
          <input className={inputStyle} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: HĐ số 12, đợt 1" />
        </label>
        <label className="acct-label">Hợp đồng
          <select className={inputStyle} value={contractId} onChange={(e) => setContractId(e.target.value)}>
            <option value="">Không thuộc hợp đồng nào</option>
            {choices.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.partyName}</option>)}
          </select>
        </label>
        <label className="acct-label">Ngày hết hạn (giấy phép, bảo lãnh…)
          <input type="date" className={inputStyle} value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        </label>
      </div>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryStyle} disabled={busy} onClick={() => void save()}>{busy ? "Đang lưu…" : "Lưu thông tin"}</button>
        <button type="button" className={buttonStyle} onClick={onClose}>Đóng</button>
      </div>
    </div>
  );
}

const PAPERS = "/api/v1/papers";

/** One paper the machine read: its pages, the kind and the fields as read (yellow: the machine is unsure), and "Đúng, lưu". */
function PaperRow({ paper, busy, onOpen, onSave }: { paper: ReadPaper; busy: boolean; onOpen: (path: string) => void; onSave: (kind: PaperKind, fields: ReadPaper["fields"]) => void }) {
  const [kind, setKind] = useState<PaperKind>(paper.kind);
  const [fields, setFields] = useState(paper.fields);
  const name = [PAPER_KINDS.find((k) => k.id === paper.kind)?.label, paper.fields.number ? `số ${paper.fields.number}` : ""].filter(Boolean).join(" ");
  return (
    <li className="space-y-2 py-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="acct-label">Loại giấy
          <select className={inputStyle} value={kind} onChange={(e) => setKind(e.target.value as PaperKind)}>{PAPER_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>
        </label>
        {paper.pages.map((path, i) => <button key={path} type="button" className={smallStyle} onClick={() => onOpen(path)} aria-label={`Mở ảnh trang ${i + 1}: ${name}`}>Mở trang {i + 1}</button>)}
        {paper.sentBy && <span className="acct-caption">Người gửi: {paper.sentBy}</span>}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {PAPER_FIELDS.map((f) => {
          const unsure = paper.unsure.includes(f.id);
          return (
            <label key={f.id} className="acct-label">
              <span className="flex flex-wrap items-center gap-1">{f.label}{unsure && <Chip tone="warn">Máy chưa chắc</Chip>}</span>
              <input className={inputStyle} value={fields[f.id] ?? ""} onChange={(e) => setFields((v) => ({ ...v, [f.id]: e.target.value }))}
                style={unsure ? { background: "var(--calm-warning-tint)" } : undefined} />
            </label>
          );
        })}
      </div>
      {paper.match && <p className="acct-caption">Dòng ACB cùng số tiền: {paper.match.text}. Lưu thì ghép giấy với dòng này nếu số tiền vẫn khớp.</p>}
      <button type="button" className={primaryStyle} disabled={busy} onClick={() => onSave(kind, fields)} aria-label={`Đúng, lưu: ${name}`}>Đúng, lưu</button>
    </li>
  );
}

/**
 * Giấy tờ máy đã đọc (B252b): papers văn phòng or kế toán scanned with Chụp giấy tờ on the phone, read by the machine and
 * waiting for kế toán. Their pages are already files in this Kho tài liệu. "Đúng, lưu" saves the kind and fields as kế toán
 * left them, describes those files and pairs the ACB line shown when it still fits; "Đúng hết" saves only the papers with no
 * yellow field. Nothing waiting, an older server (404) or a role that may not see them (403): no box at all.
 * B257: Cần xử lý opens this same box in its queue row (one write path for papers).
 */
export function PapersToConfirm({ onSaved }: { onSaved: () => void }) {
  const [list, setList] = useState<ReadPaper[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  // promise callbacks, as for /documents/missing above: the state is set after the answer, never inside the effect itself
  const load = useCallback(() => call("", {}, PAPERS)
    .then((d) => setList(Array.isArray(d.data) ? d.data : []))
    .catch((e) => {
      setList((old) => old ?? []);
      if (![403, 404].includes((e as { status?: number }).status ?? 0)) setError(e instanceof Error ? e.message : "Chưa tải được giấy tờ máy đã đọc.");
    }), []);
  useEffect(() => { void load(); }, [load]);
  async function run(job: () => Promise<string>) {
    setBusy(true); setError(""); setNotice("");
    let text = "";
    try { text = await job(); onSaved(); }
    catch (e) { setError(e instanceof Error ? e.message : "Chưa lưu được."); }
    // the list is loaded again before the notice and the buttons: a paper just saved never shows as still waiting
    finally { await load(); setNotice(text); setBusy(false); }
  }
  const open = (path: string) => void showFile(path, "trang-giay-to.jpg", true).catch((e) => setError(e instanceof Error ? e.message : "Chưa mở được ảnh."));
  if (!list?.length && !notice && !error) return null;
  const sure = surePapers(list ?? []);
  return (
    <div className="acct-card space-y-2" role="region" aria-labelledby="papers-read-title">
      <h3 id="papers-read-title" className="acct-strong">{list?.length ? `${list.length} giấy tờ máy đã đọc chờ xác nhận` : "Giấy tờ máy đã đọc"}</h3>
      <p className="acct-caption">Ô vàng là máy chưa chắc: mở ảnh xem, sai thì sửa. Đúng thì bấm “Đúng, lưu”.</p>
      {notice && <p role="status" className="acct-notice">{notice}</p>}
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {sure.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={buttonStyle} disabled={busy}
            onClick={() => void run(async () => `Đã lưu ${(await call("/confirm", { method: "POST", body: JSON.stringify({ ids: sure.map((p) => p.id) }) }, PAPERS)).saved} tờ vào hồ sơ.`)}>Đúng hết ({sure.length} tờ)</button>
          <span className="acct-caption">Chỉ lưu các tờ không có ô vàng, không ghép dòng ACB.</span>
        </div>
      )}
      {!!list?.length && (
        <ul className="acct-list">
          {list.map((p) => (
            <PaperRow key={p.id} paper={p} busy={busy} onOpen={open}
              onSave={(kind, fields) => void run(async () => paperSavedText(await call(`/${p.id}/confirm`, { method: "POST", body: JSON.stringify({ kind, fields, lineId: p.match?.lineId }) }, PAPERS)))} />
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Kho tài liệu (DAC-TA-WEB-CAP-CAO.md, bước 1; built on the Giai đoạn 4 hộp chứng từ chờ gắn): every paper of the company in
 * one place — contracts, acceptance records, hazardous-waste forms, weigh tickets, invoices, permits — with or without a money
 * record, plus the receipts uploaded straight onto records. Find it by status, kind, partner, month, words or amount; open it,
 * describe it, or attach it to a record. Each file is stored once in the company's database.
 */
export default function DocumentInbox() {
  const router = useRouter();
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState<LibraryFilters>(NO_FILTERS);
  // "Giấy tờ sắp hết hạn" on Hôm nay opens this page with ?expiring=1 (read after mounting: the server render has no URL)
  useEffect(() => { if (new URLSearchParams(window.location.search).get("expiring") === "1") setFilters((f) => ({ ...f, expiring: true })); }, []);
  const [words, setWords] = useState("");
  const [filterParty, setFilterParty] = useState<Party | null>(null);
  const [upKind, setUpKind] = useState<"" | DocKind>("");
  const [upParty, setUpParty] = useState<Party | null>(null);
  const [upDate, setUpDate] = useState("");
  const [upNote, setUpNote] = useState("");
  const [upExpires, setUpExpires] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [linking, setLinking] = useState<LibraryItem | null>(null);
  const [editing, setEditing] = useState<LibraryItem | null>(null);
  const [bundleYear, setBundleYear] = useState(new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 4));
  async function takeBundle(query: string) {
    setBusy(true); setError(""); setNotice("");
    try { await downloadBundle(query); setNotice("Đã tải bộ hồ sơ. Mục lục nằm trong tệp 00-MUC-LUC.csv."); }
    catch (e) { setError(e instanceof Error ? e.message : "Chưa tải được bộ hồ sơ."); } finally { setBusy(false); }
  }
  const load = useCallback(async (f: LibraryFilters, p: number) => {
    try {
      const d = await call(`/library${libraryQuery(f, p)}`);
      setItems((old) => (p === 0 || !old ? d.data : [...old, ...d.data]));
      setHasMore(!!d.hasMore);
    } catch (e) { setItems((old) => old ?? []); setError(e instanceof Error ? e.message : "Chưa tải được kho tài liệu."); }
  }, []);
  useEffect(() => { setPage(0); void load(filters, 0); }, [filters, load]);
  useEffect(() => { const t = setTimeout(() => setFilters((f) => (f.q === words ? f : { ...f, q: words })), 300); return () => clearTimeout(t); }, [words]);
  const reload = () => { setPage(0); void load(filters, 0); };

  async function upload(list: FileList) {
    setBusy(true); setError(""); setNotice("");
    const results: { name: string; ok: boolean; already?: boolean; error?: string }[] = [];
    for (const f of Array.from(list).slice(0, 10)) {
      const problem = precheck(f);
      if (problem) { results.push({ name: f.name, ok: false, error: problem }); continue; }
      try {
        const body = new FormData();
        body.append("kind", upKind || guessKind(f.name));
        if (upParty) body.append("partyId", upParty.id);
        if (upDate) body.append("docDate", upDate);
        if (upNote.trim()) body.append("note", upNote.trim());
        if (upExpires) body.append("expiresAt", upExpires);
        body.append("file", f);
        const r = await call("/files", { method: "POST", body });
        results.push({ name: f.name, ok: true, already: r.already });
      } catch (e) { results.push({ name: f.name, ok: false, error: e instanceof Error ? e.message : "Chưa lưu được." }); }
    }
    const s = uploadSummary(results);
    setNotice(s.text + (results.some((r) => r.already) ? ". Tệp đã có giữ nguyên thông tin cũ; bấm “Sửa thông tin” nếu cần." : ""));
    if (s.failed.length) setError(s.failed.map((x) => x.error).join(" "));
    setBusy(false);
    reload();
  }
  async function open(f: LibraryItem) {
    try { await showFile(`/api/v1/accounting/${f.origin === "FILE" ? "files" : "documents"}/${f.id}`, f.name, opensInBrowser(f.mime)); }
    catch (e) { setError(e instanceof Error ? e.message : "Chưa mở được tệp."); }
  }
  const set = (patch: Partial<LibraryFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const filtered = filters.status !== "all" || !!filters.kind || !!filters.partyId || !!filters.month || !!filters.q || !!filters.expiring;
  const todayVN = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

  return (
    <section className="acct-card space-y-3" aria-labelledby="inbox-title">
      <h2 id="inbox-title" className="acct-h3">Kho tài liệu</h2>
      <p className="acct-muted text-sm leading-6">Mọi giấy tờ để ở đây: hợp đồng, biên bản nghiệm thu, chứng từ chất thải nguy hại, phiếu cân, hóa đơn, giấy phép… Có hay chưa có khoản thu chi đều lưu được; cần thì lọc theo xã, loại giấy, tháng hoặc số tiền rồi mở ra. Mỗi tệp chỉ lưu một lần; một tệp gắn được nhiều hồ sơ.</p>
      <PapersToConfirm onSaved={reload} />

      <div className="space-y-2">
        <label className="acct-label">Thêm tài liệu (ảnh JPG/PNG, PDF, Excel .xlsx, Word .docx; tối đa 5 MB mỗi tệp)
          <input aria-label="Thêm tài liệu vào kho" type="file" multiple accept={ACCEPT} disabled={busy} className={`${inputStyle} py-2`} onChange={(e) => { if (e.target.files?.length) void upload(e.target.files); e.target.value = ""; }} />
        </label>
        <details>
          <summary className="acct-caption cursor-pointer">Thêm chi tiết cho tệp sắp tải (loại, đối tác, ngày, ghi chú)</summary>
          <div className="grid gap-2 pt-2 sm:grid-cols-2">
            <label className="acct-label">Loại tài liệu
              <select className={inputStyle} value={upKind} onChange={(e) => setUpKind(e.target.value as "" | DocKind)}>
                <option value="">Tự đoán theo tên tệp</option>
                {DOC_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
            </label>
            <label className="acct-label">Ngày trên giấy
              <input type="date" className={inputStyle} value={upDate} onChange={(e) => setUpDate(e.target.value)} />
            </label>
            <div className="acct-label">Đối tác<PartySelect value={upParty} onChange={setUpParty} label="Đối tác cho tệp sắp tải" /></div>
            <label className="acct-label">Ghi chú
              <input className={inputStyle} value={upNote} maxLength={500} onChange={(e) => setUpNote(e.target.value)} placeholder="Ví dụ: HĐ số 12, đợt 1" />
            </label>
            <label className="acct-label">Ngày hết hạn (giấy phép, bảo lãnh…)
              <input type="date" className={inputStyle} value={upExpires} onChange={(e) => setUpExpires(e.target.value)} />
            </label>
          </div>
        </details>
      </div>
      {notice && <p role="status" className="acct-notice">{notice}</p>}
      {error && <p role="alert" className="acct-alert">{error}</p>}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5" role="search" aria-label="Lọc kho tài liệu">
        <label className="acct-label">Tình trạng
          <select className={inputStyle} value={filters.status} onChange={(e) => set({ status: e.target.value as LibraryFilters["status"] })}>
            <option value="all">Tất cả</option><option value="waiting">Chưa gắn khoản thu chi</option><option value="linked">Đã gắn khoản thu chi</option>
          </select>
        </label>
        <label className="acct-label">Loại
          <select className={inputStyle} value={filters.kind} onChange={(e) => set({ kind: e.target.value })}>
            <option value="">Tất cả</option>{DOC_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </label>
        <label className="acct-label">Tháng
          <input type="month" className={inputStyle} value={filters.month} onChange={(e) => set({ month: e.target.value })} />
        </label>
        <div className="acct-label">Đối tác<PartySelect value={filterParty} onChange={(p) => { setFilterParty(p); set({ partyId: p?.id ?? "" }); }} label="Lọc theo đối tác" /></div>
        <label className="acct-label">Tìm
          <input className={inputStyle} value={words} onChange={(e) => setWords(e.target.value)} placeholder="Tên tệp, ghi chú, số tiền" aria-label="Tìm tài liệu" />
        </label>
      </div>

      <label className="acct-check"><input type="checkbox" checked={!!filters.expiring} onChange={(e) => set({ expiring: e.target.checked })} /> Chỉ giấy tờ sắp hết hạn (30 ngày) hoặc đã hết hạn</label>
      <div className="flex flex-wrap items-end gap-2" aria-label="Tải bộ hồ sơ">
        <button type="button" className={buttonStyle} disabled={busy || !items?.length} onClick={() => void takeBundle(libraryQuery(filters))}>Tải bộ hồ sơ đang lọc</button>
        <label className="acct-label">Năm
          <input type="number" min={2000} max={2100} className={inputStyle} style={{ width: 96 }} value={bundleYear} onChange={(e) => setBundleYear(e.target.value)} />
        </label>
        <button type="button" className={buttonStyle} disabled={busy || !/^\d{4}$/.test(bundleYear)} onClick={() => void takeBundle(`?year=${bundleYear}`)}>Tải cả năm</button>
        <span className="acct-caption">Một tệp nén có mục lục; tối đa 200 tệp, 80 MB mỗi lần. Mỗi lần tải đều được ghi lại.</span>
      </div>

      {linking && <LinkPicker file={linking} onClose={() => setLinking(null)} onLinked={(msg) => { setNotice(msg); setLinking(null); reload(); }} />}
      {editing && <DescribeForm item={editing} onClose={() => setEditing(null)} onSaved={(msg) => { setNotice(msg); setEditing(null); reload(); }} />}
      {items === null ? <StateBlock kind="loading" title="Đang tải kho tài liệu…" lines={2} />
        : items.length === 0 ? <p className="acct-caption">{filtered ? "Không có tài liệu nào khớp bộ lọc." : "Chưa có tài liệu nào."}</p>
        : (
          <div className="acct-table-wrap">
            <table className="acct-table">
              <thead><tr>{["Tài liệu", "Loại", "Đối tác · ngày", "Người tải · lúc", "Trạng thái", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {items.map((f) => (
                  <tr key={`${f.origin}-${f.id}`}>
                    <td>{f.name}<div className="acct-caption">{kindLabel(f.mime)} · {sizeLabel(f.size)}{f.source === "MOBILE" ? " · từ điện thoại" : ""}</div>{f.note && <div className="acct-caption">{f.note}</div>}</td>
                    <td>{docKindLabel(f.kind)}</td>
                    <td>{f.partyName || "—"}<div className="acct-caption">{f.docDate ? dateLabel(f.docDate) : ""}</div>{f.contractCode && <div className="acct-caption">HĐ {f.contractCode}</div>}{expiryWord(f.expiresAt, todayVN) && <div><Chip tone={expiryWord(f.expiresAt, todayVN)!.tone}>{expiryWord(f.expiresAt, todayVN)!.label}</Chip></div>}</td>
                    <td className="whitespace-nowrap">{f.uploadedByName || "—"}<div className="acct-caption">{new Date(f.createdAt).toLocaleString("vi-VN")}</div></td>
                    <td>
                      <div className="flex flex-wrap gap-1">{fileStates(f).map((st) => <Chip key={st.label} tone={st.done ? "ok" : "mute"}>{st.label}</Chip>)}</div>
                      {f.links.map((l) => <div key={l.entryId}><button type="button" className="acct-link" onClick={() => { requestAccountingEntry(l.entryId); router.push("/accounting"); }}>{l.title} · {money(l.amount)}</button></div>)}
                    </td>
                    <td className="whitespace-nowrap">
                      <button type="button" className={buttonStyle} onClick={() => void open(f)}>Mở</button>{" "}
                      {f.origin === "FILE" && <>
                        <button type="button" className={buttonStyle} onClick={() => { setLinking(null); setEditing(f); }}>Sửa thông tin</button>{" "}
                        <button type="button" className={primaryStyle} onClick={() => { setEditing(null); setLinking(f); }}>Gắn vào hồ sơ</button>
                      </>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      {hasMore && <button type="button" className={buttonStyle} onClick={() => { const p = page + 1; setPage(p); void load(filters, p); }}>Xem thêm</button>}
      <p className="acct-caption">Tệp lưu riêng tư trong database của công ty; chỉ kế toán và chủ công ty xem được. Mỗi lần mở tệp đều được ghi lại. Google Drive, Google Docs: chưa kết nối, chưa lưu bản sao nào lên Google. Sao lưu offline (ổ SSD) chưa có xác nhận nên chưa ghi là đã sao lưu.</p>
    </section>
  );
}
