"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Banknote,
  BarChart3,
  FilePen,
  FileSpreadsheet,
  FileText,
  GitCompareArrows,
  HandCoins,
  ListTodo,
  Receipt,
  Settings,
} from "lucide-react";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import { getUserInfo } from "@/lib/auth";
import { operationalFetch } from "@/lib/operationalCache";
import VisualGuide from "../guide/VisualGuide";
import type { Module } from "./types";
import "../calm/calm-primitives.css";
import "./accounting-calm.css";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/** Vai trò được vào Kế toán phía client — giữ đúng hôm nay (AC-001, AC-R06); IT không có. */
export const ACCOUNTING_ROLES = ["ACCOUNTANT", "SUPER_ADMIN"];
export const isAccountingRole = (role: string | null | undefined) => !!role && ACCOUNTING_ROLES.includes(role);
/**
 * Owner decision 06/11/2026: the accountant records and processes thu chi, ứng tiền, công nợ and chứng từ and may only READ the
 * company's statement lines (Ngân hàng, read-only); importing, labelling, matching, Báo cáo, balances and account setup are the
 * SUPER_ADMIN's. The server answers 403 there too.
 */
export const isAccountingOwner = (role: string | null | undefined) => role === "SUPER_ADMIN";

/**
 * One menu for the whole of Kế toán (accounting UX redesign): the everyday jobs first (Hôm nay, Thu & Chi, Tạm ứng, Công nợ, Lương),
 * then the bank side, reports and settings. There is no second menu inside the page any more. URLs do not change:
 * the five jobs live on /accounting (switched in place), "Báo cáo" = /accounting/cofounder, "Thiết lập" = /accounting/accounts (+ guide).
 * "entries" and "worklist" stay as section ids for older callers and visual guides.
 */
export type AccountingModuleSection = "overview" | "cash" | "advances" | "debts" | "payroll";
export type AccountingSection = AccountingModuleSection | "worklist" | "cashbook" | "cashflow" | "entries" | "bank" | "reports" | "settings" | "data" | "contracts" | "transparency";
export const MODULE_SECTIONS: AccountingModuleSection[] = ["overview", "cash", "advances", "debts", "payroll"];
export const isModuleSection = (s: string): s is AccountingModuleSection => (MODULE_SECTIONS as string[]).includes(s);

interface SectionItem {
  id: AccountingSection;
  label: string;
  href: string;
  icon: React.ElementType;
  /** Các tiền tố đường dẫn làm mục này active (khi không có onSelect). */
  match: string[];
  /** Shown to the SUPER_ADMIN only (isAccountingOwner). */
  ownerOnly?: boolean;
}
export const ACCOUNTING_SECTIONS: SectionItem[] = [
  // The menu follows the accountant's day. "Cần xử lý" lives inside "Sao kê" (its URL still works); the old ACB cash book
  // stays reachable at the end until it is retired (gate 5).
  // Làm lại Kế toán, đợt 2 (owner approved the prototype 02/11/2026): five areas, Thiết lập behind the gear.
  { id: "overview", label: "Hôm nay", href: "/accounting", icon: ListTodo, match: ["/accounting"] },
  { id: "cash", label: "Sổ thu chi", href: "/accounting", icon: FileText, match: ["/accounting/data"] },
  { id: "bank", label: "Ngân hàng", href: "/accounting/worklist", icon: GitCompareArrows, match: ["/accounting/bank", "/accounting/worklist"] },
  { id: "payroll", label: "Lương", href: "/accounting", icon: Banknote, match: [] },
  { id: "reports", label: "Báo cáo", href: "/accounting/cofounder", icon: BarChart3, match: ["/accounting/cofounder", "/accounting/cashflow"], ownerOnly: true },
  { id: "settings", label: "Thiết lập", href: "/accounting/accounts", icon: Settings, match: ["/accounting/accounts", "/accounting/guide", "/accounting/cashbook"] },
];

