import assert from 'assert';
import { calculateEmployeeStatus, STATUS_THRESHOLDS } from './status';

function runTests() {
  console.log("Running Status Calculator Tests...");
  
  const NOW = 1000000000000;
  
  // Case 1: Active attendance + recent GPS -> WORKING
  const res1 = calculateEmployeeStatus(
    NOW,
    NOW - 1000, // 1 second ago
    NOW - 3600000, // 1 hour ago
    null
  );
  assert.strictEqual(res1.status, "WORKING");
  assert.strictEqual(res1.reason, "ACTIVE_WITH_RECENT_GPS");

  // Case 2: Active attendance + GPS vượt online threshold -> IDLE
  const res2 = calculateEmployeeStatus(
    NOW,
    NOW - ((STATUS_THRESHOLDS.GPS_ONLINE_THRESHOLD_SECONDS + 10) * 1000), // > 5 mins
    NOW - 3600000,
    null
  );
  assert.strictEqual(res2.status, "IDLE");
  assert.strictEqual(res2.reason, "ACTIVE_BUT_NO_RECENT_GPS");

  // Case 3: Active attendance + GPS vượt idle threshold -> OFFLINE
  const res3 = calculateEmployeeStatus(
    NOW,
    NOW - ((STATUS_THRESHOLDS.GPS_IDLE_THRESHOLD_SECONDS + 10) * 1000), // > 15 mins
    NOW - 3600000,
    null
  );
  assert.strictEqual(res3.status, "OFFLINE");
  assert.strictEqual(res3.reason, "NO_ACTIVITY");

  // Case 4: Attendance ended -> OFFLINE
  const res4 = calculateEmployeeStatus(
    NOW,
    NOW - 1000,
    NOW - 3600000,
    NOW - 1000 // ended 1s ago
  );
  assert.strictEqual(res4.status, "OFFLINE");
  assert.strictEqual(res4.reason, "ENDED_SHIFT");

  // Case 5: No attendance -> OFFLINE
  const res5 = calculateEmployeeStatus(
    NOW,
    NOW - 1000,
    null,
    null
  );
  assert.strictEqual(res5.status, "OFFLINE");
  assert.strictEqual(res5.reason, "NOT_WORKING");

  // Case 6: Check-in is irrelevant directly to this function, as we pass latestGpsTimeMs
  // (Confirmed by logic: function only takes latestGpsTimeMs)
  
  // Case 7: Timezone boundary doesn't affect status directly as it uses absolute timestamps

  // Case 8: GPS timestamp in the future -> treated as 0 seconds ago (WORKING)
  const res8 = calculateEmployeeStatus(
    NOW,
    NOW + 5000, // 5 seconds in future
    NOW - 3600000,
    null
  );
  assert.strictEqual(res8.status, "WORKING");
  assert.strictEqual(res8.secondsSinceLastGps, 0);

  console.log("All Status Calculator tests passed!");
}

runTests();
