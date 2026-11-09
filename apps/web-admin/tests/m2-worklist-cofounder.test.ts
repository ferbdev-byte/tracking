import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canPost, labelsFor, actionFor, blankPost, validatePost, postBody, explainPostError, lineStages, POSTABLE_LABELS, labelMeaning } from "../src/components/accounting/worklistLogic";
import { classLabels, allowedLabels } from "../src/components/accounting/statementImport";
import { syncRow, overallFreshness, pipelineStages, discrepancyTone, bookBalanceView, bookVsBank, RANGES, SyncEntry, BookBalance } from "../src/components/accounting/cofounderLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const NOW = Date.parse("2026-11-03T10:00:00Z");

test("only revenue, expense, purchase and advance can become a record; co-founder funding and internal transfer never can", () => {
  for (const l of POSTABLE_LABELS) assert.equal(canPost(l), true, l);
  for (const l of ["FUNDING", "INTERNAL_TRANSFER", "UNCLASSIFIED"]) assert.equal(canPost(l), false, l);
  assert.equal(actionFor({ classification: "UNCLASSIFIED", direction: "OUT" }).kind, "CLASSIFY");
  assert.equal(actionFor({ classification: "PURCHASE", direction: "OUT" }).kind, "POST");
  assert.equal(actionFor({ classification: "FUNDING", direction: "IN" }).kind, "NONE");
});
test("labels offered for a direction mirror the server: money out never funding/revenue, money in never expense/purchase/advance", () => {
  assert.deepEqual(labelsFor("OUT").sort(), ["ADVANCE", "EXPENSE", "INTERNAL_TRANSFER", "PERSONAL", "PURCHASE", "UNCLASSIFIED"]);
  assert.deepEqual(labelsFor("IN").sort(), ["ADVANCE_RETURN", "FUNDING", "INTERNAL_TRANSFER", "PERSONAL", "REVENUE", "UNCLASSIFIED"]);
  assert.deepEqual(labelsFor("OUT").sort(), allowedLabels("OUT").sort());
  assert.deepEqual(labelsFor("IN").sort(), allowedLabels("IN").sort());
  for (const k of Object.keys(classLabels)) assert.ok(labelMeaning[k], `${k} has a plain-language meaning`);
  assert.match(labelMeaning.FUNDING, /Không phải doanh thu, không phải chi phí/);
  assert.match(labelMeaning.ADVANCE, /Chưa là chi phí/);
});
test("the form checks what the server checks: an advance needs a recipient, a title is required, a non-postable label is refused", () => {
  const f = blankPost("Mua giấy A4");
  assert.equal(f.title, "Mua giấy A4");
  assert.equal(f.noParty, true);
  assert.deepEqual(validatePost("EXPENSE", f), {});
  assert.ok(validatePost("ADVANCE", f).party);
  assert.deepEqual(validatePost("ADVANCE", { ...f, noParty: false, partyId: "p1" }), {});
  assert.deepEqual(validatePost("ADVANCE", { ...f, noParty: false, party: "Anh B" }), {});
  assert.ok(validatePost("EXPENSE", { ...f, title: "  " }).title);
  assert.ok(validatePost("FUNDING", f).label);
  assert.ok(validatePost("EXPENSE", { ...f, noParty: false, party: "" }).party);
});
test("the request carries the record id (so a retry can never create two records) and only the fields the person filled", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  assert.deepEqual(postBody(id, blankPost("X")), { id, title: "X", noParty: true });
  const f = { ...blankPost("X"), noParty: false, partyId: "p9", category: " Văn phòng ", note: "n", missingDocumentReason: "Chờ HĐ" };
  assert.deepEqual(postBody(id, f), { id, title: "X", category: "Văn phòng", partyId: "p9", note: "n", missingDocumentReason: "Chờ HĐ" });
  assert.deepEqual(postBody(id, { ...blankPost("X"), noParty: false, party: "Anh B" }), { id, title: "X", party: "Anh B" });
});
test("server refusals are explained in plain words with what to do next", () => {
  for (const c of ["ALREADY_RECONCILED", "NOT_POSTABLE", "BOOK_TREATMENT_REQUIRED", "ACCOUNT_REQUIRED", "REQUEST_ID_USED", "ACCOUNT_MISMATCH"]) assert.ok(explainPostError(c, "x") !== "x", c);
  assert.equal(explainPostError("UNKNOWN", "giữ nguyên"), "giữ nguyên");
  assert.equal(explainPostError(undefined, "giữ nguyên"), "giữ nguyên");
});
test("the four states of a bank line stay separate: verified, classified, reconciled and booked", () => {
  const a = lineStages({ verification: "VERIFIED", classification: "EXPENSE", movementId: null });
  assert.deepEqual([a.verified, a.classified, a.reconciled, a.booked], ["Đã xác minh với nhà cung cấp", "Chi phí kinh doanh", "Chưa đối soát", "Chưa ghi sổ"]);
  const b = lineStages({ verification: "MANUAL", classification: "UNCLASSIFIED", movementId: "m" });
  assert.deepEqual([b.verified, b.classified, b.reconciled, b.booked], ["Nhập từ sao kê", "Chưa phân loại", "Đã đối soát với hồ sơ", "Đã ghi sổ"]);
  assert.equal(lineStages({ classification: "EXPENSE", movementId: "m", booked: false }).booked, "Hồ sơ đã bị đảo");
});

