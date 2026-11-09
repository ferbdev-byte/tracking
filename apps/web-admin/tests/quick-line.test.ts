/**
 * "Ghi nhanh" (làm lại web Kế toán): one line of plain Vietnamese becomes a complete draft. Covers each kind, the
 * shorthand amounts accountants type, dates and due dates, matching known parties and staff, and the money-safety rules:
 * never guess an amount, never turn "trả nợ / thu nợ" into a second record.
 */
import assert from "node:assert/strict";
import { parseQuickLine, type LineContext } from "../src/components/accounting/quickLine";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };

const ctx: LineContext = {
  today: "2026-11-02",
  parties: [
    { id: "p1", name: "Công ty Vật tư Minh Phát" },
    { id: "p2", name: "Khách hàng Hòa Bình" },
    { id: "p3", name: "Nhà xe Thành Công" },
  ],
  people: [{ id: "u1", name: "Nguyễn Văn An" }, { id: "u2", name: "Trần Thị Bình" }],
  categories: [
    { id: "c1", name: "Nhiên liệu", words: ["dầu", "xăng"] },
    { id: "c2", name: "Sửa chữa xe", words: ["sửa xe"] },
    { id: "c3", name: "Vật tư", words: ["vật tư"] },
  ],
};
const q = (text: string) => parseQuickLine(text, ctx);

test("a cash expense: kind, amount, method, content and category from one line", () => {
  const d = q("chi 350k mua dầu máy cắt sắt tiền mặt");
  assert.equal(d.kind, "EXPENSE");
  assert.equal(d.amount, "350000");
  assert.equal(d.method, "CASH");
  assert.equal(d.paid, true);
  assert.equal(d.title, "Mua dầu máy cắt sắt");
  assert.equal(d.category?.name, "Nhiên liệu");
  assert.equal(d.date, "2026-11-02");
  assert.deepEqual(d.missing, []);
});

test("income from a known customer by transfer; the party's distinctive name is enough", () => {
  const d = q("thu 5tr Hòa Bình ck");
  assert.equal(d.kind, "INCOME");
  assert.equal(d.amount, "5000000");
  assert.equal(d.party?.id, "p2");
  assert.equal(d.method, "BANK");
  assert.equal(d.title, "Khách hàng Hòa Bình");
  assert.deepEqual(d.missing, []);
});

test("debts: who owes whom depends on word order; debts are never marked paid", () => {
  const owe = q("nợ Minh Phát 5tr4 vật tư hạn 30/11");
  assert.deepEqual([owe.kind, owe.amount, owe.party?.id, owe.paid, owe.method, owe.dueDate, owe.title, owe.category?.id],
    ["PAYABLE", "5400000", "p1", false, null, "2026-11-30", "Vật tư", "c3"]);
  assert.deepEqual(owe.missing, []);
  const owed = q("Hòa Bình nợ 3tr hạn 20/11");
  assert.deepEqual([owed.kind, owed.amount, owed.party?.id, owed.paid, owed.dueDate], ["RECEIVABLE", "3000000", "p2", false, "2026-11-20"]);
  assert.equal(q("khách Hòa Bình nợ 3tr").kind, "RECEIVABLE");
});

test("advances go to a staff member; a short given name only counts after 'cho' or 'ứng'", () => {
  const work = q("ứng 2tr cho An đi công trình tiền mặt");
  assert.deepEqual([work.kind, work.amount, work.person?.id, work.party, work.paid, work.method, work.title],
    ["WORK_ADVANCE", "2000000", "u1", null, true, "CASH", "Đi công trình"]);
  const salary = q("ứng lương Bình 1tr");
  assert.deepEqual([salary.kind, salary.person?.id, salary.amount], ["SALARY_ADVANCE", "u2", "1000000"]);
  assert.deepEqual(salary.missing, ["Tiền mặt hay chuyển khoản?"]);
  const meal = q("chi 200k tiền ăn công nhân tm");
  assert.equal(meal.person, null, "“ăn” is not Mr An");
  assert.equal(meal.title, "Tiền ăn công nhân");
  assert.equal(q("ứng 1tr đi công trình").missing.includes("Ứng cho ai?"), true);
});

test("shorthand amounts", () => {
  const amount = (s: string) => q(`chi ${s} mua đồ tm`).amount;
  assert.equal(amount("1tr2"), "1200000");
  assert.equal(amount("5tr45"), "5450000");
  assert.equal(amount("1,5tr"), "1500000");
  assert.equal(amount("1.5tr"), "1500000");
  assert.equal(amount("1ty2"), "1200000000");
  assert.equal(amount("250 nghìn"), "250000");
  assert.equal(amount("2 triệu"), "2000000");
  assert.equal(amount("1.500.000"), "1500000");
  assert.equal(amount("1,500,000"), "1500000");
  assert.equal(amount("1500000đ"), "1500000");
});

test("an amount is never guessed: bare small numbers and two amounts come back as questions", () => {
  const small = q("chi 350 mua giấy tm");
  assert.equal(small.amount, null);
  assert.match(small.missing.join(" "), /350 đồng hay 350\.000 đồng/);
  const two = q("chi 2tr và 3tr tm");
  assert.equal(two.amount, null);
  assert.match(two.missing.join(" "), /Có 2 số tiền/);
  assert.equal(q("chi 2tr 2tr tm").amount, "2000000", "the same amount said twice is still one amount");
  assert.match(q("chi mua giấy tm").missing.join(" "), /Số tiền bao nhiêu/);
});

test("dates: yesterday, an explicit day, impossible days refused", () => {
  const d = q("chi 1tr2 sửa xe Thành Công ck hôm qua");
  assert.deepEqual([d.date, d.party?.id, d.method, d.title, d.category?.name], ["2026-11-01", "p3", "BANK", "Sửa xe", "Sửa chữa xe"]);
  assert.equal(q("chi 30/10 350k mua dầu tm").date, "2026-10-30");
  assert.equal(q("chi 30/10 350k mua dầu tm").amount, "350000", "a date is not an amount");
  assert.match(q("nợ Minh Phát 5tr hạn 31/11").missing.join(" "), /31\/11.*không có trên lịch/);
});

test("not paid yet: the record is kept without a payment and without a method", () => {
  const d = q("mua 1.500.000 văn phòng phẩm chưa trả");
  assert.deepEqual([d.kind, d.amount, d.paid, d.method], ["EXPENSE", "1500000", false, null]);
  assert.deepEqual(d.missing, []);
});

test("names that look like verbs do not change the kind; only the first words decide", () => {
  const d = q("thu tiền Nguyễn Thu Chi 2 triệu tiền mặt");
  assert.deepEqual([d.kind, d.amount, d.method, d.title], ["INCOME", "2000000", "CASH", "Nguyễn Thu Chi"]);
  assert.match(q("350k mua dầu").missing[0], /chi, thu, nợ hay ứng/);
});

test("settling an existing debt is sent to that debt, never recorded as a second chi/thu", () => {
  for (const text of ["trả nợ Minh Phát 5tr4", "thu nợ Hòa Bình 3tr"]) {
    const d = q(text);
    assert.equal(d.kind, null);
    assert.equal(d.amount, null);
    assert.match(d.missing[0], /khoản nợ đã ghi/);
  }
});

console.log(`\n${passed} passed`);
