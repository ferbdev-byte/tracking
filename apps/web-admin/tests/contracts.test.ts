/**
 * Hợp đồng (DAC-TA-WEB-CAP-CAO.md, bước 2): what the contract page checks before saving, the request it sends, the words it
 * shows (tonnes, running or ended, still to collect), and the page contract — the id is made once on the screen (a double
 * click adds nothing), changes send the version being looked at, a record's contract is a label read at its version first.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { contractBody, contractProblem, contractState, draftOf, emptyContract, stillToCollect, tonnes } from "../src/components/accounting/contractLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const ok = { ...emptyContract("id-1"), partyId: "p1", partyName: "UBND xã Bình Sơn", code: " 12/2026 ", unitPrice: "43900000" };

test("before saving: partner, number and price per tonne are needed; an end before the signing date is refused", () => {
  assert.equal(contractProblem(emptyContract("x")), "Chọn đối tác (UBND xã…) của hợp đồng.");
  assert.equal(contractProblem({ ...ok, code: "  " }), "Nhập số hợp đồng.");
  assert.equal(contractProblem({ ...ok, unitPrice: "" }), "Nhập đơn giá mỗi tấn.");
  assert.equal(contractProblem({ ...ok, signedDate: "2026-05-01", endDate: "2026-04-30" }), "Ngày hết hạn phải sau ngày ký.");
  assert.equal(contractProblem(ok), null);
});

test("the request: new contracts carry the id made on the screen, changes carry the version; numbers go as plain digits", () => {
  const created = contractBody({ ...ok, unitPrice: "43.900.000", maxKg: "9.000", value: "" });
  assert.deepEqual([created.id, created.code, created.unitPrice, created.maxKg, created.value, created.signedDate, "version" in created], ["id-1", "12/2026", "43900000", "9000", null, null, false]);
  const changed = contractBody(ok, 3);
  assert.deepEqual([changed.version, "id" in changed], [3, false]);
});

test("words on the page: tonnes, running or ended, money still to come from the partner", () => {
  assert.equal(tonnes("9000"), "9 tấn");
  assert.equal(tonnes("2040"), "2,04 tấn");
  assert.equal(tonnes(null), "—");
  assert.equal(contractState({ endDate: null }, "2026-11-07").label, "Đang thực hiện");
  assert.equal(contractState({ endDate: "2026-11-07" }, "2026-11-07").label, "Đang thực hiện");
  assert.equal(contractState({ endDate: "2026-11-06" }, "2026-11-07").label, "Đã hết hạn");
  assert.equal(stillToCollect({ inTotal: "89540000", inPaid: "50000000" }), "39540000");
  const d = draftOf({ ...ok, id: "c1", signedDate: null, endDate: null, maxKg: null, value: null, vatIncluded: true, version: 2, entries: 0, inTotal: "0", inPaid: "0", outTotal: "0", outPaid: "0", note: "", title: "" });
  assert.deepEqual([d.signedDate, d.maxKg, d.value, d.vatIncluded], ["", "", "", true]);
});

test("page contract: id made once, PUT with the version, record label read at its version first, menu and record details", () => {
  const ui = readFileSync(join(__dirname, "../src/components/accounting/Contracts.tsx"), "utf8");
  assert.ok(ui.includes("setAdding(emptyContract(newId()))"), "the id is made when the form opens, not on each click");
  assert.ok(ui.includes('call("/contracts", { method: "POST", body: JSON.stringify(contractBody(adding!)) })'));
  assert.ok(ui.includes("JSON.stringify(contractBody(draft!, c.version))"));
  assert.ok(/const view = await call\(`\/entries\/\$\{e\.id\}`\);\s*await call\(`\/entries\/\$\{e\.id\}\/contract`/.test(ui), "version read just before labelling");
  assert.ok(ui.includes("call(`/library?contractId=${id}`)"), "papers come from the document store");
  // since the colour-coded menu (07/11/2026) the contracts page sits under "Giấy tờ"
  const tabs = readFileSync(join(__dirname, "../src/components/accounting/accountingTabs.ts"), "utf8");
  assert.ok(tabs.includes('{ id: "contracts", label: "Hợp đồng", href: "/accounting/contracts" }') && tabs.includes('data: "papers", contracts: "papers"'));
  const ws = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
  assert.ok(ws.includes('<ContractLine entry={e} onChanged={() => void openDetail(e.id, "INFO")} />'));
  const line = readFileSync(join(__dirname, "../src/components/accounting/ContractLine.tsx"), "utf8");
  assert.ok(line.includes("JSON.stringify({ version: entry.version, contractId: contractId || null })"));
});

console.log(`\n${passed} passed (contracts)`);