const at = (s: number) => new Date(NOW - s * 1000).toISOString();
const base = (): SyncEntry => ({
  id: "c", accountName: "ACB kế toán", provider: "SEPAY", environment: "SANDBOX", status: "ACTIVE", state: "HEALTHY", verified: false, alerts: [],
  sync: { mode: "POLLING", intervalSeconds: 45, lastSuccessAt: at(20), lastAttemptAt: at(20), nextAttemptAt: at(-25), status: "OK", failuresInARow: 0, lastFound: 1 },
});
const entry = (over: Partial<SyncEntry> = {}): SyncEntry => ({ ...base(), ...over });
const withSync = (o: Record<string, unknown>, over: Partial<SyncEntry> = {}): SyncEntry => ({ ...base(), ...over, sync: { ...base().sync!, ...o } as SyncEntry["sync"] });

test("the co-founder screen reports sync exactly like the cash-flow screen, and the overall 'last updated' is the OLDEST successful pass", () => {
  const r = syncRow(entry(), NOW);
  assert.equal(r.tone, "ok");
  assert.match(r.status, /tự động mỗi 45 giây/);
  assert.equal(r.kind, "Thử nghiệm");
  assert.equal(syncRow(entry({ environment: "LIVE" }), NOW).kind, "Thật");
  const old = at(900), recent = at(5);
  const f = overallFreshness([withSync({ lastSuccessAt: recent }, { id: "a" }), withSync({ lastSuccessAt: old }, { id: "b" })]);
  assert.equal(f.at, old);
  assert.equal(overallFreshness([]).at, null);
  assert.match(overallFreshness([]).text, /sao kê bạn nhập/);
  assert.match(overallFreshness([withSync({ lastSuccessAt: null })]).text, /chưa đồng bộ lần nào/);
  assert.equal(overallFreshness([entry({ status: "PAUSED" })]).at, null, "a paused connection does not make the picture look fresh");
  const failing = syncRow(withSync({ status: "FAILED", failuresInARow: 2, nextAttemptAt: at(-120) }), NOW);
  assert.equal(failing.tone, "error");
  assert.match(failing.status, /Lỗi đồng bộ \(2 lần liên tiếp\)/);
});
test("pipeline stages are seven separate facts with a plain hint each; discrepancies carry a tone", () => {
  const s = pipelineStages({ verified: 2, typed: 5, unclassified: 3, classified: 4, funding: 1, internalTransfer: 2, reconciled: 6, booked: 5, total: 20 });
  assert.deepEqual(s.map((x) => x.key), ["verified", "typed", "unclassified", "classified", "funding", "reconciled", "booked"]);
  assert.equal(s.find((x) => x.key === "funding")!.count, 3);
  assert.ok(s.every((x) => x.hint.length > 10));
  assert.equal(discrepancyTone("RECORD_NOT_ON_BANK"), "error");
  assert.equal(discrepancyTone("FUNDING_PENDING"), "warn");
});
test("a book balance is a number only when complete, always labelled as NOT the bank balance; incomplete data lists every reason; the book-vs-bank difference needs both numbers", () => {
  const ok: BookBalance = { accountId: "a", name: "A", openingBalance: "1000", openingDate: "2026-10-01", complete: true, bookBalance: "5000", blockers: [], label: "" };
  const bad: BookBalance = { ...ok, complete: false, bookBalance: null, blockers: [{ code: "NO_OPENING", message: "Chưa có số dư đầu kỳ." }, { code: "LINES_NOT_BOOKED", count: 2, message: "2 giao dịch chưa ghi sổ." }] };
  assert.equal(bookBalanceView(ok).value, "5000");
  assert.match(bookBalanceView(ok).note, /không phải số dư thực tế tại ngân hàng/);
  assert.equal(bookBalanceView(bad).value, null);
  assert.match(bookBalanceView(bad).note, /Chưa có số dư đầu kỳ\. 2 giao dịch chưa ghi sổ\./);
  assert.deepEqual(bookVsBank(ok, { bankBalance: "5300" }), { shown: true, diff: "300" });
  assert.deepEqual(bookVsBank(ok, { bankBalance: null }), { shown: false });
  assert.deepEqual(bookVsBank(bad, { bankBalance: "5300" }), { shown: false });
  assert.deepEqual(bookVsBank(ok, undefined), { shown: false });
});
test("date ranges: all time, this month, last 30 days", () => {
  assert.equal(RANGES.ALL.from(), "2020-01-01");
  assert.equal(RANGES.MONTH.from("2026-11-03"), "2026-11-01");
  assert.equal(RANGES.LAST30.from("2026-11-30"), "2026-11-01");
});

