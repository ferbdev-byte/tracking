"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authFetch, getToken } from "@/lib/auth";
import { money, dateLabel, today, inputStyle, buttonStyle, primaryStyle, smallStyle } from "./types";
import { requestAccountingEntry } from "./AccountingShell";
import { StateBlock } from "../calm/StateBlock";
import { Chip } from "../calm/Chip";
import { PartySelect, downloadBundle } from "./DocumentInbox";
import { groupDigits, digitsOnly } from "./entryForm";
import { ACCEPT, docKindLabel, guessKind, opensInBrowser, precheck, type LibraryItem } from "./documentInboxLogic";
import { type Contract, type ContractDraft, contractBody, contractProblem, contractState, draftOf, emptyContract, stillToCollect, tonnes } from "./contractLogic";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type EntryRow = { id: string; kind: string; title: string; party: string; amount: string; date: string; status: string; version: number };

async function call(path: string, init: RequestInit = {}) {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/accounting${path}`, init);
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || "Chưa xử lý được. Tải lại để kiểm tra.");
  return data;
}
const newId = () => crypto.randomUUID();

/** One screen: partner, number, price per tonne, date; the rest under "Thêm chi tiết". */
function ContractForm({ draft, setDraft, busy }: { draft: ContractDraft; setDraft: (d: ContractDraft) => void; busy: boolean }) {
  const set = (patch: Partial<ContractDraft>) => setDraft({ ...draft, ...patch });
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="acct-label">Đối tác
          <PartySelect value={draft.partyId ? { id: draft.partyId, name: draft.partyName } : null} onChange={(p) => set({ partyId: p?.id ?? "", partyName: p?.name ?? "" })} label="Đối tác của hợp đồng" />
        </div>
        <label className="acct-label">Số hợp đồng
          <input className={inputStyle} value={draft.code} maxLength={60} disabled={busy} onChange={(e) => set({ code: e.target.value })} placeholder="Ví dụ: 12/2026/HĐ-DV" />
        </label>
        <label className="acct-label">Đơn giá mỗi tấn (VND)
          <input className={inputStyle} inputMode="numeric" value={groupDigits(draft.unitPrice)} maxLength={20} disabled={busy} onChange={(e) => set({ unitPrice: digitsOnly(e.target.value) })} placeholder="43.900.000" />
        </label>
        <label className="acct-label">Ngày ký
          <input type="date" className={inputStyle} value={draft.signedDate} disabled={busy} onChange={(e) => set({ signedDate: e.target.value })} />
        </label>
      </div>
      <details>
        <summary className="acct-caption cursor-pointer">Thêm chi tiết (tên, ngày hết hạn, khối lượng, giá trị, VAT, ghi chú)</summary>
        <div className="grid gap-2 pt-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="acct-label">Tên hợp đồng
            <input className={inputStyle} value={draft.title} maxLength={200} disabled={busy} onChange={(e) => set({ title: e.target.value })} placeholder="Thu gom bao gói thuốc BVTV 2026" />
          </label>
          <label className="acct-label">Ngày hết hạn
            <input type="date" className={inputStyle} value={draft.endDate} disabled={busy} onChange={(e) => set({ endDate: e.target.value })} />
          </label>
          <label className="acct-label">Khối lượng tối đa (kg)
            <input className={inputStyle} inputMode="numeric" value={groupDigits(draft.maxKg)} maxLength={20} disabled={busy} onChange={(e) => set({ maxKg: digitsOnly(e.target.value) })} placeholder="9.000" />
          </label>
          <label className="acct-label">Giá trị hợp đồng (VND)
            <input className={inputStyle} inputMode="numeric" value={groupDigits(draft.value)} maxLength={20} disabled={busy} onChange={(e) => set({ value: digitsOnly(e.target.value) })} placeholder="395.000.000" />
          </label>
          <label className="acct-check"><input type="checkbox" checked={draft.vatIncluded} disabled={busy} onChange={(e) => set({ vatIncluded: e.target.checked })} /> Đơn giá đã gồm VAT</label>
          <label className="acct-label sm:col-span-2 lg:col-span-3">Ghi chú
            <input className={inputStyle} value={draft.note} maxLength={1000} disabled={busy} onChange={(e) => set({ note: e.target.value })} />
          </label>
        </div>
      </details>
    </div>
  );
}

/** Find this month's money records by words and attach one to the contract (a label: the money does not change). */
function EntryLinker({ contract, onLinked }: { contract: Contract; onLinked: (msg: string) => void }) {
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<EntryRow[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!search.trim()) { setFound(null); return; }
    const month = today().slice(0, 7);
    const t = setTimeout(() => {
      call(`/entries?month=${month}&module=overview&filter=ALL&page=0&search=${encodeURIComponent(search.trim())}`)
        .then((d) => setFound(d.data.filter((e: any) => e.status !== "CANCELLED" && e.contractId !== contract.id)))
        .catch(() => setFound([]));
    }, 300);
    return () => clearTimeout(t);
  }, [search, contract.id]);
  async function link(e: EntryRow) {
    setBusy(e.id); setError("");
    try {
      const view = await call(`/entries/${e.id}`);
      await call(`/entries/${e.id}/contract`, { method: "POST", body: JSON.stringify({ version: view.entry.version, contractId: contract.id }) });
      setSearch(""); onLinked(`Đã gắn “${e.title}” vào hợp đồng ${contract.code}.`);
    } catch (err) { setError(err instanceof Error ? err.message : "Chưa gắn được."); } finally { setBusy(""); }
  }
  return (
    <div className="space-y-1">
      <input className={inputStyle} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm khoản thu chi tháng này để gắn vào hợp đồng" aria-label="Tìm khoản thu chi để gắn" />
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {found && (found.length === 0 ? <p className="acct-caption">Không có khoản phù hợp.</p> : (
        <ul className="acct-list text-sm">
          {found.slice(0, 10).map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-3 py-1">
              <span className="flex-1">{e.title} · {e.party} · {money(e.amount)} · {dateLabel(String(e.date).slice(0, 10))}</span>
              <button type="button" className={smallStyle} disabled={!!busy} onClick={() => void link(e)}>{busy === e.id ? "Đang gắn…" : "Gắn vào hợp đồng"}</button>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

/** One contract: change it, its money records, its papers (from the document store). */
function ContractDetail({ id, onChanged, onClose }: { id: string; onChanged: () => void; onClose: () => void }) {
  const router = useRouter();
  const [data, setData] = useState<{ contract: Contract; entries: EntryRow[] } | null>(null);
  const [papers, setPapers] = useState<LibraryItem[] | null>(null);
  const [draft, setDraft] = useState<ContractDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const d = await call(`/contracts/${id}`);
      setData(d); setDraft(draftOf(d.contract));
      setPapers((await call(`/library?contractId=${id}`)).data);
    } catch (e) { setError(e instanceof Error ? e.message : "Chưa tải được hợp đồng."); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  if (!data || !draft) return error ? <p role="alert" className="acct-alert">{error}</p> : <StateBlock kind="loading" title="Đang tải hợp đồng…" lines={3} />;
  const c = data.contract;
  async function save() {
    const problem = contractProblem(draft!);
    if (problem) { setError(problem); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const out = await call(`/contracts/${c.id}`, { method: "PUT", body: JSON.stringify(contractBody(draft!, c.version)) });
      setNotice(out.already ? "Không có gì thay đổi." : "Đã lưu hợp đồng. Lần sửa này được ghi vào lịch sử.");
      await load(); onChanged();
    } catch (e) { setError(e instanceof Error ? e.message : "Chưa lưu được."); } finally { setBusy(false); }
  }
  async function unlink(e: EntryRow) {
    setError("");
    try {
      const view = await call(`/entries/${e.id}`);
      await call(`/entries/${e.id}/contract`, { method: "POST", body: JSON.stringify({ version: view.entry.version, contractId: null }) });
      setNotice(`Đã bỏ “${e.title}” khỏi hợp đồng.`); await load(); onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : "Chưa bỏ được."); }
  }
  async function addPapers(list: FileList) {
    setBusy(true); setError(""); setNotice("");
    let saved = 0;
    for (const f of Array.from(list).slice(0, 10)) {
      const problem = precheck(f);
      if (problem) { setError(problem); continue; }
      try {
        const body = new FormData();
        body.append("kind", guessKind(f.name)); body.append("contractId", c.id); body.append("file", f);
        const r = await call("/files", { method: "POST", body });
        if (r.already && r.contractId !== c.id)
          await call(`/files/${r.id}`, { method: "PATCH", body: JSON.stringify({ contractId: c.id }) });
        saved++;
      } catch (e) { setError(e instanceof Error ? e.message : "Chưa lưu được tệp."); }
    }
    if (saved) setNotice(`Đã lưu ${saved} tệp vào hợp đồng ${c.code}.`);
    setBusy(false); await load(); onChanged();
  }
  async function open(f: LibraryItem) {
    const tab = opensInBrowser(f.mime) ? window.open("", "_blank") : null;
    try {
      const res = await authFetch(`${API}/api/v1/accounting/${f.origin === "FILE" ? "files" : "documents"}/${f.id}`);
      if (!res.ok) throw Error((await res.json().catch(() => ({}))).error || "Chưa mở được tệp.");
      const url = URL.createObjectURL(await res.blob());
      if (tab) tab.location.href = url;
      else { const a = document.createElement("a"); a.href = url; a.download = f.name; a.click(); }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { tab?.close(); setError(e instanceof Error ? e.message : "Chưa mở được tệp."); }
  }
  return (
    <section className="acct-card space-y-3" aria-label={`Hợp đồng ${c.code}`}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="acct-h3 flex-1">Hợp đồng {c.code} · {c.partyName}</h2>
        <Chip tone={contractState(c, today()).tone}>{contractState(c, today()).label}</Chip>
        <button type="button" className={buttonStyle} onClick={onClose}>Đóng</button>
      </div>
      <dl className="acct-dl">
        <div><dt>Đã ghi phải thu</dt><dd>{money(c.inTotal)} · đã thu {money(c.inPaid)} · còn {money(stillToCollect(c))}</dd></div>
        <div><dt>Đã ghi chi</dt><dd>{money(c.outTotal)} · đã trả {money(c.outPaid)}</dd></div>
        <div><dt>Khối lượng tối đa</dt><dd>{tonnes(c.maxKg)}</dd></div>
      </dl>
      <ContractForm draft={draft} setDraft={setDraft} busy={busy} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryStyle} disabled={busy} onClick={() => void save()}>{busy ? "Đang lưu…" : "Lưu hợp đồng"}</button>
      </div>
      {notice && <p role="status" className="acct-notice">{notice}</p>}
      {error && <p role="alert" className="acct-alert">{error}</p>}

      <h3 className="acct-strong">Khoản thu chi của hợp đồng ({data.entries.length})</h3>
      {data.entries.length === 0 ? <p className="acct-caption">Chưa gắn khoản nào.</p> : (
        <ul className="acct-list text-sm">
          {data.entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-3 py-1">
              <button type="button" className="acct-link flex-1 text-left" onClick={() => { requestAccountingEntry(e.id); router.push("/accounting"); }}>
                {e.title} · {money(e.amount)} · {dateLabel(e.date)}{e.status === "CANCELLED" ? " · đã hủy" : ""}
              </button>
              {e.status !== "CANCELLED" && <button type="button" className={smallStyle} onClick={() => void unlink(e)}>Bỏ khỏi hợp đồng</button>}
            </li>
          ))}
        </ul>
      )}
      <EntryLinker contract={c} onLinked={(msg) => { setNotice(msg); void load(); onChanged(); }} />

      <div className="flex flex-wrap items-center gap-3">
        <h3 className="acct-strong flex-1">Giấy tờ của hợp đồng ({papers?.length ?? 0})</h3>
        <button type="button" className={buttonStyle} disabled={busy || !papers?.length}
          onClick={() => { setError(""); void downloadBundle(`?contractId=${c.id}`).then(() => setNotice("Đã tải bộ hồ sơ hợp đồng. Mục lục nằm trong tệp 00-MUC-LUC.csv.")).catch((e) => setError(e instanceof Error ? e.message : "Chưa tải được bộ hồ sơ.")); }}>
          Tải bộ hồ sơ hợp đồng
        </button>
      </div>
      <label className="acct-label">Thêm giấy tờ vào hợp đồng (hợp đồng, nghiệm thu, chứng từ chất thải nguy hại, phiếu cân…)
        <input aria-label={`Thêm giấy tờ vào hợp đồng ${c.code}`} type="file" multiple accept={ACCEPT} disabled={busy} className={`${inputStyle} py-2`} onChange={(e) => { if (e.target.files?.length) void addPapers(e.target.files); e.target.value = ""; }} />
      </label>
      {papers && papers.length > 0 && (
        <ul className="acct-list text-sm">
          {papers.map((f) => (
            <li key={`${f.origin}-${f.id}`} className="flex flex-wrap items-center gap-3 py-1">
              <span className="flex-1">{f.name} · {docKindLabel(f.kind)}{f.docDate ? ` · ${dateLabel(f.docDate)}` : ""}</span>
              <button type="button" className={smallStyle} onClick={() => void open(f)}>Mở</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Hợp đồng (DAC-TA-WEB-CAP-CAO.md, bước 2): the company's contracts with each partner (UBND xã…), priced per tonne, with
 * what was recorded and actually received or paid for each, and their papers. The accountant creates and edits them; every
 * change is kept in the history (owner 07/11/2026).
 */
export default function Contracts() {
  const [rows, setRows] = useState<Contract[] | null>(null);
  const [adding, setAdding] = useState<ContractDraft | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setRows((await call("/contracts")).data); } catch (e) { setRows([]); setError(e instanceof Error ? e.message : "Chưa tải được hợp đồng."); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function create() {
    const problem = contractProblem(adding!);
    if (problem) { setError(problem); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const out = await call("/contracts", { method: "POST", body: JSON.stringify(contractBody(adding!)) });
      setNotice(`Đã lưu hợp đồng ${adding!.code.trim()}.`); setAdding(null); setOpenId(out.id); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Chưa lưu được."); } finally { setBusy(false); }
  }
  const now = today();
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <div className="flex-1">
          <h1 className="acct-h2">Hợp đồng</h1>
          <p className="acct-muted text-sm leading-6">Hợp đồng với từng xã, phường: đơn giá mỗi tấn, giấy tờ và các khoản thu chi của hợp đồng. Mọi lần thêm, sửa đều được ghi lại.</p>
        </div>
        {!adding && <button type="button" className={primaryStyle} onClick={() => { setAdding(emptyContract(newId())); setError(""); }}>Thêm hợp đồng</button>}
      </header>
      {adding && (
        <section className="acct-card space-y-3" aria-label="Thêm hợp đồng">
          <h2 className="acct-h3">Thêm hợp đồng</h2>
          <ContractForm draft={adding} setDraft={setAdding} busy={busy} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryStyle} disabled={busy} onClick={() => void create()}>{busy ? "Đang lưu…" : "Lưu hợp đồng"}</button>
            <button type="button" className={buttonStyle} disabled={busy} onClick={() => setAdding(null)}>Hủy</button>
          </div>
        </section>
      )}
      {notice && <p role="status" className="acct-notice">{notice}</p>}
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {openId && <ContractDetail key={openId} id={openId} onChanged={() => void load()} onClose={() => setOpenId(null)} />}
      {rows === null ? <StateBlock kind="loading" title="Đang tải hợp đồng…" lines={3} />
        : rows.length === 0 ? <p className="acct-caption">Chưa có hợp đồng nào. Bấm “Thêm hợp đồng” để bắt đầu.</p>
        : (
          <div className="acct-table-wrap">
            <table className="acct-table">
              <thead><tr>{["Hợp đồng", "Đối tác", "Đơn giá mỗi tấn", "Khối lượng · giá trị", "Thời hạn", "Phải thu · đã thu", "Đã chi", "Giấy tờ", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td>{c.code}<div className="acct-caption">{c.title}</div></td>
                    <td>{c.partyName}</td>
                    <td className="whitespace-nowrap">{money(c.unitPrice)}<div className="acct-caption">{c.vatIncluded ? "đã gồm VAT" : "chưa gồm VAT"}</div></td>
                    <td>{tonnes(c.maxKg)}<div className="acct-caption">{c.value ? money(c.value) : "—"}</div></td>
                    <td className="whitespace-nowrap">{c.signedDate ? dateLabel(c.signedDate) : "—"} → {c.endDate ? dateLabel(c.endDate) : "…"}<div><Chip tone={contractState(c, now).tone}>{contractState(c, now).label}</Chip></div></td>
                    <td className="whitespace-nowrap">{money(c.inTotal)}<div className="acct-caption">đã thu {money(c.inPaid)}</div></td>
                    <td className="whitespace-nowrap">{money(c.outTotal)}<div className="acct-caption">đã trả {money(c.outPaid)}</div></td>
                    <td>{c.documents ?? 0}</td>
                    <td><button type="button" className={buttonStyle} onClick={() => setOpenId(c.id)}>Mở</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
}
