"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { money, dateLabel, today, buttonStyle, primaryStyle } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import type { Metrics } from "./moneyLogic";
import { useFunder, fundingArrived, funderInText } from "./funderName";
import { Tasks, TaskGroup, goFor, ACTION, INFO_ONLY, OWNER_ONLY, detailFor, dayChecks, monthChecks, WANTS, Want, Check } from "./myWorkLogic";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const INTRO_KEY = "acct-mywork-intro-v1";
const readIntro = () => { try { return window.localStorage.getItem(INTRO_KEY) === "done"; } catch { return true; } };
const writeIntro = () => { try { window.localStorage.setItem(INTRO_KEY, "done"); } catch { /* the hint simply shows again */ } };

const CheckRow = ({ c }: { c: Check }) => (
  <li className="acct-check-row">
    <span className={`acct-mark acct-mark--${c.ok === true ? "ok" : c.ok === false ? "bad" : "wait"}`} aria-label={c.ok === true ? "Đạt" : c.ok === false ? "Chưa đạt" : "Chưa biết"}>{c.ok === true ? "✓" : c.ok === false ? "✗" : "○"}</span>
    <span style={{ flex: 1 }}>{c.text}</span>
    {c.href && c.ok !== true && <Link href={c.href} className="acct-link">Làm ngay</Link>}
  </li>
);

/**
 * "Việc của tôi" (spec 34 §3): the first screen of the accountant. What to do today, in the order it has to be done, with one
 * button per row that opens the right place. Read-only: every action happens on the screen the button opens.
 */