/** What used to be separate menu items now sits one level down, inside its area. Nothing is removed and no URL changes. */
export const AREA_PAGES: Record<"cash" | "reports", SectionItem[]> = {
  cash: [
    { id: "cash", label: "Thu & Chi", href: "/accounting", icon: FileText, match: [] },
    { id: "advances", label: "Ứng tiền", href: "/accounting", icon: HandCoins, match: [] },
    { id: "debts", label: "Công nợ", href: "/accounting", icon: Receipt, match: [] },
    { id: "data", label: "Chứng từ & dữ liệu", href: "/accounting/data", icon: FileSpreadsheet, match: ["/accounting/data"] },
    { id: "contracts", label: "Hợp đồng", href: "/accounting/contracts", icon: FilePen, match: ["/accounting/contracts"] },
  ],
  reports: [
    { id: "reports", label: "Tổng quan", href: "/accounting/cofounder", icon: BarChart3, match: ["/accounting/cofounder"] },
    { id: "cashflow", label: "Tiền công ty", href: "/accounting/cashflow", icon: ArrowLeftRight, match: ["/accounting/cashflow"] },
    { id: "transparency", label: "Minh bạch thu chi", href: "/accounting/transparency", icon: ListTodo, match: ["/accounting/transparency"] },
  ],
};
/** The menu area a page belongs to. */
const AREA_OF: Partial<Record<AccountingSection, AccountingSection>> = {
  advances: "cash", debts: "cash", data: "cash", contracts: "cash", entries: "cash", worklist: "bank", cashflow: "reports", transparency: "reports", cashbook: "settings",
};
export const areaOf = (s: AccountingSection): AccountingSection => AREA_OF[s] ?? s;

