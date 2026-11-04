import assert from "node:assert/strict";
import { Connection, syncSummary } from "../src/components/accounting/cashflowLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const NOW = Date.parse("2026-11-03T10:00:00Z");
const at = (s: number) => new Date(NOW - s * 1000).toISOString();
const base = (over: any = {}): Connection => ({
  id: "c", accountName: "A", provider: "SEPAY", environment: "SANDBOX", status: "ACTIVE", shareScope: "ALL", lastEventAt: null, lastSyncAt: null, ingestMode: "POLLING",
  health: { state: "HEALTHY", live: false, sandbox: true, verified: false, alerts: [], sync: { mode: "POLLING", intervalSeconds: 45, lastSuccessAt: at(20), lastAttemptAt: at(20), nextAttemptAt: new Date(NOW + 25000).toISOString(), status: "OK", failuresInARow: 0, lastFound: 2 }, ...(over.health ?? {}) },
  ...over.top,
});

test("a healthy polling connection says when it last succeeded and that it syncs by itself", () => {
  const s = syncSummary(base(), NOW);
  assert.equal(s.tone, "ok"); assert.match(s.status, /tự động mỗi 45 giây/); assert.equal(s.updated, "vừa xong");
});
test("a failing connection shows the failure, the number of failures in a row, when it retries, and the LAST SUCCESS (a failed pass never refreshes it)", () => {
  const s = syncSummary(base({ health: { alerts: [], sync: { mode: "POLLING", intervalSeconds: 45, lastSuccessAt: at(1800), lastAttemptAt: at(5), nextAttemptAt: new Date(NOW + 120000).toISOString(), status: "FAILED", failuresInARow: 3, lastFound: 0 } } }), NOW);
  assert.equal(s.tone, "error"); assert.match(s.status, /Lỗi đồng bộ \(3 lần liên tiếp\)/); assert.match(s.status, /tự thử lại sau 2 phút/); assert.equal(s.updated, "30 phút trước");
});
test("never synced, stale, paused and inactive connections never claim to be up to date", () => {
  assert.match(syncSummary(base({ health: { alerts: [], sync: { mode: "POLLING", intervalSeconds: 45, lastSuccessAt: null, lastAttemptAt: null, nextAttemptAt: null, status: "NEVER", failuresInARow: 0, lastFound: 0 } } }), NOW).status, /Đang chờ lần đồng bộ đầu tiên/);
  assert.equal(syncSummary(base({ health: { alerts: [{ code: "POLL_STALE", level: "ERROR", message: "x" }] } }), NOW).tone, "error");
  assert.match(syncSummary(base({ top: { status: "PAUSED" } }), NOW).status, /Tạm dừng/);
  assert.match(syncSummary(base({ top: { status: "PENDING_OWNER_GRANT" } }), NOW).status, /Chưa đồng bộ/);
});
test("a webhook connection keeps its own wording", () => {
  const w = base({ top: { ingestMode: "WEBHOOK", lastSyncAt: at(3600) }, health: { alerts: [], sync: { mode: "WEBHOOK", intervalSeconds: null, lastSuccessAt: at(3600), lastAttemptAt: null, nextAttemptAt: null, status: "OK", failuresInARow: 0, lastFound: 0 } } });
  assert.match(syncSummary(w, NOW).status, /Đồng bộ bù gần nhất: 1 giờ trước/);
});

console.log(`\n${passed} tests passed (sync summary)`);
