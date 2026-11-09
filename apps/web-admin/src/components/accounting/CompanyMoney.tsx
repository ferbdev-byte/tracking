"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Landmark, RefreshCw } from "lucide-react";
import { authFetch, getToken } from "@/lib/auth";
import { buttonStyle, inputStyle, primaryStyle, today } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import { NO_BANK_ACCOUNT, NO_BANK_ACCOUNT_HELP } from "./paymentAccount";
import type { Metrics } from "./moneyLogic";
import { moneyCards, MONEY_PAGES, openingBody, openingErrorText, openingProblems, type KeptAccount, type MoneyCard, type OpeningForm } from "./companyMoneyLogic";

const TONE = { ok: "ok", bad: "danger", wait: "warn" } as const;

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function read<T>(url: string): Promise<T> {
  const token = getToken();
  const res = await authFetch(url);
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data.error || "Chưa tải được số liệu. Tải lại để kiểm tra."), { code: data.code });
  return data as T;
}

/**
 * "Tiền công ty" (SUPER_ADMIN): one card per company-book bank account — whose account holds the company's money, how much, the
 * bank balance and whether they agree, and this week's Đối chiếu tuần — then the owner's money pages. The one thing written here is
 * "Khai số dư đầu" (the existing PUT /accounting/accounts/:id with its version), shown only while the company money waits for it.
 */
