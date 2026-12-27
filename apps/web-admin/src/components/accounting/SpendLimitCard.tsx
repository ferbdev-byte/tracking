"use client";
/**
 * Thiết lập › "Mức chi phải duyệt" (B116 GĐ1, owner only: the page sits under AccountingShell ownerOnly). A spending record above
 * this amount is sent as "Xin chi" and waits for the owner. GET/PUT /accounting/spend-limit; the server checks the role again.
 */
import { useCallback, useEffect, useId, useState } from "react";
import { authFetch } from "@/lib/auth";
import { inputStyle, primaryStyle } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import { limitBody, limitLabel, limitProblem } from "./spendApproval";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function SpendLimitCard() {
  const uid = useId();
  const [current, setCurrent] = useState<{ amount: string; defaultAmount: string } | null>(null);
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const call = useCallback(async (options: RequestInit = {}) => {
    const res = await authFetch(`${API}/api/v1/accounting/spend-limit`, { ...options, headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(20000) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(Error(body.error || "Chưa lưu được. Tải lại rồi thử lại."), { code: body.code });
    return body;
  }, []);

  useEffect(() => {
    call().then((d) => { setCurrent(d); setTyped(Number(d.amount).toLocaleString("vi-VN")); }).catch((e) => setError(errorWithFix(e)));
  }, [call]);

  async function save() {
    const p = limitProblem(typed);
    setProblem(p);
    setNotice("");
    if (p) return;
    setBusy(true);
    setError("");
    try {
      const d = await call({ method: "PUT", body: JSON.stringify(limitBody(typed)) });
      setCurrent((c) => ({ amount: d.amount, defaultAmount: c?.defaultAmount ?? d.amount }));
      setNotice(`Đã lưu. Từ giờ khoản chi trên ${limitLabel(d.amount)} phải xin chi.`);
    } catch (e) {
      setError(errorWithFix(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="muc-duyet" className="acct-card flex flex-col gap-3" aria-labelledby={`${uid}-h`} style={{ scrollMarginTop: 16 }}>
      <h2 id={`${uid}-h`} className="acct-h2">Mức chi phải duyệt</h2>
      <p className="acct-lead">Màn này để đặt số tiền mà khoản chi lớn hơn nó phải chờ bạn duyệt.</p>
      <ul className="list-disc space-y-1 pl-5 acct-muted" style={{ fontSize: 16 }}>
        <li>Kế toán ghi khoản chi lớn hơn mức này thì bấm Xin chi. Bạn bấm Duyệt chi hoặc Từ chối.</li>
        <li>Tiền ra trên ACB lớn hơn mức này mà chưa có duyệt sẽ hiện đỏ ở Cần xử lý.</li>
        <li>Lương vẫn duyệt riêng như cũ.</li>
      </ul>
      {current && (
        <p style={{ fontSize: 16 }}>
          Mức đang dùng: <strong className="acct-strong">{limitLabel(current.amount)}</strong>
          {current.amount === current.defaultAmount ? " (mức có sẵn, bạn đổi được)" : ""}
        </p>
      )}
      {error && <p role="alert" className="acct-alert">{error}</p>}
      <p role="status" className="acct-notice" hidden={!notice}>{notice}</p>
      <div className="flex flex-wrap items-end gap-3">
        <label htmlFor={`${uid}-in`} className="flex flex-col gap-1" style={{ fontSize: 16 }}>
          Mức mới (đồng)
          <input
            id={`${uid}-in`}
            className={inputStyle}
            style={{ minHeight: 44, fontSize: 16 }}
            inputMode="numeric"
            autoComplete="off"
            value={typed}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? `${uid}-err` : undefined}
            onChange={(e) => { setTyped(e.target.value); setProblem(null); }}
          />
        </label>
        <button type="button" className={primaryStyle} style={{ minHeight: 44 }} disabled={busy || !current} onClick={() => void save()}>
          {busy ? "Đang lưu…" : "Lưu mức"}
        </button>
      </div>
      {problem && <p id={`${uid}-err`} className="acct-danger-text" style={{ fontSize: 16 }}>{problem}</p>}
    </section>
  );
}
