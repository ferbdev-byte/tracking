"use client";
/**
 * Đợt nạp (B116 GĐ1): each round of money put on the accountant's ACB account, written out as a sum anyone can check:
 * còn từ đợt trước + nạp − đã chi = còn lại, next to the balance ACB reports. The accountant sees the round now running, read only.
 * The SUPER_ADMIN also sees what it was spent on, the red lines (large money out nobody approved, with the approve button) and
 * the earlier rounds. Nothing on this screen writes, except the owner's "Duyệt khoản này" inside the red panel.
 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { authFetch, getUserInfo } from "@/lib/auth";
import { money, dateLabel, buttonStyle, primaryStyle } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import { isAccountingOwner, AccountingChecking } from "./AccountingShell";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import BigSpendPanel from "./BigSpendPanel";
import { useFunder } from "./funderName";
import { type Round, type RoundAccount, roundRows, roundState, roundTitle } from "./fundingRoundsLogic";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const big = { fontSize: 16 } as const;

function RoundSum({ r, running }: { r: Round; running: boolean }) {
  const st = roundState(r);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="acct-h3" style={{ margin: 0 }}>{roundTitle(r, running)}</h3>
        <Chip tone={st.tone}>{st.label}</Chip>
      </div>
      <table className="acct-table" style={big}>
        <tbody>
          {roundRows(r).map((row) => (
            <tr key={row.label}><th scope="row" style={{ textAlign: "left", fontWeight: 400 }}>{row.sign} {row.label}</th><td style={{ textAlign: "right" }}>{row.value === null ? "chưa biết" : money(row.value)}</td></tr>
          ))}
          <tr><th scope="row" className="acct-strong" style={{ textAlign: "left" }}>= Còn lại</th><td className="acct-strong" style={{ textAlign: "right" }}>{r.remaining === null ? "chưa tính được" : money(r.remaining)}</td></tr>
          <tr><th scope="row" style={{ textAlign: "left", fontWeight: 400 }}>Số dư ACB báo{r.bankAt ? ` ngày ${dateLabel(r.bankAt)}` : ""}</th><td style={{ textAlign: "right" }}>{r.bank === null ? "chưa có" : money(r.bank)}</td></tr>
        </tbody>
      </table>
      <p className={st.tone === "danger" ? "acct-danger-text" : "acct-caption"} style={big}>{st.text}</p>
    </div>
  );
}

export default function FundingRounds() {
  const [owner, setOwner] = useState<boolean | null>(null);
  const [data, setData] = useState<RoundAccount[] | null>(null);
  const [error, setError] = useState("");
  const giver = useFunder();

  const load = useCallback(async () => {
    try {
      const res = await authFetch(`${API}/api/v1/accounting/rounds`, { signal: AbortSignal.timeout(20000) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(Error(body.error || "Chưa tải được. Tải lại trang."), { code: body.code });
      setData(body.accounts || []); setError("");
    } catch (e) { setError(errorWithFix(e)); }
  }, []);
  useEffect(() => { setOwner(isAccountingOwner(getUserInfo()?.role)); void load(); }, [load]);

  if (owner === null) return <AccountingChecking />;
  const withRounds = (data ?? []).filter((a) => a.current);
  return (
    <section className="flex flex-col gap-4" aria-labelledby="dot-nap-h">
      <header className="acct-head">
        <div>
          <h1 id="dot-nap-h" className="acct-title">Đợt nạp</h1>
          <p className="acct-lead" style={big}>
            Màn này để xem mỗi lần {giver.name ? `${giver.name} nạp tiền` : "nạp tiền"} vào ACB của kế toán đã chi bao nhiêu, còn lại bao nhiêu, và có khớp số dư ACB không.
            {owner ? "" : " Bạn chỉ xem được, không sửa ở đây."}
          </p>
        </div>
        <div className="acct-actions">
          <Link href={owner ? "/accounting/bank" : "/accounting/feed"} className={primaryStyle} style={{ minHeight: 44 }}>{owner ? "Mở sao kê" : "Mở Biến động ACB"}</Link>
        </div>
      </header>
      {error && <p role="alert" className="acct-alert">{error}<button type="button" className={buttonStyle} style={{ minHeight: 44, marginLeft: 12 }} onClick={() => void load()}>Tải lại</button></p>}
      {!data && !error && <StateBlock kind="loading" title="Đang tải đợt nạp…" />}
      {data && withRounds.length === 0 && <StateBlock kind="empty" title="Chưa có đợt nạp nào" message="Khi có dòng tiền vào ACB của kế toán được xác nhận là tiền nạp, đợt đầu tiên hiện ở đây." />}

      {owner && <BigSpendPanel />}

      {withRounds.map((a) => (
        <article key={a.account.id} className="acct-card flex flex-col gap-4" aria-label={`Đợt nạp của ${a.account.name}`}>
          <p className="acct-caption" style={{ ...big, margin: 0 }}>{a.account.name}{a.account.last4 ? ` · …${a.account.last4}` : ""}</p>
          <RoundSum r={a.current!} running />

          {owner && a.current!.groups.length > 0 && (
            <div>
              <h3 className="acct-h3">Đã chi vào việc gì</h3>
              <ul className="acct-rows" style={big}>
                {a.current!.groups.map((g) => <li key={g.key} className="flex justify-between gap-3"><span>{g.label} ({g.lines} khoản)</span><span>{money(g.amount)}</span></li>)}
              </ul>
            </div>
          )}

          {owner && a.current!.unexplained.count > 0 && (
            <div style={{ borderLeft: "4px solid var(--calm-danger-text)", paddingLeft: 12 }}>
              <h3 className="acct-h3 acct-danger-text">Tiền ra chưa rõ đi đâu ({a.current!.unexplained.count} khoản, {money(a.current!.unexplained.amount)})</h3>
              <ul className="acct-rows" style={big}>
                {a.current!.unexplained.items.map((l) => <li key={l.id}><span className="acct-mark acct-mark--bad" aria-hidden="true">!</span> −{money(l.amount)} · {dateLabel(l.date)} · {l.description}</li>)}
              </ul>
              <p className="acct-caption" style={big}>Kế toán phân loại các dòng này ở Biến động ACB thì chúng ra khỏi danh sách.</p>
            </div>
          )}

          {owner && a.previous.length > 0 && (
            <details>
              <summary style={{ ...big, minHeight: 44, cursor: "pointer" }}>Các đợt trước ({a.previous.length})</summary>
              <div className="mt-3 flex flex-col gap-4">{a.previous.map((r) => <RoundSum key={r.from} r={r} running={false} />)}</div>
            </details>
          )}
        </article>
      ))}
    </section>
  );
}