/** The pages inside "Sổ thu chi" or "Báo cáo": in-page buttons for the jobs on /accounting, links for the other pages. */
export function AreaSubNav({ area, active, onSelect }: { area: "cash" | "reports"; active: AccountingSection; onSelect?: (s: AccountingModuleSection) => void }) {
  return (
    <nav aria-label={area === "cash" ? "Sổ thu chi" : "Báo cáo"} className="acct-seg acct-area-nav">
      {AREA_PAGES[area].map((p) => {
        const current = p.id === active ? "page" : undefined;
        if (onSelect && isModuleSection(p.id))
          return <button key={p.id} type="button" aria-current={current} onClick={() => onSelect(p.id as AccountingModuleSection)}>{p.label}</button>;
        return (
          <Link key={p.id} href={p.href} aria-current={current} onClick={isModuleSection(p.id) ? () => requestAccountingModule(p.id as Module) : undefined}>
            {p.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** The two views inside "Sao kê": the lines still to process, and importing / reconciling statements (SUPER_ADMIN; the accountant has the read-only list only). */
export function BankSubNav({ current }: { current: "worklist" | "bank" }) {
  if (!isAccountingOwner(useClientRole())) return null;
  return (
    <nav aria-label="Sao kê" className="acct-seg" style={{ marginBottom: 12 }}>
      <Link href="/accounting/worklist" aria-current={current === "worklist" ? "page" : undefined}>Cần xử lý</Link>
      <Link href="/accounting/bank" aria-current={current === "bank" ? "page" : undefined}>Nhập sao kê &amp; đối soát</Link>
    </nav>
  );
}

/* ── "Hồ sơ" từ màn khác: /accounting không có query (AC-001 giữ state nội bộ), nên mục module cần mở
   được truyền qua bộ nhớ module-level, AccountingWorkspace đọc một lần khi mount. ── */
let requestedModule: Module | null = null;
export function requestAccountingModule(module: Module) { requestedModule = module; }
export function takeRequestedModule(): Module | null { const m = requestedModule; requestedModule = null; return m; }
/** "Mở hồ sơ" from another accounting page (the import log): the record to open once /accounting mounts. */
let requestedEntry: string | null = null;
export function requestAccountingEntry(id: string) { requestedEntry = id; }
export function takeRequestedEntry(): string | null { const id = requestedEntry; requestedEntry = null; return id; }

/** Số việc cho chip "Cần xử lý (n)": cùng GET /accounting/tasks (chỉ đọc) qua operationalFetch (cache 30 s, dedupe). Chỉ gọi khi vai trò được phép. */
export function useWorklistCount(enabled: boolean): number | null {
  const [count, setCount] = useState<number | null>(null);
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
  return count;
}

/** Vai trò đọc từ JWT sau khi mount (an toàn hydration). null = chưa đọc. */
export function useClientRole(): string | null {
  const [role, setRole] = useState<string | null>(null);
  useEffect(() => { setRole(getUserInfo()?.role ?? null); }, []);
  return role;
}

export interface AccountingSubTabsProps {
  active?: AccountingSection;
  count?: number | null;
  /** Khi có (trên /accounting): năm việc hằng ngày là nút đổi màn tại chỗ; các mục khác vẫn là liên kết. */
  onSelect?: (section: AccountingModuleSection) => void;
  pathname?: string;
}

/**
 * Thanh menu Kế toán (Calm Enterprise · SubTabs). Dùng cùng CSS `calm-subtabs` của primitive SubTabs;
 * năm việc hằng ngày cùng trỏ /accounting (không thêm query) nên là nút đổi màn tại chỗ khi đang ở /accounting,
 * và là liên kết kèm yêu cầu mở đúng màn khi đang ở trang khác.
 */
export function AccountingSubTabs({ active, count, onSelect, pathname }: AccountingSubTabsProps) {
  const routerPath = usePathname();
  const current = pathname ?? routerPath ?? "";
  // Owner-only areas appear once the role is known to be SUPER_ADMIN. For the accountant the gear opens the guide (account setup
  // is the owner's) and Ngân hàng opens the read-only statement list (the work list is the owner's).
  const owner = isAccountingOwner(useClientRole());
  return (
    <nav aria-label="Kế toán" className="calm-subtabs">
      <ul className="calm-subtabs-list">
        {ACCOUNTING_SECTIONS.filter((s) => owner || !s.ownerOnly).map((section) => {
          const item = owner ? section : section.id === "settings" ? { ...section, href: "/accounting/guide" } : section.id === "bank" ? { ...section, href: "/accounting/bank" } : section;
          const Icon = item.icon;
          const isActive = active ? areaOf(active) === item.id : item.match.some((m) => current === m || current.startsWith(`${m}/`));
          const hasCount = item.id === "overview" && typeof count === "number";
          // Thiết lập is the gear at the end: the icon shows, the word stays for screen readers and on hover
          const gear = item.id === "settings";
          const label = hasCount ? `${item.label}, ${count} việc` : gear ? item.label : undefined;
          const inner = (
            <>
              <Icon size={16} aria-hidden="true" />
              <span className={gear ? "sr-only" : undefined}>{item.label}</span>
              {hasCount && <Chip tone={count! > 0 ? "warn" : "mute"} aria-hidden="true">{count}</Chip>}
            </>
          );
          const inPage = onSelect && isModuleSection(item.id);
          return (
            <li key={item.id} className={gear ? "calm-subtabs-li acct-subtab-gear" : "calm-subtabs-li"} title={gear ? item.label : undefined}>
              {inPage ? (
                <button type="button" className="calm-subtab" aria-current={isActive ? "page" : undefined} aria-label={label} onClick={() => onSelect(item.id as AccountingModuleSection)}>
                  {inner}
                </button>
              ) : (
                <Link
                  href={item.href}
                  className="calm-subtab"
                  aria-current={isActive ? "page" : undefined}
                  aria-label={label}
                  onClick={isModuleSection(item.id) ? () => requestAccountingModule(item.id as Module) : undefined}
                >
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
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

/** Khung chung 7 màn Kế toán: thanh tab phụ + vùng trang cuộn riêng. Không gate — từng màn tự giữ cổng quyền như hôm nay (trừ màn ownerOnly). */
export default function AccountingShell({ section, children, onSelectSection, countEnabled, guide, ownerOnly, ownerGuide }: AccountingShellProps) {
  const role = useClientRole();
  const count = useWorklistCount(countEnabled ?? isAccountingRole(role));
  const area = areaOf(section);
  const blocked = ownerOnly && !isAccountingOwner(role);
  const guideAllowed = !ownerGuide || isAccountingOwner(role);
  return (
    <div className="acct" data-accounting-section={section}>
      <AccountingSubTabs active={section} count={count} onSelect={onSelectSection} />
      <div className="acct-page">
        {blocked ? (
          role === null ? <AccountingChecking /> : <AccountingOwnerOnly role={role} />
        ) : (
          <>
            {(area === "cash" || area === "reports") && <AreaSubNav area={area} active={section} onSelect={onSelectSection} />}
            {/* Hướng dẫn bằng hình ảnh của đúng tab đang mở (Thiết lập → "settings"; Kết nối ngân hàng có nút riêng trong mục đó). */}
            {guide !== false && guideAllowed && <div className="acct-guide-row"><VisualGuide area="accounting" section={guide ?? section} /></div>}
            {children}
          </>
        )}
      </div>
    </div>
  );
}

/** What the accountant (or anyone but the SUPER_ADMIN) sees on a statement, report, balance or account-setup page. */
export function AccountingOwnerOnly({ role }: { role: string | null }) {
  return (
    <StateBlock
      kind="forbidden"
      title="Mục này chỉ SUPER_ADMIN xem"
      role={role ?? undefined}
      message="Nhập và ghép sao kê, số dư, báo cáo tiền và thiết lập tài khoản do SUPER_ADMIN làm. Kế toán ghi và xử lý hồ sơ thu chi, ứng tiền, công nợ và chứng từ ở Hôm nay và Sổ thu chi, và xem sao kê công ty ở Ngân hàng (chỉ đọc)."
      actionLabel="Về Hôm nay"
      actionHref="/accounting"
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
          {sentence ?? "Chỉ Kế toán và SUPER_ADMIN được truy cập."} IT là vai trò hỗ trợ kỹ thuật, không có quyền tài chính.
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
