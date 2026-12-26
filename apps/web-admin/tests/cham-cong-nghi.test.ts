/**
 * B116 GĐ3 leave requests and overtime on /cham-cong: the app's API and payloads, so a request made on the web lands in the
 * same LeaveRequest rows managers approve on web /leaves and in the app; overtime is the app's immediate start, no new rule.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LEAVE_TYPES, leaveError, leaveFormError, leaveSpan, leaveTypeName, myLeaves, overtimeRefusal, type Leave } from "../src/lib/donNghi";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const page = read("src/app/cham-cong/page.tsx");
const routes = read("../api-server/src/routes/index.ts");
const leaveApi = read("../api-server/src/controllers/leave.ts");
const appLeave = read("../mobile/src/screens/LeaveScreen.tsx");

test("same routes, types and fields as the app", () => {
  for (const r of ["router.post('/leaves', requirePermission('leave.create')", "router.get('/leaves', requirePermission('leave.view')",
    "router.post('/leaves/:id/cancel', requirePermission('leave.create')", "router.post('/attendance/overtime/start'"]) assert.ok(routes.includes(r), r);
  assert.match(leaveApi, /type: z\.enum\(\['SICK', 'ANNUAL', 'UNPAID', 'OTHER'\]\)/);
  for (const [code, label] of Object.entries(LEAVE_TYPES)) assert.ok(appLeave.includes(`'${code}': '${label}'`), `${code} named as in the app`);
  assert.match(page, /call\('\/api\/v1\/leaves', \{ method: 'POST', body: JSON\.stringify\(\{ type: leaveType, startDate, endDate, reason: reason\.trim\(\) \}\) \}/);
  assert.match(page, /call\(`\/api\/v1\/leaves\/\$\{encodeURIComponent\(l\.id\)\}\/cancel`, \{ method: 'POST', body: '\{\}' \}/);
  assert.match(page, /call\('\/api\/v1\/attendance\/overtime\/start', \{ method: 'POST', body: '\{\}' \}/);
});

test("the form is checked before sending", () => {
  assert.match(leaveFormError({ startDate: "", endDate: "2026-12-20", reason: "x" })!, /Nhập đủ/);
  assert.match(leaveFormError({ startDate: "2026-12-20", endDate: "2026-12-20", reason: "  " })!, /Nhập đủ/);
  assert.match(leaveFormError({ startDate: "2026-12-21", endDate: "2026-12-20", reason: "x" })!, /không được trước/);
  assert.equal(leaveFormError({ startDate: "2026-12-20", endDate: "2026-12-22", reason: "Về quê" }), null);
});

test("my own requests only, with plain dates in Vietnam time", () => {
  const l = (id: string, userId: string): Leave => ({ id, userId, type: "ANNUAL", startDate: "2026-12-20T00:00:00.000Z", endDate: "2026-12-20T00:00:00.000Z", reason: "x", status: "PENDING" });
  assert.deepEqual(myLeaves([l("a", "me"), l("b", "other"), l("c", "me")], "me").map(x => x.id), ["a", "c"]);
  assert.equal(leaveSpan({ startDate: "2026-12-20T00:00:00.000Z", endDate: "2026-12-20T00:00:00.000Z" }), "Ngày 20/12");
  assert.equal(leaveSpan({ startDate: "2026-12-20T00:00:00.000Z", endDate: "2026-12-22T00:00:00.000Z" }), "Từ 20/12 đến 22/12");
});

test("refusals in plain Vietnamese", () => {
  assert.match(leaveError(409, "create"), /Trùng ngày/);
  assert.match(leaveError(null, "create"), /Kiểm tra mạng/);
  assert.match(leaveError(400, "cancel"), /Chờ duyệt/);
  assert.equal(overtimeRefusal({ error: "Overtime registration is only allowed between 17:00:00 and 17:29:59" }), "Chỉ đăng ký tăng ca được từ 17:00 đến 17:29.");
  assert.equal(overtimeRefusal({ error: "Overtime registration is only allowed between 21:00 and 21:30" }), "Chỉ đăng ký tăng ca được từ 21:00 đến 21:30.");
  assert.match(overtimeRefusal({ error: "Cannot start overtime while shift status is ON_BREAK. Please end current break first." }), /nghỉ trưa/);
  assert.match(overtimeRefusal({ error: "Shift has already ended at 17:30, cannot start overtime" }), /tự đóng/);
  assert.match(overtimeRefusal({ error: "No active shift found" }), /chưa vào ca/);
});

test("overtime only while working, leave form and list on the page, nothing from the admin side", () => {
  assert.match(page, /shift\?\.status === 'ACTIVE'/);
  assert.match(page, /window\.confirm\('Bắt đầu tăng ca/);
  for (const words of ["Xin nghỉ", "Đơn nghỉ của tôi", "Hủy đơn", "Màn này để"]) assert.ok(page.includes(words), words);
  assert.ok(!/accounting|payroll|authFetch|admin_jwt_token/.test(page));
  assert.doesNotMatch(page, /sếp|—/);
});

test("B247b: no annual leave to pick; old rows read Nghỉ", () => {
  assert.deepEqual(Object.keys(LEAVE_TYPES), ["SICK", "UNPAID", "OTHER"]);
  assert.equal(leaveTypeName("ANNUAL"), "Nghỉ");
  assert.equal(leaveTypeName("SICK"), "Nghỉ ốm");
  assert.match(page, /useState\('OTHER'\)/);
});

console.log(`\n${passed} passed (cham cong nghi, tang ca)`);
