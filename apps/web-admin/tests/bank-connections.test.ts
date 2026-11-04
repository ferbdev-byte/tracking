import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  blankConnection, validateConnection, validateActivation, webhookUrl, looksPublicHttps, shareScopeText, environmentText, disconnectWarning, SYNCED_DATA, TOKEN_WARNING, syncModeText, POLLING_ACTIVATED,
} from "../src/components/accounting/connectionsLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };

test("a new connection assumes nothing risky: sandbox, private (held), and a LIVE one is refused while the server switch is off", () => {
  const f = blankConnection();
  assert.equal(f.environment, "SANDBOX"); assert.equal(f.shareScope, "HELD"); assert.equal(f.authMode, "HMAC");
  assert.ok(validateConnection(f, false).accountId);
  assert.ok(validateConnection({ ...f, accountId: "a", last4: "12" }, false).last4);
  assert.deepEqual(validateConnection({ ...f, accountId: "a", last4: "1234" }, false), {});
  assert.match(validateConnection({ ...f, accountId: "a", last4: "1234", environment: "LIVE" }, false).environment, /đang tắt/);
  assert.deepEqual(validateConnection({ ...f, accountId: "a", last4: "1234", environment: "LIVE" }, true), {});
});

test("activation only RECORDS the owner's grant: it needs the confirmation and written evidence; a short secret is refused; an empty one is allowed (generated)", () => {
  const ok = { ownerConfirmed: true, evidence: "Chủ TK tự liên kết 03/11 tại my.sepay.vn", webhookSecret: "", apiToken: "" };
  assert.deepEqual(validateActivation(ok), {});
  assert.ok(validateActivation({ ...ok, ownerConfirmed: false }).ownerConfirmed);
  assert.ok(validateActivation({ ...ok, evidence: "ok" }).evidence);
  assert.ok(validateActivation({ ...ok, webhookSecret: "short" }).webhookSecret);
  assert.deepEqual(validateActivation({ ...ok, webhookSecret: "a-secret-long-enough-1" }), {});
});

test("a LIVE activation REQUIRES the API token; the provider account id, when given, must be a UUID", () => {
  const ok = { ownerConfirmed: true, evidence: "Chủ TK tự liên kết 03/11 tại my.sepay.vn", webhookSecret: "", apiToken: "" };
  assert.ok(validateActivation(ok, "LIVE").apiToken);
  assert.deepEqual(validateActivation({ ...ok, apiToken: "t" }, "LIVE"), {});
  assert.deepEqual(validateActivation(ok, "SANDBOX"), {});
  const f = { ...blankConnection(), accountId: "a", last4: "1234" };
  assert.ok(validateConnection({ ...f, providerAccountRef: "1234" }, true).providerAccountRef);
  assert.deepEqual(validateConnection({ ...f, providerAccountRef: "3f2504e0-4f89-41d3-9a0c-0305e82c3301" }, true), {});
});

test("the API token is NEVER described as read-only (SePay tokens cannot be restricted); the warning says so", () => {
  assert.match(TOKEN_WARNING, /toàn quyền/); assert.match(TOKEN_WARNING, /chưa hỗ trợ giới hạn quyền/);
  for (const file of ["../src/components/accounting/BankConnectionsPanel.tsx", "../src/components/accounting/connectionsLogic.ts"]) {
    assert.doesNotMatch(readFileSync(join(__dirname, file), "utf8"), /(Mã API|token)[^.\n]{0,40}chỉ đọc/i, file);
  }
});

test("webhook URL helper and the public-HTTPS warning (providers refuse HTTP and private addresses)", () => {
  assert.equal(webhookUrl("https://api.example.com/", "abc"), "https://api.example.com/api/v1/bank-webhooks/abc");
  assert.equal(looksPublicHttps("https://api.example.com/x"), true);
  assert.equal(looksPublicHttps("http://api.example.com/x"), false);
  assert.equal(looksPublicHttps("https://localhost:4000/x"), false);
  assert.equal(looksPublicHttps("https://192.168.1.5/x"), false);
});

test("plain-language texts: what is synced, what each sharing scope means, test vs real, and what disconnecting does", () => {
  assert.match(SYNCED_DATA, /Tiền vào, tiền ra/); assert.match(SYNCED_DATA, /nếu ngân hàng báo/);
  assert.match(shareScopeText("HELD"), /Giữ kín/); assert.match(shareScopeText("HELD"), /Không hiển thị cả số dư/);
  assert.match(shareScopeText("ALL"), /Chia sẻ toàn bộ/);
  assert.match(environmentText("SEPAY", "SANDBOX"), /không phải dữ liệu thật/); assert.match(environmentText("SEPAY", "LIVE"), /Kết nối thật/);
  assert.match(disconnectWarning, /xóa khóa bí mật/); assert.match(disconnectWarning, /thu hồi quyền/);
});

