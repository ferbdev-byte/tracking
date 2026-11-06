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

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (p: string) => readFileSync(join(__dirname, "../src", p), "utf8");
const g = (id: string, total = 1): TaskGroup => ({ id, title: id, hint: "h", total, items: [{ id: "i", title: "x", action: { label: "x", target: { type: "ENTRY", id: "e" } } } as any] });
const tasks = (groups: TaskGroup[]): Tasks => ({ generatedAt: "", groups, total: groups.reduce((n, x) => n + x.total, 0) });

// AccountingShell pulls in CSS and React components (not loadable under tsx): its menu is read from the source.
const shellSrc = src("components/accounting/AccountingShell.tsx");
const menu = shellSrc.slice(shellSrc.indexOf("export const ACCOUNTING_SECTIONS"), shellSrc.indexOf("export const AREA_PAGES"))
  .split("\n").filter((l) => l.includes('{ id: "')).map((l) => ({ id: /id: "([^"]+)"/.exec(l)![1], label: /label: "([^"]+)"/.exec(l)![1], ownerOnly: /ownerOnly: true/.test(l) }));

test("only the SUPER_ADMIN is the accounting owner", () => {
  assert.ok(shellSrc.includes('export const isAccountingOwner = (role: string | null | undefined) => role === "SUPER_ADMIN";'));
});

test("the menu marks Ngân hàng and Báo cáo as SUPER_ADMIN-only; the accountant keeps Hôm nay, Sổ thu chi, Lương and the gear (guide)", () => {
  assert.equal(menu.length, 6, JSON.stringify(menu));
  assert.deepEqual(menu.filter((s) => s.ownerOnly).map((s) => s.id), ["bank", "reports"]);
  assert.deepEqual(menu.filter((s) => !s.ownerOnly).map((s) => s.label), ["Hôm nay", "Sổ thu chi", "Lương", "Thiết lập"]);
  const shell = shellSrc;
  assert.ok(shell.includes('ACCOUNTING_SECTIONS.filter((s) => owner || !s.ownerOnly)'), "the menu filters by role");
  assert.ok(shell.includes('section.id === "settings" ? { ...section, href: "/accounting/guide" }'), "the accountant's gear opens the guide");
});

test("every statement, report, balance and account-setup page is gated (the accountant sees a short explanation, never the page)", () => {
  for (const p of ["bank", "worklist", "cofounder", "cashflow", "cashbook", "accounts"]) {
    assert.match(src(`app/accounting/${p}/page.tsx`), /<AccountingShell [^>]*\bownerOnly\b/, p);
  }
  for (const p of ["data", "guide"]) assert.doesNotMatch(src(`app/accounting/${p}/page.tsx`), /\bownerOnly\b/, `${p} stays open to the accountant`);
  const shell = src("components/accounting/AccountingShell.tsx");
  assert.ok(shell.includes("Mục này chỉ SUPER_ADMIN xem"));
  assert.ok(/blocked \? \(\s*role === null \? <AccountingChecking \/> : <AccountingOwnerOnly role=\{role\} \/>/.test(shell), "children never mount for the accountant");
});

test("Hôm nay for the accountant: no bank figures requested, no statement button, no funding link, no sure-match hint, no monthly report link", () => {
  const w = src("components/accounting/MyWork.tsx");
  assert.ok(w.includes("owner ? authFetch(`${API}/api/v1/bank-integration/metrics`)"), "metrics only for the SUPER_ADMIN");
  assert.ok(w.includes('.filter((s) => isOwner || s.key !== "import")'));
  assert.ok(w.includes('{isOwner && <SureMatchHint />}'));
  assert.ok(w.includes('{isOwner && <button type="button" className="acct-link" onClick={() => router.push("/accounting/cashflow#tien-cap")}'));
  assert.ok(w.includes("{showMonth && isOwner && <Link href=\"/accounting/cofounder\""));
  assert.ok(w.includes('{isOwner ? "Tiền công ty" : "Số theo sổ"}'));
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
  assert.ok(/if \(!isAccountingOwner\(role\)\)\s*return \(\s*<p className="acct-caption"[^>]*>\s*Không bắt buộc\. SUPER_ADMIN dùng số này để đối chiếu với sổ quỹ\./.test(w), "the accountant sees a neutral hint, not 'chưa tải được số dư'");
});

test("first steps for the accountant say who does the statements", () => {
  const steps = firstSteps(null, false).join(" ");
  assert.match(steps, /Sao kê và đối soát ngân hàng do SUPER_ADMIN làm/);
  assert.doesNotMatch(steps, /chủ thiết lập tài khoản ngân hàng/);
});

test("the guide hides the SUPER_ADMIN chapters, the picture guide and the download from the accountant", () => {
  const guide = src("app/accounting/guide/page.tsx");
  assert.ok(guide.includes('const OWNER_CHAPTERS = ["worklist", "bank", "cashbook", "cashflow", "reports", "settings", "bank-connections"]'));
  assert.ok(guide.includes("guide={owner ? undefined : false}"));
  assert.ok(guide.includes("{owner && <a href={set.downloadHref} download"));
});

test("the role hint in account management says what the accountant no longer sees", () => {
  const hint = src("components/calm/org/accountsLogic.ts");
  assert.ok(hint.includes("Sao kê, số dư và báo cáo tiền chỉ SUPER_ADMIN xem."));
  assert.ok(!hint.includes("sao kê & đối soát, tạm ứng"));
});

console.log(`\n${passed} passed`);
