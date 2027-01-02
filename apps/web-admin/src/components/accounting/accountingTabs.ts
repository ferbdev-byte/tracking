/**
 * Kế toán, giao diện mới (07/11/2026): the owner asked for one clear menu — "nhìn vào là biết cái tab này là cái gì".
 * Colour-coded tabs, each with a one-line "what this is for"; the old pages live one level down inside their tab.
 * The accountant sees the first six (B242: "Dòng tiền" first); "Tiền công ty" and "Thiết lập" are the SUPER_ADMIN's (balances, account setup).
 * Pure data and rules only (no React), so the menu per role can be tested without a browser. Page URLs do not change; since
 * 11/11/2026 the job screen open on /accounting is named in the address (`?muc=thu-chi`), so F5 and the browser's Back keep it.
 * B257 (owner 27/12/2026, "phần kế toán hơi rối"; three places approved 09:14): the menu shows only Dòng tiền, Cần xử lý (the old
 * Hôm nay) and, for the SUPER_ADMIN, the Thiết lập gear. Every other tab is a book one row down inside Dòng tiền (areaOf), with
 * its pages and its gate unchanged. The written guide is no menu item any more: each page links its own video lesson.
 */

export type AccountingModuleSection = "overview" | "cash" | "advances" | "debts" | "payroll";
export type AccountingSection =
  | AccountingModuleSection
  | "feed" | "money" | "worklist" | "cashbook" | "cashflow" | "entries" | "bank" | "reports" | "settings" | "guide" | "data" | "contracts" | "transparency" | "rounds" | "sepay" | "flow";
export const MODULE_SECTIONS: AccountingModuleSection[] = ["overview", "cash", "advances", "debts", "payroll"];
export const isModuleSection = (s: string): s is AccountingModuleSection => (MODULE_SECTIONS as string[]).includes(s);

/**
 * The job screen's name in the address of /accounting (B242: "Hôm nay" too, `?muc=hom-nay`, because with the scrap trade off the
 * bare /accounting opens Dòng tiền; an old bare link still opens Hôm nay when it is on). Only the screen's name is ever written
 * there: never a record, a person or an amount.
 */
export const MODULE_SLUG: Record<AccountingModuleSection, string> = { overview: "hom-nay", cash: "thu-chi", advances: "ung-tien", debts: "cong-no", payroll: "tra-luong" };
export const moduleHref = (m: AccountingModuleSection) => (MODULE_SLUG[m] ? `/accounting?muc=${MODULE_SLUG[m]}` : "/accounting");
/** The screen an address asks for; anything unknown is "Cần xử lý" (the old Hôm nay, still `?muc=hom-nay` so old links open it). */
export function moduleFromSearch(search: string): AccountingModuleSection {
  const asked = new URLSearchParams(search).get("muc");
  return MODULE_SECTIONS.find((m) => MODULE_SLUG[m] !== "" && MODULE_SLUG[m] === asked) ?? "overview";
}

export type AccountingTabId = "flow" | "today" | "feed" | "cash" | "owed" | "papers" | "money" | "settings";
export type AccountingTab = {
  id: AccountingTabId;
  label: string;
  /** One line under the name: what the tab is for. */
  hint: string;
  href: string;
  /** Text / icon colour on its light tint. */
  color: string;
  tint: string;
  /** SUPER_ADMIN only (isAccountingOwner). */
  ownerOnly?: boolean;
  /** The job screen on /accounting this tab switches to in place. */
  module?: AccountingModuleSection;
};

export const ACCOUNTING_TABS: AccountingTab[] = [
  // B242 (owner 25/12/2026): accounting is now first of all the money flow; its colour is the calm system's own (--calm-navy)
  { id: "flow", label: "Dòng tiền", href: "/accounting/dong-tien", hint: "Tiền vào, tiền ra mỗi ngày", color: "#0F766E", tint: "#DAF3EE" },
  { id: "today", label: "Cần xử lý", href: "/accounting", hint: "Việc đang chờ, làm xong là hết", color: "#185FA5", tint: "#E6F1FB", module: "overview" },
  { id: "feed", label: "Biến động ACB", href: "/accounting/feed", hint: "Tiền ra vào tài khoản, tự về", color: "#0F6E56", tint: "#E1F5EE" },
  { id: "cash", label: "Thu chi", href: "/accounting", hint: "Sổ thu chi · ghi tay khoản tiền mặt", color: "#854F0B", tint: "#FAEEDA", module: "cash" },
  { id: "owed", label: "Ứng và công nợ", href: "/accounting", hint: "Ứng lương, ứng chuyến, xã còn nợ, trả lương", color: "#993C1D", tint: "#FAECE7", module: "advances" },
  { id: "papers", label: "Giấy tờ", href: "/accounting/data", hint: "Hóa đơn, hợp đồng, chứng từ", color: "#534AB7", tint: "#EEEDFE" },
  { id: "money", label: "Tiền công ty", href: "/accounting/money", hint: "Tiền công ty đang ở tài khoản nào", color: "#3B6D11", tint: "#EAF3DE", ownerOnly: true },
  { id: "settings", label: "Thiết lập", href: "/accounting/accounts", hint: "Tài khoản, người giữ, nối tự động", color: "#5F5E5A", tint: "#F1EFE8", ownerOnly: true },
];

