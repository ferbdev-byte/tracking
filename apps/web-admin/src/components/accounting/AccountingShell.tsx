"use client";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  Building2,
  FolderOpen,
  HandCoins,
  ListTodo,
  NotebookPen,
  PlayCircle,
  Settings,
  Wallet,
} from "@/icons";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import { getUserInfo } from "@/lib/auth";
import { operationalFetch } from "@/lib/operationalCache";
import VisualGuide from "../guide/VisualGuide";
import type { Module } from "./types";
import { lessonForSection, lessonHref } from "./videoGuideLogic";
import {
  tabsFor, pagesFor, tabOf, tabById, isModuleSection, moduleHref, areaOf, booksFor,
  type AccountingModuleSection, type AccountingSection, type AccountingTabId,
} from "./accountingTabs";
import "../calm/calm-primitives.css";
import "./accounting-calm.css";

export { MODULE_SECTIONS, isModuleSection } from "./accountingTabs";
export type { AccountingModuleSection, AccountingSection, AccountingTabId } from "./accountingTabs";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/** Vai trò được vào Kế toán phía client — giữ đúng hôm nay (AC-001, AC-R06); IT không có. */
export const ACCOUNTING_ROLES = ["ACCOUNTANT", "SUPER_ADMIN"];
export const isAccountingRole = (role: string | null | undefined) => !!role && ACCOUNTING_ROLES.includes(role);
/**
 * Owner decision 06/11/2026: the accountant records and processes thu chi, ứng tiền, công nợ and chứng từ and may only READ the
 * company's statement lines (Ngân hàng, read-only); importing, labelling, matching, Báo cáo, balances and account setup are the
 * SUPER_ADMIN's. The server answers 403 there too. Since 07/11/2026 the keeper of an account also confirms its movements (Biến động ACB).
 */
export const isAccountingOwner = (role: string | null | undefined) => role === "SUPER_ADMIN";

/** One icon per tab (the colours and words live in accountingTabs.ts). */
const TAB_ICON: Record<AccountingTabId, React.ElementType> = {
  flow: Wallet,
  today: ListTodo,
  feed: ArrowLeftRight,
  cash: NotebookPen,
  owed: HandCoins,
  papers: FolderOpen,
  money: Building2,
  settings: Settings,
};
const tabStyle = (id: AccountingTabId) => ({ "--tab-color": tabById(id).color, "--tab-tint": tabById(id).tint } as React.CSSProperties);

/* ── "Hồ sơ" từ màn khác: /accounting không có query (AC-001 giữ state nội bộ), nên mục module cần mở
   được truyền qua bộ nhớ module-level, AccountingWorkspace đọc một lần khi mount. ── */
let requestedModule: Module | null = null;
export function requestAccountingModule(module: Module) { requestedModule = module; }
export function takeRequestedModule(): Module | null { const m = requestedModule; requestedModule = null; return m; }
/** "Mở hồ sơ" from another accounting page (the import log, the missing-documents list): the record to open once /accounting mounts, and on which tab. */
let requestedEntry: { id: string; tab?: string } | null = null;
export function requestAccountingEntry(id: string, tab?: string) { requestedEntry = { id, tab }; }
export function takeRequestedEntry(): { id: string; tab?: string } | null { const asked = requestedEntry; requestedEntry = null; return asked; }
/** B242: a record is waiting to open, so /accounting stays put instead of opening Dòng tiền. */
export const hasRequestedEntry = () => requestedEntry !== null;

/** B257: the rows Cần xử lý adds to the server's to-do (papers read, salary advances to transfer…), as its last load in this tab
 *  counted them. The menu count adds them, so it says the same number as the page once the page has been opened. */
let queueExtra = 0;
export function setQueueExtra(n: number) {
  if (n === queueExtra) return;
  queueExtra = n;
  window.dispatchEvent(new Event("acct-queue-extra"));
}
// the rows are the signed-in person's: forgotten when they sign out or another account signs in (lib/auth.ts), never added to the next person's count
if (typeof window !== "undefined") for (const e of ["auth-logout", "auth-account-changed"]) window.addEventListener(e, () => setQueueExtra(0));

