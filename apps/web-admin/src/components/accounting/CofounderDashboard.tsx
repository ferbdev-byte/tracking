"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { money, inputStyle, buttonStyle } from "./types";
import { ago } from "./cashflowLogic";
import { errorWithFix } from "../guide/errorCatalog";
import { BookBalance, Discrepancy, Pipeline, SyncEntry, syncRow, overallFreshness, pipelineStages, discrepancyTone, bookBalanceView, bookVsBank, RANGES } from "./cofounderLogic";
import { AccountingChecking, AccountingForbidden } from "./AccountingShell";
import { Chip, type ChipTone } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import { Metrics, figure } from "./moneyLogic";
import { useFunder, funderInText, funderHint } from "./funderName";
import { dateLabel } from "./types";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Row = { lines: number; amount: string; booked?: number };
type Summary = {
  range: { from: string; to: string };
  funded: { amount: string; lines: number; pendingVerification: string };
  spent: { total: string; expense: Row; purchase: Row; advance: Row; note: string } | null;
  byParty: { party: string; lines: number; amount: string }[];
  byPurpose: { purpose: string; classification: string; lines: number; amount: string }[];
  unclassified: { out: Row; in: Row };
  remaining: { amount: string | null; totalOut?: string; explanation?: string; reason?: string };
  unsettled: { amount: string | null; finalSpend?: string; advancesOutstanding?: string; advancesBooked?: string; advancesNotBooked?: string; other?: string; unclassifiedOut?: string; explanation?: string; reason?: string };
  pipeline: Pipeline;
  discrepancies: Discrepancy[];
  sync: SyncEntry[];
  bookBalances: BookBalance[];
  bankBalances: { accountId: string; name: string; bankBalance: string | null; bankBalanceAt: string | null; bankBalanceSource: string; shareable: boolean }[];
  notes: string[];
};