export default function CompanyMoney() {
  const [m, setM] = useState<Metrics | null>(null);
  const [accounts, setAccounts] = useState<KeptAccount[]>([]);
  const [error, setError] = useState("");
  const [opening, setOpening] = useState<{ accountId: string; form: OpeningForm; tried: boolean; busy: boolean; error: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [metrics, list] = await Promise.all([
        read<Metrics>(`${API}/api/v1/bank-integration/metrics`),
        read<{ data: KeptAccount[] }>(`${API}/api/v1/accounting/accounts?all=1`),
      ]);
      setM(metrics); setAccounts(Array.isArray(list.data) ? list.data : []); setError("");
    } catch (e) { setError(errorWithFix(e)); }
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 60_000);
    return () => clearInterval(timer);
  }, [load]);

  const startOpening = (c: MoneyCard) => setOpening({
    accountId: c.accountId, tried: false, busy: false, error: "",
    form: { date: c.opening.date ?? today(), balance: c.opening.balance ?? "", company: c.opening.balance ?? "" },
  });
  const saveOpening = async (c: MoneyCard) => {
    if (!opening || opening.busy) return;
    const problems = openingProblems(opening.form, today());
    if (Object.keys(problems).length || c.opening.version === null) { setOpening({ ...opening, tried: true }); return; }
    setOpening({ ...opening, tried: true, busy: true, error: "" });
    try {
      const res = await authFetch(`${API}/api/v1/accounting/accounts/${c.accountId}`, { method: "PUT", body: JSON.stringify(openingBody(c.opening.version, opening.form)) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        await load();
        setOpening((o) => o && { ...o, busy: false, error: openingErrorText(data.code, data.error) });
        return;
      }
      setOpening(null);
      await load();
    } catch (e) { setOpening((o) => o && { ...o, busy: false, error: errorWithFix(e) }); }
  };

  const cards = moneyCards(m, accounts);
  return (
    <div className="flex flex-col gap-5">
      <header className="acct-head">
        <div>
          <p className="acct-eyebrow">Kế toán › Tiền công ty</p>
          <h1 className="acct-title">Tiền công ty đang ở đâu</h1>
          <p className="acct-lead">Công ty chưa mở được tài khoản doanh nghiệp nên tiền công ty nằm trong tài khoản đứng tên người. Mỗi ô dưới đây là một tài khoản tính vào sổ công ty: ai giữ, tiền công ty bao nhiêu, số dư ngân hàng, hai số có khớp không, và đối chiếu tuần này.</p>
        </div>
        <button type="button" className={`${buttonStyle} acct-btn--sm`} onClick={() => void load()} aria-label="Tải lại số liệu tiền công ty"><RefreshCw size={14} aria-hidden="true" /> Tải lại</button>
      </header>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {!m && !error && <StateBlock kind="loading" title="Đang tính tiền công ty…" lines={3} />}
      {m && !m.hasCompanyAccount && (
        <StateBlock kind="empty" title={NO_BANK_ACCOUNT} message={NO_BANK_ACCOUNT_HELP} actionLabel="Mở Thiết lập" actionHref="/accounting/accounts" />
      )}
      {cards.length > 0 && (
        <div className="acct-money-cards">
          {cards.map((c) => (
            <section key={c.accountId} className="acct-card acct-money-card" data-tone={c.match.tone} aria-labelledby={`money-${c.accountId}`}>
              <div className="acct-money-card-head">
                <span className="acct-feed-bank" aria-hidden="true"><Landmark size={20} /></span>
                <div className="min-w-0">
                  <h2 id={`money-${c.accountId}`} className="acct-h3">{c.title}</h2>
                  <p className="acct-caption" style={{ margin: 0 }}>{c.subtitle}</p>
                </div>
              </div>
              <dl className="acct-money-figures">
                <div>
                  <dt>Tiền công ty theo sổ</dt>
                  <dd className="acct-money-big acct-num">{c.company.value ?? <span className="acct-warn-text">Chưa tính được</span>}</dd>
                  {c.company.reason && <dd className="acct-caption">{c.company.reason}</dd>}
                </div>
                <div>
                  <dt>Số dư ngân hàng</dt>
                  <dd className="acct-money-mid acct-num">{c.bank.value ?? <span className="acct-warn-text">Chưa có</span>}</dd>
                  {c.bank.reason && <dd className="acct-caption">{c.bank.reason}</dd>}
                  {c.personal && <dd className="acct-caption">Trong đó tiền riêng của chủ tài khoản: {c.personal}</dd>}
                </div>
              </dl>
              <p className="acct-money-match" style={{ margin: 0 }}>
                <Chip tone={TONE[c.match.tone]}>{c.match.tone === "wait" && c.opening.needed ? "Chưa khai số dư đầu" : c.match.text}</Chip>
                {c.match.detail && <span className="acct-caption">{c.match.detail}</span>}
              </p>
              {c.opening.needed && (opening?.accountId === c.accountId ? (
                <form className="acct-opening" onSubmit={(e) => { e.preventDefault(); void saveOpening(c); }} aria-label={`Khai số dư đầu cho ${c.subtitle}`}>
                  <p className="acct-caption" style={{ margin: 0 }}>Mở app {c.opening.bank}, xem số dư lúc <b>đầu ngày</b> bắt đầu theo dõi (trước giao dịch đầu tiên của ngày đó). Tiền công ty thường là toàn bộ số dư; bớt đi nếu trong đó có tiền riêng của chủ tài khoản.</p>
                  <div className="acct-opening-fields">
                    {([["date", "Ngày bắt đầu theo dõi", "date"], ["balance", `Số dư ${c.opening.bank} đầu ngày`, "text"], ["company", "Trong đó tiền công ty", "text"]] as const).map(([k, label, type]) => {
                      const problem = opening.tried ? openingProblems(opening.form, today())[k] : undefined;
                      return (
                        <label key={k} className="flex flex-col gap-1">
                          <span className="acct-caption">{label}</span>
                          <input className={inputStyle} type={type} inputMode={type === "text" ? "numeric" : undefined} max={type === "date" ? today() : undefined}
                            value={opening.form[k]} aria-invalid={!!problem}
                            onChange={(e) => setOpening({ ...opening, form: { ...opening.form, [k]: e.target.value, ...(k === "balance" && opening.form.company === opening.form.balance ? { company: e.target.value } : {}) } })} />
                          {problem && <span className="acct-warn-text acct-caption">{problem}</span>}
                        </label>
                      );
                    })}
                  </div>
                  {opening.error && <p role="alert" className="acct-alert" style={{ margin: 0 }}>{opening.error}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" className={primaryStyle} disabled={opening.busy}>{opening.busy ? "Đang lưu…" : "Lưu số dư đầu"}</button>
                    <button type="button" className={buttonStyle} disabled={opening.busy} onClick={() => setOpening(null)}>Để sau</button>
                  </div>
                </form>
              ) : (
                <div className="acct-opening">
                  <p className="acct-caption" style={{ margin: 0 }}>Khai số dư {c.opening.bank} đầu ngày bắt đầu theo dõi để tính được tiền công ty trong tài khoản này.</p>
                  <div><button type="button" className={primaryStyle} onClick={() => startOpening(c)}>Khai số dư đầu</button></div>
                </div>
              ))}
              {c.week ? (
                <div className="acct-week" data-tone={c.week.tone} aria-label={`Đối chiếu ${c.week.title}`}>
                  <div className="acct-week-head">
                    <span className="acct-strong">Đối chiếu {c.week.title.toLowerCase()}</span>
                    <Chip tone={TONE[c.week.tone]}>{c.week.verdict}</Chip>
                  </div>
                  {c.week.rows.length > 0 && (
                    <dl className="acct-week-rows">
                      {c.week.rows.map((r) => <div key={r.label} className={r.strong ? "is-strong" : undefined}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}
                    </dl>
                  )}
                  {c.week.detail && <p className="acct-caption" style={{ margin: 0 }}>{c.week.detail}</p>}
                  {c.week.unrecorded.length > 0 && (
                    <>
                      <span className="acct-caption acct-strong">Biến động chưa có hồ sơ</span>
                      <ul className="acct-week-list">
                        {c.week.unrecorded.map((u) => <li key={u.id}><span className="acct-num">{u.date}</span><span className="acct-num acct-strong">{u.amount}</span><span className="acct-caption">{u.text}{u.machine ? " · máy đã nhận ra, chờ bấm xác nhận" : ""}</span></li>)}
                      </ul>
                      {c.week.unrecordedMore > 0 && <span className="acct-caption">và {c.week.unrecordedMore} biến động khác.</span>}
                      <Link href="/accounting/feed" className="acct-link">Mở Biến động ACB để xác nhận</Link>
                    </>
                  )}
                  {c.week.orphans.length > 0 && (
                    <>
                      <span className="acct-caption acct-strong">Hồ sơ ghi chuyển khoản, {c.week.bank} chưa có biến động</span>
                      <ul className="acct-week-list">
                        {c.week.orphans.map((o) => <li key={o.key}><span className="acct-num">{o.date}</span><span className="acct-num acct-strong">{o.amount}</span><span className="acct-caption">{o.text}</span></li>)}
                      </ul>
                      <span className="acct-caption">Kiểm tra lại số tiền, ngày và tài khoản của hồ sơ này.</span>
                    </>
                  )}
                  {c.pastWeeks.length > 0 && (
                    <ul className="acct-week-past" aria-label="Các tuần trước">
                      {c.pastWeeks.map((p) => <li key={p.key}><Chip tone={TONE[p.tone]}>{p.title}: {p.verdict}</Chip></li>)}
                    </ul>
                  )}
                </div>
              ) : c.weeksReason && <p className="acct-caption" style={{ margin: 0 }}>Đối chiếu tuần: {c.weeksReason}</p>}
              {!c.keeperName && <Link href="/accounting/accounts#nguoi-giu" className="acct-link">Giao người giữ tài khoản ở Thiết lập</Link>}
            </section>
          ))}
        </div>
      )}
      <section aria-labelledby="money-pages" className="flex flex-col gap-3">
        <h2 id="money-pages" className="acct-h2">Xem chi tiết</h2>
        <div className="acct-hub">
          {MONEY_PAGES.map((p) => (
            <Link key={p.href} href={p.href} className="acct-card acct-hub-card">
              <span className="min-w-0">
                <span className="acct-strong" style={{ display: "block" }}>{p.title}</span>
                <span className="acct-caption">{p.text}</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>
      <p className="acct-caption" style={{ margin: 0 }}>Số theo sổ là số kế toán đã ghi, không phải lợi nhuận hay số thuế. Hệ thống không chuyển tiền ngân hàng.</p>
    </div>
  );
}
