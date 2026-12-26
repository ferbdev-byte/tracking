import assert from 'node:assert';
import http from 'node:http';
import { initSocket } from '../src/services/SocketService';
import { processLocationBatch } from '../src/controllers/locations';
import { prisma } from '../src/db';

// B192: the phone quarantines every point of a batch the server answers with 400 (SyncService: markAsFailed(chunk)).
// One point with a wrong clock (or any other invalid field) must therefore not sink the good points sent with it.
console.log('\n=== LOCATION BATCH: ONE BAD POINT MUST NOT SINK THE BATCH ===\n');

// Pin "now" to 10/12/2026 12:00 VN (same reason as location-batch-no-shift-retry.test.ts).
const FIXED_NOW = Date.parse('2026-12-10T12:00:00.000+07:00');
const RealDate = Date;
class FixedDate extends RealDate {
  constructor(...args: any[]) {
    if (args.length === 0) super(FIXED_NOW);
    else super(...(args as [string]));
  }
  static now() { return FIXED_NOW; }
}
globalThis.Date = FixedDate as DateConstructor;

initSocket(http.createServer());

const userId = 'b192-user', organizationId = 'b192-org';
const authUser = { id: userId, username: 'b192', organizationId, allowTrackingWithoutShift: false, departmentId: null, teamId: null };
const shift = {
  id: 'b192-shift', userId, organizationId, status: 'ENDED', overtimeStart: null, breaks: [],
  startTime: new Date('2026-12-09T08:00:00.000+07:00'), endTime: new Date('2026-12-09T17:30:00.000+07:00'),
};
let inserted: any[] = [];
(prisma.attendance as any).findMany = async () => [shift];
(prisma.attendance as any).update = async () => ({});
(prisma.attendanceBreak as any).updateMany = async () => ({ count: 0 });
(prisma.auditLog as any).findMany = async () => [];
(prisma as any).$queryRaw = async () => [];
(prisma as any).$transaction = async (arg: any) => (typeof arg === 'function' ? arg(prisma) : []);
(prisma.geofence as any).findMany = async () => [];
(prisma.location as any).createMany = async ({ data }: any) => { inserted.push(...data); return { count: data.length }; };
// B251 L4: the batch first looks up earlier copies of its points; none are stored in this fake.
(prisma.location as any).findMany = async () => [];

const at = (clock: string) => new Date(`2026-12-09T${clock}.000+07:00`).toISOString();
const point = (eventId: string | undefined, deviceTime: string, extra: Record<string, unknown> = {}) =>
  ({ ...(eventId ? { eventId } : {}), userId, latitude: 9.978673, longitude: 105.10328, accuracy: 5, speed: 8, heading: 240, deviceTime, ...extra });
const good = () => [point('good-1', at('09:00:00')), point('good-2', at('09:00:05'))];

async function send(body: unknown) {
  inserted = [];
  let status = 200, data: any = null;
  const res: any = { status(code: number) { status = code; return res; }, json(payload: any) { data = payload; return res; } };
  await processLocationBatch({ body, authUser } as any, res);
  return { status, data, stored: inserted.map((row) => row.eventId) };
}

async function run() {
  // Phone clock 2 hours fast: its points carry a deviceTime in the future.
  const clockAhead = point('bad-future', new Date(FIXED_NOW + 2 * 3600 * 1000).toISOString());
  const mixed = await send({ locations: [...good(), clockAhead] });
  assert.strictEqual(mixed.status, 201, 'two good points and one future-dated point: the good points are accepted');
  assert.deepStrictEqual(mixed.stored, ['good-1', 'good-2'], 'only the good points are stored');
  assert.strictEqual(mixed.data.count, 2);
  for (const id of ['good-1', 'good-2', 'bad-future']) {
    assert.ok(mixed.data.acceptedEventIds.includes(id), `${id} is acknowledged so the phone stops resending it`);
  }
  assert.deepStrictEqual(mixed.data.rejectedEventIds, ['bad-future'], 'the dropped point is named');
  console.log('PASS: a future-dated point is dropped alone, the good points of the batch are stored');

  for (const [name, bad] of [
    ['negative speed', point('bad-speed', at('09:00:10'), { speed: -1 })],
    ['negative heading', point('bad-heading', at('09:00:10'), { heading: -1 })],
    ['older than 30 days', point('bad-old', new Date(FIXED_NOW - 31 * 86400 * 1000).toISOString())],
    ['latitude out of range', point('bad-lat', at('09:00:10'), { latitude: 123 })],
  ] as const) {
    const out = await send({ locations: [bad, ...good()] });
    assert.strictEqual(out.status, 201, `${name}: the good points are accepted`);
    assert.deepStrictEqual(out.stored, ['good-1', 'good-2'], `${name}: only the good points are stored`);
    assert.deepStrictEqual(out.data.rejectedEventIds, [bad.eventId], `${name}: the dropped point is named`);
  }
  console.log('PASS: negative speed, negative heading, a 31-day-old point and a bad latitude are each dropped alone');

  const noId = await send({ locations: [...good(), point(undefined, at('09:00:10'), { speed: -1 })] });
  assert.strictEqual(noId.status, 201, 'a bad point without eventId does not sink the batch either');
  assert.deepStrictEqual(noId.stored, ['good-1', 'good-2']);
  assert.deepStrictEqual(noId.data.rejectedEventIds, []);
  console.log('PASS: a bad point without eventId is dropped, nothing to acknowledge');

  // The owner check still covers the points that survive: dropping a bad point must not let someone else's point in.
  const foreign = await send({ locations: [...good(), point('other-user', at('09:00:10'), { userId: 'someone-else' }), clockAhead] });
  assert.strictEqual(foreign.status, 403, 'a valid point of another user still refuses the batch');
  assert.deepStrictEqual(foreign.stored, []);
  const foreignBad = await send({ locations: [...good(), point('other-bad', at('09:00:10'), { userId: 'someone-else', speed: -1 })] });
  assert.strictEqual(foreignBad.status, 201, 'an invalid point is dropped whoever it names');
  assert.deepStrictEqual(foreignBad.stored, ['good-1', 'good-2'], 'the invalid point of another user is never stored');
  console.log('PASS: the userId check still applies to the points kept from a mixed batch');

  // Nothing valid in the batch: still 400, so a phone whose clock is wrong all day keeps its points visible as quarantined.
  const allBad = await send({ locations: [clockAhead, point('bad-speed', at('09:00:10'), { speed: -1 })] });
  assert.strictEqual(allBad.status, 400, 'a batch without any valid point is still refused');
  assert.deepStrictEqual(allBad.stored, []);
  console.log('PASS: a batch with no valid point is still refused with 400');

  for (const [name, body] of [
    ['empty list', { locations: [] }],
    ['no list', {}],
    ['101 points', { locations: Array.from({ length: 101 }, (_, i) => point(`many-${i}`, at('09:00:00'))) }],
  ] as const) {
    const out = await send(body);
    assert.strictEqual(out.status, 400, `${name}: the batch limits still apply`);
    assert.deepStrictEqual(out.stored, []);
  }
  console.log('PASS: empty, missing and oversized batches are still refused with 400');
}

run().then(() => process.exit(0)).catch((err) => { console.error('Test failed:', err); process.exit(1); });
