// B116 GĐ1 đợt nạp on the web: the sum the screen writes out, Khớp / Lệch / Chưa so được, where the pages sit in the menu, the
// SePay guide naming buttons that really exist, and the funding words ("tiền nạp", never "tiền cấp"). Pure rules plus source checks.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { roundRows, roundState, roundTitle, type Round } from "../src/components/accounting/fundingRoundsLogic";
import { pagesFor, tabOf } from "../src/components/accounting/accountingTabs";
import { SEPAY_STEPS } from "../src/components/accounting/SepayGuide";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const round = (over: Partial<Round> = {}): Round => ({
  from: "2026-12-05", to: "2026-12-07", funded: "10000000", fundLines: 1, carried: "17000000", otherIn: "0", spent: "1500000", otherOut: "0",
  remaining: "25500000", bank: "25500000", bankAt: "2026-12-07", difference: "0", state: "MATCH", reason: null, groups: [], unexplained: { count: 0, amount: "0", items: [] }, ...over,
});

test("the sum reads top to bottom; zero 'other' rows are left out", () => {
  assert.deepEqual(roundRows(round()).map((r) => `${r.sign}${r.label}`), ["Còn từ đợt trước", "+Nạp trong đợt", "−Đã chi"]);
  const rows = roundRows(round({ otherIn: "200000", otherOut: "2000000", fundLines: 2 }));
  assert.deepEqual(rows.map((r) => r.label), ["Còn từ đợt trước", "Nạp trong đợt (2 lần)", "Tiền vào khác", "Đã chi", "Tiền ra khác (chưa rõ, chuyển nội bộ, khoản riêng)"]);
});

test("Khớp, Lệch with the amount and which way, or why it cannot be compared", () => {
  assert.equal(roundState(round()).label, "Khớp số dư ACB");
  const short = roundState(round({ state: "MISMATCH", bank: "24000000", difference: "-1500000" }));
  assert.equal(short.tone, "danger"); assert.equal(short.label, "Lệch 1.500.000 đ"); assert.match(short.text, /ít hơn/); assert.match(short.text, /nhập sao kê/);
  assert.match(roundState(round({ state: "MISMATCH", difference: "300000" })).text, /nhiều hơn/);
  const unknown = roundState(round({ state: "UNKNOWN", carried: null, remaining: null, difference: null, reason: "Tài khoản chỉ chia sẻ một phần nên không có số dư ACB để so." }));
  assert.equal(unknown.label, "Chưa so được"); assert.match(unknown.text, /chia sẻ một phần/);
  assert.equal(roundTitle(round(), true), "Đợt đang chạy, từ 05/12/2026");
});

test("menu: the owner finds Đợt nạp under Tiền công ty and the SePay guide under Thiết lập; the accountant a read-only Đợt nạp under Biến động ACB", () => {
  assert.ok(pagesFor("money", true).some((p) => p.label === "Đợt nạp" && p.href === "/accounting/dot-nap"));
  assert.ok(pagesFor("settings", true).some((p) => p.label === "Nối ACB tự động" && p.href === "/accounting/noi-acb"));
  assert.ok(pagesFor("feed", false).some((p) => p.label === "Đợt nạp (chỉ xem)"));
  assert.ok(!pagesFor("settings", false).some((p) => p.href === "/accounting/noi-acb"));
  assert.equal(tabOf("rounds", true), "money"); assert.equal(tabOf("rounds", false), "feed"); assert.equal(tabOf("sepay", true), "settings");
});

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
test("the screens: one main button, a 'what this screen is for' line, 16px text, no writing outside the red panel", () => {
  const screen = read("src/components/accounting/FundingRounds.tsx");
  assert.match(screen, /Màn này để xem/); assert.match(screen, /fontSize: 16/); assert.match(screen, /minHeight: 44/);
  assert.equal((screen.match(/className=\{primaryStyle\}/g) || []).length, 1);
  assert.doesNotMatch(screen, /method: "(POST|PUT|DELETE)"/);
  assert.match(screen, /\{owner && <BigSpendPanel \/>\}/, "the red lines and their approve button are the owner's");
  assert.match(read("src/app/accounting/dot-nap/page.tsx"), /section="rounds"/);
  assert.match(read("src/app/accounting/noi-acb/page.tsx"), /section="sepay" ownerOnly/);
});

test("the SePay guide only explains, and every button it names is on the settings screen", () => {
  const guide = read("src/components/accounting/SepayGuide.tsx");
  assert.match(guide, /Màn này hướng dẫn/); assert.match(guide, /App chưa bật việc này/);
  assert.doesNotMatch(guide, /authFetch|fetch\(/, "nothing is switched on from this page");
  const keepers = read("src/components/accounting/AccountKeepers.tsx");
  const text = SEPAY_STEPS.map((s) => s.text).join(" ");
  for (const b of ["Nối tự động (SePay)", "Chủ tài khoản đã tự liên kết tài khoản trên SePay", "Nối tự động", "Tự động"]) {
    assert.ok(text.includes(`“${b}”`), `the guide names ${b}`); assert.ok(keepers.includes(b), `${b} is on the screen`);
  }
  assert.equal(SEPAY_STEPS.length, 7);
});

test("funding words on the screens: tiền nạp / đợt nạp, never the old word and never the word for the boss", () => {
  for (const f of ["src/components/accounting/accountingTabs.ts", "src/components/accounting/CashflowLive.tsx", "src/components/accounting/CofounderDashboard.tsx", "src/components/accounting/bankFeedLogic.ts", "src/components/accounting/funderName.ts", "src/components/accounting/FundingRounds.tsx", "src/components/accounting/SepayGuide.tsx", "src/components/accounting/fundingRoundsLogic.ts"]) {
    const s = read(f);
    assert.doesNotMatch(s, /tiền cấp|người cấp tiền/i, f);
  }
  for (const f of ["FundingRounds.tsx", "SepayGuide.tsx", "fundingRoundsLogic.ts"]) assert.doesNotMatch(read(`src/components/accounting/${f}`), /sếp/i, f);
});

console.log(`${passed} checks passed (funding rounds web)`);
