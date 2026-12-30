"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, HandCoins, Receipt, FileUp, Banknote, RefreshCw, Wallet, ArrowLeftRight, FileWarning, CalendarClock } from "@/icons";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { money, dateLabel, today, buttonStyle, primaryStyle, kinds, type Entry, type Summary, type Module } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import type { Metrics } from "./moneyLogic";
import { useFunder, fundingArrived, funderInText, fundedTitle } from "./funderName";
import { NO_BANK_ACCOUNT, NO_BANK_ACCOUNT_HELP } from "./paymentAccount";
import { Tasks, TaskGroup, goFor, actionFor, INFO_ONLY, OWNER_ONLY, detailFor, dayChecks, monthChecks, Check, todayCards, type TodayCard, type TodayExtras } from "./myWorkLogic";
import { tabById } from "./accountingTabs";
import { companyMoney, bookFigures, firstSteps, recordState, moneyState, rowAction, type Figure } from "./overviewLogic";
import QuickLineBox from "./QuickLineBox";
import { SureMatchHint } from "./SureMatchCard";
import { isAccountingOwner, useScrap } from "./AccountingShell";
import type { Draft } from "./entryForm";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const INTRO_KEY = "acct-today-intro-v2";
const readIntro = () => { try { return window.localStorage.getItem(INTRO_KEY) === "done"; } catch { return true; } };
const writeIntro = () => { try { window.localStorage.setItem(INTRO_KEY, "done"); } catch { /* the hint simply shows again */ } };

const CheckRow = ({ c }: { c: Check }) => (
  <li className="acct-check-row">
    <span className={`acct-mark acct-mark--${c.ok === true ? "ok" : c.ok === false ? "bad" : "wait"}`} aria-label={c.ok === true ? "Đạt" : c.ok === false ? "Chưa đạt" : "Chưa biết"}>{c.ok === true ? "✓" : c.ok === false ? "✗" : "○"}</span>
    <span style={{ flex: 1 }}>{c.text}</span>
    {c.href && c.ok !== true && <Link href={c.href} className="acct-link">Làm ngay</Link>}
  </li>
);

const FigureTile = ({ f }: { f: Figure }) => {
  const body = (
    <>
      <p className="acct-metric-label">{f.label}</p>
      {f.value !== null ? <p className={`acct-metric-value acct-num${f.warn ? " acct-warn-text" : ""}`}>{f.value}</p> : <p className="acct-metric-value acct-warn-text" style={{ fontSize: 18 }}>Chưa tính được</p>}
      <p className="acct-metric-note">{f.note}</p>
    </>
  );
  const cls = `acct-metric${f.accent ? " acct-metric--accent" : ""}`;
  return f.href ? <Link href={f.href} className={`${cls} acct-metric--button`} style={{ textDecoration: "none" }}>{body}</Link> : <div className={cls}>{body}</div>;
};

const CARD_ICON: Record<TodayCard["key"], React.ElementType> = { feed: ArrowLeftRight, papers: FileWarning, advances: HandCoins, debts: CalendarClock, payroll: Banknote };
/** One big card on "Hôm nay": a count that leads to the work, in the colour of the tab it opens. */
const TodayTile = ({ c, onGo }: { c: TodayCard; onGo: (c: TodayCard) => void }) => {
  const Icon = CARD_ICON[c.key];
  const tab = tabById(c.tab);
  return (
    <button type="button" className="acct-card acct-today-card" data-empty={c.count === 0 || undefined} style={{ "--tab-color": tab.color, "--tab-tint": tab.tint } as React.CSSProperties} onClick={() => onGo(c)}>
      <span className="acct-today-card-top">
        <span className="acct-today-card-icon" aria-hidden="true"><Icon size={20} strokeWidth={2} /></span>
        <span className="acct-today-card-count acct-num">{c.count}{c.more ? "+" : ""}</span>
      </span>
      <span className="acct-today-card-title">{c.title}</span>
      <span className="acct-today-card-note">{c.note}</span>
    </button>
  );
};

export type Start = "expense" | "income" | "advance" | "purchase-now" | "purchase-debt" | "receivable";

