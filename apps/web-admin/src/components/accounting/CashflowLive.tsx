"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { money, dateLabel, inputStyle, buttonStyle, primaryStyle } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import { Connection, connectionLabel, anyLive, ago, evidenceLabels, syncSummary } from "./cashflowLogic";
import { AccountingChecking, AccountingForbidden } from "./AccountingShell";
import { Chip, type ChipTone } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import { Drawer } from "../calm/Drawer";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Pair = { strength: "STRONG" | "WEAK"; evidence: { code: string; strong: boolean; detail: string }[]; out: Line; in: Line };
type Line = { id: string; accountName: string; amount: string; date: string; occurredAt: string | null; reference: string; description: string | null; masked: boolean };
type Summary = {
  inflow: string; outflow: string; unclassified: number; unmatched: number; lines: number;
  funding: { funded: string; pendingVerification: string; pendingCount: number };
  spent: { amount: string; lines: number } | null; unsettled: string | null; unsettledNote: string;
  accounts: { accountId: string; name: string; bookTreatment: string; inflow: string; outflow: string; bankBalance: string | null; bankBalanceAt: string | null; balanceShareable: boolean; bankBalanceSource: string; balanceGaps: number }[];
  quality: { unverifiedProviderLines: number; testExcludedProviderLines: number; balanceGaps: number };
  bookBalance: { available: boolean; reason: string };
  difference: { available: boolean; reason: string };
};
type Transfer = { id: string; status: string; amount: string; outAccount: string | null; inAccount: string | null; outReference: string | null; inReference: string | null; confirmedAt: string | null; note: string };

