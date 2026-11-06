/**
 * Release fixes for feat/salary-advance (read-only audit of 1101950b): five problems that would break everyday accounting work.
 * Each test reproduces one problem: it fails on 1101950b and passes after the fix (2b, "Lưu nháp" takes the picked files along,
 * is a follow-up: it fails on 60238a65). Every test runs and failures are listed at the end (this file does not stop at the first
 * failure). The server side of the same rules: api-server/tests/accounting-release-fixes-http.test.ts.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { toRequestBody, type Draft } from "../src/components/accounting/entryForm";
import { quickProblems, withMissingDocumentReason, MISSING_DOCUMENT_LATER } from "../src/components/accounting/quickEntry";
import { goFor, type TaskGroup } from "../src/components/accounting/myWorkLogic";
import { filters, today } from "../src/components/accounting/types";
import { QUICK_GUIDE } from "../src/components/accounting/quickGuide";
import type { AccountChoice } from "../src/components/accounting/paymentAccount";

const results: [string, boolean][] = [];
const runs: Promise<void>[] = [];
const test = (name: string, fn: () => void | Promise<void>) => {
  runs.push((async () => {
    try {
      await fn();
      results.push([name, true]);
      console.log(`PASS: ${name}`);
    } catch (e) {
      results.push([name, false]);
      console.error(`FAIL: ${name}\n   ${(e as Error).message.split("\n")[0]}`);
    }
  })());
};
const src = (file: string) => readFileSync(join(__dirname, "../src/components/accounting", file), "utf8");
const one: AccountChoice = { state: "one", account: { id: "a1", name: "TK công ty", type: "BANK", bookTreatment: "COMPANY", isActive: true } };
const draft = (over: Partial<Draft> = {}): Draft => ({
  id: "11111111-1111-4111-8111-111111111111", kind: "EXPENSE", title: "Phí chuyển khoản", party: "", partyId: "", noParty: false,
  category: "", workplace: "", amount: "150000", date: today(), dueDate: "", note: "", missingDocumentReason: "", payrollSlipId: "",
  paidNow: "yes", payMethod: "CASH", payAccountId: "", payReference: "", payDate: today(), ...over,
});

// ── 1. One-screen form vs server on "no party" ──
test("1. thu/chi không chọn người: gửi noParty, không gửi party rỗng (máy chủ từ chối party rỗng)", () => {
  for (const kind of ["EXPENSE", "INCOME"]) {
    const body = toRequestBody(draft({ kind }));
    assert.equal(body.noParty, true, kind);
    assert.equal("party" in body, false, `${kind}: never party ""`);
  }
  assert.equal(toRequestBody(draft({ partyId: "p1", party: "Nhà xe" })).partyId, "p1", "a chosen partner is sent as before");
  assert.equal(toRequestBody(draft({ party: " Nhà xe cũ " })).party, "Nhà xe cũ", "legacy typed text is sent as before");
  assert.equal(toRequestBody(draft({ kind: "PAYABLE" })).noParty, undefined, "a debt still needs a person: nothing is invented");
});
test("1. gõ tên mà chưa bấm chọn: form bắt chọn, không lưu thành “không có đối tượng”", () => {
  const typed = quickProblems("money", draft(), one, "Nhà xe Minh Phúc").find((p) => p.field === "party");
  assert.ok(typed, "typed but not chosen is a problem");
  assert.match(typed!.text, /Nhà xe Minh Phúc/);
  assert.deepEqual(quickProblems("money", draft(), one, ""), [], "nothing typed: an expense may have no named person");
  assert.deepEqual(quickProblems("money", draft({ partyId: "p1", party: "Nhà xe" }), one, "Nhà"), [], "chosen: the search text no longer matters");
  assert.deepEqual(quickProblems("money", draft({ noParty: true }), one, "abc"), [], "ticked “không có người nhận/trả cụ thể”");
});
test("1. form một màn hình nhận chữ đang gõ ở ô tìm người, cho cả “Ghi” và “Lưu nháp”", () => {
  const form = src("QuickEntryForm.tsx");
  assert.match(form, /onQuery=\{setPartyText\}/);
  assert.match(form, /quickProblems\(mode, draft, bank, partyText\)/, "Ghi");
  assert.match(form, /quickProblems\(mode, \{ \.\.\.draft, paidNow: draft\.paidNow \|\| "no" \}, bank, partyText\)/, "Lưu nháp");
  const picker = src("EntryWizard.tsx");
  assert.match(picker, /onQuery\?\.\(e\.target\.value\)/);
  assert.match(picker, /setQ\(""\);\s*onQuery\?\.\(""\);/, "after “+ Thêm mới” the search box is empty again, and so is the form's copy");
});

// ── 2. "Lưu nháp" vs "Ghi": the same missing-document reason ──
test("2. “Lưu nháp” ghi lý do thiếu chứng từ giống “Ghi”, nên “Ghi nhận” sau đó không bị từ chối", () => {
  assert.equal(withMissingDocumentReason(draft(), 0).missingDocumentReason, MISSING_DOCUMENT_LATER);
  assert.equal(withMissingDocumentReason(draft({ kind: "PAYABLE" }), 0).missingDocumentReason, MISSING_DOCUMENT_LATER);
  assert.equal(withMissingDocumentReason(draft({ missingDocumentReason: "Hóa đơn gửi sau" }), 0).missingDocumentReason, "Hóa đơn gửi sau", "a typed reason is kept");
  assert.equal(withMissingDocumentReason(draft(), 1).missingDocumentReason, "", "a file goes up: no reason");
  assert.equal(withMissingDocumentReason(draft({ kind: "INCOME" }), 0).missingDocumentReason, "", "income needs no document");
  const ws = src("AccountingWorkspace.tsx");
  const save = ws.match(/async function saveDraft\(\)[\s\S]*?\n {2}\}\r?\n/)![0];
  // recordEntry(input?): "Ghi nhanh" hands over its own Draft without files; the form's "Ghi" records the form with its picked files
  const record = ws.match(/async function recordEntry\(input\?: Draft\)[\s\S]*?\n {2}\}\r?\n/)![0];
  assert.match(save, /!editing && quickModeOf\(draft\.kind\) \? withMissingDocumentReason\(draft, pendingFiles\.length\) : draft/, "a new one-screen draft with no file says “thiếu chứng từ”");
  assert.match(record, /const rec = input \?\? draft;/);
  assert.match(record, /const files = input \? \[\] : pendingFiles;/, "the form's “Ghi” counts the files picked on the form");
  assert.match(record, /withMissingDocumentReason\(rec, files\.length\)/, "“Ghi” uses the same rule");
});

// ── 2b (follow-up). "Lưu nháp" takes the picked files along, never twice ──
/**
 * A record on a fake server: GET gives its version, each document POST must carry it. One POST fails once: before the server
 * stored the file ("before"), or after it stored it but the answer was lost ("lost"); like the real API, content already on the
 * record is answered "already" without a second copy.
 */