/**
 * "Hôm nay" — the accountant's first screen (accounting UX redesign). It answers "what do I do today?":
 *   A. company money (only figures the API returns; book money and verified bank balance are kept apart),
 *   B. start a job (the six everyday jobs, each one click),
 *   C. what is waiting (only groups that have items; each row opens the right place),
 *   D. recent records (who made them, what, state, open).
 * End-of-day / end-of-month checks stay available, folded. Read-only: every write happens on the screen a button opens.
 */
export default function MyWork({ request, onOpenEntry, onSeeAll, onWant, onOpenModule, onSalaryAdvance, onQuick, onQuickForm, recent, summary, actor, reloadKey = 0 }: {
  request: (path: string, options?: RequestInit) => Promise<Response>;
  /** Changes whenever a record was written on this page (a "Ghi nhanh" line, a payment): the cards and the to-do list are read again. */
  reloadKey?: number;
  onOpenEntry: (id: string) => void;
  onSeeAll: (filter: string) => void;
  onWant: (want: Start) => void;
  onOpenModule: (module: Module, filter?: string) => void;
  onSalaryAdvance: () => void;
  /** "Ghi nhanh": save this Draft with the form's own steps / open the form with it. */
  onQuick: (draft: Omit<Draft, "id">) => void;
  onQuickForm: (draft: Omit<Draft, "id">) => void;
  /** This month's newest records (null while loading). */
  recent: Entry[] | null;
  summary: Summary | null;
  actor: string;
}) {
  const router = useRouter();
  const [tasks, setTasks] = useState<Tasks | null>(null);
  const [figures, setFigures] = useState<Metrics | null>(null);
  const [figuresFailed, setFiguresFailed] = useState(false);
  const giver = useFunder();
  // the funding queue and the "money arrived" button name the configured funder (never a nickname)
  // (the import row names the bank account in its detail line, so its title stays general: not every company account is ACB)
  const groupTitle = (g: TaskGroup) => (g.id === "FUNDING_CONFIRM" ? `Xác nhận tiền nhận từ ${funderInText(giver)}` : g.id === "IMPORT_STATEMENT" ? "Nhập sao kê ngân hàng hôm nay" : g.id === "SETTLEMENT" ? "Ứng tiền công việc cần quyết toán" : g.title);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [intro, setIntro] = useState(false);
  const [buying, setBuying] = useState(false);
  const scrap = useScrap() === true; // B242: debts and "Mua hàng" only while the scrap trade is on
  const [who, setWho] = useState<{ name: string; role: string } | null>(null);
  const [extras, setExtras] = useState<TodayExtras | null>(null);

  const load = useCallback(async () => {
    try {
      const token = getToken();
      // bank figures are the SUPER_ADMIN's (owner decision 06/11/2026): the accountant's page never asks for them
      const owner = isAccountingOwner(getUserInfo()?.role);
      // the big cards: reads only; a source that does not answer shows no card (never a made-up zero)
      const optional = (path: string) => request(path).then((r) => r.json()).catch(() => null);
      const month = today().slice(0, 7);
      const [t, m, feed, missing, payroll] = await Promise.all([
        request("/tasks").then((r) => r.json()),
        owner ? authFetch(`${API}/api/v1/bank-integration/metrics`).then(async (r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null),
        optional("/bank/feed"),
        optional("/documents/missing"),
        optional(`/payroll-sources?month=${month}`),
      ]);
      if (token !== getToken()) return;
      setTasks(t as Tasks); setFigures(m as Metrics | null); setFiguresFailed(owner && m === null); setError("");
      setExtras({
        feed: feed && Array.isArray(feed.accounts) ? feed : null,
        missing: missing && Array.isArray(missing.data) ? missing.data : null,
        payroll: payroll && Array.isArray(payroll.data) ? payroll.data : null,
        month,
      });
    } catch (e) { setError(errorWithFix(e)); }
  }, [request]);

  useEffect(() => {
    const info = getUserInfo();
    setWho(info ? { name: info.username, role: info.role } : null);
    setIntro(!readIntro());
    // The greeting uses the person's full name when the server has it.
    authFetch(`${API}/api/v1/auth/me`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (d?.user?.fullName) setWho((w) => ({ name: d.user.fullName, role: w?.role ?? d.user.role }));
    }).catch(() => undefined);
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 60_000);
    return () => clearInterval(timer);
  }, [load, reloadKey]);

  const go = (g: TaskGroup) => {
    const target = goFor(g);
    if (target.kind === "href") router.push(target.href);
    else if (target.kind === "entry") onOpenEntry(target.id);
    else if (target.kind === "salaryAdvance") onSalaryAdvance();
    else onSeeAll(target.filter);
  };

  if (error && !tasks) return <p role="alert" className="acct-alert">{error}</p>;
  if (!tasks) return <StateBlock kind="loading" title="Đang tải việc hôm nay…" lines={4} />;

  const isOwner = isAccountingOwner(who?.role);
  const groups = tasks.groups.filter((g) => !INFO_ONLY.includes(g.id));
  const info = tasks.groups.filter((g) => INFO_ONLY.includes(g.id));
  const todo = groups.reduce((n, g) => n + g.total, 0);
  const now = today();
  const weekday = new Date(`${now}T12:00:00Z`).toLocaleDateString("vi-VN", { weekday: "long" });
  const latest = figures?.accounts.map((a) => a.account.latestLineDate).filter(Boolean).sort().pop() ?? null;
  const showMonth = Number(now.slice(8, 10)) >= 25;
  const hasBank = figures ? figures.hasCompanyAccount : null;
  const company = companyMoney(figures, fundedTitle(giver));
  const book = bookFigures(summary, figures);
  const day = dayChecks(tasks, figures, isOwner);
  const dayLeft = day.filter((c) => c.ok === false).length;

  const STARTS: { key: string; title: string; desc: string; icon: React.ElementType; run: () => void }[] = [
    { key: "expense", title: "Ghi khoản chi", desc: "Tiền đã hoặc sắp chi: xăng dầu, sửa xe, mua vật tư…", icon: ArrowUpRight, run: () => onWant("expense") },
    { key: "income", title: "Ghi khoản thu", desc: "Khách trả tiền, bán hàng, thu nợ", icon: ArrowDownLeft, run: () => onWant("income") },
    { key: "salary", title: "Ứng lương", desc: "Chọn nhân viên, nhập tiền ứng, xác nhận một lần", icon: Wallet, run: onSalaryAdvance },
    { key: "advance", title: "Ứng tiền công việc", desc: "Đưa trước để mua vật tư, đi công tác; quyết toán sau", icon: HandCoins, run: () => onWant("advance") },
    { key: "debts", title: "Công nợ", desc: "Ai còn nợ công ty, công ty còn nợ ai, khoản quá hạn", icon: Receipt, run: () => onOpenModule("debts") },
    { key: "import", title: "Nhập sao kê", desc: hasBank === false ? "Cần chủ thiết lập tài khoản ngân hàng trước" : "Tải file sao kê ngân hàng để đối soát", icon: FileUp, run: () => router.push("/accounting/bank#nhap-sao-ke") },
    { key: "payroll", title: "Lương", desc: "Lập hồ sơ trả lương từ bảng lương đã phát hành", icon: Banknote, run: () => onOpenModule("payroll") },
  ].filter((s) => (isOwner || s.key !== "import") && (scrap || s.key !== "debts")); // statements are the SUPER_ADMIN's

  return (
    <div className="flex flex-col gap-4 acct-today-root">
      <div className="acct-card-head" style={{ marginBottom: 0, flexWrap: "wrap", gap: 8 }}>
        <div>
          <p className="acct-eyebrow">Kế toán › Hôm nay</p>
          <h1 className="acct-title">Chào {who?.name ?? ""}, hôm nay cần làm gì?</h1>
          <p className="acct-caption">
            {weekday.charAt(0).toUpperCase() + weekday.slice(1)}, {dateLabel(now)} ·{" "}
            {todo ? <strong>{todo} việc đang chờ</strong> : "không có việc nào đang chờ"}
            {hasBank ? <> · {latest ? <>sao kê mới nhất: {dateLabel(latest)}</> : "chưa có sao kê nào"}</> : null}
          </p>
        </div>
        <button type="button" className={`${buttonStyle} acct-btn--sm`} onClick={() => void load()} aria-label="Tải lại trang Hôm nay"><RefreshCw size={14} aria-hidden="true" /> Tải lại</button>
      </div>
      {error && <p role="alert" className="acct-alert">{error}</p>}

      {/* Giao diện mới (07/11/2026): the main work of the day as a few big cards, each opening the place where it is done */}
      {extras && (
        <section className="acct-today-cards" aria-label="Việc chính hôm nay">
          {todayCards(tasks, extras).filter((c) => scrap || c.key !== "debts").map((c) => (
            <TodayTile key={c.key} c={c} onGo={(card) => {
              if (card.go.kind === "href") router.push(card.go.href);
              else if (card.go.kind === "filter") onSeeAll(card.go.filter);
              else if (card.go.kind === "module") onOpenModule(card.go.module);
            }} />
          ))}
        </section>
      )}

      <QuickLineBox request={request} onRecord={onQuick} onOpenForm={onQuickForm} onSalaryAdvance={onSalaryAdvance} />
      {isOwner && <SureMatchHint />}

      {intro && (
        <section className="acct-card acct-intro" aria-labelledby="intro-h">
          <div style={{ flex: "1 1 360px" }}>
            <h2 id="intro-h" className="acct-h2">Lần đầu dùng? Trang này cho biết hôm nay cần làm gì</h2>
            <ol className="acct-intro-steps">
              {firstSteps(hasBank, isOwner).map((s, i) => <li key={s}><span className="acct-step-no">{i + 1}</span>{s}</li>)}
            </ol>
          </div>
          <Link href="/accounting/guide" className={buttonStyle} onClick={() => { writeIntro(); }}>Hướng dẫn chi tiết</Link>
          <button type="button" className={primaryStyle} onClick={() => { writeIntro(); setIntro(false); }}>Đã hiểu, ẩn đi</button>
        </section>
      )}

      {/* Bố cục làm mới (06/11/2026): việc cần làm ở cột chính, ngay dưới lời chào; tiền công ty ở cột phải. */}
      <div className="acct-today">
        <div className="flex min-w-0 flex-col gap-4">
          {/* C — what is waiting */}
          <section className="acct-card" aria-labelledby="today-h">
            <div className="acct-card-head" style={{ flexWrap: "wrap" }}>
              <h2 id="today-h" className="acct-h2">Việc cần xử lý {todo > 0 && <Chip tone="warn">{todo}</Chip>}</h2>
              <span className="acct-caption">Làm từ trên xuống. Việc xong sẽ tự ẩn.</span>
            </div>
            {groups.length === 0 ? (
              <div className="acct-done"><span className="acct-mark acct-mark--ok acct-mark--lg" aria-hidden="true">✓</span><div><strong>Không còn việc nào đang chờ</strong><p className="acct-caption">Khi có khoản mới cần làm, nó sẽ hiện ở đây.</p></div></div>
            ) : (
              <ol className="acct-todo">
                {groups.map((g, i) => {
                  const expanded = open === g.id;
                  const ownerRow = OWNER_ONLY.includes(g.id) || (isOwner && ["REVIEW", "ENTRY_ADJUSTMENT", "BIG_SPEND"].includes(g.id));
                  return (
                    <li key={g.id} className={ownerRow ? "acct-todo-owner" : undefined}>
                      <div className="acct-todo-row">
                        <span className="acct-step-no" aria-hidden="true">{i + 1}</span>
                        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                          <strong>{groupTitle(g)}</strong> <Chip tone={g.items.some((x) => x.overdue) ? "danger" : "warn"}>{g.total}</Chip>
                          {ownerRow && <> <Chip tone="info">Việc của chủ</Chip></>}
                          <p className="acct-caption">{detailFor(g)}</p>
                        </div>
                        {g.items.length > 1 && <button type="button" className={`${buttonStyle} acct-btn--sm acct-btn--ghost`} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : g.id)}>{expanded ? "Ẩn" : "Xem từng khoản"}</button>}
                        <button type="button" className={`${i === 0 ? primaryStyle : buttonStyle} acct-btn--sm`} onClick={() => go(g)}>{actionFor(g)}</button>
                      </div>
                      {expanded && (
                        <ul className="acct-todo-items">
                          {g.items.map((x) => (
                            <li key={x.id}>
                              {x.action.target.type === "ENTRY"
                                ? <button type="button" className="acct-link" onClick={() => onOpenEntry(x.action.target.id)}>{x.title}</button>
                                : <span>{x.title}</span>}
                              {x.party ? ` · ${x.party}` : ""}{x.amount ? ` · ${x.direction === "IN" ? "+" : x.direction === "OUT" ? "−" : ""}${money(x.amount)}` : ""}{x.date ? ` · ${dateLabel(x.date)}` : ""}
                            </li>
                          ))}
                          {g.total > g.items.length && <li className="acct-caption">… và {g.total - g.items.length} khoản khác</li>}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            {info.map((g) => {
              const to = goFor(g);
              return <p key={g.id} className="acct-caption mt-2">Đang chờ chủ: {groupTitle(g).toLowerCase()} ({g.total}). {to.kind === "entry"
                ? <button type="button" className="acct-link" onClick={() => onOpenEntry(to.id)}>Xem</button>
                : <Link href={to.kind === "href" ? to.href : "/payroll"} className="acct-link">Xem</Link>}</p>;
            })}
          </section>

          {/* D — recent records */}
          <section className="acct-card" aria-labelledby="recent-h">
            <div className="acct-card-head">
              <h2 id="recent-h" className="acct-h2">Hồ sơ gần đây trong tháng</h2>
              <button type="button" className="acct-link" onClick={() => onOpenModule("cash", "ALL")}>Xem tất cả →</button>
            </div>
            {recent === null ? <StateBlock kind="loading" title="Đang tải hồ sơ…" lines={2} /> : recent.length === 0 ? (
              <StateBlock kind="empty" title="Chưa có hồ sơ nào trong tháng này" message="Bấm “Ghi khoản chi” hoặc “Ghi khoản thu” để bắt đầu." />
            ) : (
              <ul className="acct-recent">
                {recent.map((e) => {
                  const r = recordState(e), m = moneyState(e);
                  return (
                    <li key={e.id}>
                      <div className="min-w-0" style={{ flex: "1 1 260px" }}>
                        <p className="acct-strong" style={{ margin: 0 }}>{e.title}</p>
                        <p className="acct-caption" style={{ margin: 0 }}>{kinds[e.kind] ?? e.kind} · {e.party} · {dateLabel(e.date)} · {e.creatorName} lập</p>
                      </div>
                      <p className="acct-strong acct-num" style={{ margin: 0, whiteSpace: "nowrap" }}>{money(e.amount)}</p>
                      <span className="flex flex-wrap gap-1"><Chip tone={r.tone === "ok" ? "ok" : r.tone === "bad" ? "danger" : r.tone === "wait" ? "warn" : "mute"}>{r.label}</Chip><Chip tone={m.tone === "ok" ? "ok" : m.tone === "neutral" ? "mute" : "warn"}>{m.label}</Chip></span>
                      <button type="button" className={`${buttonStyle} acct-btn--sm`} onClick={() => onOpenEntry(e.id)}>{rowAction(e, actor)}</button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="acct-today-side">
        {/* B — start a job */}
        <section aria-labelledby="start-h" className="acct-card acct-start">
          <h2 id="start-h" className="acct-h2">Bắt đầu một việc</h2>
          <div className="acct-want acct-want--list">
            {STARTS.map((s) => {
              const Icon = s.icon;
              return (
                <button key={s.key} type="button" onClick={s.run}>
                  <span className="acct-want-t"><Icon size={16} aria-hidden="true" /> {s.title}</span>
                  <span className="acct-want-d">{s.desc}</span>
                </button>
              );
            })}
          </div>
          <p className="acct-caption mt-3" style={{ marginBottom: 4 }}>Việc khác</p>
          <div className="flex flex-col items-start gap-1">
            {scrap && <button type="button" className="acct-link" onClick={() => setBuying(true)}>Mua hàng (trả ngay hay mua nợ)</button>}
            {isOwner && <button type="button" className="acct-link" onClick={() => router.push("/accounting/cashflow#tien-cap")}>{fundingArrived(giver)}</button>}
            {scrap && <button type="button" className="acct-link" onClick={() => onWant("receivable")}>Ghi khoản khách còn nợ</button>}
          </div>
          {buying && (
            <div className="acct-card acct-card--tight mt-2" role="group" aria-label="Mua hàng: trả tiền ngay hay mua nợ?">
              <p className="acct-strong">Trả tiền ngay hay mua nợ?</p>
              <div className="acct-actions mt-2">
                <button type="button" className={primaryStyle} onClick={() => { setBuying(false); onWant("purchase-now"); }}>Trả tiền ngay</button>
                <button type="button" className={buttonStyle} onClick={() => { setBuying(false); onWant("purchase-debt"); }}>Mua nợ (ghi công nợ, có hạn trả)</button>
                <button type="button" className={`${buttonStyle} acct-btn--ghost`} onClick={() => setBuying(false)}>Thôi</button>
              </div>
            </div>
          )}
        </section>

        {/* A — company money: one figure per row in the side column */}
        <section aria-labelledby="money-h" className="acct-card acct-money-side">
          <div className="acct-card-head" style={{ marginBottom: 4 }}>
            <h2 id="money-h" className="acct-h2">{isOwner ? "Tiền công ty" : "Số theo sổ"}</h2>
          </div>
          <div className="acct-money-row">
            {/* bank money (funded, spent, left, not reconciled) is the SUPER_ADMIN's; the accountant sees the figures of the books only */}
            {!isOwner ? null : company ? company.map((f) => <FigureTile key={f.key} f={f} />) : hasBank === false ? (
              <div className="acct-metric acct-money-none" role="status">
                <p className="acct-metric-label">Tiền đã nạp · đã chi · còn lại · chưa đối soát</p>
                <p className="acct-strong" style={{ margin: "4px 0 0" }}>{NO_BANK_ACCOUNT}</p>
                <p className="acct-metric-note">Các số này cần tài khoản ngân hàng. {NO_BANK_ACCOUNT_HELP}</p>
                {isOwner && <Link href="/accounting/accounts" className={`${buttonStyle} acct-btn--sm mt-2`}>Mở Thiết lập › Tài khoản</Link>}
              </div>
            ) : (
              <div className="acct-metric acct-money-none">
                <p className="acct-metric-label">Tiền theo ngân hàng</p>
                <p className="acct-metric-note">{figuresFailed ? "Chưa tải được. Bấm Tải lại để thử lại." : "Đang tải…"}</p>
              </div>
            )}
            {book.map((f) => <FigureTile key={f.key} f={f} />)}
          </div>
          {hasBank && <Link href="/accounting/cashflow" className="acct-link acct-money-more">Xem chi tiết tiền &amp; đối soát →</Link>}
          <p className="acct-caption" style={{ margin: "8px 0 0" }}>Số theo sổ là số kế toán đã ghi; không phải số dư ngân hàng đã xác minh, không phải lợi nhuận hay số thuế.</p>
        </section>
        </div>
      </div>

      <details className="acct-details acct-card acct-card--tight">
        <summary>Kiểm tra cuối ngày{dayLeft ? ` · còn ${dayLeft} mục chưa đạt` : " · các mục đều đạt hoặc chưa áp dụng"}</summary>
        <div className="acct-grid-2 mt-2">
          <section aria-labelledby="day-h">
            <h3 id="day-h" className="acct-h3">Cuối ngày</h3>
            <p className="acct-caption">Hệ thống tự đánh dấu, bạn không cần tick.</p>
            <ul className="acct-checks">{day.map((c) => <CheckRow key={c.text} c={c} />)}</ul>
          </section>
          <section aria-labelledby="month-h">
            <h3 id="month-h" className="acct-h3">Cuối tháng {Number(now.slice(5, 7))}</h3>
            {showMonth
              ? <ul className="acct-checks">{monthChecks(tasks, figures, isOwner).map((c) => <CheckRow key={c.text} c={c} />)}</ul>
              : <p className="acct-caption">Hiện đầy đủ từ ngày 25. Chưa có nút khóa sổ: việc khóa kỳ đang chờ chủ quyết.</p>}
            {showMonth && isOwner && <Link href="/accounting/cofounder" className={`${buttonStyle} mt-2`}>Xem báo cáo tháng</Link>}
          </section>
        </div>
      </details>
    </div>
  );
}