/** Số việc cho chip "Cần xử lý (n)": cùng GET /accounting/tasks (chỉ đọc) qua operationalFetch (cache 30 s, dedupe). Chỉ gọi khi vai trò được phép. */
export function useWorklistCount(enabled: boolean): number | null {
  const [count, setCount] = useState<number | null>(null);
  const [extra, setExtra] = useState(queueExtra);
  useEffect(() => {
    const changed = () => setExtra(queueExtra);
    window.addEventListener("acct-queue-extra", changed);
    return () => window.removeEventListener("acct-queue-extra", changed);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    operationalFetch(`${API}/api/v1/accounting/tasks`, undefined, 30_000)
      .then((r) => (r.ok ? r.json() : null))
      // same number as "Việc của tôi": work still to DO (a payroll adjustment waiting for the owner is information, not a task)
      .then((d) => { if (live && d && Array.isArray(d.groups)) setCount(d.groups.filter((g: { id: string }) => g.id !== "PAYROLL_ADJUSTMENT_WAITING").reduce((n: number, g: { total: number }) => n + g.total, 0)); })
      .catch(() => {});
    return () => { live = false; };
  }, [enabled]);
  return count === null ? null : count + extra;
}

/** Vai trò đọc từ JWT sau khi mount (an toàn hydration). null = chưa đọc. */
export function useClientRole(): string | null {
  const [role, setRole] = useState<string | null>(null);
  useEffect(() => { setRole(getUserInfo()?.role ?? null); }, []);
  return role;
}

/**
 * B242: whether the scrap trade (goods by weight, debts, "Mua hàng", labels by the name in a transfer) is on: the API's
 * ACCOUNTING_SCRAP, as GET /accounting/context says (`scrap`). null until known; a hidden part shows only once it is known to be on
 * (like the owner-only tabs), so with the flag off (production) it never appears, not even for a moment.
 */
export function useScrap(): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    operationalFetch(`${API}/api/v1/accounting/context`, undefined, 60_000)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d) setOn(d.scrap === true); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return on;
}

/** In-page switch on /accounting, or a link that asks /accounting to open that job screen (its address names the screen too). */
function ModuleLink({ module, onSelect, className, current, label, style, children }: {
  module: AccountingModuleSection; onSelect?: (s: AccountingModuleSection) => void; className: string; current: boolean; label?: string; style?: React.CSSProperties; children: React.ReactNode;
}) {
  if (onSelect)
    return <button type="button" className={className} style={style} aria-current={current ? "page" : undefined} aria-label={label} onClick={() => onSelect(module)}>{children}</button>;
  return <Link href={moduleHref(module)} className={className} style={style} aria-current={current ? "page" : undefined} aria-label={label} onClick={() => requestAccountingModule(module as Module)}>{children}</Link>;
}

export interface AccountingTabsProps {
  section: AccountingSection;
  count?: number | null;
  /** Khi có (trên /accounting): các tab của việc hằng ngày đổi màn tại chỗ; các tab khác vẫn là liên kết. */
  onSelect?: (section: AccountingModuleSection) => void;
}

/**
 * The accounting menu (B257, owner 27/12/2026: "phần kế toán hơi rối"): a bar above the page with the two places, Dòng tiền and
 * Cần xử lý (with its count), and at the right the Thiết lập gear for the SUPER_ADMIN. Inside Dòng tiền a quieter second row opens
 * the books (Biến động ACB, Thu chi, Ứng và lương, Giấy tờ; Tiền công ty for the owner), each in its own colour, so every old page
 * is still one press away. Owner-only parts appear once the role is known to be SUPER_ADMIN.
 */
