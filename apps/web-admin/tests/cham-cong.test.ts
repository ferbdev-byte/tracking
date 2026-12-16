/**
 * B93 web punch clock (/cham-cong): same attendance API and rules as the app, a kept punch is resent with the same eventId,
 * a staff login never opens the admin screens, and the page says the web does not follow the phone with the screen off.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TOKEN_KEY, isAuthenticated } from "../src/lib/auth";
import {
  DEVICE_LABEL, NO_FIX, PENDING_KEY, PUNCH_PATH, PUNCH_TOKEN_KEY, actionsFor, outcomeOf, pendingFor, punchBody, refusalText, type PendingPunch,
} from "../src/lib/chamCong";
import { IPHONE_WAITING } from "../src/components/login/appLinks";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (p: string) => readFileSync(join(__dirname, "../src", p), "utf8");
const routes = readFileSync(join(__dirname, "../../api-server/src/routes/index.ts"), "utf8");

const punch: PendingPunch = { kind: "start", userId: "u-demo", eventId: "e-1", deviceTime: "2026-12-13T00:40:00.000Z", latitude: 10.8, longitude: 106.6, accuracy: 25 };

test("the paths are the app's attendance routes on the API", () => {
  for (const path of Object.values(PUNCH_PATH)) {
    assert.ok(routes.includes(`router.post('${path.replace("/api/v1", "")}'`), `${path} exists on the API`);
  }
});

test("the device header is ASCII (fetch throws on Vietnamese letters in a header, before anything is sent)", () => {
  assert.match(DEVICE_LABEL, /^[\x20-\x7e]+$/);
});

test("start/end send eventId, userId, press time and place; resume sends the press time only", () => {
  assert.deepEqual(punchBody(punch), { eventId: "e-1", userId: "u-demo", deviceTime: punch.deviceTime, latitude: 10.8, longitude: 106.6, accuracy: 25 });
  assert.deepEqual(punchBody({ ...punch, kind: "resume" }), { deviceTime: punch.deviceTime });
  assert.deepEqual(NO_FIX, { latitude: 0, longitude: 0, accuracy: 9999 }, "same values the app's queue sends without a fix");
});

test("no answer or a server error keeps the punch; a refusal drops it; 401 asks to sign in again", () => {
  assert.equal(outcomeOf(null), "retry");
  assert.equal(outcomeOf(502), "retry");
  assert.equal(outcomeOf(429), "retry");
  assert.equal(outcomeOf(201), "done");
  assert.equal(outcomeOf(200), "done");
  assert.equal(outcomeOf(422), "refused");
  assert.equal(outcomeOf(400), "refused");
  assert.equal(outcomeOf(403), "refused");
  assert.equal(outcomeOf(401), "signed-out");
});

test("a kept punch is resent with its own eventId and press time, only for the person who pressed", () => {
  const raw = JSON.stringify(punch);
  assert.deepEqual(pendingFor(raw, "u-demo"), punch);
  assert.equal(pendingFor(raw, "someone-else"), null);
  assert.equal(pendingFor("{bad json", "u-demo"), null);
  assert.equal(pendingFor(JSON.stringify({ ...punch, kind: "delete" }), "u-demo"), null);
  assert.equal(pendingFor(null, "u-demo"), null);
});

test("buttons follow the shift on the server", () => {
  assert.deepEqual(actionsFor(null), ["start"]);
  assert.deepEqual(actionsFor({ status: "ACTIVE", startTime: punch.deviceTime }), ["end"]);
  assert.deepEqual(actionsFor({ status: "OVERTIME", startTime: punch.deviceTime }), ["end"]);
  assert.deepEqual(actionsFor({ status: "ON_BREAK", startTime: punch.deviceTime }), ["resume", "end"]);
});

test("refusals in plain Vietnamese; the server's own time-window message is shown as it is", () => {
  const windowMsg = "Chỉ được bắt đầu ca từ 07:30 đến 08:15 (giờ Việt Nam). Sự kiện ngoại tuyến cần đối soát, không tự bật ca.";
  assert.equal(refusalText({ error: windowMsg, code: "ATTENDANCE_START_WINDOW" }), windowMsg);
  assert.match(refusalText({ error: "No active shift found for this time" }), /chưa vào ca/);
  assert.match(refusalText({ error: "Forbidden: userId mismatch" }), /Báo quản lý/);
  assert.match(refusalText(null), /Báo quản lý/);
});

test("a staff login is kept apart from the admin token and never opens the admin screens", () => {
  assert.notEqual(PUNCH_TOKEN_KEY, TOKEN_KEY);
  assert.notEqual(PENDING_KEY, TOKEN_KEY);
  const store = new Map<string, string>();
  (globalThis as any).window = {};
  (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
  (globalThis as any).sessionStorage = { getItem: () => null };
  const payload = Buffer.from(JSON.stringify({ role: "EMPLOYEE", exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64");
  store.set(PUNCH_TOKEN_KEY, `x.${payload}.y`);
  assert.equal(isAuthenticated(), false, "a staff token under the punch key is not an admin session");
  const shell = src("components/AppShell.tsx");
  assert.match(shell, /PUBLIC_ROUTES = \['\/login', '\/cham-cong', '\/cham-cong\/huong-dan', '\/cong-viec'\]/);
  assert.match(shell, /localStorage\.getItem\(PUNCH_TOKEN_KEY\) \? '\/cham-cong' : '\/login'/);
});

test("the page calls only the login, profile and attendance API, and states the screen-off limit", () => {
  const page = src("app/cham-cong/page.tsx");
  const calls = [...page.matchAll(/call\('([^']+)'/g)].map((m) => m[1]);
  // B116 GĐ3: plus overtime and leave requests (list, send), the app's own routes; cancelling is checked in cham-cong-nghi.
  assert.deepEqual(calls.sort(), ["/api/v1/attendance/current", "/api/v1/attendance/overtime/start", "/api/v1/auth/login", "/api/v1/auth/logout", "/api/v1/auth/me", "/api/v1/leaves", "/api/v1/leaves"]);
  assert.ok(!/accounting|payroll|authFetch|admin_jwt_token/.test(page), "nothing from the admin side");
  assert.match(page, /Khi tắt màn hình, trang không theo dõi vị trí/);
  assert.match(page, /localStorage\.setItem\(PENDING_KEY[\s\S]*await send\(p, token\)/, "kept on the phone before it is sent");
  const guide = src("app/cham-cong/huong-dan/page.tsx");
  for (const words of ["Chia sẻ", "Thêm vào MH chính", "Cho phép", "không theo dõi vị trí"]) assert.ok(guide.includes(words), words);
  assert.ok(IPHONE_WAITING.some((l) => l.includes("/cham-cong")), "the login page points iPhone staff here");
  assert.doesNotMatch(page + guide, /sếp|co-founder|đồng sáng lập/i);
});

console.log(`\n${passed} passed (cham cong web)`);
