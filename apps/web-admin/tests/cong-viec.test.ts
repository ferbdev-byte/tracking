/**
 * B116 GĐ3 Công việc on the web (/cong-viec): the app's Task data for Văn phòng (OFFICE) and anyone at a computer,
 * with the staff token (never the admin one), and a paper "kèm việc" sent to the accounting inbox with the task in its note.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canSendPaper, dueLabel, inOrder, isOverdue, paperNote, statusLabel, taskError } from "../src/lib/congViec";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (p: string) => readFileSync(join(__dirname, "../src", p), "utf8");
const routes = readFileSync(join(__dirname, "../../api-server/src/routes/index.ts"), "utf8");
const accounting = readFileSync(join(__dirname, "../../api-server/src/routes/accounting.ts"), "utf8");
const page = src("app/cong-viec/page.tsx");

const NOW = Date.parse("2026-12-16T03:00:00.000Z"); // 10:00 Vietnam time
const task = (over: Record<string, unknown> = {}) => ({
  id: "t1", name: "Đối chiếu phiếu cân", description: null, status: "PENDING", dueAt: null as string | null, requirePhoto: false,
  createdByName: "Quản lý A" as string | null, completedAt: null as string | null, completionNote: null, photoCount: 0, ...over,
});

test("due labels use the app's words, in Vietnam time", () => {
  assert.equal(dueLabel(task(), NOW), "Không có hạn");
  assert.equal(dueLabel(task({ dueAt: "2026-12-16T09:30:00.000Z" }), NOW), "Hạn 16:30");
  assert.equal(dueLabel(task({ dueAt: "2026-12-17T01:00:00.000Z" }), NOW), "Hạn 08:00 17/12");
  assert.equal(dueLabel(task({ dueAt: "2026-12-16T02:30:00.000Z" }), NOW), "Quá hạn 30 phút");
  assert.equal(dueLabel(task({ dueAt: "2026-12-14T03:00:00.000Z" }), NOW), "Quá hạn 2 ngày");
  assert.equal(isOverdue(task({ dueAt: "2026-12-14T03:00:00.000Z", status: "COMPLETED" }), NOW), false, "finished work is never late");
});

test("open work first, late on top; finished work after, newest first", () => {
  const list = [
    task({ id: "done-old", status: "COMPLETED", completedAt: "2026-12-10T00:00:00.000Z" }),
    task({ id: "later", dueAt: "2026-12-18T00:00:00.000Z" }),
    task({ id: "no-due" }),
    task({ id: "late", dueAt: "2026-12-15T00:00:00.000Z" }),
    task({ id: "done-new", status: "COMPLETED", completedAt: "2026-12-15T00:00:00.000Z" }),
    task({ id: "soon", dueAt: "2026-12-16T05:00:00.000Z" }),
  ];
  assert.deepEqual(inOrder(list, NOW).map(t => t.id), ["late", "soon", "later", "no-due", "done-new", "done-old"]);
});

test("statuses and errors in plain Vietnamese", () => {
  assert.equal(statusLabel("PENDING"), "Chưa làm");
  assert.equal(statusLabel("IN_PROGRESS"), "Đang làm");
  assert.equal(statusLabel("COMPLETED"), "Đã xong");
  assert.match(taskError(null, null), /Kiểm tra mạng/);
  assert.match(taskError(409, { code: "PHOTO_REQUIRED", error: "Photo required" }), /cần ít nhất 1 ảnh/);
  assert.match(taskError(403, null), /Báo quản lý/);
  assert.match(taskError(429, null), /Chờ một phút/);
  assert.equal(taskError(400, { error: "Tối đa 3 ảnh" }), "Tối đa 3 ảnh");
  assert.doesNotMatch(taskError(500, { error: "Internal server error" }), /Internal/);
});

test("a paper names its task and who gave it, within the server's 500 characters", () => {
  assert.equal(paperNote(task()), "Kèm việc: Đối chiếu phiếu cân (người giao: Quản lý A)");
  assert.equal(paperNote(task({ createdByName: null }), " hoá đơn tháng 12 "), "Kèm việc: Đối chiếu phiếu cân. hoá đơn tháng 12");
  assert.equal(paperNote(task({ name: "x".repeat(600) })).length, 500);
  assert.ok(canSendPaper("OFFICE") && canSendPaper("ACCOUNTANT") && canSendPaper("SUPER_ADMIN"));
  assert.ok(!canSendPaper("EMPLOYEE") && !canSendPaper(null), "the server refuses others, so the page hides the button");
  assert.match(accounting, /role === "OFFICE" && req\.method === "POST" && req\.path === "\/files"/, "OFFICE may post a paper");
});

test("the page calls only the task, profile and inbox routes that exist on the API", () => {
  const calls = [...page.matchAll(/call\([`']([^`']+)[`']/g)].map(m => m[1].replace(/\$\{[^}]+\}/g, ":id"));
  assert.deepEqual([...new Set(calls)].sort(), [
    "/api/v1/accounting/files", "/api/v1/auth/me", "/api/v1/tasks/:id", "/api/v1/tasks/:id/complete", "/api/v1/tasks/:id/photos",
    "/api/v1/tasks/:id/status", "/api/v1/tasks/assigned",
  ]);
  for (const r of ["router.get('/tasks/assigned'", "router.get('/tasks/:userId'", "router.put('/tasks/:taskId/status'",
    "router.post('/tasks/:taskId/complete'", "router.get('/tasks/:taskId/photos'"]) assert.ok(routes.includes(r), r);
  assert.ok(routes.indexOf("router.get('/tasks/assigned'") < routes.indexOf("router.get('/tasks/:userId'"), "assigned is matched before :userId");
});

test("staff token only, public route, OFFICE lands here from the login page", () => {
  assert.ok(page.includes("localStorage.getItem(PUNCH_TOKEN_KEY)"));
  assert.ok(!/authFetch|admin_jwt_token|payroll/.test(page), "nothing from the admin side");
  assert.match(src("components/AppShell.tsx"), /PUBLIC_ROUTES = \[[^\]]*'\/cong-viec'\]/);
  const login = src("app/login/page.tsx");
  assert.match(login, /role === 'OFFICE'\) \{\s*localStorage\.setItem\(PUNCH_TOKEN_KEY, data\.token\);\s*router\.push\('\/cong-viec'\)/);
  assert.ok(login.indexOf("role === 'OFFICE'") < login.indexOf("setToken(data.token"), "OFFICE never gets the admin token");
  assert.match(src("app/cham-cong/page.tsx"), /href="\/cong-viec"/);
});

test("easy to read: says what the screen is for, A+ and 17px or more", () => {
  assert.match(page, /Màn này để xem việc được giao cho bạn/);
  assert.match(page, />A\+</);
  assert.match(page, /text-\[17px\]/);
  assert.match(page, /text-\[20px\]/);
  assert.doesNotMatch(page, /sếp|co-founder|đồng sáng lập/i);
  assert.doesNotMatch(page, /—/);
});

console.log(`\n${passed} passed (cong viec web)`);