test("polling is the default and needs no webhook: the API token is mandatory, there is no signing secret to validate, and a webhook connection is refused while the server has webhooks off", () => {
  const f = blankConnection();
  assert.equal(f.ingestMode, "POLLING");
  assert.deepEqual(validateConnection({ ...f, accountId: "a", last4: "1234" }, false), {}, "polling needs no webhook switch");
  assert.ok(validateConnection({ ...f, accountId: "a", last4: "1234", ingestMode: "WEBHOOK" }, false, false).ingestMode);
  assert.deepEqual(validateConnection({ ...f, accountId: "a", last4: "1234", ingestMode: "WEBHOOK" }, false, true), {});
  const ok = { ownerConfirmed: true, evidence: "Chủ TK tự liên kết 03/11 tại my.sepay.vn", webhookSecret: "", apiToken: "" };
  assert.ok(validateActivation(ok, "SANDBOX", "POLLING").apiToken, "no token, nothing to poll with");
  assert.deepEqual(validateActivation({ ...ok, apiToken: "t" }, "SANDBOX", "POLLING"), {});
  assert.deepEqual(validateActivation({ ...ok, apiToken: "t", webhookSecret: "short" }, "SANDBOX", "POLLING"), {}, "a polling connection has no webhook secret");
  assert.match(syncModeText("POLLING", 45), /45 giây/); assert.match(syncModeText("POLLING", 45), /Không cần webhook/);
  assert.match(syncModeText("WEBHOOK", null), /dự phòng/); assert.match(POLLING_ACTIVATED(45), /không cần cấu hình webhook/);
});

const src = readFileSync(join(__dirname, "../src/components/accounting/BankConnectionsPanel.tsx"), "utf8");
test("panel: polling connections show mode, last successful update, sync status and a 'sync now' button; the activation form hides the webhook secret for polling", () => {
  for (const s of ["syncSummary(r)", "syncModeText(r.ingestMode", "Trạng thái đồng bộ", "Đồng bộ ngay", "POLLING_ACTIVATED(pollSecs)", "ingestMode: form.provider"]) assert.ok(src.includes(s), s);
  assert.match(src, /act\.row\.ingestMode === "POLLING" \? \(\s*<p[^>]*>Đồng bộ định kỳ không dùng webhook/);
});
const page = readFileSync(join(__dirname, "../src/app/accounting/accounts/page.tsx"), "utf8");
test("panel: lives on /accounting/accounts, management is SUPER_ADMIN-only, and it states what it never does", () => {
  assert.match(page, /<BankConnectionsPanel\/>/);
  assert.match(src, /const admin = role === "SUPER_ADMIN"/);
  for (const marker of ["{admin && form", "{admin && act", "{admin && cut", "{admin && scope"]) assert.ok(src.includes(marker), marker);
  assert.match(src, /không lưu mật khẩu Internet Banking hay OTP/);
  assert.match(src, /Không kích hoạt được nếu chủ tài khoản chưa cấp quyền/);
  assert.doesNotMatch(src, /type="password"[^>]*name="(bankPassword|otp)"/i);
  assert.doesNotMatch(src, /\bOTP\b[^<\n]*<input/i, "no field asks for an OTP");
});
test("panel: shows provider, status, data synced, last update, last error, sharing and a safe disconnect that needs a reason and a tick", () => {
  for (const s of ["environmentText(r.provider, r.environment)", "connectionLabel(r)", "Cập nhật gần nhất", "Lỗi gần nhất", "shareScopeText(r.shareScope)", "SYNCED_DATA", "Ngắt kết nối"]) assert.ok(src.includes(s), s);
  assert.match(src, /disabled=\{busy \|\| !cut\.sure \|\| !cut\.reason\.trim\(\)\}/);
  assert.match(src, /khóa chỉ hiện một lần/);
});
test("panel: success messages appear only after the server answered (inside run(), after await call)", () => {
  const activate = src.match(/void run\(async \(\) => \{\s*const r = await call\(`\/connections\/\$\{act\.row\.id\}\/activate`[\s\S]*?\}\);\s*\}\}/)![0];
  assert.ok(activate.indexOf("await call(") < activate.indexOf("setNotice("));
});

console.log(`\n${passed} tests passed (bank connections)`);
