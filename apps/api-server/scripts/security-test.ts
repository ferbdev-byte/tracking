import { z } from 'zod';
import { gpsSchema, timeSchema, locationBatchSchema, cleanOldDataSchema } from '../src/utils/validation';

async function runTests() {
  const results: any[] = [];
  function assertResult(testName: string, passed: boolean, details: any = '') {
    results.push({ testName, passed, details });
    if (!passed) console.error(`[FAIL] ${testName}`, details);
    else console.log(`[PASS] ${testName}`);
  }

  console.log('--- 1. GPS Validation Tests ---');
  const validGps = [
    { latitude: 0, longitude: 0 },
    { latitude: 90, longitude: 180 },
    { latitude: -90, longitude: -180 },
    { latitude: "10.2", longitude: "-10.5" }, // string preprocessing
    { latitude: 10.123456789, longitude: 20.123456789 },
  ];
  for (const v of validGps) {
    const res = gpsSchema.safeParse(v);
    assertResult(`Valid GPS: ${JSON.stringify(v)}`, res.success);
  }

  const invalidGps = [
    { latitude: 90.000001, longitude: 0 },
    { latitude: -90.000001, longitude: 0 },
    { latitude: 0, longitude: 180.000001 },
    { latitude: 0, longitude: -180.000001 },
    { latitude: NaN, longitude: 0 },
    { latitude: Infinity, longitude: 0 },
    { latitude: null, longitude: 0 },
    { latitude: "abc", longitude: 0 },
    { latitude: "", longitude: 0 }, // Should fail
    { longitude: 0 }, // missing latitude
  ];
  for (const v of invalidGps) {
    const res = gpsSchema.safeParse(v);
    assertResult(`Invalid GPS: ${JSON.stringify(v)}`, !res.success);
  }

  console.log('--- 2. Batch Limit Tests ---');
  const createBatch = (size: number) => ({
    locations: Array(size).fill(0).map((_, i) => ({
      userId: 'user-1',
      latitude: 10,
      longitude: 20,
      deviceTime: new Date()
    }))
  });
  
  assertResult('Batch 0 items', !locationBatchSchema.safeParse({ locations: [] }).success);
  assertResult('Batch 1 item', locationBatchSchema.safeParse(createBatch(1)).success);
  assertResult('Batch 100 items', locationBatchSchema.safeParse(createBatch(100)).success);
  assertResult('Batch 101 items', !locationBatchSchema.safeParse(createBatch(101)).success);
  assertResult('Batch 500 items', !locationBatchSchema.safeParse(createBatch(500)).success);
  assertResult('Batch missing locations', !locationBatchSchema.safeParse({}).success);
  
  const malformedBatch = createBatch(1);
  (malformedBatch.locations[0] as any).latitude = "abc";
  assertResult('Batch malformed item', !locationBatchSchema.safeParse(malformedBatch).success);

  console.log('--- 3. deviceTime / Offline Replay Tests ---');
  const now = Date.now();
  const times = [
    { name: 'now - 1 minute', time: new Date(now - 60000), expect: true },
    { name: 'now - 1 hour', time: new Date(now - 3600000), expect: true },
    { name: 'now - 24 hours', time: new Date(now - 86400000), expect: true },
    { name: 'now - 29 days', time: new Date(now - 29 * 86400000), expect: true },
    { name: 'now - 30 days', time: new Date(now - 30 * 86400000), expect: true },
    { name: 'now - 30 days - 1s', time: new Date(now - 30 * 86400000 - 1000), expect: false },
    { name: 'now + 4 minutes', time: new Date(now + 4 * 60000), expect: true },
    { name: 'now + 5 minutes', time: new Date(now + 5 * 60000), expect: true },
    { name: 'now + 5 minutes + 1s', time: new Date(now + 5 * 60000 + 1000), expect: false },
  ];
  for (const t of times) {
    const res = timeSchema.safeParse(t.time);
    assertResult(`deviceTime: ${t.name}`, res.success === t.expect, res.success ? 'passed' : res.error?.errors[0]?.message);
  }

  console.log('--- 4. Admin Retention Tests ---');
  const retentionCases = [
    { days: 1, expect: true },
    { days: 30, expect: true },
    { days: 3650, expect: true },
    { days: 0, expect: false },
    { days: -1, expect: false },
    { days: 3651, expect: false },
    { days: "abc", expect: false },
    { days: "", expect: false },
    { days: NaN, expect: false },
  ];
  for (const c of retentionCases) {
    const res = cleanOldDataSchema.safeParse({ days: c.days });
    assertResult(`Retention days=${c.days}`, res.success === c.expect);
  }

  console.log('--- Test Summary ---');
  const total = results.length;
  const passed = results.filter(r => r.passed).length;
  console.log(`Passed: ${passed}/${total}`);
  if (passed !== total) {
    console.error('SOME TESTS FAILED!');
    process.exit(1);
  }
}

runTests().catch(console.error);
