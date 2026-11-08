/**
 * Thiết lập › Lưu trữ chứng từ (09/11/2026): the Google Drive section's words — the answer Google's return leaves in the
 * address (shown once, then removed), where documents are now, the old-file move repeated until done — and the page wiring.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { callbackMessage, connectErrorText, countsText, migrateDone, migrateText, setupText, whereText, withoutCallback, ROOT_FOLDER, type StorageStatus } from "../src/components/accounting/driveStorageLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (p: string) => readFileSync(join(__dirname, "../src", p), "utf8");

test("Google's return: ok, each error code in plain words, nothing when the address has no answer", () => {
  assert.equal(callbackMessage("")?.ok, undefined);
  assert.equal(callbackMessage("?tab=1"), null);
  const ok = callbackMessage("?drive=ok")!;
  assert.equal(ok.ok, true);
  assert.ok(ok.text.includes(ROOT_FOLDER));
  assert.equal(callbackMessage("?drive=error&code=DRIVE_DENIED")!.text, connectErrorText("DRIVE_DENIED"));
  assert.match(connectErrorText("DRIVE_DENIED"), /Cho phép/);
  assert.match(connectErrorText("DRIVE_STATE"), /10 phút/);
  assert.match(connectErrorText("OWNER_ONLY"), /SUPER_ADMIN/);
  assert.match(connectErrorText("DRIVE_OTHER_ACCOUNT"), /đúng tài khoản cũ/);
  assert.match(connectErrorText("SOMETHING_ELSE"), /Thử lại sau ít phút/);
  assert.match(connectErrorText(null), /Thử lại sau ít phút/);
});

test("the answer is removed from the address, the rest and the #luu-tru anchor stay", () => {
  assert.equal(withoutCallback("/accounting/accounts", "?drive=error&code=DRIVE_STATE", "#luu-tru"), "/accounting/accounts#luu-tru");
  assert.equal(withoutCallback("/accounting/accounts", "?x=1&drive=ok", ""), "/accounting/accounts?x=1");
});

test("where documents are and how many are where; no Vietnamese-UI words the owner banned", () => {
  const base: StorageStatus = { configured: true, connection: null, counts: { drive: 0, database: 1234 } };
  assert.match(whereText(base), /database/);
  const on: StorageStatus = { ...base, connection: { status: "ACTIVE", accountEmail: "luutru@congty.vn", connectedAt: "2026-11-09T02:00:00Z", connectedByName: "Chủ", lastError: null, lastErrorAt: null }, counts: { drive: 7, database: 0 } };
  assert.ok(whereText(on).includes("luutru@congty.vn") && whereText(on).includes(ROOT_FOLDER));
  assert.equal(countsText(base), "Trên Google Drive: 0 tệp · Trong database: 1.234 tệp");
  const page = src("components/accounting/DriveStorage.tsx") + src("components/accounting/driveStorageLogic.ts");
  assert.doesNotMatch(page, /sếp|co-founder|đồng sáng lập|\bS(1[01]?|[2-9])\b/i);
});

test("not set up: names exactly what IT must add on Render (names only), or a general line", () => {
  const s: StorageStatus = { configured: false, missing: ["GOOGLE_OAUTH_CLIENT_ID", "BANK_SECRETS_KEY"], connection: null, counts: { drive: 0, database: 0 } };
  assert.match(setupText(s), /GOOGLE_OAUTH_CLIENT_ID, BANK_SECRETS_KEY/);
  assert.match(setupText({ ...s, missing: [] }), /cấu hình Google/);
  assert.match(setupText(s), /vẫn lưu an toàn/);
});

test("moving old files repeats until none are left or a round moved nothing (Drive refused)", () => {
  assert.equal(migrateDone({ moved: 20, left: 5 }), false);
  assert.equal(migrateDone({ moved: 5, left: 0 }), true);
  assert.equal(migrateDone({ moved: 0, left: 5 }), true);
  assert.match(migrateText(25, 0), /Không còn tệp nào/);
  assert.match(migrateText(20, 5), /Còn 5 tệp/);
});

test("wiring: on Thiết lập (owner-only page), SUPER_ADMIN only, the API paths the server has, never a token on the page", () => {
  const page = src("app/accounting/accounts/page.tsx");
  assert.match(page, /<DriveStorage\/>/);
  assert.match(page, /ownerOnly/);
  const c = src("components/accounting/DriveStorage.tsx");
  assert.match(c, /getUserInfo\(\)\?\.role !== "SUPER_ADMIN"/);
  for (const p of ['"/storage"', '"/storage/google/start"', '"/storage/migrate"', '"/storage/google/disconnect"']) assert.ok(c.includes(p), p);
  assert.match(c, /authFetch/);
  assert.doesNotMatch(c, /refresh_token|client_secret|localStorage/);
  assert.match(c, /id="luu-tru"/);
});

console.log(`\n${passed}/6 passed (drive storage)`);