async function call(path: string, body?: unknown) {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/bank-integration${path}`, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data.error || "Chưa xử lý được. Tải lại để kiểm tra."), { code: data.code });
  return data;
}
/* Tông màu của cashflowLogic → chip / chữ Calm (không đổi chữ, chỉ đổi màu). */
const chipTone: Record<"ok" | "warn" | "error" | "muted", ChipTone> = { ok: "ok", warn: "warn", error: "danger", muted: "mute" };
const toneClass = { ok: "acct-ok", warn: "acct-warn-text", error: "acct-danger-text", muted: "acct-subtle" } as const;

export default function CashflowLive() {
  const [role, setRole] = useState<string | null>(null);
  const [conns, setConns] = useState<Connection[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [singles, setSingles] = useState<Line[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [weak, setWeak] = useState(false);
  const [sandbox, setSandbox] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [picked, setPicked] = useState<Pair | null>(null);
  const [note, setNote] = useState("");
  const [sure, setSure] = useState(false);
  const [ack, setAck] = useState(false);

  const load = useCallback(async () => {
    try {
      const flag = sandbox ? "sandbox=1" : "sandbox=0";
      const [c, s, g, t] = await Promise.all([call("/connections"), call(`/flow/summary?${flag}`), call(`/funding/suggestions?${flag}&includeWeak=${weak ? 1 : 0}`), call(`/funding/transfers?${flag}`)]);
      setConns(c.data); setSummary(s); setPairs(g.pairs); setSingles(g.singleLegCandidates); setTransfers(t.data);
      setError("");
    } catch (e) {
      setError(errorWithFix(e));
    } finally {
      setLoaded(true);
    }
  }, [sandbox, weak]);

  useEffect(() => { setRole(getUserInfo()?.role ?? ""); }, []);
  useEffect(() => {
    const allowed = Boolean(role && ["ACCOUNTANT", "SUPER_ADMIN"].includes(role));
    if (allowed) void load();
    // The server polls the provider every 30-60 s; refresh the screen at the same pace while it is visible so new transactions appear by themselves.
    const timer = allowed ? setInterval(() => { if (!document.hidden) void load(); }, 30_000) : null;
    const reset = () => { setConns([]); setSummary(null); setPairs([]); setRole(""); };
    window.addEventListener("auth-logout", reset);
    window.addEventListener("auth-account-changed", reset);
    return () => { if (timer) clearInterval(timer); window.removeEventListener("auth-logout", reset); window.removeEventListener("auth-account-changed", reset); };
  }, [role, load]);

  async function confirmPair() {
    if (!picked) return;
    setBusy(true); setError("");
    try {
      await call("/funding/confirm", { outTxId: picked.out.id, inTxId: picked.in.id, confirm: sure, note, acknowledgeWeak: ack });
      setNotice("Đã xác nhận tiền cấp. Đây không phải doanh thu hay chi phí, và chưa tạo khoản thu/chi nào.");
      setPicked(null); setNote(""); setSure(false); setAck(false);
      await load();
    } catch (e) {
      setError(errorWithFix(e));
    } finally {
      setBusy(false);
    }
  }

  if (role === null) return <AccountingChecking />;
  if (!["ACCOUNTANT", "SUPER_ADMIN"].includes(role)) return <AccountingForbidden role={role} sentence="Chỉ Kế toán và SUPER_ADMIN được xem dòng tiền." />;
  const live = anyLive(conns);
  const tile = (label: string, value: string, hint?: string, href?: string) => {
    const body = (<><p className="acct-metric-label">{label}</p><p className="acct-metric-value">{value}</p>{hint && <p className="acct-metric-note">{hint}</p>}</>);
    return href ? <Link href={href} className="acct-metric acct-metric--button" style={{ textDecoration: "none" }}>{body}</Link> : <div className="acct-metric">{body}</div>;
  };

  return (
    <section className="flex flex-col gap-4" aria-labelledby="cashflow-title">
      <header className="acct-head">
        <div>
          <p className="acct-eyebrow">Kế toán › Dòng tiền</p>
          <h1 id="cashflow-title" className="acct-title">Dòng tiền</h1>
          <p className="acct-lead">{live ? "Có ít nhất một tài khoản đồng bộ trực tiếp đã được xác minh." : "Chưa có kết nối ngân hàng nào được xác minh. Số liệu bên dưới chỉ gồm giao dịch bạn nhập từ sao kê."}</p>
        </div>
        <div className="acct-actions">
          <Link href="/accounting/bank" className={buttonStyle}>Ngân hàng & Đối soát</Link>
          <Link href="/accounting/accounts" className={buttonStyle}>Tài khoản & quỹ</Link>
        </div>
      </header>

      {error && <p role="alert" className="acct-alert">{error}</p>}
      {notice && <p role="status" className="acct-notice">{notice}</p>}
      {!loaded && !error && <StateBlock kind="loading" title="Đang tải dòng tiền…" />}

      <section className="acct-card" aria-labelledby="cashflow-sync">
        <div className="acct-card-head">
          <h2 id="cashflow-sync" className="acct-h2">Trạng thái đồng bộ ngân hàng</h2>
          <Link href="/accounting/accounts#ket-noi" className="acct-link">Quản trị kết nối</Link>
        </div>
        <p className="acct-caption">Chỉ chủ tài khoản mới cấp được quyền kết nối, tại nhà cung cấp hoặc ngân hàng. Tracking không lưu mật khẩu Internet Banking hay OTP và không chuyển tiền.</p>
        {loaded && conns.length === 0 && <div className="mt-3"><StateBlock kind="empty" title="Chưa có kết nối nào" message="Chưa có kết nối nào. Giao dịch hiện chỉ đến từ sao kê nhập tay." /></div>}
        {conns.length > 0 && (
          <ul className="acct-list mt-2">
            {conns.map((c) => {
              const label = connectionLabel(c);
              const sync = syncSummary(c);
              return (
                <li key={c.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="acct-strong">{c.accountName}</strong>
                    <Chip tone={chipTone[label.tone]}>{label.text}</Chip>
                  </div>
                  <p className="acct-caption mt-1">Nhà cung cấp: {c.provider} · Cập nhật gần nhất: {sync.updated} · Trạng thái đồng bộ: <span className={toneClass[sync.tone]}>{sync.status}</span>{c.shareScope === "HELD" ? " · Giao dịch riêng tư được giữ kín" : ""}</p>
                  {c.health.alerts.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs acct-warn-text">{c.health.alerts.map((a) => <li key={a.code} className={a.level === "ERROR" ? "acct-danger-text" : ""}>{a.message}</li>)}</ul>}
                </li>
              );
            })}
          </ul>
        )}
        <label className="acct-check mt-3 acct-caption"><input type="checkbox" checked={sandbox} onChange={(e) => setSandbox(e.target.checked)} /> Xem dữ liệu thử nghiệm / chưa xác minh (không phải dữ liệu thật)</label>
      </section>

      {sandbox && <p role="status" className="acct-warn">Đang xem dữ liệu THỬ NGHIỆM hoặc chưa xác minh. Không dùng các số này để quyết định tiền thật.</p>}

      {summary && (
        <>
          <section aria-labelledby="cashflow-stats" className="flex flex-col gap-2">
            <div className="acct-card-head" style={{ marginBottom: 0 }}>
              <h2 id="cashflow-stats" className="acct-h2">Số liệu kỳ này</h2>
              <span className="acct-caption">Kỳ luôn là tháng hiện tại (UTC+7).</span>
            </div>
            <div className="acct-metrics">
              {tile("Tiền vào trong kỳ", money(summary.inflow))}
              {tile("Tiền ra trong kỳ", money(summary.outflow))}
              {tile("Tiền đã cấp cho kế toán (đã xác nhận)", money(summary.funding.funded), summary.funding.pendingCount ? `${summary.funding.pendingCount} khoản còn chờ xác minh (${money(summary.funding.pendingVerification)})` : undefined)}
              {tile("Các khoản chi đã xác minh", summary.spent ? money(summary.spent.amount) : "Chưa tính", summary.spent ? `${summary.spent.lines} giao dịch đã phân loại chi phí hoặc đã đối soát` : "Chưa có tài khoản nào được khai báo tính vào sổ công ty")}
              {tile("Còn chưa quyết toán", summary.unsettled === null ? "Chưa tính" : money(summary.unsettled), summary.unsettledNote)}
              {tile("Giao dịch chưa phân loại", String(summary.unclassified), "Mở Cần xử lý để phân loại", "/accounting/worklist")}
              {tile("Giao dịch chưa khớp", String(summary.unmatched), "Mở Đối soát để khớp", "/accounting/bank")}
            </div>
          </section>

          <section className="acct-card" aria-labelledby="cashflow-balances">
            <h2 id="cashflow-balances" className="acct-h2">Số dư: ngân hàng và sổ là hai việc khác nhau</h2>
            <p className="acct-caption mt-1">Số dư ngân hàng là số chính ngân hàng báo trên giao dịch đã xác minh. Số dư theo sổ là số Tracking tự tính từ hồ sơ. Hai số này không được gọi lẫn nhau.</p>
            <p className="acct-warn mt-2">Số dư theo sổ: {summary.bookBalance.reason}</p>
            {summary.accounts.length > 0 ? (
              <div className="acct-table-wrap mt-3">
                <table className="acct-table">
                  <thead><tr>{["Tài khoản", "Số dư ngân hàng (theo giao dịch mới nhất có báo số dư)", "Tiền vào", "Tiền ra"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>
                    {summary.accounts.map((a) => (
                      <tr key={a.accountId}>
                        <td className="acct-strong">{a.name}</td>
                        <td>{!a.balanceShareable ? "Không hiển thị: tài khoản giữ kín giao dịch riêng tư" : a.bankBalance === null ? "Ngân hàng chưa báo số dư" : `${money(a.bankBalance)} · ${a.bankBalanceAt ? ago(a.bankBalanceAt) : ""} · ${a.bankBalanceSource === "MANUAL_STATEMENT" ? "từ sao kê nhập tay" : a.bankBalanceSource === "PROVIDER_LIVE" ? "từ ngân hàng qua nhà cung cấp" : "dữ liệu thử nghiệm"}`}</td>
                        <td className="acct-td-num">{money(a.inflow)}</td><td className="acct-td-num">{money(a.outflow)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className="mt-3"><StateBlock kind="empty" title="Chưa có giao dịch" message="Chưa có giao dịch nào trong kỳ." /></div>}
          </section>

          <section className="acct-card" aria-labelledby="cashflow-diff">
            <h2 id="cashflow-diff" className="acct-h2">Chênh lệch và giao dịch thiếu</h2>
            <p className="acct-warn mt-2">Chênh lệch số dư: {summary.difference.reason}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              <li>{summary.quality.balanceGaps > 0 ? `${summary.quality.balanceGaps} chỗ số dư không liền mạch với giao dịch trước: có thể thiếu giao dịch.` : "Số dư sau giao dịch liền mạch ở các tài khoản có báo số dư."}</li>
              <li>{summary.quality.unverifiedProviderLines > 0 ? `${summary.quality.unverifiedProviderLines} giao dịch từ nhà cung cấp chưa được xác minh nên chưa tính vào số liệu.` : "Không có giao dịch nhà cung cấp nào đang chờ xác minh."}</li>
              {summary.quality.testExcludedProviderLines > 0 && <li>{summary.quality.testExcludedProviderLines} sự kiện bị loại vì nghi là giao dịch gửi thử/mô phỏng.</li>}
              <li>{summary.unmatched} giao dịch chưa khớp, {summary.unclassified} chưa phân loại: đây là việc duy nhất cần kế toán xử lý, các giao dịch còn lại tự cập nhật.</li>
            </ul>
          </section>
        </>
      )}

      <section className="acct-card" aria-labelledby="cashflow-funding">
        <div className="acct-card-head">
          <h2 id="cashflow-funding" className="acct-h2">Đề xuất ghép tiền cấp (cần bạn xác nhận)</h2>
          <label className="acct-check acct-caption"><input type="checkbox" checked={weak} onChange={(e) => setWeak(e.target.checked)} /> Hiện cả gợi ý yếu (chỉ trùng số tiền và thời gian)</label>
        </div>
        <p className="acct-caption">Hệ thống không tự ghép. Chỉ gợi ý khi có bằng chứng; trùng số tiền thôi thì chưa đủ.</p>
        {loaded && pairs.length === 0 && <div className="mt-3"><StateBlock kind="empty" title="Chưa có đề xuất" message="Chưa có cặp giao dịch nào để đề xuất." /></div>}
        {pairs.length > 0 && (
          <ul className="acct-list mt-2">
            {pairs.map((p) => (
              <li key={`${p.out.id}-${p.in.id}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="acct-strong acct-num">{money(p.out.amount)}</strong>
                  <Chip tone={p.strength === "STRONG" ? "ok" : "warn"}>{p.strength === "STRONG" ? "Bằng chứng chắc chắn" : "Gợi ý yếu: cần tự kiểm chứng"}</Chip>
                </div>
                <p className="acct-caption mt-1">Chuyển đi: {p.out.accountName} ({p.out.masked ? "nội dung được giữ kín" : p.out.description || "—"}) · Nhận: {p.in.accountName} ({p.in.description || "—"})</p>
                <p className="acct-muted mt-1 text-xs">Bằng chứng: {p.evidence.map((e) => evidenceLabels[e.code] ?? e.code).join(" · ")}</p>
                <button type="button" className={`${buttonStyle} mt-2`} disabled={busy} onClick={() => { setPicked(p); setNote(""); setSure(false); setAck(false); }}>Xem và xác nhận</button>
              </li>
            ))}
          </ul>
        )}
        {singles.length > 0 && <p className="acct-caption mt-3">{singles.length} giao dịch tiền ra đã gắn nhãn tiền cấp nhưng chưa có chân nhận.</p>}
      </section>

      {picked && (
        <Drawer open onClose={() => { if (!busy) setPicked(null); }} title="Xác nhận đây là cùng một lần chuyển tiền cấp" width={480} footer={
          <>
            <button type="button" className={primaryStyle} disabled={busy || !sure || !note.trim() || (picked.strength === "WEAK" && !ack)} onClick={() => void confirmPair()}>{busy ? "Đang lưu…" : "Xác nhận"}</button>
            <button type="button" className={buttonStyle} disabled={busy} onClick={() => setPicked(null)}>Đóng</button>
          </>
        }>
          <div className="flex flex-col gap-3 text-sm">
            <p className="acct-strong">{money(picked.out.amount)}: {picked.out.accountName} → {picked.in.accountName}</p>
            {picked.strength === "WEAK" && <label className="acct-check acct-warn-text"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> Tôi hiểu đây chỉ là trùng số tiền và thời gian, và tôi đã tự kiểm chứng (ví dụ hỏi co-founder).</label>}
            <label className="acct-label">Ghi căn cứ<input aria-label="Căn cứ" className={inputStyle} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: co-founder xác nhận đã chuyển cấp quỹ" /></label>
            <label className="acct-check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> Tôi đã kiểm tra hai giao dịch là cùng một lần chuyển. Tiền cấp không phải doanh thu hay chi phí.</label>
          </div>
        </Drawer>
      )}

      <section className="acct-card" aria-labelledby="cashflow-transfers">
        <h2 id="cashflow-transfers" className="acct-h2">Tiền cấp đã ghi nhận</h2>
        {loaded && transfers.length === 0 && <div className="mt-2"><StateBlock kind="empty" title="Chưa có tiền cấp" message="Chưa có khoản tiền cấp nào." /></div>}
        {transfers.length > 0 && (
          <ul className="acct-list mt-2 text-sm">
            {transfers.map((t) => <li key={t.id}><span className="acct-strong acct-num">{money(t.amount)}</span> · {t.outAccount ?? "chưa có chân chuyển đi"} → {t.inAccount ?? "chưa có chân nhận"} · {t.status === "CONFIRMED" ? `đã xác nhận${t.confirmedAt ? ` ${dateLabel(t.confirmedAt)}` : ""}` : "chờ xác minh chân còn lại"}</li>)}
          </ul>
        )}
      </section>
    </section>
  );
}
