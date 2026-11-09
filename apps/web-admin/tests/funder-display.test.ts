/**
 * Display rule (owner, 2026-11-05): the funder is shown by the name in the configured funding-source profile — never as
 * "sếp", "co-founder" or "đồng sáng lập", never hardcoded, never guessed. Internal codes S1–S11 are never the label people read.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { funderFrom, funderLabel, funderInText, fundedTitle, receivedFrom, fundingArrived, funderHint, classLabelFor, NOT_KNOWN } from "../src/components/accounting/funderName";
import { classLabels } from "../src/components/accounting/statementImport";
import { labelMeaning } from "../src/components/accounting/worklistLogic";
import { WANTS } from "../src/components/accounting/myWorkLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const ROOT = join(__dirname, "../src");
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? files(p) : /\.(tsx?|jsx?)$/.test(n) ? [p] : [];
});
/** Source text people can read: comments removed (identifiers such as `cofounder` stay, they are not shown). */
const visible = (p: string) => readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
const SCREENS = [...files(join(ROOT, "components/accounting")), ...files(join(ROOT, "app/accounting"))];

const PROFILE = { bookTreatment: "FUNDING_SOURCE", holderNote: "Lê Thanh Duy", isActive: true };

test("the name comes from the funding-source profile; without one the label stays neutral and says what to configure", () => {
  const one = funderFrom([{ bookTreatment: "COMPANY", holderNote: "Kế toán A" }, PROFILE]);
  assert.deepEqual(one, { known: true, configured: true, name: "Lê Thanh Duy", many: false });
  assert.equal(funderHint(one), null);

  const none = funderFrom([{ bookTreatment: "COMPANY", holderNote: "Kế toán A" }]);
  assert.equal(none.name, null); assert.equal(none.configured, false);
  assert.equal(funderLabel(none), "Người cấp tiền");
  assert.match(funderHint(none)!, /Chưa cấu hình người cấp tiền/);

  const noName = funderFrom([{ bookTreatment: "FUNDING_SOURCE", holderNote: "  " }]);
  assert.equal(noName.name, null); assert.match(funderHint(noName)!, /chưa ghi tên chủ tài khoản/);

  const two = funderFrom([PROFILE, { bookTreatment: "FUNDING_SOURCE", holderNote: "Người khác" }]);
  assert.equal(two.name, null); assert.equal(two.many, true); assert.equal(funderLabel(two), "Người cấp tiền");

  const stopped = funderFrom([{ ...PROFILE, isActive: false }]);
  assert.equal(stopped.name, null, "an inactive profile is not used");

  assert.equal(funderHint(NOT_KNOWN), null, "nothing is claimed while the profile is still loading");
});

test("money-from-the-funder labels carry the configured name, or a neutral one", () => {
  const f = funderFrom([PROFILE]);
  assert.equal(fundedTitle(f), "Tiền Lê Thanh Duy đã cấp");
  assert.equal(receivedFrom(f), "Tiền nhận từ Lê Thanh Duy");
  assert.equal(fundingArrived(f), "Lê Thanh Duy vừa chuyển tiền");
  assert.equal(funderInText(f), "Lê Thanh Duy");
  assert.equal(classLabelFor("FUNDING", f), "Tiền nhận từ Lê Thanh Duy");
  assert.equal(classLabelFor("EXPENSE", f), classLabels.EXPENSE, "other labels are unchanged");
  const n = funderFrom([]);
  assert.equal(fundedTitle(n), "Tiền đã được cấp");
  assert.equal(receivedFrom(n), "Tiền nhận từ người cấp tiền");
  assert.equal(fundingArrived(n), "Người cấp tiền vừa chuyển tiền");
  assert.equal(classLabels.FUNDING, "Tiền nhận từ người cấp tiền");
  assert.match(labelMeaning.FUNDING, /người cấp tiền/);
  assert.equal(WANTS.find((w) => w.key === "funding")!.title, "Người cấp tiền vừa chuyển tiền");
});

test("no accounting screen or owner report shows 'sếp', 'co-founder' or 'đồng sáng lập', and none hardcodes the funder's name", () => {
  assert.ok(SCREENS.length > 20, "the scan covers the accounting screens");
  for (const p of SCREENS) {
    const t = visible(p);
    assert.ok(!/co-?founder\b(?![A-Za-z(])/i.test(t.replace(/\bcofounder[A-Za-z]*\b|\/cofounder\b|Cofounder[A-Za-z]*/g, "")), `${p}: 'co-founder' is shown`);
    assert.ok(!/đồng sáng lập/i.test(t), `${p}: 'đồng sáng lập' is shown`);
    assert.ok(!/(^|[^\p{L}])[Ss]ếp([^\p{L}]|$)/u.test(t), `${p}: 'sếp' is shown`);
    assert.ok(!/Lê Thanh Duy/.test(t), `${p}: the funder's name is hardcoded`);
  }
});

test("internal codes S1–S11 are never the label people read; they stay as data-code for tracing", () => {
  for (const name of ["MoneyOverview.tsx", "CofounderDashboard.tsx", "MyWork.tsx", "BankWorklist.tsx", "BankReconciliation.tsx", "CashflowLive.tsx"]) {
    const t = visible(join(ROOT, "components/accounting", name));
    assert.ok(!/acct-code">\s*S\d/.test(t), `${name}: an S-code badge is shown`);
    assert.ok(!/\(S\d{1,2}\)/.test(t), `${name}: an S-code is shown in a sentence`);
    assert.ok(!/S1–S11/.test(t), `${name}: the code range is shown`);
  }
  const o = visible(join(ROOT, "components/accounting/MoneyOverview.tsx"));
  assert.match(o, /data-code=\{code\}/); assert.doesNotMatch(o, /\{code\}<\/span>/);
  for (const s of ["fundedTitle(giver)", "\"Tiền đã chi\"", "\"Tiền công ty còn lại\"", "Tiền tạm ứng chưa quyết toán", "Khoản cần kiểm tra", "Số dư theo sao kê"]) assert.ok(o.includes(s), s);
});

test("each screen that talks about funding reads the configured profile", () => {
  const read = (n: string) => visible(join(ROOT, "components/accounting", n));
  for (const s of ["useFunder()", "fundedTitle(giver)", "funderLabel(giver)", "funderHint(giver)"]) assert.ok(read("MoneyOverview.tsx").includes(s), s);
  const has = (n: string, parts: string[]) => { const t = read(n); for (const s of parts) assert.ok(t.includes(s), `${n}: ${s}`); };
  has("MyWork.tsx", ["useFunder()", "FUNDING_CONFIRM", "fundingArrived(giver)", "funderInText(giver)"]);
  has("CofounderDashboard.tsx", ["useFunder()", "giver.name ? `1. Tiền ${giver.name} đã cấp cho kế toán`", "funderInText(giver)"]);
  has("BankWorklist.tsx", ["useFunder()", "receivedFrom(giver)", "classLabelFor(k, giver)"]);
  has("BankReconciliation.tsx", ["useFunder()", "classLabelFor(k,giver)"]);
  has("CashflowLive.tsx", ["useFunder()", "funderInText(giver)", "funderLabel(giver)"]);
});

console.log(`\n${passed} passed (funder display)`);