async function call(path: string) {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/bank-integration${path}`, {});
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data.error || "Chưa xử lý được. Tải lại để kiểm tra."), { code: data.code });
  return data;
}
/* Tông của cofounderLogic/cashflowLogic → chữ / chip Calm. */
const tone = { ok: "acct-ok", warn: "acct-warn-text", error: "acct-danger-text", muted: "acct-subtle" } as const;
const chipTone: Record<"ok" | "warn" | "error" | "muted", ChipTone> = { ok: "ok", warn: "warn", error: "danger", muted: "mute" };
const Card = ({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) => <section aria-labelledby={id} className="acct-card"><h2 id={id} className="acct-h3">{title}</h2><div className="mt-2">{children}</div></section>;

export default function CofounderDashboard() {
  const uid = useId();
  const [role, setRole] = useState<string | null>(null);
  const [data, setData] = useState<Summary | null>(null);
  const [figures, setFigures] = useState<Metrics | null>(null);
  const giver = useFunder();
  const [error, setError] = useState("");
  const [range, setRange] = useState<keyof typeof RANGES>("ALL");
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

  const load = useCallback(async () => {
    try {
      // The headline figures (held, outstanding, final expense) come from the ONE metrics source, the same numbers as "Tiền & đối soát".
      const [summary, m] = await Promise.all([call(`/cofounder/summary?from=${RANGES[range].from(today)}&to=${today}`), call(`/metrics?from=${RANGES[range].from(today)}&to=${today}`)]);
      setData(summary); setFigures(m); setError("");
    } catch (e) { setError(errorWithFix(e)); }
  }, [range, today]);
  useEffect(() => { setRole(getUserInfo()?.role ?? ""); }, []);
  useEffect(() => {
    const allowed = Boolean(role && ["ACCOUNTANT", "SUPER_ADMIN"].includes(role));
    if (allowed) void load();
    const timer = allowed ? setInterval(() => { if (!document.hidden) void load(); }, 30_000) : null;
    const reset = () => { setData(null); setFigures(null); setRole(""); };
    window.addEventListener("auth-logout", reset); window.addEventListener("auth-account-changed", reset);
    return () => { if (timer) clearInterval(timer); window.removeEventListener("auth-logout", reset); window.removeEventListener("auth-account-changed", reset); };
  }, [role, load]);

  if (role === null) return <AccountingChecking />;
  if (!["ACCOUNTANT", "SUPER_ADMIN"].includes(role)) return <AccountingForbidden role={role} />;
  const fresh = data ? overallFreshness(data.sync) : null;
  const bankOf = (id: string) => data?.bankBalances.find((b) => b.accountId === id);

  return (
    <section className="flex flex-col gap-4" aria-labelledby={`${uid}-t`}>
      <header className="acct-head">
        <div>
          <p className="acct-eyebrow">Kế toán › Báo cáo</p>
          <h1 id={`${uid}-t`} className="acct-title">Báo cáo: tiền đã nạp, đã chi và đang quản lý</h1>
          <p className="acct-lead">Chỉ gồm giao dịch thật (nhập từ sao kê hoặc đã xác minh với nhà cung cấp) mà chủ tài khoản cho phép chia sẻ. Giao dịch giữ kín và dữ liệu thử nghiệm không có trong đây.</p>
        </div>
        <div className="acct-actions">
          <select aria-label="Khoảng thời gian" className={`${inputStyle} !w-auto`} value={range} onChange={(e) => setRange(e.target.value as keyof typeof RANGES)}>{Object.entries(RANGES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}</select>
          <Link href="/accounting/worklist" className={buttonStyle}>Việc với sao kê</Link>
          <Link href="/accounting/cashflow" className={buttonStyle}>Tiền &amp; đối soát</Link>
          <Link href="/accounting/bank" className={buttonStyle}>Xuất Excel giao dịch</Link>
          <Chip tone="info">Tự làm mới 30 s khi tab hiện</Chip>
        </div>
      </header>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {!data && !error && <StateBlock kind="loading" title="Đang tải báo cáo…" />}

      {data && fresh && (
        <>
          <div className="acct-grid-4">
            <Card title={giver.name ? `1. Tiền ${giver.name} đã nạp cho kế toán` : "1. Tổng tiền đã nạp cho kế toán"} id={`${uid}-1`}>
              <p className="acct-metric-value" data-testid="funded">{money(data.funded.amount)}</p>
              <p className="acct-caption">{data.funded.lines} khoản tiền vào được xác nhận là tiền nhận từ {funderInText(giver)}. Không phải doanh thu.</p>
              {funderHint(giver) && <p className="acct-warn-text text-xs">{funderHint(giver)}</p>}
              {BigInt(data.funded.pendingVerification) > BigInt(0) && <p className="acct-warn-text text-xs">Đang chờ xác minh thêm: {money(data.funded.pendingVerification)}</p>}
            </Card>
            <Card title="2. Tiền kế toán đã chi" id={`${uid}-2`}>
              {data.spent ? (<>
                <p className="acct-metric-value" data-testid="explained">{money((BigInt(data.spent.expense.amount) + BigInt(data.spent.purchase.amount)).toString())}</p>
                <p className="acct-caption">Chi phí và mua hàng đã giải trình ({data.spent.expense.lines + data.spent.purchase.lines} khoản).</p>
                <ul className="acct-muted mt-2 text-xs">
                  <li>Tạm ứng, chưa là chi phí: {money(data.spent.advance.amount)} ({data.spent.advance.lines} khoản)</li>
                  <li>Tiền ra chưa phân loại: {money(data.unclassified.out.amount)} ({data.unclassified.out.lines} giao dịch)</li>
                  <li data-testid="total-out">Tổng tiền ra khỏi tài khoản công ty: {money(data.remaining.totalOut ?? "0")}</li>
                </ul>
              </>) : <p className="acct-warn text-sm">Chưa tính được: chưa có tài khoản nào được chủ công ty xác định là tính vào sổ công ty.</p>}
            </Card>
            <Card title="Tiền công ty còn lại" id={`${uid}-r`}>
              {figures && (() => { const f = figure(figures.s4.amount, figures.s4.blockers); return f.value !== null ? (<>
                <p className="acct-metric-value acct-navy" data-testid="held">{f.value}</p>
                <p className="acct-caption">Tiền công ty đầu kỳ + đã nạp + thu về − đã chi ra. Không lấy từ số dư ngân hàng vì tài khoản có thể có tiền riêng.</p>
              </>) : (<>
                <p className="acct-warn text-sm" data-testid="held-reason">{f.reason}</p>
                {figures.s4.certainThrough && figures.s4.certainAmount && <p className="acct-caption mt-1">Đến hết {dateLabel(figures.s4.certainThrough)} (đủ dữ liệu): {money(figures.s4.certainAmount)}</p>}
              </>); })()}
            </Card>
            <Card title="Tiền tạm ứng chưa quyết toán và chi phí cuối cùng" id={`${uid}-5`}>
              {figures && (<>
                <p className="acct-metric-value" data-testid="outstanding">{money(figures.s9.amount)}</p>
                <p className="acct-caption">Tạm ứng đã đưa, chưa quyết toán hoặc chưa hoàn. Chưa là chi phí.</p>
                <p className="acct-caption mt-1" data-testid="final-expense">Chi phí cuối cùng trong kỳ: {money(figures.s8.amount)} (chi phí, mua hàng và tạm ứng đã quyết toán; quyết toán không tạo thêm tiền ra).</p>
              </>)}
            </Card>
          </div>

          <div className="acct-grid-2">
            <Card title="3a. Chi theo đối tượng" id={`${uid}-3a`}>
              {data.byParty.length === 0 ? <StateBlock kind="empty" title="Chưa có khoản chi" message="Chưa có khoản chi nào được phân loại." /> : <div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Đối tượng</th><th className="acct-td-num">Số khoản</th><th className="acct-td-num">Số tiền</th></tr></thead><tbody>{data.byParty.map((p) => <tr key={p.party}><td>{p.party}</td><td className="acct-td-num">{p.lines} khoản</td><td className="acct-td-num acct-strong">{money(p.amount)}</td></tr>)}</tbody></table></div>}
              <p className="acct-caption mt-2">“Chưa gán đối tượng” là khoản đã phân loại nhưng chưa tạo hồ sơ nên chưa biết trả cho ai.</p>
            </Card>
            <Card title="3b. Chi theo mục đích" id={`${uid}-3b`}>
              {data.byPurpose.length === 0 ? <StateBlock kind="empty" title="Chưa có khoản chi" message="Chưa có khoản chi nào được phân loại." /> : <div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Mục đích</th><th className="acct-td-num">Số khoản</th><th className="acct-td-num">Số tiền</th></tr></thead><tbody>{data.byPurpose.map((p) => <tr key={`${p.purpose}-${p.classification}`}><td>{p.purpose}</td><td className="acct-td-num">{p.lines} khoản</td><td className="acct-td-num acct-strong">{money(p.amount)}</td></tr>)}</tbody></table></div>}
            </Card>
          </div>

          <div className="acct-grid-2">
            <Card title="4. Khoản chưa phân loại" id={`${uid}-4`}>
              <p className="text-sm">Tiền ra: <strong className="acct-strong acct-num" data-testid="unclass-out">{money(data.unclassified.out.amount)}</strong> ({data.unclassified.out.lines} giao dịch)</p>
              <p className="text-sm">Tiền vào: <strong className="acct-strong acct-num">{money(data.unclassified.in.amount)}</strong> ({data.unclassified.in.lines} giao dịch)</p>
              <Link href="/accounting/worklist" className={`${buttonStyle} mt-2`}>Phân loại ngay</Link>
            </Card>
            <Card title="6. Sai lệch cần xử lý" id={`${uid}-6`}>
              {data.discrepancies.length === 0 ? <p className="acct-ok text-sm">Không có sai lệch nào đang mở.</p> : <ul className="acct-list text-sm">{data.discrepancies.map((d) => <li key={d.code} className="flex flex-wrap items-baseline gap-2"><Chip tone={discrepancyTone(d.code) === "error" ? "danger" : "warn"}>{d.code}</Chip><span className={tone[discrepancyTone(d.code)]}><strong>{d.count}</strong>{d.amount ? ` (${money(d.amount)})` : ""}: {d.message}</span></li>)}</ul>}
            </Card>
          </div>

          <Card title="7. Trạng thái đồng bộ ngân hàng" id={`${uid}-7`}>
            <p className="text-sm">{fresh.at ? <>{fresh.text}: <strong className="acct-strong" data-testid="fresh">{ago(fresh.at)}</strong></> : <span className="acct-warn-text">{fresh.text}</span>}</p>
            <ul className="acct-list mt-2 text-sm">
              {data.sync.map((c) => { const r = syncRow(c); return <li key={c.id} className="flex flex-wrap items-center gap-2"><strong className="acct-strong">{r.accountName}</strong> <span className="acct-subtle">({r.kind})</span><span>· cập nhật {r.updated}</span><Chip tone={chipTone[r.tone]}>{r.status}</Chip></li>; })}
              {data.sync.length === 0 && <li className="acct-subtle">Chưa có kết nối nào. Giao dịch chỉ đến từ sao kê nhập tay.</li>}
            </ul>
          </Card>

          <Card title="Giao dịch đang ở bước nào (các bước khác nhau, không gộp)" id={`${uid}-p`}>
            <ul className="acct-metrics" style={{ listStyle: "none", margin: 0, padding: 0 }}>{pipelineStages(data.pipeline).map((s) => <li key={s.key} className="acct-metric"><p className="acct-metric-value" data-testid={`stage-${s.key}`}>{s.count}</p><p className="acct-metric-label">{s.label}</p><p className="acct-metric-note">{s.hint}</p></li>)}</ul>
          </Card>

          <Card title="Số dư theo sổ và số dư ngân hàng báo (hai số khác nhau)" id={`${uid}-b`}>
            {data.bookBalances.length === 0 ? <StateBlock kind="empty" title="Chưa đủ dữ liệu" message="Chưa có tài khoản nào được xác định là tính vào sổ công ty." /> : (
              <div className="acct-table-wrap">
                <table className="acct-table">
                  <thead><tr><th>Tài khoản</th><th>Số dư theo sổ</th><th>Số dư ngân hàng báo</th><th>Chênh lệch</th></tr></thead>
                  <tbody>{data.bookBalances.map((b) => { const v = bookBalanceView(b), bank = bankOf(b.accountId), cmp = bookVsBank(b, bank); return (
                    <tr key={b.accountId}>
                      <td className="acct-strong">{b.name}</td>
                      <td>{v.value !== null ? <strong className="acct-strong acct-num">{money(v.value)}</strong> : <span className="acct-warn-text">chưa tính được</span>}{b.blockers.length > 0 && <div className="acct-chips mt-1">{b.blockers.map((k) => <Chip key={k.code} tone="warn">{k.code}{k.count ? ` · ${k.count}` : ""}</Chip>)}</div>}<p className="acct-caption mt-1">{v.note}</p></td>
                      <td>{bank && bank.bankBalance !== null ? <strong className="acct-strong acct-num">{money(bank.bankBalance)}</strong> : <span className="acct-subtle">{bank && !bank.shareable ? "không hiển thị (tài khoản giữ kín giao dịch riêng tư)" : "ngân hàng chưa báo số dư"}</span>}</td>
                      <td>{cmp.shown && cmp.diff !== "0" ? <span className="acct-warn-text text-xs">Chênh lệch ngân hàng − sổ: {money(cmp.diff!)}. Cần xem lại, chưa chắc là lỗi.</span> : <span className="acct-caption">Chênh lệch chỉ tính khi cả hai số có.</span>}</td>
                    </tr>); })}</tbody>
                </table>
              </div>
            )}
          </Card>
          <Card title="Ghi chú" id={`${uid}-n`}>
            {data.notes.length === 0 ? <p className="acct-caption">Không có ghi chú.</p> : <ul className="list-disc pl-5 text-xs acct-muted">{data.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          </Card>
        </>
      )}
    </section>
  );
}
