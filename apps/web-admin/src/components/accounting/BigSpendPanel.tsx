"use client";
/**
 * "Chi lớn chưa được duyệt" (B116 GĐ1), at the top of the statement page for the SUPER_ADMIN only: money out of ACB above the
 * spending limit that no approved "Xin chi" of the same amount explains. The owner checks each line and approves it here
 * ("Hôm nay" only points to this panel; it never writes). Nothing is shown when there is no such line.
 */
import { useCallback, useEffect, useState } from "react";
import { authFetch, getUserInfo } from "@/lib/auth";
import { money, dateLabel, buttonStyle } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import { isAccountingOwner } from "./AccountingShell";
import { limitLabel } from "./spendApproval";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Line = { id: string; date: string; amount: string; description: string; account: string | null };

export default function BigSpendPanel() {
  const [owner, setOwner] = useState(false);
  const [data, setData] = useState<{ limit: string; total: number; items: Line[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const call = useCallback(async (path: string, options: RequestInit = {}) => {
    const res = await authFetch(`${API}/api/v1/accounting${path}`, { ...options, headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(20000) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(Error(body.error || "Chưa xử lý được. Tải lại rồi thử lại."), { code: body.code });
    return body;
  }, []);
  const load = useCallback(async () => {
    try { setData(await call("/bank/big-spends")); } catch (e) { setError(errorWithFix(e)); }
  }, [call]);

  useEffect(() => {
    const isOwner = isAccountingOwner(getUserInfo()?.role);
    setOwner(isOwner);
    if (isOwner) void load();
  }, [load]);

  async function approve(l: Line) {
    setBusy(l.id);
    setError("");
    setNotice("");
    try {
      await call(`/bank/${encodeURIComponent(l.id)}/spend-ok`, { method: "POST", body: JSON.stringify({ note: "" }) });
      setNotice(`Đã duyệt khoản ${money(l.amount)} ngày ${dateLabel(l.date)}. Việc này có trong nhật ký.`);
      await load();
    } catch (e) {
      setError(errorWithFix(e));
    } finally {
      setBusy(null);
    }
  }

  if (!owner || (!error && (!data || data.total === 0) && !notice)) return null;
  return (
    <section id="chi-lon" className="acct-card flex flex-col gap-3" aria-labelledby="chi-lon-h" style={{ scrollMarginTop: 16, borderLeft: "4px solid var(--calm-danger-text)" }}>
      <h2 id="chi-lon-h" className="acct-h2 acct-danger-text">Chi lớn chưa được duyệt{data ? ` (${data.total})` : ""}</h2>
      <p className="acct-lead">
        Màn này để xem tiền ra trên ACB lớn hơn {data ? limitLabel(data.limit) : "mức phải duyệt"} mà chưa có khoản Xin chi được duyệt cùng số tiền.
        Bạn đã đồng ý khoản nào thì bấm Duyệt khoản này. Khoản nào lạ thì hỏi kế toán.
      </p>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      <p role="status" className="acct-notice" hidden={!notice}>{notice}</p>
      {data && data.items.length > 0 && (
        <ul className="acct-rows">
          {data.items.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-3" style={{ fontSize: 16 }}>
              <span className="acct-mark acct-mark--bad" aria-hidden="true">!</span>
              <div className="min-w-0 flex-1">
                <p className="acct-strong" style={{ margin: 0 }}>−{money(l.amount)} · {dateLabel(l.date)}</p>
                <p className="acct-caption" style={{ margin: 0 }}>{[l.description, l.account].filter(Boolean).join(" · ")}</p>
              </div>
              <button type="button" className={buttonStyle} style={{ minHeight: 44 }} disabled={busy !== null} onClick={() => void approve(l)}>
                {busy === l.id ? "Đang ghi…" : "Duyệt khoản này"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {data && data.total > data.items.length && <p className="acct-caption">Còn {data.total - data.items.length} khoản nữa: duyệt bớt rồi tải lại trang.</p>}
    </section>
  );
}
