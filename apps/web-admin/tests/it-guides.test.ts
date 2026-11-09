/**
 * Hướng dẫn kỹ thuật (09/11/2026): only the IT role sees the page and its menu item; the content and the video stay with the
 * API (never in the web bundle or its public folder); the recorded content matches the recording script; steps group by part.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { canViewItGuides, downloadName, stepsByPart, type ItLesson } from "../src/components/calm/sys/itGuidesLogic";
import { NAV_ITEMS, filterNavItems } from "../src/config/navItems";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const repo = (p: string) => join(__dirname, "../../..", p);
const page = readFileSync(join(__dirname, "../src/app/it-guides/page.tsx"), "utf8");
const assets = repo("apps/api-server/assets/it-guides");
const content = JSON.parse(readFileSync(join(assets, "guides.json"), "utf8")) as { lessons: ItLesson[] };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const script = require(repo("scripts/video-guides/it-sepay.cjs")) as { lessons: { id: string; title: string; steps: { text: string; part?: string; detail?: string[] }[] }[] };

test("only the IT role: the page rule and the menu (every other role, developer or not, never sees it)", () => {
  assert.equal(canViewItGuides("IT"), true);
  for (const r of ["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "MANAGER", "EMPLOYEE", "USER", "", null, undefined]) assert.equal(canViewItGuides(r), false, String(r));
  const item = NAV_ITEMS.find((i) => i.href === "/it-guides")!;
  assert.deepEqual(item.roles, ["IT"]);
  assert.ok(filterNavItems(NAV_ITEMS, "IT", false).some((i) => i.href === "/it-guides"));
  for (const r of ["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "MANAGER"]) for (const dev of [false, true]) {
    assert.ok(!filterNavItems(NAV_ITEMS, r, dev).some((i) => i.href === "/it-guides"), `${r} dev=${dev}`);
  }
});

test("the page loads everything through the API with the token, and plays the video from a local blob", () => {
  assert.match(page, /authFetch\(`\$\{API\}\/api\/v1\/it-guides`\)/);
  assert.match(page, /authFetch\(`\$\{API\}\/api\/v1\$\{p\}`\)/);
  assert.match(page, /URL\.createObjectURL/);
  assert.match(page, /URL\.revokeObjectURL/);
  assert.doesNotMatch(page, /\/guides\/videos\//, "no public video path");
  assert.doesNotMatch(page, /from ["'][^"']*guides\.json["']/, "the content is not bundled into the web");
});

test("no IT guide file in the web's public folder or source (the API is the only way to them)", () => {
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  const pub = walk(join(__dirname, "../public"));
  for (const l of content.lessons) assert.ok(!pub.some((f) => f.includes(l.id)), `${l.id} trong public`);
  const srcFiles = walk(join(__dirname, "../src")).filter((f) => /\.(ts|tsx|json)$/.test(f));
  for (const f of srcFiles) assert.ok(!readFileSync(f, "utf8").includes("my.sepay.vn › Đăng ký") && !readFileSync(f, "utf8").includes("Liên kết API"), `${f} chứa nội dung hướng dẫn IT`);
});

test("the recorded content matches the recording script, and every video and poster exists", () => {
  assert.deepEqual(content.lessons.map((l) => l.id), script.lessons.map((l) => l.id));
  for (const l of content.lessons) {
    const s = script.lessons.find((x) => x.id === l.id)!;
    assert.equal(l.title, s.title);
    assert.deepEqual(l.steps.map((x) => [x.text, x.part, x.detail]), s.steps.map((x) => [x.text, x.part, x.detail]), `${l.id}: chữ trong video khác kịch bản, quay lại`);
    assert.equal(l.video, `/it-guides/${l.id}/video`);
    assert.equal(l.poster, `/it-guides/${l.id}/poster`);
    const size = statSync(join(assets, `${l.id}.webm`)).size;
    assert.ok(size > 100_000 && size < 15_000_000, `${l.id}: ${size} byte`);
    assert.ok(existsSync(join(assets, `${l.id}.jpg`)));
    for (let i = 1; i < l.steps.length; i++) assert.ok(l.steps[i].at > l.steps[i - 1].at, `${l.id} bước ${i + 1}`);
    assert.ok(l.steps[0].at >= 2 && l.steps[l.steps.length - 1].at < l.duration);
  }
});

test("steps group by part in video order, numbered as in the video; a step outside Tracking says where", () => {
  const l = content.lessons[0];
  const groups = stepsByPart(l);
  assert.deepEqual(groups.map((g) => g.part.id), ["sepay", "render", "tracking", "test", "leave"]);
  assert.deepEqual(groups.flatMap((g) => g.steps.map((s) => s.no)), l.steps.map((_, i) => i + 1));
  for (const s of l.steps) if (s.detail) assert.ok(s.where && s.detail.length > 0);
  assert.equal(downloadName("noi-acb-sepay"), "huong-dan-noi-acb-sepay.webm");
});

test("the guide never asks for a password, OTP or API key to be sent to anyone, and names no S-code or banned title", () => {
  const all = content.lessons.flatMap((l) => [l.title, l.summary, l.result, ...(l.notes ?? []), ...l.steps.flatMap((s) => [s.text, ...(s.detail ?? [])])]).join("\n");
  assert.match(all, /không nhận mật khẩu, mã OTP hay mã API qua Zalo, email hay chat/);
  assert.doesNotMatch(all, /\bS(?:[1-9]|1[01])\b|sếp|co-founder|đồng sáng lập/i);
});

console.log(`\n${passed} passed`);
