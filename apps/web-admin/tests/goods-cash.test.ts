/**
 * Hàng hóa theo cân, tiền mặt và chứng từ từ điện thoại (09/11/2026): the pure rules behind the screens and their wiring.
 *  - goods lines compute money the way the server and the database CHECK do (thousandths, half up), the record amount is their
 *    sum, the last price of an item is offered per side (selling vs buying), weight is in kg;
 *  - the request body carries the lines; the one-screen form and the step form refuse incomplete lines;
 *  - a purchase from 5 million paid in cash is warned about (R1), never blocked;
 *  - "Nộp tiền mặt" in Biến động ACB is sent as an internal transfer with cashDeposit and never remembered as a rule;
 *  - phone photos are redrawn under the size limit; PDFs and small images go as they are.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { normalizeQuantity, lineAmount, goodsTotal, goodsProblems, lastPrice, goodsBody, cashPaymentWarning, tonnes, trimQuantity, type GoodsRow } from "../src/components/accounting/goodsForm";
import { toRequestBody, validateStep, type Draft } from "../src/components/accounting/entryForm";
import { quickProblems } from "../src/components/accounting/quickEntry";
import { confirmBody, purposesFor, confirmedText, overrideFor, CASH_DEPOSIT, CASH_WITHDRAWAL, type FeedLine } from "../src/components/accounting/bankFeedLogic";
import { cashMoveWords } from "../src/components/accounting/cashMove";
import { fitWithin, sendsAsIs, jpegName, isPhoto } from "../src/components/accounting/phonePhoto";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (p: string) => readFileSync(join(__dirname, "../src", p), "utf8");
const sat = (quantity: string, unitPrice: string): GoodsRow => ({ name: "Sắt phế liệu", unit: "kg", quantity, unitPrice });
const draft = (patch: Partial<Draft> = {}): Draft => ({ id: "11111111-1111-4111-8111-111111111111", kind: "INCOME", title: "Bán sắt", party: "", partyId: "p1", noParty: false, category: "", workplace: "", amount: "15000000", date: "2026-11-09", dueDate: "", note: "", missingDocumentReason: "", payrollSlipId: "", paidNow: "yes", payMethod: "CASH", ...patch });

test("Số lượng gõ kiểu Việt: 1.000 = 1000 kg, 1.234,5 = 1234.5, 1234.5 giữ nguyên; số sai hoặc bằng 0 bị bỏ", () => {
  assert.equal(normalizeQuantity("1.000"), "1000");
  assert.equal(normalizeQuantity("1.234,5"), "1234.5");
  assert.equal(normalizeQuantity("1234.5"), "1234.5");
  assert.equal(normalizeQuantity(" 2 000 "), "2000");
  assert.equal(normalizeQuantity("0"), "");
  assert.equal(normalizeQuantity("1,2345"), "", "at most 3 decimals");
  assert.equal(normalizeQuantity("abc"), "");
});

test("Thành tiền: 1.000 kg × 15.000 đ = 15.000.000 đ; 1.234,567 kg × 14.500 đ làm tròn 17.901.222 đ như máy chủ", () => {
  assert.equal(lineAmount(sat("1000", "15000")), "15000000");
  assert.equal(lineAmount(sat("1234,567", "14500")), "17901222");
  assert.equal(lineAmount(sat("0,5", "1")), "1", "half up");
  assert.equal(lineAmount(sat("", "15000")), null);
  assert.equal(goodsTotal([sat("1000", "15000"), sat("500", "16000")]), "23000000");
  assert.equal(goodsTotal([sat("1000", "15000"), sat("", "16000")]), null);
  assert.equal(tonnes(sat("1000", "15000")), "= 1 tấn");
  assert.equal(trimQuantity("1000.000"), "1000");
  assert.equal(trimQuantity("1234.500"), "1234,5");
  assert.equal(trimQuantity("1000"), "1000", "a whole number is never cut");
  // money guard 09/11: an edited draft with exactly three decimals ("1.234" kg) must never be read back as 1234 kg
  assert.equal(normalizeQuantity(trimQuantity("1.234")), "1.234");
  assert.equal(normalizeQuantity(trimQuantity("0.125")), "0.125");
  assert.equal(lineAmount({ ...sat(trimQuantity("1.234"), "15000") }), "18510");
});

test("Giá lần trước theo từng phía: bán lấy giá bán, mua lấy giá mua; tên không phân biệt hoa thường", () => {
  const recent = [{ name: "Sắt phế liệu", unit: "kg", sell: { price: "16000", date: "2026-11-09" }, buy: { price: "10000", date: "2026-11-09" }, last: "2026-11-09" }];
  assert.deepEqual(lastPrice(recent, "SẮT PHẾ LIỆU", "INCOME"), { price: "16000", date: "2026-11-09", unit: "kg" });
  assert.deepEqual(lastPrice(recent, "sắt phế liệu", "EXPENSE"), { price: "10000", date: "2026-11-09", unit: "kg" });
  assert.equal(lastPrice(recent, "Nhôm", "INCOME"), null);
});

test("Gửi máy chủ: dòng hàng đã chuẩn hóa; số tiền phải bằng tổng các dòng; dòng thiếu bị chặn ở cả hai form", () => {
  const d = draft({ goods: [sat("1.000", "15000")] });
  assert.deepEqual(toRequestBody(d).goods, [{ name: "Sắt phế liệu", unit: "kg", quantity: "1000", unitPrice: "15000" }]);
  assert.equal(toRequestBody(draft()).goods, undefined, "no goods: nothing sent, the record keeps whatever it has");
  assert.deepEqual(toRequestBody(draft({ goods: [] })).goods, [], "an emptied list removes the lines of an edited record");
  assert.equal(toRequestBody(draft({ kind: "ADVANCE", goods: [sat("1", "1")] })).goods, undefined, "advances never carry goods");
  assert.equal(validateStep("money", d).goods, undefined);
  assert.match(validateStep("money", draft({ amount: "14000000", goods: [sat("1000", "15000")] })).goods!, /tổng các dòng/);
  assert.match(validateStep("money", draft({ goods: [sat("1000", "")] })).goods!, /đơn giá/);
  const bank = { state: "none" } as const;
  assert.ok(quickProblems("money", draft({ goods: [{ ...sat("1000", "15000"), name: "" }] }), bank).some((p) => p.field === "goods"));
  assert.ok(!quickProblems("money", d, bank).some((p) => p.field === "goods"));
  assert.deepEqual(goodsProblems([sat("1000", "15000")]), {});
  assert.deepEqual(goodsBody([{ name: "  Sắt   vụn ", unit: "kg", quantity: "1,5", unitPrice: "100" }]), [{ name: "Sắt vụn", unit: "kg", quantity: "1.5", unitPrice: "100" }]);
});

test("R1: mua từ 5 triệu trả tiền mặt thì cảnh báo (không chặn); chuyển khoản, khoản thu hay dưới 5 triệu thì không", () => {
  assert.match(cashPaymentWarning("EXPENSE", "CASH", "20000000")!, /chuyển khoản/);
  assert.match(cashPaymentWarning("PAYABLE", "CASH", "5000000")!, /5 triệu/);
  assert.equal(cashPaymentWarning("EXPENSE", "BANK", "20000000"), null);
  assert.equal(cashPaymentWarning("INCOME", "CASH", "20000000"), null);
  assert.equal(cashPaymentWarning("EXPENSE", "CASH", "4999999"), null);
});

test("Biến động ACB: tiền vào có “Nộp tiền mặt”; gửi đi là chuyển nội bộ kèm cashDeposit, không lưu quy tắc; lời báo nói rõ không phải doanh thu", () => {
  assert.ok(purposesFor("IN").includes(CASH_DEPOSIT));
  assert.ok(!purposesFor("OUT").includes(CASH_DEPOSIT));
  const line = { id: "l1", direction: "IN", amount: "10000000", suggestion: { classification: null, category: null, party: null, pattern: "nop tien" }, state: "WAITING" } as unknown as FeedLine;
  assert.deepEqual(confirmBody(line, { classification: CASH_DEPOSIT, party: null, remember: true }, { entry: "e1", rule: "r1" }), { id: "e1", classification: "INTERNAL_TRANSFER", cashDeposit: true });
  assert.match(confirmedText(line, { lineId: "l1", classification: "INTERNAL_TRANSFER", entryId: null, ruleId: null, replay: false, depositId: "d1" }), /không tính là doanh thu/);
  // money out: "Rút tiền mặt" is offered, sent with cashWithdrawal, and said to be no expense
  assert.ok(purposesFor("OUT").includes(CASH_WITHDRAWAL) && !purposesFor("IN").includes(CASH_WITHDRAWAL));
  const out = { ...line, direction: "OUT" } as FeedLine;
  assert.deepEqual(confirmBody(out, { classification: CASH_WITHDRAWAL, party: null, remember: true }, { entry: "e2", rule: "r2" }), { id: "e2", classification: "INTERNAL_TRANSFER", cashWithdrawal: true });
  assert.match(confirmedText(out, { lineId: "l1", classification: "INTERNAL_TRANSFER", entryId: null, ruleId: null, replay: false, depositId: "d2" }), /không tính là chi phí/);
  assert.equal(cashMoveWords("DEPOSIT").path, "/cash/deposits");
  assert.equal(cashMoveWords("WITHDRAWAL").path, "/cash/withdrawals");
  assert.match(cashMoveWords("WITHDRAWAL").help, /không phải chi/);
  // the keeper may overrule an amount-only match or a possible duplicate, always with a reason sent to the server
  assert.deepEqual(overrideFor("DEPOSIT_LIKELY")!.flags("Khách Hòa Phát"), { notCashTransfer: true, notCashTransferReason: "Khách Hòa Phát" });
  assert.deepEqual(overrideFor("WITHDRAWAL_LIKELY")!.flags("Trả tiền sửa xe"), { notCashTransfer: true, notCashTransferReason: "Trả tiền sửa xe" });
  assert.deepEqual(overrideFor("POSSIBLE_DUPLICATE")!.flags("Hai giấy nộp tiền"), { confirmDuplicate: true, duplicateReason: "Hai giấy nộp tiền" });
  assert.equal(overrideFor("KEEPER_ONLY"), null);
});

test("Ảnh điện thoại: thu về cạnh dài 2000 px (không phóng to); PDF và ảnh nhỏ gửi nguyên; HEIC nhận ra là ảnh; tên đổi sang .jpg", () => {
  assert.deepEqual(fitWithin(4032, 3024, 2000), { width: 2000, height: 1500 });
  assert.deepEqual(fitWithin(800, 600, 2000), { width: 800, height: 600 });
  assert.equal(sendsAsIs({ type: "application/pdf", size: 1_000_000 }), true);
  assert.equal(sendsAsIs({ type: "image/jpeg", size: 1_500_000 }), true);
  assert.equal(sendsAsIs({ type: "image/jpeg", size: 4_000_000 }), false);
  assert.equal(sendsAsIs({ type: "image/heic", size: 900_000 }), false);
  assert.equal(isPhoto({ type: "", name: "IMG_0001.HEIC" }), true);
  assert.equal(jpegName("IMG_0001.HEIC"), "IMG_0001.jpg");
});

test("Màn hình: form ghi nhanh và form nhiều bước có phần hàng hóa và cảnh báo tiền mặt; ba ô tải chứng từ dùng bước thu nhỏ ảnh; thẻ tiền mặt ở tab Thu chi; app trên màn hình chính", () => {
  for (const f of ["components/accounting/QuickEntryForm.tsx", "components/accounting/EntryWizard.tsx"]) {
    assert.match(src(f), /<GoodsEditor /, `${f} has the goods lines`);
    assert.match(src(f), /cashPaymentWarning\(/, `${f} warns about cash`);
  }
  assert.match(src("components/accounting/EntryWizard.tsx"), /capture="environment"/, "the phone opens the camera");
  for (const f of ["components/accounting/EntryWizard.tsx", "components/accounting/AccountingWorkspace.tsx", "components/accounting/BankFeed.tsx"])
    assert.match(src(f), /prepareForUpload\(/, `${f} shrinks phone photos`);
  assert.match(src("components/accounting/AccountingWorkspace.tsx"), /module === "cash" && <CashOnHand request=\{request\} owner=\{role === "SUPER_ADMIN"\} reloadKey=\{written\} \/>/);
  // 11/11/2026: a cash entry saved from the form or "Ghi nhanh" changes the cash figure, so the card reads again after every write
  const workspace = src("components/accounting/AccountingWorkspace.tsx");
  assert.match(workspace, /const reloadAfterWrite = useCallback\(async \(\) => \{\s*setWritten\(\(n\) => n \+ 1\);\s*await load\(\);/);
  assert.equal((workspace.match(/await reloadAfterWrite\(\);/g) || []).length, 4, "draft saved, record recorded, action done, document attached");
  assert.ok(!/await load\(\);\s*await openDetail/.test(workspace), "no write path reads only the list");
  assert.match(src("components/accounting/CashOnHand.tsx"), /useEffect\(\(\) => \{ load\(\); \}, \[load, reloadKey\]\);/);
  assert.match(src("components/accounting/MyWork.tsx"), /\}, \[load, reloadKey\]\);/, "Hôm nay's cards and to-do list too");
  assert.match(src("components/accounting/CashOnHand.tsx"), /request\(words\.path/);
  assert.match(src("components/accounting/CashOnHand.tsx"), /Rút tiền mặt từ tài khoản/);
  assert.match(src("components/accounting/CashOnHand.tsx"), /amount: "", date: today\(\)/, "the amount is never pre-filled with the book figure");
  assert.match(src("components/accounting/CashOnHand.tsx"), /confirmDuplicate: true, duplicateReason/, "a possible duplicate is sent again only with a reason");
  assert.match(src("components/accounting/BankFeed.tsx"), /onOverride=\{\(flags\) => void confirmLine\(line, "pick", flags\)\}/);
  assert.match(src("components/accounting/CashOnHand.tsx"), /crypto\.randomUUID\(\)/, "one id per deposit form, reused on retry");
  assert.match(src("app/manifest.ts"), /display: "standalone"/);
});

console.log(`\n${passed} passed (goods, cash, phone documents)`);
