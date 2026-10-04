import { calculateDetailedTrackingStatus, calculateEmployeeStatus } from '@tracking/shared-types';

async function runTrackingTests() {
  console.log('=== RUNNING TRACKING STATUS & LOCATION VERIFICATION TESTS ===\n');

  let failed = 0;
  const assert = (cond: boolean, msg: string) => {
    if (cond) {
      console.log(`✅ PASS: ${msg}`);
    } else {
      console.error(`❌ FAIL: ${msg}`);
      failed++;
    }
  };

  const now = 1700000000000; // Reference timestamp ms

  // Case 1: Employee has not started shift
  const r1 = calculateDetailedTrackingStatus(now, null, null, null);
  assert(r1.trackingStatus === 'NOT_STARTED', '1.1 Not started shift returns NOT_STARTED');
  assert(r1.isStale === false, '1.2 Not started shift isStale is false');
  assert(r1.secondsSinceLastGps === null, '1.3 Not started shift secondsSinceLastGps is null');

  // Case 2: Employee has ended shift
  const r2 = calculateDetailedTrackingStatus(
    now,
    now - 10000,
    now - 3600000,
    now - 1800000
  );
  assert(r2.trackingStatus === 'OFFLINE', '2.1 Ended shift returns OFFLINE');
  assert(r2.isStale === false, '2.2 Ended shift isStale is false');

  // Case 3: Employee is in active shift but has NO GPS records yet
  const r3 = calculateDetailedTrackingStatus(
    now,
    null,
    now - 600000,
    null
  );
  assert(r3.trackingStatus === 'NOT_TRACKING', '3.1 Active shift with no GPS returns NOT_TRACKING');
  assert(r3.isStale === true, '3.2 Active shift with no GPS is marked as stale');

  // Case 4: Employee is active with LIVE GPS (<= 60s)
  const r4 = calculateDetailedTrackingStatus(
    now,
    now - 25000, // 25s ago
    now - 3600000,
    null
  );
  assert(r4.trackingStatus === 'LIVE', '4.1 GPS 25s ago returns LIVE');
  assert(r4.isStale === false, '4.2 LIVE tracking is not stale');
  assert(r4.secondsSinceLastGps === 25, '4.3 secondsSinceLastGps is exactly 25');

  // Case 5: Employee is active with RECENT GPS (between 61s and 300s)
  const r5 = calculateDetailedTrackingStatus(
    now,
    now - 180000, // 3 minutes ago
    now - 3600000,
    null
  );
  assert(r5.trackingStatus === 'RECENT', '5.1 GPS 3m ago returns RECENT');
  assert(r5.isStale === false, '5.2 RECENT tracking is not stale');
  assert(r5.secondsSinceLastGps === 180, '5.3 secondsSinceLastGps is exactly 180');

  // Case 6: Employee is active with STALE GPS (between 301s and 900s / 15m)
  const r6 = calculateDetailedTrackingStatus(
    now,
    now - 600000, // 10 minutes ago
    now - 3600000,
    null
  );
  assert(r6.trackingStatus === 'STALE', '6.1 GPS 10m ago returns STALE');
  assert(r6.isStale === true, '6.2 STALE tracking is marked as stale');
  assert(r6.secondsSinceLastGps === 600, '6.3 secondsSinceLastGps is exactly 600');

  // Case 7: Employee is active but GPS is older than 15m (> 900s) -> OFFLINE
  const r7 = calculateDetailedTrackingStatus(
    now,
    now - 1200000, // 20 minutes ago
    now - 3600000,
    null
  );
  assert(r7.trackingStatus === 'OFFLINE', '7.1 GPS 20m ago returns OFFLINE');
  assert(r7.isStale === true, '7.2 OFFLINE tracking is marked as stale');

  // Case 8: Backwards compatibility with calculateEmployeeStatus
  const s1 = calculateEmployeeStatus(now, now - 25000, now - 3600000, null);
  assert(s1.status === 'WORKING', '8.1 Backward compat: WORKING');
  const s2 = calculateEmployeeStatus(now, now - 600000, now - 3600000, null);
  assert(s2.status === 'IDLE', '8.2 Backward compat: IDLE');
  const s3 = calculateEmployeeStatus(now, now - 1200000, now - 3600000, null);
  assert(s3.status === 'OFFLINE', '8.3 Backward compat: OFFLINE');

  if (failed > 0) {
    console.error(`\n❌ ${failed} tests failed!`);
    process.exit(1);
  } else {
    console.log('\n🎉 ALL TRACKING STATUS & LOCATION VERIFICATION TESTS PASSED!\n');
    process.exit(0);
  }
}

runTrackingTests();
