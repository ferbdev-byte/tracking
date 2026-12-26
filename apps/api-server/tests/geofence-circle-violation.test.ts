/**
 * Out-of-zone alert (socket "geofence_violation") from POST /locations/batch must count CIRCLE work places
 * (centerLat/centerLng/radius in metres), not only polygons. Before the fix a point standing in the middle of a
 * circle place was reported as "ngoài vùng". Prisma is mocked (same pattern as location-batch-no-shift-retry.test.ts);
 * no database is touched.
 *
 *   npx tsx tests/geofence-circle-violation.test.ts
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import { initSocket } from '../src/services/SocketService';
import { processLocationBatch } from '../src/controllers/locations';
import { prisma } from '../src/db';

const { socketService } = initSocket(http.createServer());
const emitted: Array<{ event: string; payload: any }> = [];
(socketService as any).emitToAuthorizedScope = async (event: string, payload: any) => { emitted.push({ event, payload }); };

const orgId = 'org-geofence-circle';
const userId = 'user-geofence-circle';
const authUser = { id: userId, username: 'nv_circle', organizationId: orgId, allowTrackingWithoutShift: false, departmentId: null, teamId: null };

// Yesterday (VN) inside a closed 08:00–17:30 shift, so every point is stored and the geofence check runs.
const vnDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(new Date(Date.now() - 24 * 3600 * 1000));
const shift = { id: 'att-circle', userId, organizationId: orgId, startTime: new Date(`${vnDay}T08:00:00+07:00`), endTime: new Date(`${vnDay}T17:30:00+07:00`), status: 'ENDED', overtimeStart: null, breaks: [] };

let geofences: any[] = [];
(prisma.attendance as any).findMany = async () => [shift];
(prisma.attendance as any).update = async () => ({});
(prisma.attendanceBreak as any).updateMany = async () => ({ count: 0 });
(prisma.auditLog as any).findMany = async () => [];
(prisma as any).$queryRaw = async () => [];
(prisma as any).$transaction = async (fn: any) => (typeof fn === 'function' ? fn(prisma) : []);
(prisma.geofence as any).findMany = async () => geofences;
// "Bật cảnh báo Geofence" (Cài đặt hệ thống): no row means on, as for every organization before the switch was read.
let alertSetting: { value: unknown } | null = null;
(prisma.systemSetting as any).findUnique = async ({ where }: any) => (where.organizationId_key.key === 'maps.geofenceAlerts' ? alertSetting : null);
(prisma.location as any).createMany = async ({ data }: any) => ({ count: data.length });
// B251 L4: the batch first looks up earlier copies of its points; none are stored in this fake.
(prisma.location as any).findMany = async () => [];

// Long Xuyên, An Giang. 0.001° latitude ≈ 111 m.
const CENTER = { lat: 10.3866, lng: 105.4352 };
const circle = { id: 'gf-circle', organizationId: orgId, name: 'Kho thu gom', polygon: null, radius: 300, centerLat: CENTER.lat, centerLng: CENTER.lng, isActive: true };
const square = (lat: number, lng: number, d: number) => ({ type: 'Polygon', coordinates: [[[lng - d, lat - d], [lng + d, lat - d], [lng + d, lat + d], [lng - d, lat + d], [lng - d, lat - d]]] });
const polygonFar = { id: 'gf-poly', organizationId: orgId, name: 'Điểm xa', polygon: square(10.5, 105.6, 0.002), radius: null, centerLat: null, centerLng: null, isActive: true };

async function send(lat: number, lng: number, eventId: string) {
  let status = 200;
  let body: any = null;
  const res: any = { status(c: number) { status = c; return res; }, json(d: any) { body = d; return res; } };
  emitted.length = 0;
  await processLocationBatch({ body: { locations: [{ eventId, userId, latitude: lat, longitude: lng, deviceTime: `${vnDay}T10:00:00.000+07:00`, accuracy: 10 }] }, authUser } as any, res);
  assert.equal(status, 201, `điểm ${eventId} phải được lưu: ${JSON.stringify(body)}`);
  return emitted.filter(e => e.event === 'geofence_violation');
}

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.message || error}`); }
}

async function main() {
  await test('Điểm ở giữa vùng tròn: không báo ngoài vùng', async () => {
    geofences = [circle];
    assert.equal((await send(CENTER.lat, CENTER.lng, 'evt-center')).length, 0);
  });
  await test('Điểm trong bán kính (~220 m) của vùng tròn: không báo ngoài vùng', async () => {
    geofences = [circle];
    assert.equal((await send(CENTER.lat + 0.002, CENTER.lng, 'evt-inside')).length, 0);
  });
  await test('Điểm ngoài bán kính (~560 m) của vùng tròn: báo ngoài vùng', async () => {
    geofences = [circle];
    const v = await send(CENTER.lat + 0.005, CENTER.lng, 'evt-outside');
    assert.equal(v.length, 1);
    assert.equal(v[0].payload.userId, userId);
  });
  await test('Có cả đa giác (xa) và vùng tròn: đứng trong vùng tròn thì không báo', async () => {
    geofences = [polygonFar, circle];
    assert.equal((await send(CENTER.lat, CENTER.lng, 'evt-mixed')).length, 0);
  });
  await test('Đa giác vẫn như cũ: trong đa giác không báo, ngoài mọi vùng thì báo', async () => {
    geofences = [polygonFar];
    assert.equal((await send(10.5, 105.6, 'evt-poly-in')).length, 0);
    assert.equal((await send(CENTER.lat, CENTER.lng, 'evt-poly-out')).length, 1);
  });
  await test('Vùng tròn thiếu bán kính không được coi là "ở trong vùng"', async () => {
    geofences = [{ ...circle, radius: null }];
    assert.equal((await send(CENTER.lat, CENTER.lng, 'evt-no-radius')).length, 1);
  });
  await test('Cài đặt tắt cảnh báo Geofence: ra khỏi vùng cũng không báo; bật lại thì báo', async () => {
    geofences = [circle];
    alertSetting = { value: false };
    assert.equal((await send(CENTER.lat + 0.005, CENTER.lng, 'evt-off')).length, 0);
    alertSetting = { value: true };
    assert.equal((await send(CENTER.lat + 0.005, CENTER.lng, 'evt-on')).length, 1);
    alertSetting = null;
  });
  await test('Tổ chức chưa có vùng nào: không báo', async () => {
    geofences = [];
    assert.equal((await send(CENTER.lat, CENTER.lng, 'evt-none')).length, 0);
  });

  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(1); });
