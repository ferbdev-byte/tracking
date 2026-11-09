/**
 * Video hướng dẫn Kế toán (07/11/2026): the generated content matches the recording script, every video and poster exists,
 * the accountant never gets the SUPER_ADMIN's lessons, steps play in order, and the pages link to the right lesson.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  VIDEO_LESSONS, lessonsFor, lessonForSection, groupsFor, activeStep, clockLabel, lessonFromHash, lessonHref,
} from "../src/components/accounting/videoGuideLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (p: string) => readFileSync(join(__dirname, "../src", p), "utf8");
const repo = (p: string) => join(__dirname, "../../..", p);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const script = require(repo("scripts/video-guides/accounting.cjs")) as { lessons: { id: string; who: string; title: string; steps: { text: string }[] }[] };

test("every lesson of the recording script has been recorded, in the same order, with the same step text", () => {
  assert.deepEqual(VIDEO_LESSONS.map((l) => l.id), script.lessons.map((l) => l.id));
  for (const l of VIDEO_LESSONS) {
    const s = script.lessons.find((x) => x.id === l.id)!;
    assert.equal(l.title, s.title, l.id);
    assert.equal(l.who, s.who, l.id);
    assert.deepEqual(l.steps.map((x) => x.text), s.steps.map((x) => x.text), `${l.id}: chữ trong video khác kịch bản, quay lại bài này`);
  }
});

test("every video and poster file exists and stays small enough for a phone", () => {
  for (const l of VIDEO_LESSONS) {
    for (const f of [l.video, l.poster]) assert.ok(existsSync(join(__dirname, "../public", f)), `${l.id}: thiếu ${f}`);
    assert.match(l.video, /^\/guides\/videos\/[a-z0-9-]+\.webm$/);
    assert.match(l.poster, /^\/guides\/videos\/[a-z0-9-]+\.jpg$/);
    const size = statSync(join(__dirname, "../public", l.video)).size;
    assert.ok(size > 50_000 && size < 4_000_000, `${l.id}: ${size} byte`);
  }
});

test("steps start after the title card, go forward, and end before the video does", () => {
  for (const l of VIDEO_LESSONS) {
    assert.ok(l.steps.length >= 3, l.id);
    assert.ok(l.steps[0].at > 0, l.id);
    for (let i = 1; i < l.steps.length; i++) assert.ok(l.steps[i].at > l.steps[i - 1].at, `${l.id} bước ${i + 1}`);
    assert.ok(l.steps[l.steps.length - 1].at < l.duration, l.id);
    assert.ok(l.result.length > 20 && l.summary.length > 20, l.id);
  }
});

test("the accountant gets the accountant's lessons only; the SUPER_ADMIN gets all of them", () => {
  const acc = lessonsFor(false);
  assert.ok(acc.length > 0 && acc.every((l) => l.who === "accountant"));
  assert.equal(lessonsFor(true).length, VIDEO_LESSONS.length);
  // owner lessons are about owner-only pages
  for (const l of VIDEO_LESSONS.filter((x) => x.who === "owner")) assert.ok(l.sections.every((s) => ["settings", "money"].includes(s)), l.id);
  assert.deepEqual(groupsFor(false).map((g) => g.who), ["accountant"]);
  assert.deepEqual(groupsFor(true).map((g) => g.who), ["owner", "accountant"]);
});

test("each page's video button opens the right lesson, and none for a role that may not see it", () => {
  assert.equal(lessonForSection("settings", true)?.id, "them-tk-ke-toan");
  assert.equal(lessonForSection("settings", false), null);
  assert.equal(lessonForSection("money", false), null);
  assert.equal(lessonForSection("money", true)?.id, "so-du-dau");
  assert.equal(lessonForSection("feed", false)?.id, "xac-nhan-bien-dong");
  assert.equal(lessonForSection("overview", false)?.id, "hom-nay");
  assert.equal(lessonForSection("cash", false)?.id, "ghi-khoan-chi");
  assert.equal(lessonForSection("advances", false)?.id, "ung-tien");
  assert.equal(lessonForSection("debts", false)?.id, "cong-no");
  assert.equal(lessonForSection("payroll", true), null);
  assert.equal(lessonHref(lessonForSection("feed", false)!), "/accounting/guide#video-xac-nhan-bien-dong");
  assert.equal(lessonFromHash("#video-giao-nguoi-giu", true)?.id, "giao-nguoi-giu");
  assert.equal(lessonFromHash("#video-giao-nguoi-giu", false), null);
  assert.equal(lessonFromHash("#muc-luc", true), null);
});

test("the step playing follows the video time; clock labels", () => {
  const steps = [{ text: "a", at: 3.4 }, { text: "b", at: 9 }, { text: "c", at: 14.5 }];
  assert.equal(activeStep(steps, 0), -1);
  assert.equal(activeStep(steps, 3.4), 0);
  assert.equal(activeStep(steps, 8.9), 0);
  assert.equal(activeStep(steps, 8.97), 1, "a jump lands a hair before the step: still that step");
  assert.equal(activeStep(steps, 9), 1);
  assert.equal(activeStep(steps, 120), 2);
  assert.equal(clockLabel(52), "0:52");
  assert.equal(clockLabel(125), "2:05");
  assert.equal(clockLabel(3.9), "0:03");
});

test("wording rules: no sếp / co-founder / đồng sáng lập, no S-codes as labels", () => {
  for (const l of VIDEO_LESSONS) {
    const all = [l.title, l.summary, l.result, ...l.steps.map((s) => s.text)].join(" ");
    assert.doesNotMatch(all, /sếp|co-?founder|đồng sáng lập/i, l.id);
    assert.doesNotMatch(all, /\bS(?:[1-9]|1[01])\b/, l.id);
  }
});

test("pages: the frame shows the video button, the picture guide only where no video exists, the guide page plays them", () => {
  const shell = src("components/accounting/AccountingShell.tsx");
  assert.match(shell, /lessonForSection\(section, owner\)/);
  assert.match(shell, /Xem video hướng dẫn/);
  assert.match(shell, /&& !lessonForSection\(guide \|\| section, isAccountingOwner\(role\)\)/);
  const page = src("app/accounting/guide/page.tsx");
  assert.match(page, /<VideoGuide owner=\{owner\} \/>/);
  assert.match(page, /SUPERSEDED = \["overview", "entries", "settings"\]/);
  const player = src("components/accounting/VideoGuide.tsx");
  assert.match(player, /<video key=\{lesson\.id\} ref=\{video\} controls preload="metadata" playsInline/);
  assert.match(player, /onClick=\{\(\) => jump\(s\.at\)\}/);
  assert.match(player, /aria-current=\{i === playing \? "step" : undefined\}/);
});

test("the recorder only drives the local test web and never reads .env", () => {
  const rec = readFileSync(repo("scripts/video-guides/record.cjs"), "utf8");
  assert.match(rec, /e2e-local\.seed\.example\.json/);
  assert.match(rec, /hostname !== 'localhost'/);
  assert.match(rec, /http:\/\/127\.0\.0\.1:\$\{cfg\.api\.port\}/);
  assert.doesNotMatch(rec, /dotenv|process\.env\.DATABASE_URL|\.env['"]/);
  // the video keeps wall-clock time (step marks land where they play): frames come from a timestamped screencast, not recordVideo
  assert.match(rec, /Page\.startScreencast/);
  assert.match(rec, /metadata\.timestamp \* 1000/);
  assert.doesNotMatch(rec, /recordVideo/);
});

console.log(`\n${passed} passed`);
