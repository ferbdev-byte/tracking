/**
 * Kế toán, giao diện mới (07/11/2026): one colour-coded menu. The accountant sees six tabs, the SUPER_ADMIN eight (B242 added Dòng tiền); every old page
 * still opens inside a tab (nothing removed, same URLs); owner-only pages keep their gate. AccountingShell itself pulls in CSS
 * and React, so its wiring is read from the source.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ACCOUNTING_TABS, TAB_PAGES, MODULE_SLUG, moduleHref, moduleFromSearch, tabsFor, pagesFor, tabOf, tabById, areaOf, booksFor, type AccountingSection } from "../src/components/accounting/accountingTabs";
import { lessonForSection, lessonHref } from "../src/components/accounting/videoGuideLogic";
import { PURPOSE_GROUPS, purposeGroups } from "../src/components/accounting/types";
import { labelsFor } from "../src/components/accounting/worklistLogic";
import { allowedLabels } from "../src/components/accounting/statementImport";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (p: string) => readFileSync(join(__dirname, "../src", p), "utf8");

test("the accountant sees six tabs, the SUPER_ADMIN eight, in the owner-approved order and colours (B242: Dòng tiền first)", () => {
  assert.deepEqual(tabsFor(false).map((t) => t.label), ["Dòng tiền", "Cần xử lý", "Biến động ACB", "Thu chi", "Ứng và công nợ", "Giấy tờ"]);
  assert.deepEqual(tabsFor(true).map((t) => t.label), ["Dòng tiền", "Cần xử lý", "Biến động ACB", "Thu chi", "Ứng và công nợ", "Giấy tờ", "Tiền công ty", "Thiết lập"]);
  assert.deepEqual(ACCOUNTING_TABS.filter((t) => t.ownerOnly).map((t) => t.id), ["money", "settings"]);
  assert.deepEqual(ACCOUNTING_TABS.map((t) => [t.id, t.color, t.tint]), [
    ["flow", "#0F766E", "#DAF3EE"], ["today", "#185FA5", "#E6F1FB"], ["feed", "#0F6E56", "#E1F5EE"], ["cash", "#854F0B", "#FAEEDA"], ["owed", "#993C1D", "#FAECE7"],
    ["papers", "#534AB7", "#EEEDFE"], ["money", "#3B6D11", "#EAF3DE"], ["settings", "#5F5E5A", "#F1EFE8"],
  ]);
  assert.deepEqual(ACCOUNTING_TABS.map((t) => t.hint), [
    "Tiền vào, tiền ra mỗi ngày", "Việc đang chờ, làm xong là hết", "Tiền ra vào tài khoản, tự về", "Sổ thu chi · ghi tay khoản tiền mặt", "Ứng lương, ứng chuyến, xã còn nợ, trả lương",
    "Hóa đơn, hợp đồng, chứng từ", "Tiền công ty đang ở tài khoản nào", "Tài khoản, người giữ, nối tự động",
  ]);
  assert.ok(!/sếp|co-founder|đồng sáng lập|\bS\d{1,2}\b/i.test(JSON.stringify(ACCOUNTING_TABS) + JSON.stringify(TAB_PAGES)));
});

test("B257: three places (Dòng tiền, Cần xử lý, the Thiết lập gear for the SUPER_ADMIN only); every other tab is a book inside Dòng tiền", () => {
  assert.deepEqual(tabsFor(true).map((t) => [t.id, areaOf(t.id)]), [
    ["flow", "flow"], ["today", "todo"], ["feed", "flow"], ["cash", "flow"], ["owed", "flow"], ["papers", "flow"], ["money", "flow"], ["settings", "settings"],
  ]);
  assert.deepEqual(booksFor(false).map((t) => t.label), ["Biến động ACB", "Thu chi", "Ứng và công nợ", "Giấy tờ"]);
  assert.deepEqual(booksFor(true).map((t) => t.label), ["Biến động ACB", "Thu chi", "Ứng và công nợ", "Giấy tờ", "Tiền công ty"]);
  assert.deepEqual(booksFor(false, false).map((t) => t.label), ["Biến động ACB", "Thu chi", "Ứng và lương", "Giấy tờ"]);
  assert.ok(!tabsFor(false).some((t) => areaOf(t.id) === "settings"), "no gear for the accountant");
  // every page still opens: the place or book it belongs to is in the role's menu (the guide page is reached from each page's lesson)
  for (const owner of [false, true]) for (const s of Object.keys(TAB_PAGES).flatMap((k) => TAB_PAGES[k as keyof typeof TAB_PAGES]).filter((p) => (owner ? !p.accountantOnly : !p.ownerOnly)).map((p) => p.id))
    assert.ok(tabsFor(owner).some((t) => t.id === tabOf(s, owner)), `${s} (${owner ? "owner" : "accountant"})`);
});

test("every page belongs to one tab; the statement list sits under Biến động ACB for the accountant, under Tiền công ty for the owner", () => {
  const expect: [AccountingSection, string, string][] = [
    ["flow", "flow", "flow"], ["overview", "today", "today"], ["feed", "feed", "feed"], ["cash", "cash", "cash"], ["entries", "cash", "cash"],
    ["advances", "owed", "owed"], ["debts", "owed", "owed"], ["payroll", "owed", "owed"], ["data", "papers", "papers"], ["contracts", "papers", "papers"],
    ["money", "money", "money"], ["reports", "money", "money"], ["cashflow", "money", "money"], ["worklist", "money", "money"], ["cashbook", "money", "money"],
    ["bank", "feed", "money"], ["rounds", "feed", "money"], ["settings", "settings", "settings"], ["sepay", "settings", "settings"], ["guide", "settings", "settings"],
  ];
  for (const [section, accountant, owner] of expect) {
    assert.equal(tabOf(section, false), accountant, `${section} (accountant)`);
    assert.equal(tabOf(section, true), owner, `${section} (owner)`);
  }
});

test("sub-tabs per role: the accountant never gets an owner page, the owner gets the bank work under Tiền công ty", () => {
  assert.deepEqual(pagesFor("feed", false).map((p) => p.label), ["Biến động", "Sao kê công ty", "Đợt nạp (chỉ xem)"]);
  assert.deepEqual(pagesFor("feed", true).map((p) => p.label), ["Biến động"], "one page: no sub-tab row for the owner");
  assert.deepEqual(pagesFor("owed", false).map((p) => p.label), ["Ứng tiền", "Công nợ", "Trả lương"]);
  assert.deepEqual(pagesFor("papers", false).map((p) => p.label), ["Chứng từ & dữ liệu", "Hợp đồng"]);
  assert.deepEqual(pagesFor("money", false), []);
  assert.deepEqual(pagesFor("money", true).map((p) => [p.label, p.href]), [
    ["Theo tài khoản", "/accounting/money"], ["Đợt nạp", "/accounting/dot-nap"], ["Tổng quan", "/accounting/cofounder"], ["Minh bạch thu chi", "/accounting/transparency"], ["Chi tiết tiền & đợt nạp", "/accounting/cashflow"],
    ["Sao kê cần xử lý", "/accounting/worklist"], ["Nhập sao kê & đối soát", "/accounting/bank"], ["Sổ quỹ ACB (cũ)", "/accounting/cashbook"],
  ]);
  // B257: the written guide is no menu item; each page links its own lesson (see the parity test)
  assert.deepEqual(pagesFor("settings", true).map((p) => p.label), ["Tài khoản & người giữ", "Nối ACB tự động"]);
  assert.deepEqual(pagesFor("settings", false), []);
  // every sub-page is in the tab its section maps to (no orphan, no page in two places for one role)
  for (const [tab, pages] of Object.entries(TAB_PAGES)) for (const p of pages) {
    if (!p.accountantOnly) assert.equal(tabOf(p.id, true), tab, `${p.id} (owner)`);
    if (!p.ownerOnly) assert.equal(tabOf(p.id, false), tab, `${p.id} (accountant)`);
  }
});

test("parity: every accounting route still opens, inside a tab, and the owner-only gates are unchanged", () => {
  const dir = join(__dirname, "../src/app/accounting");
  const routes = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(dir, d.name, "page.tsx"))).map((d) => d.name).sort();
  assert.deepEqual(routes, ["accounts", "bank", "cashbook", "cashflow", "cofounder", "contracts", "data", "dong-tien", "dot-nap", "feed", "guide", "money", "noi-acb", "transparency", "worklist"]);
  const hrefs = new Set([...ACCOUNTING_TABS.map((t) => t.href), ...Object.values(TAB_PAGES).flat().map((p) => p.href)]);
  for (const r of routes.filter((x) => x !== "guide")) assert.ok(hrefs.has(`/accounting/${r}`), `/accounting/${r} is reachable from the menu`);
  // B257 ("Bỏ mục Hướng dẫn riêng"): the guide opens from the "Xem video hướng dẫn" button of each page that has a lesson,
  // the accountant's daily pages included, so it is still one press away without a menu item
  assert.ok(!hrefs.has("/accounting/guide"));
  for (const s of ["overview", "feed", "cash", "advances"] as const) assert.match(lessonHref(lessonForSection(s, false)!), /^\/accounting\/guide#video-/, s);
  assert.ok(src("components/accounting/AccountingShell.tsx").includes('<Link href={lessonHref(lesson)} className="acct-btn acct-video-link">'));
  for (const p of ["worklist", "cofounder", "cashflow", "cashbook", "accounts", "money", "transparency", "noi-acb"]) assert.match(src(`app/accounting/${p}/page.tsx`), /<AccountingShell [^>]*\bownerOnly\b/, p);
  for (const p of ["bank", "data", "guide", "feed", "contracts", "dot-nap", "dong-tien"]) assert.doesNotMatch(src(`app/accounting/${p}/page.tsx`), /\bownerOnly\b/, `${p} stays open to the accountant`);
  // the five job screens on /accounting are still switched in place
  for (const m of ["overview", "cash", "advances", "debts", "payroll"]) assert.ok(ACCOUNTING_TABS.some((t) => t.module === m) || Object.values(TAB_PAGES).flat().some((p) => p.id === m), m);
});

test("the shell renders the two places with icon, name and one line, the gear, the books of Dòng tiền and the sub-tabs of the open book", () => {
  const shell = src("components/accounting/AccountingShell.tsx");
  assert.ok(shell.includes("const tabs = tabsFor(owner, scrap);") && shell.includes("const owner = isAccountingOwner(useClientRole());"), "the menu filters by role");
  assert.ok(shell.includes('<span className="acct-nav-icon" aria-hidden="true">') && shell.includes('<span className="acct-nav-hint">{tab.hint}</span>'));
  assert.ok(shell.includes('const places = tabs.filter((t) => t.id === "flow" || t.id === "today");') && shell.includes('const gear = tabs.find((t) => t.id === "settings");'));
  assert.ok(shell.includes("const books = booksFor(owner, scrap);"), "the shell shows the tested list of books");
  assert.ok(shell.includes('{area === "flow" && books.length > 0 && (') && shell.includes('<nav aria-label="Sổ chi tiết" className="acct-books">'), "the books show inside Dòng tiền only");
  assert.ok(!shell.includes("acct-nav-guide") && !shell.includes('href="/accounting/guide"'), "no guide item in the menu");
  assert.ok(shell.includes("const pages = pagesFor(tab, owner, scrap);") && shell.includes("if (pages.length < 2) return null;"));
  assert.ok(shell.includes('<div className="acct-page" key={section}>'), "a new section plays the entrance once");
  assert.ok(shell.includes('export const isAccountingOwner = (role: string | null | undefined) => role === "SUPER_ADMIN";'));
  assert.ok(/blocked \? \(\s*role === null \? <AccountingChecking \/> : <AccountingOwnerOnly role=\{role\} \/>/.test(shell), "children never mount for the accountant on an owner page");
  const ws = src("components/accounting/AccountingWorkspace.tsx");
  assert.ok(ws.includes("<AccountingFrame") && !ws.includes("AccountingSubTabs"), "/accounting uses the same frame");
});

test("the job screen is in the address bar: F5 keeps it, the browser's Back returns to the screen before (11/11/2026)", () => {
  assert.equal(moduleHref("overview"), "/accounting?muc=hom-nay", "B242: Hôm nay is named too, since with the scrap trade off the bare address opens Dòng tiền");
  assert.deepEqual((["cash", "advances", "debts", "payroll"] as const).map(moduleHref), ["/accounting?muc=thu-chi", "/accounting?muc=ung-tien", "/accounting?muc=cong-no", "/accounting?muc=tra-luong"]);
  for (const m of ["overview", "cash", "advances", "debts", "payroll"] as const) assert.equal(moduleFromSearch(moduleHref(m).split("?")[1] ?? ""), m, m);
  assert.equal(moduleFromSearch("?muc=thu-chi"), "cash", "with or without the leading question mark");
  assert.equal(moduleFromSearch("?muc=khong-co&x=1"), "overview", "an unknown value opens Hôm nay, never an error");
  assert.equal(moduleFromSearch(""), "overview");
  // nothing about a record, a person or money ever goes into the address
  assert.ok(Object.values(MODULE_SLUG).every((s) => /^[a-z-]*$/.test(s)));
  const ws = src("components/accounting/AccountingWorkspace.tsx");
  assert.ok(ws.includes("window.history.pushState(null, \"\", moduleHref(value))"), "switching screens adds a history entry");
  assert.ok(ws.includes("window.addEventListener(\"popstate\", onPop)") && ws.includes("window.removeEventListener(\"popstate\", onPop)"), "Back / Forward switch the screen");
  assert.ok(ws.includes("takeRequestedModule() ?? moduleFromSearch(window.location.search)"), "a screen asked for by another page still wins over the address");
  assert.ok(!/pushState\([^)]*(entry|id|amount|party)/i.test(ws), "only the screen's name is written to the address");
});

test("motion: a short entrance (opacity + 8 px, 300 ms), hover/press feedback, all of it off with prefers-reduced-motion", () => {
  const css = src("components/accounting/accounting-calm.css");
  assert.ok(css.includes("@keyframes acct-enter { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }"));
  assert.ok(css.includes(".acct-page > :not(.calm-drawer-root) { animation: acct-enter .3s"), "drawers (fixed to the window) are not moved");
  // B257: the big cards of Hôm nay are gone (Cần xử lý is one queue); the menu's places keep their press feedback
  assert.ok(css.includes(".acct-nav-tab:hover") && css.includes(".acct-nav-tab:active { transform: scale(.985); }") && !css.includes(".acct-today-card"));
  const reduced = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce) {"));
  assert.ok(reduced.includes(".acct-page > *") && reduced.includes("animation: none !important") && reduced.includes(".acct-nav-tab:active { transform: none; }"));
  assert.ok(!/@import|cdn|https?:\/\//.test(css.slice(css.indexOf("Giao diện mới (07/11/2026)"))), "no new dependency");
  assert.equal(tabById("feed").label, "Biến động ACB");
});

test("B242: with the scrap trade off (ACCOUNTING_SCRAP unset) the debts leave the accountant's menu, the owner's are marked chỉ xem, Hôm nay keeps its own address", () => {
  assert.deepEqual(tabsFor(false, false).map((t) => t.label), ["Dòng tiền", "Cần xử lý", "Biến động ACB", "Thu chi", "Ứng và lương", "Giấy tờ"]);
  assert.deepEqual(pagesFor("owed", false, false).map((p) => p.label), ["Ứng tiền", "Trả lương"]);
  assert.deepEqual(pagesFor("owed", true, false).map((p) => p.label), ["Ứng tiền", "Công nợ (chỉ xem)", "Trả lương"]);
  assert.deepEqual(pagesFor("owed", true).map((p) => p.label), ["Ứng tiền", "Công nợ", "Trả lương"], "on: as before");
  assert.deepEqual(purposeGroups(false), ["Thu từ khách hàng", "Vận hành / lương / tạm ứng", "Cấp tiền cho kế toán", "Nhà nước: VAT / bảo hiểm / đấu giá"]);
  assert.deepEqual(purposeGroups(true), PURPOSE_GROUPS);
  const shell = src("components/accounting/AccountingShell.tsx");
  assert.ok(shell.includes(".then((d) => { if (live && d) setOn(d.scrap === true); })"), "the flag comes from GET /accounting/context");
  assert.ok(shell.includes("const scrap = useScrap() === true;"), "a hidden part shows only once the flag is known to be on");
  const ws = src("components/accounting/AccountingWorkspace.tsx");
  assert.ok(ws.includes('return router.replace("/accounting/dong-tien");') && ws.includes("!hasRequestedEntry()"), "the bare address opens Dòng tiền; a record asked for by another page still opens");
  assert.ok(ws.includes('const lookupOnly = module === "debts" && scrap !== true;') && ws.includes("Phần công nợ đã ngừng. Chỉ xem lại được khoản cũ, không ghi thêm."));
  assert.ok(ws.includes("...(scrap && detail.goods?.length ?"), "an old record's goods are not sent back when it is edited");
  const my = src("components/accounting/MyWork.tsx");
  assert.ok(my.includes('{scrap && <button type="button" className="acct-link" onClick={() => setBuying(true)}>Mua hàng (trả ngay hay mua nợ)</button>}'));
  // B257: Cần xử lý adds no debt row of its own (DEBT_DUE comes from the server); its Công nợ button needs the trade on
  assert.ok(!my.includes("todayCards") && !src("components/accounting/myWorkLogic.ts").includes('add("DEBT') && my.includes('(scrap || s.key !== "debts")'));
  assert.ok(src("components/accounting/QuickEntryForm.tsx").includes('{mode !== "advance" && scrap && ('), "no goods by weight in the quick form");
  assert.ok(src("components/accounting/EntryWizard.tsx").includes("const goods = GOODS_KINDS.includes(draft.kind) && scrap ? draft.goods ?? [] : null;"));
  assert.ok(src("components/NotificationCenter.tsx").includes("'ACCOUNTING_REVIEW' ? '/accounting?muc=hom-nay'"), "a review notification still opens Hôm nay");
  // statements: no "Mua hàng" label to give, no new rule by the words in a transfer; an old line still shows its own label
  assert.ok(!labelsFor("OUT", false).includes("PURCHASE") && labelsFor("OUT").includes("PURCHASE"));
  assert.ok(!allowedLabels("OUT", false).includes("PURCHASE") && allowedLabels("OUT").includes("PURCHASE"));
  const wl = src("components/accounting/BankWorklist.tsx");
  assert.ok(wl.includes("labelsFor(l.direction, scrap)") && wl.includes('{scrap && <button type="button" className={buttonStyle} disabled={busy} onClick={() => void run(async () => { await call(`/bank/rules/${r.id}/disable`'));
  assert.ok(src("components/accounting/BankReconciliation.tsx").includes('allowedLabels(dir,scrap||r.classification==="PURCHASE")'));
});

console.log(`\n${passed} passed (accounting tabs)`);
