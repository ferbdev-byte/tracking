/**
 * Làm lại Kế toán, đợt 3 — "Ghép chắc chắn" on the web: the list only reads; the one write is the confirm press, sending
 * the pairs shown with confirm:true; Hôm nay only reads (a reminder with a link); Ngân hàng reloads after matching.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (f: string) => readFileSync(join(__dirname, "../src/components/accounting", f), "utf8");

test("the card reads the pairs and writes only on the press, with confirm:true and exactly the pairs shown", () => {
  const card = src("SureMatchCard.tsx");
  assert.equal((card.match(/call\("\/bank\/sure-matches", \{/g) || []).length, 1, "one write");
  assert.ok(/const matchAll = async \(\) => \{[\s\S]*?if \(busy \|\| !pairs\.length\) return;[\s\S]*?call\("\/bank\/sure-matches", \{ confirm: true, pairs: pairs\.map\(\(p\) => \(\{ lineId: p\.lineId, movementId: p\.movementId \}\)\) \}\)/.test(card));
  assert.ok(card.includes("onClick={() => void matchAll()}"), "the write is the button");
  assert.ok(/export function SureMatchHint\(\)[\s\S]*?call\("\/bank\/sure-matches"\)\.then/.test(card), "the Hôm nay reminder only reads");
  assert.ok(!/đã chuyển tiền|đã đối soát ngân hàng/i.test(card), "never claims money moved; the result says what was matched");
});

test("Ngân hàng shows the card and reloads after matching; Hôm nay shows the reminder", () => {
  assert.ok(src("BankWorklist.tsx").includes("<SureMatchCard onDone={() => void load()} />"));
  const mywork = src("MyWork.tsx");
  assert.ok(mywork.includes("<SureMatchHint />"));
  assert.ok(!/method:\s*"POST"/.test(mywork), "Hôm nay never writes");
});

console.log(`\n${passed} passed`);