export function AccountingTabs({ section, count, onSelect }: AccountingTabsProps) {
  const owner = isAccountingOwner(useClientRole());
  const active = tabOf(section, owner);
  const area = areaOf(active);
  const scrap = useScrap() === true;
  const tabs = tabsFor(owner, scrap);
  const places = tabs.filter((t) => t.id === "flow" || t.id === "today");
  const gear = tabs.find((t) => t.id === "settings");
  const books = booksFor(owner, scrap);
  const list = useRef<HTMLUListElement>(null);
  // a phone shows the books as one scrolling row: bring the open book into view (no vertical scroll, no animation loop)
  useEffect(() => {
    const row = list.current;
    const open = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (row && open && row.scrollWidth > row.clientWidth) row.scrollLeft = Math.max(0, open.offsetLeft - 16);
  }, [active, owner]);
  return (
    <div className="acct-top">
      <nav aria-label="Kế toán" className="acct-nav">
        <ul className="acct-nav-list">
          {places.map((tab) => {
            const Icon = TAB_ICON[tab.id];
            const isActive = tab.id === active;
            const hasCount = tab.id === "today" && typeof count === "number";
            const inner = (
              <>
                <span className="acct-nav-icon" aria-hidden="true"><Icon size={18} strokeWidth={2} /></span>
                <span className="acct-nav-text">
                  <span className="acct-nav-label">{tab.label}{hasCount && <Chip tone={count! > 0 ? "warn" : "mute"} aria-hidden="true">{count}</Chip>}</span>
                  <span className="acct-nav-hint">{tab.hint}</span>
                </span>
              </>
            );
            const label = hasCount ? `${tab.label}, ${count} việc` : undefined;
            return (
              <li key={tab.id} className="acct-nav-li">
                {tab.module ? (
                  <ModuleLink module={tab.module} onSelect={onSelect} className="acct-nav-tab" style={tabStyle(tab.id)} current={isActive} label={label}>{inner}</ModuleLink>
                ) : (
                  // Dòng tiền stays lit on the pages of its books ("true"); "page" only on its own page
                  <Link href={tab.href} className="acct-nav-tab" style={tabStyle(tab.id)} aria-current={isActive ? "page" : area === "flow" ? "true" : undefined}>{inner}</Link>
                )}
              </li>
            );
          })}
        </ul>
        {gear && (
          <Link href={gear.href} className="acct-nav-gear" style={tabStyle(gear.id)} aria-current={area === "settings" ? "page" : undefined} title={gear.hint}>
            <Settings size={18} strokeWidth={2} aria-hidden="true" />
            <span className="acct-nav-gear-label">{gear.label}</span>
          </Link>
        )}
      </nav>
      {area === "flow" && books.length > 0 && (
        <nav aria-label="Sổ chi tiết" className="acct-books">
          <span className="acct-books-title" aria-hidden="true">Sổ chi tiết</span>
          <ul ref={list} className="acct-books-list">
            {books.map((tab) => {
              const Icon = TAB_ICON[tab.id];
              const inner = <><span className="acct-book-icon" aria-hidden="true"><Icon size={14} strokeWidth={2} /></span>{tab.label}</>;
              return (
                <li key={tab.id}>
                  {tab.module ? (
                    <ModuleLink module={tab.module} onSelect={onSelect} className="acct-book" style={tabStyle(tab.id)} current={tab.id === active}>{inner}</ModuleLink>
                  ) : (
                    <Link href={tab.href} className="acct-book" style={tabStyle(tab.id)} aria-current={tab.id === active ? "page" : undefined} title={tab.hint}>{inner}</Link>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}

/** The pages inside the open tab: in-page buttons for the job screens on /accounting, links for the other pages. Hidden for a single page. */
export function AreaSubNav({ section, onSelect }: { section: AccountingSection; onSelect?: (s: AccountingModuleSection) => void }) {
  const owner = isAccountingOwner(useClientRole());
  const tab = tabOf(section, owner);
  const scrap = useScrap() === true;
  const pages = pagesFor(tab, owner, scrap);
  if (pages.length < 2) return null;
  return (
    <nav aria-label={tabById(tab).label} className="acct-area-nav" style={tabStyle(tab)}>
      {pages.map((p) =>
        isModuleSection(p.id) ? (
          <ModuleLink key={p.id} module={p.id} onSelect={onSelect} className="acct-area-tab" current={p.id === section}>{p.label}</ModuleLink>
        ) : (
          <Link key={p.id} href={p.href} className="acct-area-tab" aria-current={p.id === section ? "page" : undefined}>{p.label}</Link>
        ),
      )}
    </nav>
  );
}

/**
 * Menu + page area shared by every accounting screen (AccountingShell, and AccountingWorkspace on /accounting). The page area is
 * keyed by the section, so switching tabs plays a short entrance (CSS, off with prefers-reduced-motion).
 */
export function AccountingFrame({ section, count, onSelect, children }: { section: AccountingSection; count?: number | null; onSelect?: (s: AccountingModuleSection) => void; children: React.ReactNode }) {
  const owner = isAccountingOwner(useClientRole());
  // the step-by-step video of this page, when one exists (the guide page is the player itself)
  const lesson = section === "guide" ? null : lessonForSection(section, owner);
  return (
    <div className="acct-frame" data-accounting-tab={tabOf(section, owner)} style={tabStyle(tabOf(section, owner))}>
      <AccountingTabs section={section} count={count} onSelect={onSelect} />
      <div className="acct-page" key={section}>
        <AreaSubNav section={section} onSelect={onSelect} />
        {lesson && (
          <div className="acct-guide-row">
            <Link href={lessonHref(lesson)} className="acct-btn acct-video-link"><PlayCircle size={16} aria-hidden="true" /> Xem video hướng dẫn</Link>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export interface AccountingShellProps {
  section: AccountingSection;
  children: React.ReactNode;
  onSelectSection?: (section: AccountingModuleSection) => void;
  /** Mặc định: đếm việc khi vai trò được phép. Truyền false để tắt (ví dụ màn chưa xác định quyền). */
  countEnabled?: boolean;
  /** Which visual guide to show (defaults to the section); false when the page has no picture guide (it explains itself). */
  guide?: AccountingSection | false;
  /** SUPER_ADMIN-only page (statement work, reports, balances, account setup): anyone else gets a short explanation, never the page. */
  ownerOnly?: boolean;
  /** The page's picture guide shows SUPER_ADMIN work (importing, matching): not shown to anyone else. */
  ownerGuide?: boolean;
}

/** Khung chung các trang Kế toán: menu tab màu + vùng trang cuộn riêng. Không gate — từng màn tự giữ cổng quyền như hôm nay (trừ màn ownerOnly). */
export default function AccountingShell({ section, children, onSelectSection, countEnabled, guide, ownerOnly, ownerGuide }: AccountingShellProps) {
  const role = useClientRole();
  const count = useWorklistCount(countEnabled ?? isAccountingRole(role));
  const blocked = ownerOnly && !isAccountingOwner(role);
  // a page with a video lesson shows that (AccountingFrame); the older picture guide stays on the pages without one
  const guideAllowed = (!ownerGuide || isAccountingOwner(role)) && !lessonForSection(guide || section, isAccountingOwner(role));
  return (
    <div className="acct" data-accounting-section={section}>
      <AccountingFrame section={section} count={count} onSelect={onSelectSection}>
        {blocked ? (
          role === null ? <AccountingChecking /> : <AccountingOwnerOnly role={role} />
        ) : (
          <>
            {/* Hướng dẫn bằng hình ảnh của đúng trang đang mở (Kết nối ngân hàng có nút riêng trong mục đó). */}
            {guide !== false && guideAllowed && <div className="acct-guide-row"><VisualGuide area="accounting" section={guide ?? section} /></div>}
            {children}
          </>
        )}
      </AccountingFrame>
    </div>
  );
}

/** What the accountant (or anyone but the SUPER_ADMIN) sees on a statement, report, balance or account-setup page. */
export function AccountingOwnerOnly({ role }: { role: string | null }) {
  return (
    <StateBlock
      kind="forbidden"
      title="Mục này chỉ chủ công ty xem"
      role={role ?? undefined}
      message="Nhập và ghép sao kê, số dư, báo cáo tiền và thiết lập tài khoản do chủ công ty làm. Kế toán ghi và xử lý hồ sơ ở Thu chi, Ứng và công nợ, Giấy tờ, xác nhận biến động của tài khoản mình giữ ở Biến động ACB, và xem sao kê công ty (chỉ xem)."
      actionLabel="Về Cần xử lý"
      actionHref={moduleHref("overview")}
    />
  );
}

/** Trạng thái "Không có quyền" dùng chung (AC-009): nêu vai trò bị từ chối + câu riêng của màn + câu IT nguyên văn. */
export function AccountingForbidden({ role, sentence, error }: { role: string | null; sentence?: string; error?: string }) {
  return (
    <StateBlock
      kind="forbidden"
      title="Không có quyền truy cập"
      role={role ?? undefined}
      message={
        <>
          {`Vai trò ${role ?? "hiện tại"} không được xem mục này. `}
          {sentence ?? "Chỉ kế toán và chủ công ty được truy cập."} IT là vai trò hỗ trợ kỹ thuật, không có quyền tài chính.
          {error && <span role="alert" className="acct-danger-text"> {error}</span>}
        </>
      }
    />
  );
}

/** Chữ chờ quyền chung (AC-008). */
export function AccountingChecking({ title = "Đang kiểm tra quyền kế toán…" }: { title?: string }) {
  return <StateBlock kind="loading" title={title} lines={3} />;
}
