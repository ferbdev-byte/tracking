"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, HandCoins, Receipt, FileUp, Banknote, RefreshCw, Wallet } from "@/icons";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { money, dateLabel, today, buttonStyle, primaryStyle, type Module } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import type { Metrics } from "./moneyLogic";
import { useFunder, fundingArrived, funderInText } from "./funderName";
import { Tasks, TaskGroup, goFor, actionFor, INFO_ONLY, OWNER_ONLY, detailFor, dayChecks, monthChecks, Check, queueFor, menuExtra, monthBefore, type QueueExtras } from "./myWorkLogic";
import { firstSteps } from "./overviewLogic";
import { SureMatchHint } from "./SureMatchCard";
import { PapersToConfirm } from "./DocumentInbox";
import { isAccountingOwner, setQueueExtra, useScrap } from "./AccountingShell";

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

export type Start = "expense" | "income" | "advance" | "purchase-now" | "purchase-debt" | "receivable";

/**
 * "Cần xử lý" (B257, owner 27/12/2026; the old "Hôm nay"): the accountant's first job screen. It answers "what is waiting?" in ONE
 * numbered queue: the server's to-do groups (GET /tasks) and, from existing reads, the bank movements waiting for their keeper, the
 * papers the machine read, the salary advances waiting for a transfer and the payroll not yet recorded (queueFor). Work from the
 * top; a job done leaves the queue. Papers are confirmed right in their row, in Giấy tờ's own box; every other row opens the screen
 * where the job is done. Beside the queue: start a job. End-of-day / end-of-month checks stay, folded. Money figures are on Dòng
 * tiền, the records and "Ghi nhanh" on Thu chi. This file never writes.
 */