const fakeRecord = (failAtDocument: number, when: "before" | "lost") => {
  let version = 1, failed = false;
  const docs: string[] = [];
  const request = async (_path: string, options: RequestInit = {}) => {
    if (!options.method) return { json: async () => ({ entry: { version } }) } as Response;
    const form = options.body as FormData;
    assert.equal(form.get("version"), String(version), "each file goes with the record's current version");
    const name = (form.get("file") as File).name;
    if (docs.includes(name)) return { json: async () => ({ success: true, already: true }) } as Response;
    const fail = docs.length === failAtDocument && !failed;
    if (fail && when === "before") { failed = true; throw new Error("Mất kết nối"); }
    docs.push(name);
    version++;
    if (fail) { failed = true; throw new Error("Hết thời gian chờ"); }
    return { json: async () => ({ success: true, already: false }) } as Response;
  };
  return { request, docs };
};
test("2b. “Lưu nháp” gửi luôn tệp đã chọn; gửi lại sau lỗi thì làm tiếp từ tệp chưa gửi, không tệp nào bị gửi hai lần", async () => {
  const { attachFiles } = await import("../src/components/accounting/attachFiles");
  const files = ["hoa-don.jpg", "phieu-xuat.png", "bien-nhan.pdf"].map((n) => new File(["x"], n));
  for (const when of ["before", "lost"] as const) {
    const server = fakeRecord(1, when);
    let count = 0;
    await assert.rejects(attachFiles(server.request, "e1", files, count, (n: number) => { count = n; }), /Mất kết nối|Hết thời gian chờ/);
    assert.equal(count, 1, `${when}: only what the server confirmed counts`);
    await attachFiles(server.request, "e1", files, count, (n: number) => { count = n; });
    assert.deepEqual(server.docs, ["hoa-don.jpg", "phieu-xuat.png", "bien-nhan.pdf"], `${when}: every file once, in order`);
    assert.equal(count, 3);
  }
  const ws = src("AccountingWorkspace.tsx");
  const save = ws.match(/async function saveDraft\(\)[\s\S]*?\n {2}\}\r?\n/)![0];
  const record = ws.match(/async function recordEntry\(input\?: Draft\)[\s\S]*?\n {2}\}\r?\n/)![0];
  const send = save.indexOf("await attachFiles(request, draft.id, pendingFiles, uploadedCount.current");
  assert.ok(send > save.indexOf("await request("), "a new draft sends its files once the record exists");
  assert.ok(send < save.indexOf("setNotice("), "“đã lưu” only after the files went up");
  assert.match(save, /if \(!editing\)/, "editing a draft adds files in its Chứng từ tab, as before");
  assert.doesNotMatch(save, /chưa được gửi/);
  assert.match(record, /await attachFiles\(request, id, files, uploadedCount\.current/, "“Ghi” uses the same upload");
  assert.match(ws, /const pickFiles = \(files: File\[\]\) => \{ uploadedCount\.current = 0; setPendingFiles\(files\); \};/, "a changed file list is sent again from the start");
  assert.equal((ws.match(/setFiles=\{pickFiles\}/g) || []).length, 2, "both forms pick files through it");
});

