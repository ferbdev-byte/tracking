"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { KeyRound, Landmark, UserRound } from "lucide-react";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { getCandidateUsers } from "@/lib/organizationApi";
import { dateLabel, today, inputStyle, buttonStyle, primaryStyle, dangerStyle } from "./types";
import { Drawer } from "../calm/Drawer";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import { TOKEN_WARNING, POLLING_ACTIVATED } from "./connectionsLogic";
import type { Metrics } from "./moneyLogic";
import { companyMoneyIn, type KeptAccount } from "./companyMoneyLogic";
import {
  keepable, activeAccountants, assignProblem, reasonProblem, keeperBody, keeperErrorText, KEEPER_STAYS, REASON_EXAMPLE,
  connectionOf, connectState, createBody, activateBody, defaultEvidence, connectProblems, connectErrorText,
  type Conn, type ConnectForm, type Person,
} from "./keeperLogic";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/** JSON call; GET without a body, POST with one. A refusal throws with the server's words and code. */
async function call<T = unknown>(path: string, body?: unknown, base = "/api/v1/accounting"): Promise<T> {
  const token = getToken();
  const res = await authFetch(`${API}${base}${path}`, body === undefined ? {} : { method: "POST", body: JSON.stringify(body) });
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data.error || "Chưa xử lý được. Tải lại để kiểm tra."), { code: data.code as string | undefined });
  return data as T;
}
const bank = <T = unknown>(path: string, body?: unknown) => call<T>(path, body, "/api/v1/bank-integration");
const codeOf = (e: unknown) => (e as { code?: string })?.code;

