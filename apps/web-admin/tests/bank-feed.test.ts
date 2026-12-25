/**
 * "Biến động ACB" (07/11/2026): the keeper's feed on the web. Pure rules (grouping, words, what one press sends, what the screen
 * says) plus the page contract read from the source: every call through authFetch, one record id per line kept for retries,
 * success only after the server answered, no write from anything but a person's press.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  groupFeed, purposeLabel, purposesFor, makesRecord, takesPaper, partyLabel, signedAmount, connectionText, defaultPick, idsFor,
  confirmBody, machineBody, pickProblem, bulkReady, machineText, doneText, feedErrorText, confirmedText, allConfirmedText, clock,
  PURPOSE_WORDS, type Feed, type FeedLine, type LineIds,
} from "../src/components/accounting/bankFeedLogic";
import { funderFrom, NOT_KNOWN } from "../src/components/accounting/funderName";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const line = (over: Partial<FeedLine> = {}): FeedLine => ({
  id: "l1", accountId: "a1", date: "2026-11-07", occurredAt: null, direction: "OUT", amount: "1500000", description: "CK mua hang ben a", reference: "FT1",
  classification: "UNCLASSIFIED", classifiedByRuleId: null, movementId: null, entryId: null, entryTitle: null, entryCategory: null, entryParty: null, entryKind: null,
  missingPaper: false, state: "WAITING", suggestion: { classification: null, category: null, party: { id: "p1", name: "Bên A" }, pattern: "mua hang ben a" }, ...over,
});
const feed = (lines: FeedLine[]): Feed => ({
  accounts: [
    { id: "a1", name: "ACB kế toán", bankName: "ACB", accountLast4: "1234", keeperUserId: "u1", keeperName: "Nguyễn Kế Toán", connectionStatus: "ACTIVE", lastSyncAt: null, lastSyncStatus: "OK", connectionError: false },
    { id: "a2", name: "ACB hai", bankName: "ACB", accountLast4: "5678", keeperUserId: null, keeperName: null, connectionStatus: null, lastSyncAt: null, lastSyncStatus: null, connectionError: false },
  ],
  lines,
  counts: { waiting: 0, machine: 0, done: 0, missingPaper: 0 },
});
const seq = () => { let n = 0; return () => `00000000-0000-4000-8000-00000000000${++n}`; };

test("lines are grouped per account into Chờ xác nhận / Máy đã nhận / Đã ghi, in the server's order", () => {
  const lines = [
    line({ id: "w1" }), line({ id: "m1", state: "MACHINE", classification: "PURCHASE", classifiedByRuleId: "r1" }), line({ id: "d1", state: "DONE", movementId: "mv" }),
    line({ id: "w2", accountId: "a2" }), line({ id: "w3" }),
  ];
  const [a1, a2] = groupFeed(feed(lines));
  assert.deepEqual(a1.waiting.map((l) => l.id), ["w1", "w3"]);
  assert.deepEqual(a1.machine.map((l) => l.id), ["m1"]);
  assert.deepEqual(a1.done.map((l) => l.id), ["d1"]);
  assert.deepEqual([a2.account.id, a2.waiting.map((l) => l.id)], ["a2", ["w2"]]);
  assert.equal(groupFeed({ ...feed([]), accounts: [] }).length, 0, "no account kept: no block");
});

test("label words are the owner's words; Tiền nạp names the configured funder or the neutral 'Người nạp tiền'", () => {
  assert.deepEqual(PURPOSE_WORDS, {
    PURCHASE: "Mua hàng", EXPENSE: "Chi phí", ADVANCE: "Ứng tiền", REVENUE: "Tiền thu", FUNDING: "Tiền nạp", INTERNAL_TRANSFER: "Chuyển giữa tài khoản", ADVANCE_RETURN: "Hoàn ứng",
    CASH_DEPOSIT: "Nộp tiền mặt", CASH_WITHDRAWAL: "Rút tiền mặt", // 09/11/2026: cash to/from the bank, matched to its transfer, never income or expense
  });
  const duy = funderFrom([{ bookTreatment: "FUNDING_SOURCE", holderNote: "Lê Thanh Duy", isActive: true }]);
  assert.equal(purposeLabel("FUNDING", duy), "Tiền nạp (Lê Thanh Duy)");
  assert.equal(purposeLabel("FUNDING", NOT_KNOWN), "Tiền nạp (Người nạp tiền)");
  assert.equal(purposeLabel("FUNDING"), "Tiền nạp (Người nạp tiền)");
  assert.equal(purposeLabel("PURCHASE", duy), "Mua hàng");
  const all = JSON.stringify(PURPOSE_WORDS) + purposeLabel("FUNDING", duy);
  assert.ok(!/sếp|co-founder|đồng sáng lập|S\d{1,2}\b/i.test(all));
});

test("purposes fit the direction of the money; personal money is never offered", () => {
  assert.deepEqual(purposesFor("OUT"), ["PURCHASE", "EXPENSE", "CASH_WITHDRAWAL", "ADVANCE", "INTERNAL_TRANSFER"]);
  assert.deepEqual(purposesFor("IN"), ["REVENUE", "CASH_DEPOSIT", "FUNDING", "ADVANCE_RETURN", "INTERNAL_TRANSFER"]);
  assert.ok(![...purposesFor("IN"), ...purposesFor("OUT")].includes("PERSONAL"));
  assert.deepEqual(["REVENUE", "EXPENSE", "PURCHASE", "ADVANCE", "FUNDING", "INTERNAL_TRANSFER", "ADVANCE_RETURN"].map(makesRecord), [true, true, true, true, false, false, false]);
  assert.deepEqual(["EXPENSE", "PURCHASE", "REVENUE", "ADVANCE"].map(takesPaper), [true, true, false, false]);
  assert.equal(partyLabel("ADVANCE", "OUT"), "Người nhận tiền ứng (bắt buộc)");
  assert.equal(partyLabel("REVENUE", "IN"), "Người trả tiền");
  assert.equal(partyLabel("EXPENSE", "OUT"), "Người nhận tiền");
});

test("amounts: IN with '+', OUT with '−', vi-VN digits and 'đ'", () => {
  assert.equal(signedAmount("IN", "100000000"), "+100.000.000 đ");
  assert.equal(signedAmount("OUT", "1500000"), "−1.500.000 đ");
});

test("connection: 'Đang nhận tự động · cập nhật HH:mm' only when ACTIVE; anything else says it is not automatic", () => {
  const now = new Date("2026-11-07T09:00:00Z");
  const on = connectionText({ connectionStatus: "ACTIVE", lastSyncAt: "2026-11-07T08:42:00Z", lastSyncStatus: "OK", connectionError: false }, now);
  assert.deepEqual(on, { tone: "ok", text: "Đang nhận tự động · cập nhật 15:42", automatic: true });
  assert.equal(clock("2026-11-05T08:42:00Z", now), "15:42 05/11", "an older update says the day");
  assert.match(connectionText({ connectionStatus: "ACTIVE", lastSyncAt: null, lastSyncStatus: "FAILED_HTTP", connectionError: true }, now).text, /chưa cập nhật lần nào · lần hỏi ngân hàng gần nhất bị lỗi/);
  assert.equal(connectionText({ connectionStatus: null, lastSyncAt: null, lastSyncStatus: null, connectionError: false }).text, "Chưa nối tự động");
  assert.equal(connectionText({ connectionStatus: "PAUSED", lastSyncAt: null, lastSyncStatus: null, connectionError: false }).automatic, false);
  assert.match(connectionText({ connectionStatus: "PENDING_OWNER_GRANT", lastSyncAt: null, lastSyncStatus: null, connectionError: false }).text, /^Chưa nối tự động/);
});

test("the pick starts from the machine's suggestion (party pre-selected, 'remember' ticked when there are words to remember)", () => {
  assert.deepEqual(defaultPick(line()), { classification: null, party: { id: "p1", name: "Bên A" }, remember: true });
  assert.deepEqual(defaultPick(line({ suggestion: { classification: "EXPENSE", category: null, party: null, pattern: null } })), { classification: "EXPENSE", party: null, remember: false });
  assert.equal(defaultPick(line({ suggestion: { classification: "REVENUE", category: null, party: null, pattern: null } })).classification, null, "a label that does not fit the direction is not pre-picked");
  // "Đổi" on a line a rule recognised: no second rule with the same words (the server refuses it until the old one is off)
  const machine = line({ state: "MACHINE", classification: "PURCHASE", classifiedByRuleId: "r", suggestion: { classification: "PURCHASE", category: "Mua hàng", party: null, pattern: "mua hang ben a" } });
  assert.equal(defaultPick(machine).remember, false);
  assert.equal(confirmBody(machine, { classification: "EXPENSE", party: null, remember: true }, { entry: "e", rule: "r" }).remember, undefined);
});

test("one record id (and one rule id) per line, made once and reused for every retry or second press", () => {
  const book = new Map<string, LineIds>();
  const make = seq();
  const first = idsFor(book, "l1", make);
  assert.deepEqual(first, { entry: "00000000-0000-4000-8000-000000000001", rule: "00000000-0000-4000-8000-000000000002" });
  assert.equal(idsFor(book, "l1", make), first, "the same object again: a retry sends the same id");
  assert.notEqual(idsFor(book, "l2", make).entry, first.entry, "another line has its own id");
  // default maker is the browser's crypto.randomUUID
  const fresh = idsFor(new Map(), "x");
  assert.match(fresh.entry, /^[0-9a-f-]{36}$/);
  assert.notEqual(fresh.entry, fresh.rule);
});

test("confirm body: purpose, party or noParty, the remembered words with their own id; a machine line sends only the id", () => {
  const ids = { entry: "e-1", rule: "r-1" };
  const l = line();
  assert.deepEqual(confirmBody(l, { classification: "PURCHASE", party: { id: "p1", name: "Bên A" }, remember: true }, ids),
    { id: "e-1", classification: "PURCHASE", partyId: "p1", remember: { id: "r-1", pattern: "mua hang ben a" } });
  assert.deepEqual(confirmBody(l, { classification: "EXPENSE", party: null, remember: false }, ids), { id: "e-1", classification: "EXPENSE", noParty: true });
  assert.deepEqual(confirmBody(l, { classification: "INTERNAL_TRANSFER", party: { id: "p1", name: "Bên A" }, remember: true }, ids),
    { id: "e-1", classification: "INTERNAL_TRANSFER", remember: { id: "r-1", pattern: "mua hang ben a" } }, "no party on a line that makes no record");
  assert.deepEqual(confirmBody(line({ suggestion: { classification: "PURCHASE", category: "Vật tư", party: null, pattern: null } }), { classification: "PURCHASE", party: null, remember: true }, ids),
    { id: "e-1", classification: "PURCHASE", category: "Vật tư", noParty: true }, "the rule's group is kept; no words, no rule");
  assert.deepEqual(confirmBody(l, { classification: "ADVANCE", party: null, remember: false }, ids), { id: "e-1", classification: "ADVANCE" }, "an advance never claims 'no party'");
  assert.deepEqual(machineBody(ids), { id: "e-1" });
  // the same pick sent twice is the same body (a double press is a replay on the server, never a second record)
  const p = { classification: "PURCHASE", party: { id: "p1", name: "Bên A" }, remember: true };
  assert.deepEqual(confirmBody(l, p, ids), confirmBody(l, p, ids));
});

test("what stops a press, in plain words; 'Xác nhận tất cả' leaves out an advance without a recipient", () => {
  assert.equal(pickProblem(line(), { classification: null, party: null, remember: true }), "Chọn đây là khoản gì.");
  assert.equal(pickProblem(line(), { classification: "ADVANCE", party: null, remember: true }), "Chọn người nhận tiền ứng.");
  assert.equal(pickProblem(line(), { classification: "REVENUE", party: null, remember: true }), "Loại này không hợp với chiều tiền của giao dịch.");
  assert.equal(pickProblem(line(), { classification: "EXPENSE", party: null, remember: true }), "");
  const m = (id: string, s: FeedLine["suggestion"]) => line({ id, state: "MACHINE", classification: s?.classification ?? "EXPENSE", classifiedByRuleId: "r", suggestion: s });
  const ready = bulkReady([m("ok", { classification: "PURCHASE", category: "Mua hàng", party: null, pattern: null }), m("adv", { classification: "ADVANCE", category: "Tạm ứng", party: null, pattern: null }),
    m("adv2", { classification: "ADVANCE", category: "Tạm ứng", party: { id: "p", name: "An" }, pattern: null }), line({ id: "w" })]);
  assert.deepEqual(ready.map((l) => l.id), ["ok", "adv2"]);
});

test("what the machine recognised, and what a settled line says", () => {
  const m = line({ state: "MACHINE", classification: "PURCHASE", suggestion: { classification: "PURCHASE", category: "Vật tư", party: { id: "p1", name: "Bên A" }, pattern: null } });
  assert.equal(machineText(m), "Mua hàng · Bên A · Vật tư");
  assert.equal(machineText(line({ state: "MACHINE", classification: "PURCHASE", suggestion: { classification: "PURCHASE", category: "Mua hàng", party: null, pattern: null } })), "Mua hàng", "the default group is not repeated");
  assert.equal(doneText(line({ state: "DONE", classification: "EXPENSE", entryTitle: "Phí SMS", entryParty: "ACB" })), "Chi phí · Phí SMS · ACB");
  assert.equal(doneText(line({ state: "DONE", classification: "FUNDING", direction: "IN" }), funderFrom([{ bookTreatment: "FUNDING_SOURCE", holderNote: "Lê Thanh Duy" }])), "Tiền nạp (Lê Thanh Duy)");
});

test("errors in plain Vietnamese: keeper only, already reconciled (reload), party required, remembered words", () => {
  assert.match(feedErrorText("KEEPER_ONLY", "x"), /không giữ tài khoản này/);
  assert.match(feedErrorText("ALREADY_RECONCILED", "x"), /Đã tải lại danh sách; không ghi thêm/);
  assert.equal(feedErrorText("PARTY_REQUIRED", "x"), "Chọn người nhận tiền ứng.");
  assert.match(feedErrorText("RULE_EXISTS", "Đã có quy tắc “phi sms”."), /^Đã có quy tắc “phi sms”\. Hoặc bỏ dấu “Lần sau tự nhận/);
  assert.equal(feedErrorText(undefined, "Máy chủ nói vậy."), "Máy chủ nói vậy.");
  assert.match(feedErrorText(undefined, ""), /Chưa xác nhận được/);
});

test("success words only describe what the server answered", () => {
  const l = line();
  assert.equal(confirmedText(l, { lineId: "l1", classification: "PURCHASE", entryId: "e", ruleId: "r", replay: false }),
    "Đã ghi Mua hàng −1.500.000 đ: đã có hồ sơ và đã khớp với giao dịch ngân hàng. Lần sau máy tự nhận khoản giống thế này.");
  assert.equal(confirmedText(line({ direction: "IN" }), { lineId: "l1", classification: "FUNDING", entryId: null, ruleId: null, replay: false }),
    "Đã ghi nhận là Tiền nạp (Người nạp tiền). Khoản này không cần hồ sơ thu chi.");
  assert.equal(confirmedText(l, { lineId: "l1", classification: "PURCHASE", entryId: "e", ruleId: null, replay: true }), "Giao dịch này đã được xác nhận trước đó. Không ghi thêm.");
  assert.equal(allConfirmedText(3, 3, []), "Đã xác nhận 3 giao dịch máy đã nhận.");
  assert.equal(allConfirmedText(2, 3, ["Chọn người nhận tiền ứng."]), "Đã xác nhận 2/3 giao dịch. Chưa được 1: Chọn người nhận tiền ứng.");
  assert.ok(!/đã chuyển khoản|Đã nhận tiền/.test(confirmedText(l, { lineId: "l1", classification: "EXPENSE", entryId: "e", ruleId: null, replay: false })));
});

const ui = readFileSync(join(__dirname, "../src/components/accounting/BankFeed.tsx"), "utf8");
const page = readFileSync(join(__dirname, "../src/app/accounting/feed/page.tsx"), "utf8");
test("page contract: authFetch only, GET /bank/feed, POST /bank/:id/confirm with the kept id, success after the answer, paper optional", () => {
  assert.ok(ui.includes("authFetch(`${API}/api/v1/accounting${path}`"));
  assert.ok(!/\bfetch\(/.test(ui.replace(/authFetch\(/g, "")), "no bare fetch");
  assert.ok(ui.includes('call("/bank/feed")'));
  assert.equal((ui.match(/call\(`\/bank\/\$\{line\.id\}\/confirm`/g) || []).length, 2, "one confirm per line, and one per line inside 'Xác nhận tất cả'");
  assert.ok(ui.includes("const ids = useRef(new Map<string, LineIds>())"), "ids live for the page, keyed by line");
  assert.equal((ui.match(/idsFor\(ids\.current, line\.id\)/g) || []).length, 2, "both presses take the line's kept ids");
  assert.ok(!ui.includes("randomUUID"), "no id is made at press time in the page");
  const one = ui.slice(ui.indexOf("async function confirmLine"), ui.indexOf("async function confirmAll"));
  assert.ok(one.indexOf("await (await call(") < one.indexOf("setNotice({ text: confirmedText"), "success only after the server answered");
  assert.ok(one.includes('code === "ALREADY_RECONCILED"') && one.includes("await load()"), "already reconciled: reload");
  const all = ui.slice(ui.indexOf("async function confirmAll"), ui.indexOf("if (role === null)"));
  assert.ok(/for \(const \[i, line\] of lines\.entries\(\)\)[\s\S]*await call\(/.test(all), "one after another, never in parallel");
  assert.ok(ui.includes("attachFiles(call, entryId, [file], 0"), "the existing upload flow for the paper");
  assert.ok(ui.includes("(không bắt buộc)"), "the paper never blocks");
  assert.ok(ui.includes("Lần sau tự nhận khoản giống thế này"));
  assert.ok(ui.includes("Xác nhận tất cả ({ready.length})"));
  for (const s of ['title="Chờ xác nhận"', 'title="Máy đã nhận"', 'title="Đã ghi"']) assert.ok(ui.includes(s), s);
  assert.ok(ui.includes('{!conn.automatic && owner && <Link href="/accounting/accounts"'), "only the SUPER_ADMIN gets the link to Thiết lập");
  assert.ok(!/bank-integration|balance|số dư/i.test(ui), "no bank balance and no bank-integration call on the keeper's page");
  assert.match(page, /<AccountingShell section="feed" guide=\{false\}><BankFeed \/><\/AccountingShell>/);
  assert.doesNotMatch(page, /ownerOnly/, "the keeper (an accountant) opens it too");
});
test("components are declared outside the screen component (inputs keep focus across re-renders)", () => {
  const top = ui.indexOf("export default function BankFeed");
  for (const name of ["PaperButton", "PurposePicker", "LineHead", "FeedGroup"]) { const at = ui.indexOf(`function ${name}(`); assert.ok(at > -1 && at < top, name); }
});

test("B242: with the scrap trade off there is no Mua hàng to pick or pre-pick, and Máy đã nhận shows only while it is on", () => {
  assert.deepEqual(purposesFor("OUT", false), ["EXPENSE", "CASH_WITHDRAWAL", "ADVANCE", "INTERNAL_TRANSFER"]);
  assert.deepEqual(purposesFor("IN", false), purposesFor("IN"));
  const bought = line({ suggestion: { classification: "PURCHASE", category: null, party: null, pattern: null } });
  assert.equal(defaultPick(bought, false).classification, null, "an old Mua hàng label is not pre-picked");
  assert.equal(defaultPick(bought).classification, "PURCHASE", "on: as before");
  assert.ok(ui.includes("purposesFor(line.direction, scrap).map") && ui.includes("defaultPick(line, scrap)"));
  assert.ok(ui.includes("{scrap && <FeedGroup") && ui.includes("{scrap && <Chip tone={feed.counts.machine"), "no Máy đã nhận group or count while off");
});

console.log(`\n${passed} passed (bank feed)`);