/** The tabs a role sees: the SUPER_ADMIN all eight, everyone else (the accountant) the first six. */
export const tabsFor = (owner: boolean, scrap = true) =>
  ACCOUNTING_TABS.filter((t) => owner || !t.ownerOnly).map((t) => (t.id === "owed" && !scrap ? { ...t, label: "Ứng và lương", hint: "Ứng lương, ứng chuyến, trả lương" } : t));
export const tabById = (id: AccountingTabId) => ACCOUNTING_TABS.find((t) => t.id === id)!;

/** B257: the three places of the menu. Cần xử lý is the old Hôm nay, Thiết lập the gear; every other tab is a book of Dòng tiền. */
export type AccountingAreaId = "flow" | "todo" | "settings";
export const areaOf = (tab: AccountingTabId): AccountingAreaId => (tab === "today" ? "todo" : tab === "settings" ? "settings" : "flow");
/** The books one row down inside Dòng tiền, for a role (Dòng tiền's own page is the menu's first place). */
export const booksFor = (owner: boolean, scrap = true) => tabsFor(owner, scrap).filter((t) => t.id !== "flow" && areaOf(t.id) === "flow");

export type AreaPage = { id: AccountingSection; label: string; href: string; ownerOnly?: boolean; accountantOnly?: boolean };
/** The pages inside each tab (a row of sub-tabs, shown when a tab holds two or more pages). Nothing from the old menu is removed. */
export const TAB_PAGES: Record<AccountingTabId, AreaPage[]> = {
  flow: [],
  today: [],
  feed: [
    { id: "feed", label: "Biến động", href: "/accounting/feed" },
    // the company's statement lines, read only (owner decision 06/11/2026); the SUPER_ADMIN works them under Tiền công ty
    // read only, except the lines of an account the accountant keeps (B116 GĐ1: import and match there)
    { id: "bank", label: "Sao kê công ty", href: "/accounting/bank", accountantOnly: true },
    // B116 GĐ1: how much of the money put on the account is left (read only); the owner sees it under Tiền công ty
    { id: "rounds", label: "Đợt nạp (chỉ xem)", href: "/accounting/dot-nap", accountantOnly: true },
  ],
  cash: [],
  owed: [
    { id: "advances", label: "Ứng tiền", href: "/accounting" },
    { id: "debts", label: "Công nợ", href: "/accounting" },
    { id: "payroll", label: "Trả lương", href: "/accounting" },
  ],
  papers: [
    { id: "data", label: "Chứng từ & dữ liệu", href: "/accounting/data" },
    { id: "contracts", label: "Hợp đồng", href: "/accounting/contracts" },
  ],
  money: [
    { id: "money", label: "Theo tài khoản", href: "/accounting/money", ownerOnly: true },
    { id: "rounds", label: "Đợt nạp", href: "/accounting/dot-nap", ownerOnly: true },
    { id: "reports", label: "Tổng quan", href: "/accounting/cofounder", ownerOnly: true },
    { id: "transparency", label: "Minh bạch thu chi", href: "/accounting/transparency", ownerOnly: true },
    { id: "cashflow", label: "Chi tiết tiền & đợt nạp", href: "/accounting/cashflow", ownerOnly: true },
    { id: "worklist", label: "Sao kê cần xử lý", href: "/accounting/worklist", ownerOnly: true },
    { id: "bank", label: "Nhập sao kê & đối soát", href: "/accounting/bank", ownerOnly: true },
    { id: "cashbook", label: "Sổ quỹ ACB (cũ)", href: "/accounting/cashbook", ownerOnly: true },
  ],
  settings: [
    { id: "settings", label: "Tài khoản & người giữ", href: "/accounting/accounts", ownerOnly: true },
    { id: "sepay", label: "Nối ACB tự động", href: "/accounting/noi-acb", ownerOnly: true },
  ],
};
/** B242: with the scrap trade off (`scrap` false) the debts are the owner's to look up only, and say so. */
export const pagesFor = (tab: AccountingTabId, owner: boolean, scrap = true) =>
  TAB_PAGES[tab].filter((p) => (owner ? !p.accountantOnly : !p.ownerOnly) && (scrap || owner || p.id !== "debts"))
    .map((p) => (p.id === "debts" && !scrap ? { ...p, label: "Công nợ (chỉ xem)" } : p));

const TAB_OF: Record<AccountingSection, AccountingTabId> = {
  flow: "flow",
  overview: "today",
  feed: "feed",
  cash: "cash", entries: "cash",
  advances: "owed", debts: "owed", payroll: "owed",
  data: "papers", contracts: "papers",
  money: "money", reports: "money", transparency: "money", cashflow: "money", worklist: "money", cashbook: "money", bank: "money", rounds: "money",
  settings: "settings", sepay: "settings", guide: "settings",
};
/**
 * The tab a page belongs to. The read-only statement list (/accounting/bank) sits under "Biến động ACB" for the accountant and
 * under "Tiền công ty" for the SUPER_ADMIN, who imports and matches there.
 */
export function tabOf(section: AccountingSection, owner: boolean): AccountingTabId {
  if ((section === "bank" || section === "rounds") && !owner) return "feed";
  return TAB_OF[section] ?? "today";
}
