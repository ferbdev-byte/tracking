import { getTrackingPolicy, isLateStart } from './trackingPolicy';

const tests = [
  { time: '2026-10-08T00:59:59Z', expectedPolicy: 'BEFORE_WORK' },
  { time: '2026-10-08T01:00:00Z', expectedPolicy: 'ALLOWED' }, // 08:00 VN
  { time: '2026-10-08T04:29:59Z', expectedPolicy: 'ALLOWED' }, // 11:29:59 VN
  { time: '2026-10-08T04:30:00Z', expectedPolicy: 'LUNCH_BREAK' }, // 11:30:00 VN
  { time: '2026-10-08T05:59:59Z', expectedPolicy: 'LUNCH_BREAK' }, // 12:59:59 VN
  { time: '2026-10-08T06:00:00Z', expectedPolicy: 'ALLOWED' }, // 13:00 VN
  { time: '2026-10-08T10:29:59Z', expectedPolicy: 'ALLOWED' }, // 17:29:59 VN
  { time: '2026-10-08T10:30:00Z', expectedPolicy: 'AFTER_WORK' }, // 17:30:00 VN
];

const lateTests = [
  { time: '2026-10-08T01:15:00Z', expectedLate: false },
  { time: '2026-10-08T01:15:01Z', expectedLate: true },
];

let failed = 0;
for (const t of tests) {
  const p = getTrackingPolicy(t.time);
  if (p !== t.expectedPolicy) {
    console.error(`FAIL: ${t.time} expected ${t.expectedPolicy} but got ${p}`);
    failed++;
  }
}

for (const t of lateTests) {
  const l = isLateStart(t.time);
  if (l !== t.expectedLate) {
    console.error(`FAIL: ${t.time} expected ${t.expectedLate} but got ${l}`);
    failed++;
  }
}

if (failed === 0) {
  console.log('ALL TESTS PASSED');
} else {
  process.exit(1);
}