/** The full technical connection panel, kept behind "Nâng cao" (opened by a #ket-noi link). */
export function AdvancedConnections({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const openOnHash = () => { if (window.location.hash === "#ket-noi" && ref.current) ref.current.open = true; };
    openOnHash();
    window.addEventListener("hashchange", openOnHash);
    return () => window.removeEventListener("hashchange", openOnHash);
  }, []);
  return (
    <details ref={ref} className="acct-details acct-card acct-card--tight">
      <summary>Nâng cao: quản trị kết nối ngân hàng (thử nghiệm, webhook, tạm dừng, ngắt kết nối)</summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

type Assign = { account: KeptAccount; userId: string; reason: string };
type Release = { account: KeptAccount; reason: string; money: { value: string | null; text: string } | null };
type Connect = { account: KeptAccount; form: ConnectForm; errors: Record<string, string> };

/**
 * Thiết lập › Người giữ tài khoản: who keeps each company-book bank account ("Giao cho…", "Thôi giao"), and a one-form "Nối tự
 * động (SePay)" that calls the existing connection endpoints. SUPER_ADMIN only (the page is gated; the server checks again).
 */
export default function AccountKeepers() {
  const [accounts, setAccounts] = useState<KeptAccount[] | null>(null);
  const [conns, setConns] = useState<Conn[]>([]);
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [pollSecs, setPollSecs] = useState(45);
  const [people, setPeople] = useState<Person[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [assign, setAssign] = useState<Assign | null>(null);
  const [release, setRelease] = useState<Release | null>(null);
  const [connect, setConnect] = useState<Connect | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, c] = await Promise.all([call<{ data: KeptAccount[] }>("/accounts?all=0"), bank<{ data: Conn[]; liveEnabled: boolean; pollSeconds: number }>("/connections")]);
      setAccounts((a.data || []).filter(keepable));
      setConns(c.data || []); setLiveEnabled(Boolean(c.liveEnabled)); setPollSecs(Number(c.pollSeconds) || 45);
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Chưa tải được tài khoản."); setAccounts((x) => x ?? []); }
  }, []);
  useEffect(() => {
    if (getUserInfo()?.role !== "SUPER_ADMIN") return;
    void load();
    getCandidateUsers().then((users) => setPeople(activeAccountants(users as Parameters<typeof activeAccountants>[0]))).catch(() => setPeople([]));
  }, [load]);

  async function saveAssign() {
    if (!assign || busy) return;
    const problem = assignProblem(assign.userId, assign.account.keeperUserId, assign.reason);
    if (problem) { setError(problem); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      await call(`/accounts/${assign.account.id}/keeper`, keeperBody(assign.account.version, assign.userId, assign.account.keeperUserId ? assign.reason : undefined));
      setNotice(`Đã giao tài khoản “${assign.account.name}” cho ${people.find((p) => p.id === assign.userId)?.name ?? "kế toán"}. Người này thấy và xác nhận giao dịch của tài khoản ở Biến động ACB.`);
      setAssign(null);
      await load();
    } catch (e) { setError(keeperErrorText(codeOf(e), (e as Error).message)); await load(); }
    finally { setBusy(false); }
  }

  async function openRelease(account: KeptAccount) {
    setRelease({ account, reason: "", money: null });
    // the company money still in the account (S4), shown before anything is decided
    const m = await bank<Metrics>("/metrics").catch(() => null);
    setRelease((r) => (r && r.account.id === account.id ? { ...r, money: companyMoneyIn(m, account.id) } : r));
  }
  async function saveRelease() {
    if (!release || busy || reasonProblem(release.reason)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await call(`/accounts/${release.account.id}/keeper`, keeperBody(release.account.version, null, release.reason));
      setNotice(`Đã thôi giao tài khoản “${release.account.name}”. ${KEEPER_STAYS}`);
      setRelease(null);
      await load();
    } catch (e) { setError(keeperErrorText(codeOf(e), (e as Error).message)); setRelease(null); await load(); }
    finally { setBusy(false); }
  }

  async function saveConnect() {
    if (!connect || busy) return;
    const errors = connectProblems(connect.form);
    if (Object.keys(errors).length) { setConnect({ ...connect, errors }); return; }
    const state = connectState(connect.account, connectionOf(conns, connect.account.id), liveEnabled);
    if (state.kind !== "ready") { setError(state.text); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      let conn = connectionOf(conns, connect.account.id);
      if (state.steps.includes("create")) {
        const created = await bank<{ id: string }>("/connections", createBody(connect.account));
        // the new connection's version is on the list (the create answer does not carry it)
        conn = (await bank<{ data: Conn[] }>("/connections")).data.find((c) => c.id === created.id) ?? null;
        if (!conn) throw Error("Đã tạo kết nối nhưng chưa đọc lại được. Tải lại rồi bấm Nối tự động lần nữa.");
      }
      await bank(`/connections/${conn!.id}/activate`, activateBody(conn!.version, connect.form.evidence, connect.form.apiToken));
      setNotice(`Đã nối tự động tài khoản “${connect.account.name}”. ${POLLING_ACTIVATED(pollSecs)}`);
      setConnect(null); // the token leaves the page's memory with the form
      await load();
    } catch (e) {
      setError(connectErrorText(codeOf(e), (e as Error).message));
      setConnect((c) => (c ? { ...c, form: { ...c.form, apiToken: "" } } : c));
      await load();
    } finally { setBusy(false); }
  }

  if (accounts === null) return <StateBlock kind="loading" title="Đang tải người giữ tài khoản…" lines={2} />;
  return (
    <section id="nguoi-giu" className="flex flex-col gap-4" aria-labelledby="keepers-title" style={{ scrollMarginTop: 16 }}>
      <header className="acct-head">
        <div>
          <h2 id="keepers-title" className="acct-title">Người giữ tài khoản & nối tự động</h2>
          <p className="acct-lead">Tài khoản kế toán đứng tên người nhưng giữ tiền công ty. Giao cho đúng kế toán: người đó thấy và xác nhận giao dịch của tài khoản ở Biến động ACB. Khi người đó nghỉ, bấm Thôi giao. Hồ sơ và lịch sử luôn ở lại công ty.</p>
        </div>
      </header>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {notice && <p role="status" className="acct-notice">{notice}</p>}
      {accounts.length === 0 ? (
        <StateBlock kind="empty" title="Chưa có tài khoản ngân hàng nào tính vào sổ công ty" message="Ở danh mục bên trên, thêm hoặc sửa tài khoản ngân hàng và chọn “Cách tính vào sổ” là Công ty. Sau đó giao người giữ ở đây." />
      ) : (
        <ul className="acct-grid-2 list-none m-0 p-0" aria-label="Tài khoản ngân hàng của công ty">
          {accounts.map((a) => {
            const conn = connectionOf(conns, a.id);
            const state = connectState(a, conn, liveEnabled);
            const assigning = assign?.account.id === a.id;
            const connecting = connect?.account.id === a.id;
            return (
              <li key={a.id} className="acct-card acct-keeper-card">
                <div className="acct-money-card-head">
                  <span className="acct-feed-bank" aria-hidden="true"><Landmark size={20} /></span>
                  <div className="min-w-0">
                    <h3 className="acct-h3">{a.name}</h3>
                    <p className="acct-caption" style={{ margin: 0 }}>{[a.bankName, a.accountLast4 ? `···${a.accountLast4}` : null].filter(Boolean).join(" ")}</p>
                  </div>
                </div>

                <div className="acct-keeper-row">
                  <UserRound size={16} aria-hidden="true" />
                  <span>Người giữ: {a.keeperName ? <strong>{a.keeperName}</strong> : <span className="acct-warn-text">chưa giao</span>}</span>
                  <span className="acct-actions" style={{ marginLeft: "auto" }}>
                    <button type="button" className={`${buttonStyle} acct-btn--sm`} disabled={busy} onClick={() => { setAssign({ account: a, userId: "", reason: "" }); setError(""); }}>{a.keeperUserId ? "Đổi người giữ…" : "Giao cho…"}</button>
                    {a.keeperUserId && <button type="button" className={`${dangerStyle} acct-btn--sm`} disabled={busy} onClick={() => void openRelease(a)}>Thôi giao</button>}
                  </span>
                </div>
                {assigning && assign && (
                  <div className="acct-keeper-form" role="group" aria-label={`Giao tài khoản ${a.name}`}>
                    <label className="acct-label">Kế toán sẽ giữ tài khoản
                      <select className={inputStyle} value={assign.userId} onChange={(e) => setAssign({ ...assign, userId: e.target.value })}>
                        <option value="">Chọn…</option>
                        {people.filter((p) => p.id !== a.keeperUserId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </label>
                    {people.length === 0 && <p className="acct-caption" style={{ margin: 0 }}>Chưa có kế toán nào đang làm việc. Tạo tài khoản vai trò Kế toán ở Tài khoản người dùng trước.</p>}
                    {a.keeperUserId && (
                      <label className="acct-label">Lý do đổi người giữ
                        <input className={inputStyle} value={assign.reason} maxLength={300} placeholder={REASON_EXAMPLE} onChange={(e) => setAssign({ ...assign, reason: e.target.value })} />
                      </label>
                    )}
                    <div className="acct-actions">
                      <button type="button" className={primaryStyle} disabled={busy || !!assignProblem(assign.userId, a.keeperUserId, assign.reason)} onClick={() => void saveAssign()}>{busy ? "Đang lưu…" : "Giao"}</button>
                      <button type="button" className={buttonStyle} disabled={busy} onClick={() => setAssign(null)}>Thôi</button>
                    </div>
                  </div>
                )}

                <div className="acct-keeper-row">
                  <KeyRound size={16} aria-hidden="true" />
                  <span>{state.text}</span>
                  {state.kind === "active" && <Chip tone="ok">Tự động</Chip>}
                  {state.kind === "ready" && !connecting && (
                    <button type="button" className={`${primaryStyle} acct-btn--sm`} style={{ marginLeft: "auto" }} disabled={busy} onClick={() => { setConnect({ account: a, form: { apiToken: "", linked: false, evidence: defaultEvidence(a, a.keeperName, dateLabel(today())) }, errors: {} }); setError(""); }}>Nối tự động (SePay)</button>
                  )}
                </div>
                {connecting && connect && (
                  <form className="acct-keeper-form" noValidate aria-label={`Nối tự động tài khoản ${a.name}`} onSubmit={(e) => { e.preventDefault(); void saveConnect(); }}>
                    <p className="acct-caption" style={{ margin: 0 }}>Trước đó, chính chủ tài khoản tự liên kết tài khoản ACB của mình trên SePay (có OTP) và tạo mã API. Tracking chỉ đọc giao dịch, không chuyển tiền, không nhận mật khẩu hay OTP.</p>
                    <label className="acct-label">Mã API của SePay
                      <input className={inputStyle} type="password" autoComplete="off" value={connect.form.apiToken} onChange={(e) => setConnect({ ...connect, form: { ...connect.form, apiToken: e.target.value }, errors: { ...connect.errors, apiToken: "" } })} />
                      {connect.errors.apiToken && <span className="acct-error">{connect.errors.apiToken}</span>}
                    </label>
                    <label className="acct-check">
                      <input type="checkbox" checked={connect.form.linked} onChange={(e) => setConnect({ ...connect, form: { ...connect.form, linked: e.target.checked }, errors: { ...connect.errors, linked: "" } })} />
                      <span>Chủ tài khoản đã tự liên kết tài khoản trên SePay</span>
                    </label>
                    {connect.errors.linked && <span className="acct-error">{connect.errors.linked}</span>}
                    <label className="acct-label">Ghi lại (ai liên kết, ngày nào)
                      <input className={inputStyle} value={connect.form.evidence} maxLength={500} onChange={(e) => setConnect({ ...connect, form: { ...connect.form, evidence: e.target.value }, errors: { ...connect.errors, evidence: "" } })} />
                      {connect.errors.evidence && <span className="acct-error">{connect.errors.evidence}</span>}
                    </label>
                    <p className="acct-warn text-xs" style={{ margin: 0 }}>{TOKEN_WARNING}</p>
                    <div className="acct-actions">
                      <button type="submit" className={primaryStyle} disabled={busy}>{busy ? "Đang kiểm tra với SePay…" : "Nối tự động"}</button>
                      <button type="button" className={buttonStyle} disabled={busy} onClick={() => setConnect(null)}>Thôi</button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {release && (
        <Drawer
          open
          onClose={() => { if (!busy) setRelease(null); }}
          title={`Thôi giao: ${release.account.name}`}
          width={480}
          footer={<>
            <button type="button" className={dangerStyle} disabled={busy || !!reasonProblem(release.reason)} onClick={() => void saveRelease()}>{busy ? "Đang lưu…" : "Thôi giao"}</button>
            <button type="button" className={buttonStyle} disabled={busy} onClick={() => setRelease(null)}>Đóng</button>
          </>}
        >
          <div className="flex flex-col gap-3 text-sm">
            <p className={release.money?.value ? "acct-warn" : "acct-info"} style={{ margin: 0 }}>
              {release.money ? release.money.text : "Đang tính tiền công ty còn trong tài khoản…"}
            </p>
            <p style={{ margin: 0 }}>Trước khi thôi giao, nhờ {release.account.keeperName ?? "người giữ"} chuyển trả số tiền công ty còn lại về tài khoản công ty (hoặc người cấp tiền), rồi mới bấm Thôi giao.</p>
            <p className="acct-muted" style={{ margin: 0 }}>{KEEPER_STAYS}</p>
            <p className="acct-caption" style={{ margin: 0 }}>Tài khoản đang nối tự động bằng mã API của người giữ: tạm dừng hoặc ngắt kết nối ở “Nâng cao” bên dưới.</p>
            <label className="acct-label">Lý do thôi giao
              <input className={inputStyle} value={release.reason} maxLength={300} placeholder={REASON_EXAMPLE} onChange={(e) => setRelease({ ...release, reason: e.target.value })} />
            </label>
            {release.reason && reasonProblem(release.reason) && <p className="acct-error" style={{ margin: 0 }}>{reasonProblem(release.reason)}</p>}
          </div>
        </Drawer>
      )}
    </section>
  );
}
