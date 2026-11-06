"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authFetch, getToken } from "@/lib/auth";
import { money, dateLabel, today, inputStyle, buttonStyle } from "./types";
import { requestAccountingEntry } from "./AccountingShell";
import { StateBlock } from "../calm/StateBlock";
import { Chip } from "../calm/Chip";
import { BANK, DOCUMENT, ISSUE_LABELS, invoiceWord, share, transparencyQuery, type Issue, type Row, type Summary } from "./transparencyLogic";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
async function call(path: string) {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/accounting${path}`);
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || "Chưa tải được.");
  return data;
}

/** One count at the top; clicking it shows only the records it counts. */
function Tile({ label, value, active, onClick }: { label: string; value: string; active?: boolean; onClick?: () => void }) {
  return (
    <button type="button" className="acct-card text-left" aria-pressed={active} onClick={onClick} disabled={!onClick} style={active ? { outline: "2px solid currentColor" } : undefined}>
      <span className="acct-caption block">{label}</span>
      <strong className="acct-strong">{value}</strong>
    </button>
  );
}

/**
 * Minh bạch thu chi (DAC-TA-WEB-CAP-CAO.md, bước 4; SUPER_ADMIN): for each record of a month, does it have its paper, its
 * invoice, and — when paid by transfer — its line on the bank statement. Every count opens the records behind it, and every
 * record opens its details (papers, money, history).
 */
export default function Transparency() {
  const router = useRouter();
  const [month, setMonth] = useState(today().slice(0, 7));
  const [contractId, setContractId] = useState("");
  const [issue, setIssue] = useState<"" | Issue>("");
  const [contracts, setContracts] = useState<{ id: string; code: string; partyName: string }[]>([]);
  const [data, setData] = useState<{ summary: Summary; data: Row[] } | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setError("");
    try { setData(await call(`/transparency${transparencyQuery({ month, contractId, issue })}`)); }
    catch (e) { setData(null); setError(e instanceof Error ? e.message : "Chưa tải được."); }
  }, [month, contractId, issue]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { call("/contracts").then((d) => setContracts(d.data || [])).catch(() => setContracts([])); }, []);
  const s = data?.summary;
  const pick = (i: Issue) => setIssue((cur) => (cur === i ? "" : i));
  return (
    <div className="space-y-4">
      <header>
        <h1 className="acct-h2">Minh bạch thu chi</h1>
        <p className="acct-muted text-sm leading-6">Mỗi khoản thu chi trong tháng: có chứng từ chưa, có hóa đơn chưa, chuyển khoản đã khớp sao kê ngân hàng chưa. Bấm vào một con số để xem các khoản đó; bấm vào một khoản để mở chứng từ, tiền và lịch sử của nó.</p>
      </header>
      <div className="flex flex-wrap items-end gap-2" role="search" aria-label="Lọc minh bạch thu chi">
        <label className="acct-label">Tháng
          <input type="month" className={inputStyle} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </label>
        <label className="acct-label">Hợp đồng
          <select className={inputStyle} value={contractId} onChange={(e) => setContractId(e.target.value)}>
            <option value="">Tất cả</option>
            {contracts.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.partyName}</option>)}
          </select>
        </label>
        <label className="acct-label">Chỉ xem
          <select className={inputStyle} value={issue} onChange={(e) => setIssue(e.target.value as "" | Issue)}>
            <option value="">Mọi khoản</option>
            {(Object.keys(ISSUE_LABELS) as Issue[]).map((i) => <option key={i} value={i}>{ISSUE_LABELS[i]}</option>)}
          </select>
        </label>
        {issue && <button type="button" className={buttonStyle} onClick={() => setIssue("")}>Xem mọi khoản</button>}
      </div>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {!data ? (!error && <StateBlock kind="loading" title="Đang tải…" lines={3} />) : (
        <>
          {s && (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <Tile label="Khoản trong tháng" value={`${s.records} · thu ${money(s.inTotal)} · chi ${money(s.outTotal)}`} active={!issue} onClick={() => setIssue("")} />
              <Tile label="Có chứng từ" value={share(s.withDocument, s.records)} active={issue === "NO_DOCUMENT"} onClick={() => pick("NO_DOCUMENT")} />
              <Tile label="Có hóa đơn" value={share(s.withInvoice, s.records)} active={issue === "NO_INVOICE"} onClick={() => pick("NO_INVOICE")} />
              <Tile label="Chuyển khoản đã khớp sao kê" value={share(s.bankMatched, s.bankRecords)} active={issue === "BANK_UNMATCHED"} onClick={() => pick("BANK_UNMATCHED")} />
            </div>
          )}
          {s && (
            <p className="acct-caption">
              Cần xem: {(Object.keys(ISSUE_LABELS) as Issue[]).map((i) => `${ISSUE_LABELS[i].toLowerCase()} ${s.issues[i]}`).join(" · ")}. Hóa đơn là tệp trong kho tài liệu được ghi loại “Hóa đơn” và gắn vào khoản.
            </p>
          )}
          {data.data.length === 0 ? <p className="acct-caption">{issue ? "Không có khoản nào trong mục này." : "Tháng này chưa có khoản thu chi nào."}</p> : (
            <div className="acct-table-wrap">
              <table className="acct-table">
                <thead><tr>{["Ngày", "Khoản", "Hợp đồng", "Số tiền", "Chứng từ", "Hóa đơn", "Ngân hàng"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>
                  {data.data.map((r) => (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap">{dateLabel(r.date)}</td>
                      <td><button type="button" className="acct-link text-left" onClick={() => { requestAccountingEntry(r.id); router.push("/accounting"); }}>{r.title}</button><div className="acct-caption">{r.party}</div></td>
                      <td>{r.contractCode ?? "—"}</td>
                      <td className="whitespace-nowrap">{money(r.amount)}</td>
                      <td><Chip tone={DOCUMENT[r.document].tone}>{DOCUMENT[r.document].label}</Chip></td>
                      <td><Chip tone={invoiceWord(r.invoice).tone}>{invoiceWord(r.invoice).label}</Chip></td>
                      <td><Chip tone={BANK[r.bank].tone}>{BANK[r.bank].label}</Chip></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
