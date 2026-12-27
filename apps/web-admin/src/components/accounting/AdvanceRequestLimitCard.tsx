"use client";
/**
 * Thiết lập › "Hạn mức xin ứng trên app" (B259, owner only: the page sits under AccountingShell ownerOnly). The most one employee
 * may ask for on the app in a month. The code has no number of its own: until the owner saves one, nobody can ask on the app.
 * GET/PUT /accounting/salary-advances/request-limit; the server checks the role again.
 */
import { useCallback, useEffect, useId, useState } from "react";
import { authFetch } from "@/lib/auth";
import { inputStyle, primaryStyle } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import { limitBody, limitLabel, limitProblem } from "./spendApproval";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function AdvanceRequestLimitCard() {
  const uid = useId();
  // undefined while loading; null = the owner has not set one yet
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const call = useCallback(async (options: RequestInit = {}) => {
    const res = await authFetch(`${API}/api/v1/accounting/salary-advances/request-limit`, { ...options, headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(20000) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(Error(body.error || "Chưa lưu được. Tải lại rồi thử lại."), { code: body.code });
    return body;
  }, []);

  useEffect(() => {
    call().then((d) => { setCurrent(d.amount ?? null); if (d.amount) setTyped(Number(d.amount).toLocaleString("vi-VN")); }).catch((e) => setError(errorWithFix(e)));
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
      setCurrent(d.amount);
      setNotice(`Đã lưu. Mỗi nhân viên xin ứng trên app tối đa ${limitLabel(d.amount)} mỗi tháng.`);
    } catch (e) {
      setError(errorWithFix(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="han-muc-ung" className="acct-card flex flex-col gap-3" aria-labelledby={`${uid}-h`} style={{ scrollMarginTop: 16 }}>
      <h2 id={`${uid}-h`} className="acct-h2">Hạn mức xin ứng trên app</h2>
      <p className="acct-lead">Màn này để đặt số tiền lớn nhất mỗi nhân viên được xin ứng trên app trong một tháng.</p>
      <ul className="list-disc space-y-1 pl-5 acct-muted" style={{ fontSize: 16 }}>
        <li>Nhân viên chỉ thấy các mức 500.000 đ, 1.000.000 đ, 2.000.000 đ còn trong hạn mức.</li>
        <li>Khoản đã ứng trong tháng và khoản đang xin đều trừ vào hạn mức.</li>
        <li>Xin ứng không chuyển tiền. Kế toán vẫn ghi ứng và chuyển khoản như cũ.</li>
      </ul>
      {current !== undefined && (
        <p style={{ fontSize: 16 }}>
          {current ? <>Hạn mức đang dùng: <strong className="acct-strong">{limitLabel(current)}</strong> mỗi người mỗi tháng</> : "Chưa đặt hạn mức, nên nhân viên chưa xin ứng trên app được."}
        </p>
      )}
      {error && <p role="alert" className="acct-alert">{error}</p>}
      <p role="status" className="acct-notice" hidden={!notice}>{notice}</p>
      <div className="flex flex-wrap items-end gap-3">
        <label htmlFor={`${uid}-in`} className="flex flex-col gap-1" style={{ fontSize: 16 }}>
          Hạn mức mới (đồng)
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
        <button type="button" className={primaryStyle} style={{ minHeight: 44 }} disabled={busy || current === undefined} onClick={() => void save()}>
          {busy ? "Đang lưu…" : "Lưu hạn mức"}
        </button>
      </div>
      {problem && <p id={`${uid}-err`} className="acct-danger-text" style={{ fontSize: 16 }}>{problem}</p>}
    </section>
  );
}
