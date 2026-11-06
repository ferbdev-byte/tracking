"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Landmark, RefreshCw } from "lucide-react";
import { authFetch, getToken } from "@/lib/auth";
import { buttonStyle } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import { NO_BANK_ACCOUNT, NO_BANK_ACCOUNT_HELP } from "./paymentAccount";
import type { Metrics } from "./moneyLogic";
import { moneyCards, MONEY_PAGES, type KeptAccount } from "./companyMoneyLogic";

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
 * bank balance and whether they agree — then the owner's money pages. Read only: nothing here writes.
 */
export default function CompanyMoney() {
  const [m, setM] = useState<Metrics | null>(null);
  const [accounts, setAccounts] = useState<KeptAccount[]>([]);
  const [error, setError] = useState("");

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

  const cards = moneyCards(m, accounts);
  return (
    <div className="flex flex-col gap-5">
      <header className="acct-head">
        <div>
          <p className="acct-eyebrow">Kế toán › Tiền công ty</p>
          <h1 className="acct-title">Tiền công ty đang ở đâu</h1>
          <p className="acct-lead">Công ty chưa mở được tài khoản doanh nghiệp nên tiền công ty nằm trong tài khoản đứng tên người. Mỗi ô dưới đây là một tài khoản tính vào sổ công ty: ai giữ, tiền công ty bao nhiêu, số dư ngân hàng và hai số có khớp không.</p>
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
                <Chip tone={c.match.tone === "ok" ? "ok" : c.match.tone === "bad" ? "danger" : "warn"}>{c.match.text}</Chip>
                {c.match.detail && <span className="acct-caption">{c.match.detail}</span>}
              </p>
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