export default function MyWork({ request, onOpenEntry, onSeeAll, onWant, onOpenModule, onSalaryAdvance, reloadKey = 0 }: {
  request: (path: string, options?: RequestInit) => Promise<Response>;
  /** Changes whenever a record was written on this page (a payment, a form): the queue is read again. */
  reloadKey?: number;
  onOpenEntry: (id: string) => void;
  onSeeAll: (filter: string) => void;
  onWant: (want: Start) => void;
  /** `month` (YYYY-MM): open the screen on that month, e.g. Trả lương on last month's slips. */
  onOpenModule: (module: Module, filter?: string, month?: string) => void;
  onSalaryAdvance: () => void;
}) {
  const router = useRouter();
  const [tasks, setTasks] = useState<Tasks | null>(null);
  const [figures, setFigures] = useState<Metrics | null>(null);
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
  const [extras, setExtras] = useState<QueueExtras | null>(null);

  const load = useCallback(async () => {
    try {
      const token = getToken();
      // bank figures are the SUPER_ADMIN's (owner decision 06/11/2026): the accountant's page never asks for them
      const owner = isAccountingOwner(getUserInfo()?.role);
      // the rows added to the queue: reads only; a source that does not answer adds no row (never a made-up zero)
      const optional = (path: string) => request(path).then((r) => r.json()).catch(() => null);
      const month = today().slice(0, 7), lastMonth = monthBefore(month);
      const [t, m, feed, papers, advances, payroll, lastPayroll] = await Promise.all([
        request("/tasks").then((r) => r.json()),
        owner ? authFetch(`${API}/api/v1/bank-integration/metrics`).then(async (r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null),
        // the SUPER_ADMIN's statement lines are rows of /tasks already: the feed is read for the keeper only
        owner ? Promise.resolve(null) : optional("/bank/feed"),
        authFetch(`${API}/api/v1/papers`).then(async (r) => (r.ok ? r.json() : null)).catch(() => null),
        optional("/salary-advances"),
        optional(`/payroll-sources?month=${month}`),
        optional(`/payroll-sources?month=${lastMonth}`),
      ]);
      if (token !== getToken()) return;
      const x: QueueExtras = {
        feed: feed && Array.isArray(feed.accounts) ? feed : null,
        papers: papers && Array.isArray(papers.data) ? papers.data : null,
        advances: advances && Array.isArray(advances.data) ? advances.data : null,
        payroll: payroll && Array.isArray(payroll.data) ? payroll.data : null,
        month,
        lastPayroll: lastPayroll && Array.isArray(lastPayroll.data) ? lastPayroll.data : null,
        lastMonth,
      };
      setTasks(t as Tasks); setFigures(m as Metrics | null); setExtras(x); setError("");
      // the menu's count adds these rows (less the advance records they take out of PAYMENT), so it says the same number as this page
      setQueueExtra(menuExtra(t, x, owner));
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
    else if (target.kind === "payroll") onOpenModule("payroll", undefined, target.month);
    else onSeeAll(target.filter);
  };

  if (error && !tasks) return <p role="alert" className="acct-alert">{error}</p>;
  if (!tasks) return <StateBlock kind="loading" title="Đang tải việc cần xử lý…" lines={4} />;

  const isOwner = isAccountingOwner(who?.role);
  const queue = queueFor(tasks, extras, isOwner);
  const info = tasks.groups.filter((g) => INFO_ONLY.includes(g.id));
  const todo = queue.reduce((n, g) => n + g.total, 0);
  const now = today();
  const weekday = new Date(`${now}T12:00:00Z`).toLocaleDateString("vi-VN", { weekday: "long" });
  const latest = figures?.accounts.map((a) => a.account.latestLineDate).filter(Boolean).sort().pop() ?? null;
  const showMonth = Number(now.slice(8, 10)) >= 25;
  const hasBank = figures ? figures.hasCompanyAccount : null;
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
          <p className="acct-eyebrow">Kế toán › Cần xử lý</p>
          <h1 className="acct-title">Chào {who?.name ?? ""}, {todo ? `còn ${todo} việc cần xử lý` : "không còn việc nào đang chờ"}</h1>
          <p className="acct-caption">
            {weekday.charAt(0).toUpperCase() + weekday.slice(1)}, {dateLabel(now)}
            {hasBank ? <> · {latest ? <>sao kê mới nhất: {dateLabel(latest)}</> : "chưa có sao kê nào"}</> : null}
          </p>
        </div>
        <button type="button" className={`${buttonStyle} acct-btn--sm`} onClick={() => void load()} aria-label="Tải lại trang Cần xử lý"><RefreshCw size={14} aria-hidden="true" /> Tải lại</button>
      </div>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {isOwner && <SureMatchHint />}

      {intro && (
        <section className="acct-card acct-intro" aria-labelledby="intro-h">
          <div style={{ flex: "1 1 360px" }}>
            <h2 id="intro-h" className="acct-h2">Lần đầu dùng? Trang này gom mọi việc đang chờ</h2>
            <ol className="acct-intro-steps">
              {firstSteps(hasBank, isOwner).map((s, i) => <li key={s}><span className="acct-step-no">{i + 1}</span>{s}</li>)}
            </ol>
          </div>
          <Link href="/accounting/guide" className={buttonStyle} onClick={() => { writeIntro(); }}>Hướng dẫn chi tiết</Link>
          <button type="button" className={primaryStyle} onClick={() => { writeIntro(); setIntro(false); }}>Đã hiểu, ẩn đi</button>
        </section>
      )}

      {/* B257: one queue in the main column; starting a job beside it */}
      <div className="acct-today">
        <section className="acct-card" aria-labelledby="today-h">
          <div className="acct-card-head" style={{ flexWrap: "wrap" }}>
            <h2 id="today-h" className="acct-h2">Việc cần xử lý {todo > 0 && <Chip tone="warn">{todo}</Chip>}</h2>
            <span className="acct-caption">Làm từ trên xuống. Xong việc nào, việc đó tự ẩn.</span>
          </div>
          {queue.length === 0 ? (
            <div className="acct-done"><span className="acct-mark acct-mark--ok acct-mark--lg" aria-hidden="true">✓</span><div><strong>Không còn việc nào đang chờ</strong><p className="acct-caption">Khi có khoản mới cần làm, nó sẽ hiện ở đây.</p></div></div>
          ) : (
            <ol className="acct-todo">
              {queue.map((g, i) => {
                const expanded = open === g.id;
                // papers are confirmed in their row, with Giấy tờ's own box (it saves, then this queue is read again)
                const inPlace = g.id === "PAPERS_READ";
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
                      <button type="button" className={`${i === 0 ? primaryStyle : buttonStyle} acct-btn--sm`} aria-expanded={inPlace ? expanded : undefined}
                        onClick={() => (inPlace ? setOpen(expanded ? null : g.id) : go(g))}>{inPlace && expanded ? "Ẩn" : actionFor(g)}</button>
                    </div>
                    {expanded && inPlace && <div className="acct-todo-place"><PapersToConfirm onSaved={() => void load()} /></div>}
                    {expanded && !inPlace && (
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

        <div className="acct-today-side">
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
