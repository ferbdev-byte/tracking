"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { authFetch, getToken } from "@/lib/auth";
import { money, primaryStyle } from "./types";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Pair = {
  lineId: string; movementId: string; entryId: string; title: string; party: string; amount: string; direction: string;
  lineDate: string; movementDate: string; lineReference: string; description: string; daysApart: number; sameReference: boolean;
};
const dmy = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

async function call(path: string, body?: unknown) {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/accounting${path}`, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || "Chưa xử lý được. Tải lại để kiểm tra.");
  return data;
}

/**
 * "Ghép chắc chắn" (làm lại Kế toán, đợt 3) on Ngân hàng › Cần xử lý: statement lines that have exactly one recorded bank
 * payment of the same direction, amount and company account, dated close together. One press matches the pairs shown; the
 * server checks every pair again, matches each through the existing match (with the reasons as its basis) and reports any
 * pair it skipped. Nothing is matched before the press.
 */
export default function SureMatchCard({ onDone }: { onDone?: () => void }) {
  const uid = useId();
  const [pairs, setPairs] = useState<Pair[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { const d = await call("/bank/sure-matches"); setPairs(Array.isArray(d.data) ? d.data : []); } catch { setPairs([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (!pairs || (!pairs.length && !done && !error)) return null;

  const matchAll = async () => {
    if (busy || !pairs.length) return;
    setBusy(true); setError(""); setDone("");
    try {
      const r = await call("/bank/sure-matches", { confirm: true, pairs: pairs.map((p) => ({ lineId: p.lineId, movementId: p.movementId })) });
      const skipped = Array.isArray(r.skipped) ? r.skipped.length : 0;
      setDone(`Đã ghép ${r.matched} dòng.${skipped ? ` ${skipped} dòng không ghép vì đã ghép trước đó hoặc không còn khớp chắc chắn.` : ""}`);
      await load();
      onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa ghép được. Tải lại để kiểm tra.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="acct-card" aria-labelledby={`${uid}-h`}>
      <div className="acct-card-head" style={{ flexWrap: "wrap", gap: 12 }}>
        <div style={{ flex: "1 1 360px" }}>
          <h2 id={`${uid}-h`} className="acct-h2">Ghép chắc chắn</h2>
          <p className="acct-caption" style={{ margin: 0 }}>
            Mỗi dòng dưới đây chỉ có đúng một khoản đã ghi cùng chiều, cùng số tiền, cùng tài khoản, ngày gần nhau. Bấm một lần để ghép;
            căn cứ ghép được ghi vào lịch sử. Ghép sai thì gỡ ở dòng sao kê.
          </p>
        </div>
        {pairs.length > 0 && (
          <button type="button" className={primaryStyle} disabled={busy} onClick={() => void matchAll()}>
            {busy ? "Đang ghép…" : `Ghép ${pairs.length} dòng`}
          </button>
        )}
      </div>
      {done && <p role="status" className="acct-notice" style={{ margin: "12px 0 0" }}>{done}</p>}
      {error && <p role="alert" className="acct-alert" style={{ margin: "12px 0 0" }}>{error}</p>}
      {pairs.length > 0 && (
        <ul className="acct-sure-list">
          {pairs.map((p) => (
            <li key={p.lineId} className="acct-sure-row">
              <div>
                <span className="acct-caption">Dòng sao kê</span>
                <p className="acct-num" style={{ margin: 0 }}>{p.direction === "IN" ? "+" : "−"}{money(p.amount)} · {dmy(p.lineDate)} {p.lineReference && <code className="acct-code">{p.lineReference}</code>}</p>
                {p.description && <p className="acct-caption" style={{ margin: 0 }}>{p.description}</p>}
              </div>
              <span aria-hidden="true" className="acct-sure-arrow">→</span>
              <div>
                <span className="acct-caption">Khoản đã ghi</span>
                <p style={{ margin: 0 }}><strong>{p.title}</strong>{p.party ? ` · ${p.party}` : ""}</p>
                <p className="acct-caption" style={{ margin: 0 }}>{dmy(p.movementDate)} · {p.sameReference ? "cùng mã tham chiếu · " : ""}cách {p.daysApart} ngày</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Hôm nay: one line when sure pairs are waiting (reads only; the matching happens on Ngân hàng). */
export function SureMatchHint() {
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    call("/bank/sure-matches").then((d) => live && setN(Array.isArray(d.data) ? d.data.length : 0)).catch(() => undefined);
    return () => { live = false; };
  }, []);
  if (!n) return null;
  return (
    <p className="acct-info" role="status" style={{ margin: 0, padding: "12px 16px", borderRadius: 12 }}>
      Có <strong>{n}</strong> dòng sao kê khớp chắc chắn với khoản đã ghi. <Link href="/accounting/worklist" className="acct-link">Xem và ghép một lần</Link>
    </p>
  );
}
