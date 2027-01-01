/**
 * Owner decision 06/11/2026 on the web: the accountant records and processes thu chi, ứng tiền, công nợ and chứng từ; Ngân hàng
 * (statements, matching), Báo cáo, balances and account setup are the SUPER_ADMIN's. The server refuses those calls (403); these
 * tests check that the accountant's screens neither show nor ask for them, and that nothing claims a statement was imported.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { dayChecks, monthChecks, type Tasks, type TaskGroup } from "../src/components/accounting/myWorkLogic";
import { firstSteps } from "../src/components/accounting/overviewLogic";
import { ACCOUNTING_TABS, tabsFor, pagesFor, tabOf } from "../src/components/accounting/accountingTabs";
import { keptAccountIds } from "../src/components/accounting/companyMoneyLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (p: string) => readFileSync(join(__dirname, "../src", p), "utf8");
const g = (id: string, total = 1): TaskGroup => ({ id, title: id, hint: "h", total, items: [{ id: "i", title: "x", action: { label: "x", target: { type: "ENTRY", id: "e" } } } as any] });
const tasks = (groups: TaskGroup[]): Tasks => ({ generatedAt: "", groups, total: groups.reduce((n, x) => n + x.total, 0) });

// AccountingShell pulls in CSS and React components (not loadable under tsx): its wiring is read from the source, the menu from accountingTabs.
const shellSrc = src("components/accounting/AccountingShell.tsx");

test("only the SUPER_ADMIN is the accounting owner", () => {
  assert.ok(shellSrc.includes('export const isAccountingOwner = (role: string | null | undefined) => role === "SUPER_ADMIN";'));
});

test("the menu (07/11/2026; B257 three places): Tiền công ty and the Thiết lập gear are SUPER_ADMIN-only; the accountant keeps six tabs and reaches the guide from each page's lesson; the statement list stays read only", () => {
  assert.deepEqual(ACCOUNTING_TABS.filter((t) => t.ownerOnly).map((t) => t.id), ["money", "settings"]);
  assert.deepEqual(tabsFor(false).map((t) => t.label), ["Dòng tiền", "Cần xử lý", "Biến động ACB", "Thu chi", "Ứng và công nợ", "Giấy tờ"]);
  assert.ok(shellSrc.includes("const tabs = tabsFor(owner, scrap);") && shellSrc.includes("const owner = isAccountingOwner(useClientRole());"), "the menu filters by role");
  assert.ok(shellSrc.includes('const gear = tabs.find((t) => t.id === "settings");') && shellSrc.includes("{gear && ("), "the gear comes from the role's own tabs (none for the accountant)");
  assert.ok(shellSrc.includes('<Link href={lessonHref(lesson)} className="acct-btn acct-video-link">'), "the accountant opens the guide from a page's lesson button");
  // the accountant's statement list is the read-only one (/accounting/bank), under Biến động ACB; the work list is not offered
  assert.deepEqual(pagesFor("feed", false).map((p) => p.href), ["/accounting/feed", "/accounting/bank", "/accounting/dot-nap"]);
  assert.equal(tabOf("bank", false), "feed");
  assert.ok(!pagesFor("feed", false).some((p) => p.href === "/accounting/worklist"));
});

test("every statement-work, report, balance and account-setup page is gated (the accountant sees a short explanation, never the page)", () => {
  for (const p of ["worklist", "cofounder", "cashflow", "cashbook", "accounts", "money"]) {
    assert.match(src(`app/accounting/${p}/page.tsx`), /<AccountingShell [^>]*\bownerOnly\b/, p);
  }
  for (const p of ["bank", "data", "guide"]) assert.doesNotMatch(src(`app/accounting/${p}/page.tsx`), /\bownerOnly\b/, `${p} stays open to the accountant`);
  assert.match(src("app/accounting/bank/page.tsx"), /<AccountingShell section="bank" ownerGuide>/, "the import/match picture guide is the SUPER_ADMIN's");
  const shell = src("components/accounting/AccountingShell.tsx");
  assert.ok(shell.includes("Mục này chỉ chủ công ty xem"));
  assert.ok(/blocked \? \(\s*role === null \? <AccountingChecking \/> : <AccountingOwnerOnly role=\{role\} \/>/.test(shell), "children never mount for the accountant");
});

test("Cần xử lý (the old Hôm nay) for the accountant: no bank figures requested, no statement button, no funding link, no sure-match hint, no monthly report link", () => {
  const w = src("components/accounting/MyWork.tsx");
  assert.ok(w.includes("owner ? authFetch(`${API}/api/v1/bank-integration/metrics`)"), "metrics only for the SUPER_ADMIN");
  assert.ok(w.includes('.filter((s) => (isOwner || s.key !== "import") && (scrap || s.key !== "debts"))'));
  assert.ok(w.includes('{isOwner && <SureMatchHint />}'));
  assert.ok(w.includes('{isOwner && <button type="button" className="acct-link" onClick={() => router.push("/accounting/cashflow#tien-cap")}'));
  assert.ok(w.includes("{showMonth && isOwner && <Link href=\"/accounting/cofounder\""));
  // B257: no money figures on this page for anyone (company money is on Dòng tiền and Tiền công ty, the books' figures on Thu chi)
  assert.ok(!/companyMoney\(|bookFigures\(|Tiền công ty|Số theo sổ/.test(w));
});

test("end-of-day checks for the accountant never claim a statement was imported, classified or balanced", () => {
  const none = tasks([g("MISSING_DOCUMENT", 2)]);
  const mine = dayChecks(none, null, false);
  assert.deepEqual(mine.map((c) => c.ok), [false]);
  assert.match(mine[0].text, /chưa có chứng từ/);
  assert.ok(!mine.some((c) => /sao kê|ngân hàng|Chênh lệch/i.test(c.text)), JSON.stringify(mine));
  // the SUPER_ADMIN keeps the full list (unchanged)
  assert.equal(dayChecks(none, null).length, 5);
});

test("end-of-month checks for the accountant come from the books (open advances, debts), not from bank figures", () => {
  const t = tasks([g("SETTLEMENT", 3), g("DEBT_DUE", 1)]);
  const mine = monthChecks(t, null, false);
  assert.deepEqual(mine.map((c) => [c.ok, c.text]), [[false, "3 khoản tạm ứng còn treo: cần giải trình"], [false, "1 khoản công nợ đến hạn cần xem"]]);
  assert.deepEqual(monthChecks(tasks([]), null, false).map((c) => c.ok), [true, true]);
});

test("recording a payment or a refund: the accountant's form never asks for the ACB cash-book balance (found on review)", () => {
  const w = src("components/accounting/AccountingWorkspace.tsx");
  assert.ok(w.includes('if (isAccountingOwner(role)) request("/cashbook/balance")'), "only the SUPER_ADMIN asks for the balance");
  assert.equal((w.match(/request\("\/cashbook/g) || []).length, 1, "no other cash-book call in the workspace");
  assert.ok(/if \(!isAccountingOwner\(role\)\)\s*return \(\s*<p className="acct-caption"[^>]*>\s*Không bắt buộc\. Chủ công ty dùng số này để đối chiếu với sổ quỹ\./.test(w), "the accountant sees a neutral hint, not 'chưa tải được số dư'");
});

test("the statement list is read-only for the accountant, except the keeper of an account: import and match there only (owner 06/11/2026, B116 GĐ1)", () => {
  const b = src("components/accounting/BankReconciliation.tsx");
  assert.ok(b.includes("const readOnly=!isAccountingOwner(useClientRole());"), "read-only until the role is known to be SUPER_ADMIN");
  assert.ok(b.includes('{(!readOnly||keeper)&&<><button type="button" className={primaryStyle} onClick={openImport}>Nhập sao kê</button>'), "import button for the owner and the keeper only");
  assert.ok(b.includes("<Drawer open={importOpen&&(!readOnly||keeper)}"), "the import drawer never opens for a non-keeper (not even from #nhap-sao-ke)");
  assert.ok(b.includes("{!readOnly&&picked.length>0&&"), "no bulk labelling");
  assert.ok(b.includes('readOnly?<span>{labelOf(r.classification||"UNCLASSIFIED")}</span>:<select'), "the label is text, not a select");
  assert.ok(b.includes("{!readOnly&&<td className=\"acct-td-num\">{r.balanceAfter!=null?money(r.balanceAfter):\"\"}</td>}"), "no balance column");
  assert.ok(b.includes("{(!readOnly||keeper)&&<td>{canWork(r)&&<button type=\"button\" disabled={busy}"), "match / unmatch only on lines the person may work");
  assert.ok(b.includes('{!readOnly&&<Link href="/accounting/worklist"'), "no link to the work list");
  assert.ok(b.includes("Giao dịch cá nhân không có trong danh sách và các tổng này."));
  // no "Sao kê cần xử lý" / "Nhập sao kê & đối soát" sub-tabs for the accountant: they live under the owner-only Tiền công ty
  assert.deepEqual(pagesFor("money", false), []);
  assert.ok(pagesFor("money", true).some((p) => p.href === "/accounting/worklist") && pagesFor("money", true).some((p) => p.href === "/accounting/bank"));
  assert.ok(shellSrc.includes("const pages = pagesFor(tab, owner, scrap);"));
});

test("first steps for the accountant say who does the statements", () => {
  const steps = firstSteps(null, false).join(" ");
  assert.match(steps, /Sao kê và đối soát ngân hàng do chủ công ty làm/);
  assert.doesNotMatch(steps, /chủ thiết lập tài khoản ngân hàng/);
});

test("the guide hides the SUPER_ADMIN chapters, the picture guide and the download from the accountant", () => {
  const guide = src("app/accounting/guide/page.tsx");
  assert.ok(guide.includes('const OWNER_CHAPTERS = ["worklist", "bank", "cashbook", "cashflow", "reports", "settings", "bank-connections"]'));
  // the guide page is the guide itself (07/11/2026 videos): no picture-guide button for anyone; the videos get the role
  assert.ok(guide.includes('<AccountingShell section="guide" guide={false}>'));
  assert.ok(guide.includes('<VideoGuide owner={owner} />'));
  assert.ok(guide.includes("{owner && <a href={set.downloadHref} download"));
});

test("the role hint in account management says what the accountant no longer sees", () => {
  const hint = src("components/calm/org/accountsLogic.ts");
  assert.ok(hint.includes("xem sao kê công ty (chỉ xem). Nhập và ghép sao kê, số dư, báo cáo tiền chỉ SUPER_ADMIN."));
  assert.ok(!hint.includes("sao kê & đối soát, tạm ứng"));
});

console.log(`\n${passed} passed`);