export default function MyWork({ request, onOpenEntry, onSeeAll, onWant }: {
  request: (path: string, options?: RequestInit) => Promise<Response>;
  onOpenEntry: (id: string) => void;
  onSeeAll: (filter: string) => void;
  onWant: (want: "expense" | "income" | "advance" | "purchase-now" | "purchase-debt") => void;
}) {
  const router = useRouter();
  const [tasks, setTasks] = useState<Tasks | null>(null);
  const [figures, setFigures] = useState<Metrics | null>(null);
  const giver = useFunder();
  // the funding queue and the "money arrived" button name the configured funder (never a nickname)
  const groupTitle = (g: TaskGroup) => (g.id === "FUNDING_CONFIRM" ? `Xác nhận tiền nhận từ ${funderInText(giver)}` : g.title);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [intro, setIntro] = useState(false);
  const [buying, setBuying] = useState(false);
  const [who, setWho] = useState<{ username: string; role: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const token = getToken();
      const [t, m] = await Promise.all([
        request("/tasks").then((r) => r.json()),
        authFetch(`${API}/api/v1/bank-integration/metrics`).then(async (r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (token !== getToken()) return;
      setTasks(t as Tasks); setFigures(m as Metrics | null); setError("");
    } catch (e) { setError(errorWithFix(e)); }
  }, [request]);

  useEffect(() => { setWho(getUserInfo()); setIntro(!readIntro()); }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 60_000);
    return () => clearInterval(timer);
  }, [load]);

  const go = (g: TaskGroup) => {
    const target = goFor(g);
    if (target.kind === "href") router.push(target.href);
    else if (target.kind === "entry") onOpenEntry(target.id);
    else onSeeAll(target.filter);
  };
  const want = (k: Want) => {
    if (k === "funding") router.push("/accounting/cashflow#tien-cap");
    else if (k === "import") router.push("/accounting/bank#nhap-sao-ke");
    else if (k === "purchase") setBuying(true);
    else onWant(k);
  };

  if (error && !tasks) return <p role="alert" className="acct-alert">{error}</p>;
  if (!tasks) return <StateBlock kind="loading" title="Đang tải việc hôm nay…" lines={4} />;

  const isOwner = who?.role === "SUPER_ADMIN";
  const groups = tasks.groups.filter((g) => !INFO_ONLY.includes(g.id));
  const info = tasks.groups.filter((g) => INFO_ONLY.includes(g.id));
  const todo = groups.reduce((n, g) => n + g.total, 0);
  const bankOpen = (tasks.groups.find((g) => g.id === "BANK_UNCLASSIFIED")?.total ?? 0) + (tasks.groups.find((g) => g.id === "BANK_TO_BOOK")?.total ?? 0);
  const overdue = tasks.groups.reduce((n, g) => n + g.items.filter((i) => i.overdue).length, 0);
  const now = today();
  const weekday = new Date(`${now}T12:00:00Z`).toLocaleDateString("vi-VN", { weekday: "long" });
  const latest = figures?.accounts.map((a) => a.account.latestLineDate).filter(Boolean).sort().pop() ?? null;
  const showMonth = Number(now.slice(8, 10)) >= 25;
  const day = dayChecks(tasks, figures);

  return (
    <div className="flex flex-col gap-4">
      <div className="acct-card-head" style={{ marginBottom: 0, flexWrap: "wrap", gap: 8 }}>
        <div>
          <h2 className="acct-title" style={{ fontSize: 22 }}>Chào {who?.username ?? ""}</h2>
          <p className="acct-caption">{weekday.charAt(0).toUpperCase() + weekday.slice(1)}, {dateLabel(now)} · {latest ? <>Sao kê mới nhất: <strong>{dateLabel(latest)}</strong></> : "chưa có sao kê nào"}</p>
        </div>
        <button type="button" className={`${buttonStyle} acct-btn--sm`} onClick={() => void load()} aria-label="Tải lại việc hôm nay"><RefreshCw size={14} aria-hidden="true" /> Tải lại</button>
      </div>
      {error && <p role="alert" className="acct-alert">{error}</p>}

      {intro && (
        <section className="acct-card acct-intro" aria-labelledby="intro-h">
          <div style={{ flex: "1 1 320px" }}>
            <h2 id="intro-h" className="acct-h2">Lần đầu dùng? Mỗi ngày chỉ có 3 bước</h2>
            <ol className="acct-intro-steps">
              <li><span className="acct-step-no">1</span>Sáng: nhập sao kê ACB</li>
              <li><span className="acct-step-no">2</span>Làm danh sách bên dưới từ trên xuống</li>
              <li><span className="acct-step-no">3</span>Cuối ngày: xem các ô kiểm tra đã xanh hết</li>
            </ol>
          </div>
          <Link href="/accounting/guide" className={primaryStyle} onClick={() => { writeIntro(); }}>Xem hướng dẫn</Link>
          <button type="button" className={buttonStyle} onClick={() => { writeIntro(); setIntro(false); }}>Đã hiểu, ẩn đi</button>
        </section>
      )}

      <div className="acct-metrics" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <Link href="/accounting/cashflow" className="acct-metric acct-metric--button acct-metric--accent" style={{ textDecoration: "none" }}>
          <p className="acct-metric-label">Tiền công ty còn lại</p>
          {figures?.s4.amount != null
            ? (<><p className="acct-metric-value acct-num">{money(figures.s4.amount)}</p><p className="acct-metric-note">{latest ? `Tính đến sao kê ${dateLabel(latest)}` : ""}</p></>)
            : (<><p className="acct-metric-value acct-warn-text" style={{ fontSize: 18 }}>Chưa tính được</p>
                <p className="acct-metric-note">{figures ? figures.s4.blockers.map((b) => b.message).join(" ") : "Chưa tải được số liệu."}</p>
                {figures?.s4.certainThrough && figures.s4.certainAmount && <p className="acct-metric-note">Đến hết {dateLabel(figures.s4.certainThrough)}: {money(figures.s4.certainAmount)}</p>}</>)}
        </Link>
        <div className="acct-metric">
          <p className="acct-metric-label">Việc cần làm hôm nay</p>
          <p className="acct-metric-value">{todo} việc</p>
          <p className="acct-metric-note">{overdue ? `${overdue} khoản quá hạn` : todo ? "Làm từ trên xuống" : "Không còn việc nào"}</p>
        </div>
        <Link href="/accounting/worklist" className="acct-metric acct-metric--button" style={{ textDecoration: "none" }}>
          <p className="acct-metric-label">Chưa đối soát</p>
          <p className="acct-metric-value">{bankOpen} dòng</p>
          <p className="acct-metric-note">{bankOpen ? "Cần xong trước cuối ngày" : latest ? `Đã đối soát đến hết ${dateLabel(latest)}` : "Chưa có sao kê"}</p>
        </Link>
      </div>

      <section className="acct-card" aria-labelledby="today-h">
        <div className="acct-card-head" style={{ flexWrap: "wrap" }}>
          <h2 id="today-h" className="acct-h2">Hôm nay cần làm</h2>
          <span className="acct-caption">Làm từ trên xuống: phải phân loại xong thì mới ghi sổ được. Dòng nào hết việc sẽ tự ẩn.</span>
        </div>
        {groups.length === 0 ? (
          <div className="acct-done"><span className="acct-mark acct-mark--ok acct-mark--lg" aria-hidden="true">✓</span><div><strong>Xong việc hôm nay</strong><p className="acct-caption">Không còn việc nào đang chờ. Sáng mai nhớ nhập sao kê mới.</p></div></div>
        ) : (
          <ol className="acct-todo">
            {groups.map((g, i) => {
              const expanded = open === g.id;
              const ownerRow = OWNER_ONLY.includes(g.id) || (isOwner && ["REVIEW", "ENTRY_ADJUSTMENT"].includes(g.id));
              return (
                <li key={g.id} className={ownerRow ? "acct-todo-owner" : undefined}>
                  <div className="acct-todo-row">
                    <span className="acct-step-no" aria-hidden="true">{i + 1}</span>
                    <div style={{ flex: "1 1 280px", minWidth: 0 }}>
                      <strong>{groupTitle(g)}</strong> <Chip tone={g.items.some((x) => x.overdue) ? "danger" : "warn"}>{g.total}</Chip>
                      {ownerRow && <> <Chip tone="info">Việc của chủ</Chip></>}
                      <p className="acct-caption">{detailFor(g)}</p>
                    </div>
                    {g.items.length > 1 && <button type="button" className={`${buttonStyle} acct-btn--sm acct-btn--ghost`} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : g.id)}>{expanded ? "Ẩn" : "Xem từng khoản"}</button>}
                    <button type="button" className={`${i === 0 ? primaryStyle : buttonStyle} acct-btn--sm`} onClick={() => go(g)}>{ACTION[g.id] ?? "Xem"}</button>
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
        {info.map((g) => <p key={g.id} className="acct-caption mt-2">Đang chờ chủ: {groupTitle(g).toLowerCase()} ({g.total}). <Link href={goFor(g).kind === "href" ? (goFor(g) as { href: string }).href : "/payroll"} className="acct-link">Xem</Link></p>)}
      </section>

      <section aria-labelledby="want-h" className="flex flex-col gap-2">
        <h2 id="want-h" className="acct-h2">Tôi muốn…</h2>
        <div className="acct-want">
          {WANTS.map((w) => <button key={w.key} type="button" onClick={() => want(w.key)}><span className="acct-want-t">{w.key === "funding" ? fundingArrived(giver) : w.title}</span><span className="acct-want-d">{w.desc}</span></button>)}
        </div>
        {buying && (
          <div className="acct-card acct-card--tight" role="group" aria-label="Mua hàng: trả tiền ngay hay mua nợ?">
            <p className="acct-strong">Trả tiền ngay hay mua nợ?</p>
            <div className="acct-actions mt-2">
              <button type="button" className={primaryStyle} onClick={() => { setBuying(false); onWant("purchase-now"); }}>Trả tiền ngay</button>
              <button type="button" className={buttonStyle} onClick={() => { setBuying(false); onWant("purchase-debt"); }}>Mua nợ (ghi công nợ, có hạn trả)</button>
              <button type="button" className={`${buttonStyle} acct-btn--ghost`} onClick={() => setBuying(false)}>Thôi</button>
            </div>
          </div>
        )}
      </section>

      <div className="acct-grid-2">
        <section className="acct-card" aria-labelledby="day-h">
          <h2 id="day-h" className="acct-h2">Kiểm tra cuối ngày</h2>
          <p className="acct-caption">Hệ thống tự đánh dấu, bạn không cần tick.</p>
          <ul className="acct-checks">{day.map((c) => <CheckRow key={c.text} c={c} />)}</ul>
        </section>
        <section className="acct-card" aria-labelledby="month-h">
          <h2 id="month-h" className="acct-h2">Kiểm tra cuối tháng {Number(now.slice(5, 7))}</h2>
          {showMonth
            ? <ul className="acct-checks">{monthChecks(tasks, figures).map((c) => <CheckRow key={c.text} c={c} />)}</ul>
            : <p className="acct-caption">Hiện đầy đủ từ ngày 25. Chưa có nút khóa sổ: việc khóa kỳ đang chờ chủ quyết.</p>}
          {showMonth && <Link href="/accounting/cofounder" className={`${buttonStyle} mt-2`}>Xem báo cáo tháng</Link>}
        </section>
      </div>
    </div>
  );
}
