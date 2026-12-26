import assert from 'node:assert/strict';
import { uploadNetworkLine } from '../src/lib/uploadNetworkLine';
import { userLagRows, type DevOverview } from '../src/components/calm/sys/devLogic';

// B250: the one line about the last GPS upload on the employee page, and the per-person lag rows on the Dev page.
console.log('=== B250: NETWORK LINE ===\n');

assert.equal(uploadNetworkLine({ type: 'cellular', cellularGeneration: '4g', carrier: 'Demo Mobile', lagMs: 6000 }), 'Mạng: 4G Demo Mobile · trễ 6 giây');
assert.equal(uploadNetworkLine({ type: 'wifi', cellularGeneration: null, carrier: null, lagMs: 1400 }), 'Mạng: Wi-Fi · trễ 1 giây');
assert.equal(uploadNetworkLine({ type: 'cellular', cellularGeneration: null, carrier: null, lagMs: 0 }), 'Mạng: Mạng di động · trễ 0 giây');
assert.equal(uploadNetworkLine({ type: 'cellular', cellularGeneration: '5g', carrier: null, lagMs: 82000 }), 'Mạng: 5G · trễ 1 phút 22 giây');
assert.equal(uploadNetworkLine({ type: 'cellular', cellularGeneration: '4g', carrier: 'Demo Mobile', lagMs: 120000 }), 'Mạng: 4G Demo Mobile · trễ 2 phút');
assert.equal(uploadNetworkLine({ type: 'none', cellularGeneration: null, carrier: 'Demo Mobile', lagMs: 30000 }), 'Mạng: Không có mạng · trễ 30 giây');
assert.equal(uploadNetworkLine({ type: 'wifi', cellularGeneration: null, carrier: null, lagMs: null }), 'Mạng: Wi-Fi');
assert.equal(uploadNetworkLine(null), null);
assert.equal(uploadNetworkLine(undefined), null);
assert.equal(uploadNetworkLine({ type: null, cellularGeneration: null, carrier: null, lagMs: 5 }), null);

const base = { uptimeSeconds: 1, socket: { connectedSockets: 0 }, memory: { rssMB: 1 }, cron: { lastAutoCheckout: null }, metrics: { routes: [] } };
const none = { ...base, locationLatency: { p50Ms: null, p95Ms: null, sampleCount: 0, clockSkewCount: 0 } } as DevOverview;
assert.deepEqual(userLagRows(none), []);
assert.deepEqual(userLagRows(null), []);
const some = { ...base, locationLatency: { p50Ms: 1, p95Ms: 2, sampleCount: 3, clockSkewCount: 0, byUser: [
  { userId: 'u1', name: 'Nhân viên thử', sampleCount: 28, p50Ms: 82000, p95Ms: 276000 },
  { userId: 'u2', name: null, sampleCount: 4, p50Ms: 3000, p95Ms: 5000 },
] } } as DevOverview;
assert.deepEqual(userLagRows(some), [
  { key: 'u1', text: 'Nhân viên thử: p50 82 giây · p95 276 giây (28 điểm)' },
  { key: 'u2', text: 'Chưa rõ tên: p50 3 giây · p95 5 giây (4 điểm)' },
]);

console.log('ALL B250 NETWORK LINE TESTS PASSED');