const dash = readFileSync(join(__dirname, "../src/components/accounting/CofounderDashboard.tsx"), "utf8");
const wl = readFileSync(join(__dirname, "../src/components/accounting/BankWorklist.tsx"), "utf8");
test("the co-founder screen shows all seven required items and never calls the book balance the bank balance", () => {
  for (const s of ["1. Tổng tiền đã cấp cho kế toán", "2. Tiền kế toán đã chi", "Tiền công ty còn lại", "Chi phí và mua hàng đã giải trình", "Tạm ứng, chưa là chi phí", "3a. Chi theo đối tượng", "3b. Chi theo mục đích", "4. Khoản chưa phân loại", "Tiền tạm ứng chưa quyết toán và chi phí cuối cùng", "6. Sai lệch cần xử lý", "7. Trạng thái đồng bộ ngân hàng", "Số dư theo sổ", "Số dư ngân hàng báo"]) assert.ok(dash.includes(s), s);
  assert.ok(!/Số dư ACB/i.test(dash), "no claim that the book balance is the ACB balance");
  assert.match(dash, /setInterval\(\(\) => \{ if \(!document\.hidden\) void load\(\); \}, 30_000\)/);
});
test("the work list is honest: nothing is created until a person presses the button, the request id is generated once per dialog, success is shown only after the server answered", () => {
  assert.match(wl, /id: crypto\.randomUUID\(\), f: blankPost/);
  const posted = wl.match(/await call\(`\/bank\/\$\{post\.line\.id\}\/create-entry`[\s\S]*?setNotice\(/)![0];
  assert.ok(posted.indexOf("await call(") < posted.indexOf("setNotice("));
  assert.ok(wl.includes("disabled={busy || !match.sure || !match.note.trim()}"), "matching needs a note and an explicit tick");
  assert.ok(wl.includes("Không có khoản tiền mới nào được tạo"), "matching says it creates no money");
  const ws = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
  assert.ok(ws.includes('{ action: "POST" }') && /e\.kind === "PAYROLL" && \(/.test(ws), "ordinary records are recorded directly; payroll keeps 'send for approval'");
  // since the colour-coded menu (07/11/2026) the links to Sao kê (worklist) and Tổng quan (co-founder view) sit under "Tiền công ty"
  const tabs = readFileSync(join(__dirname, "../src/components/accounting/accountingTabs.ts"), "utf8");
  assert.ok(tabs.includes('href: "/accounting/worklist"') && tabs.includes('href: "/accounting/cofounder"'));
});

test("row components are declared OUTSIDE the screen component (declared inside, they are rebuilt on every render and the inputs lose focus)", () => {
  const top = wl.indexOf("export default function BankWorklist");
  for (const name of ["Stage", "LineRow"]) { const at = wl.indexOf(`const ${name} =`); assert.ok(at > -1 && at < top, `${name} must be module-level`); }
  assert.ok(!/\n\s{2,}const [A-Z]\w* = \(\{/.test(wl.slice(top)), "no component declared inside the screen");
});

console.log(`\n${passed} tests passed (M2 worklist and co-founder)`);