// ── 3. "Khoản riêng" on /accounting/bank ──
test("3. “Khoản riêng” ở Đối soát: hỏi xác nhận rồi mới gửi confirmPersonal; chọn trong danh sách không gửi thẳng", () => {
  const bank = src("BankReconciliation.tsx");
  assert.match(bank, /confirmPersonal:true/, "the server needs the explicit confirmation");
  assert.match(bank, /Khoản này không liên quan công ty và sẽ không tính vào thu chi công ty\./, "same words as Cần xử lý");
  assert.match(bank, /e\.target\.value==="PERSONAL"\?askPersonal\(\[r\.id\]\)/, "a row only opens the confirmation");
  assert.match(bank, /bulkLabel==="PERSONAL"\?askPersonal\(picked\)/, "ticked rows only open the confirmation");
  assert.match(bank, /disabled=\{busy\|\|!personal\.sure\}/, "nothing is sent before the box is ticked");
});

// ── 4. "Công nợ đến hạn" opens what it counts ──
test("4. việc “Công nợ đến hạn hoặc quá hạn” mở đúng danh sách đó, không phải “Quá hạn”", () => {
  const item = (id: string) => ({ id, title: id, action: { label: "Mở", target: { type: "ENTRY", id } } });
  const due: TaskGroup = { id: "DEBT_DUE", title: "", hint: "", total: 2, items: [item("a"), item("b")] };
  assert.deepEqual(goFor(due), { kind: "filter", filter: "DUE_SOON" });
  assert.equal((filters as Record<string, string>).DUE_SOON, "Đến hạn hoặc quá hạn", "the list has that filter, named like the task");
  const ws = src("AccountingWorkspace.tsx");
  assert.match(ws, /\["OVERDUE", "DUE_SOON"\]\.includes\(key\) \? "debts"/, "it opens on Công nợ");
  assert.match(ws, /!\["OVERDUE", "DUE_SOON"\]\.includes\(key\) \|\| module === "overview" \|\| module === "debts"/, "the filter shows on Công nợ only");
});

// ── 5. Help text names what is really on the screens ──
// the menu's words (tabs and the pages inside them) live in accountingTabs.ts since the colour-coded menu (07/11/2026)
const menu = [...src("accountingTabs.ts").matchAll(/label: "([^"]+)", href:/g)].map((m) => m[1]);
test("5. hướng dẫn nhanh tả màn hình một trang, không còn 5 bước cũ", () => {
  const chi = JSON.stringify(QUICK_GUIDE.find((s) => s.id === "ghi-khoan-chi"));
  assert.doesNotMatch(chi, /Bước \d|Chỉ lưu nháp|Ghi nhận khoản chi/);
  for (const s of ["“Ghi khoản chi”", "“Lưu nháp”", "“Thêm chi tiết”", "thiếu chứng từ"]) assert.ok(chi.includes(s), s);
});
test("5. hướng dẫn và thông báo chỉ gọi tên mục có thật trong menu Kế toán (“Ứng tiền”, không còn “Tạm ứng”)", () => {
  assert.ok(menu.includes("Ứng tiền") && !menu.includes("Tạm ứng"), `menu read from accountingTabs: ${menu.join(", ")}`);
  const all = JSON.stringify(QUICK_GUIDE);
  assert.doesNotMatch(all, /Đưa tạm ứng/, "no screen has that button");
  assert.doesNotMatch(all, /“Tạm ứng”/, "no menu item has that name");
  for (const m of all.matchAll(/(?:Vào|mục) “([^”]+)”/g)) assert.ok(menu.includes(m[1]), `menu “${m[1]}”`);
  for (const s of ["“Ứng lương”", "“Ứng tiền công việc”", "“Xác nhận ứng lương”", "“Ghi ứng tiền”"]) assert.ok(all.includes(s), s);
  const later = src("AccountingWorkspace.tsx").match(/Xem lại sau: mục \{([^}]+)\}/)![1];
  const names = (later.match(/"([^"]+)"/g) ?? []).map((q) => q.slice(1, -1)).filter((q) => !/^[A-Z_]+$/.test(q));
  assert.ok(names.length >= 3, later);
  for (const name of names) assert.ok(menu.includes(name.split(" › ")[0]), `“${name}” after saving names a menu item`);
});

void Promise.all(runs).then(() => {
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed (release fixes)`);
  if (failed.length) process.exit(1);
});
