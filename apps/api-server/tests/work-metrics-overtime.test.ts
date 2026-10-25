import assert from 'node:assert';
import { calculateDayWorkMetrics } from '../src/utils/workMetrics';

console.log('\n=== RUNNING WORK METRICS OVERTIME & SHIFT LIFECYCLE TESTS ===\n');

// 1. Regular completed shift: 08:00 to 17:30 (VN time = UTC+7)
{
  const shiftStart = new Date('2026-10-25T01:00:00.000Z'); // 08:00 VN
  const shiftEnd = new Date('2026-10-25T10:30:00.000Z');   // 17:30 VN
  const res = calculateDayWorkMetrics({
    shiftStart,
    shiftEnd,
    dateStr: '2026-10-25',
    todayStr: '2026-10-25',
  });

  assert.strictEqual(res.workHours, 8.0, 'Regular shift should be 8.0 hours');
  assert.strictEqual(res.overtimeHours, 0, 'No overtime before 17:30');
  assert.strictEqual(res.isLate, false, 'Started at 08:00 -> not late');
  assert.strictEqual(res.isForgotEndShift, false, 'Shift has end time -> not forgot');
  console.log('✅ PASS: Regular 08:00-17:30 shift = 8.0h work, 0h overtime');
}

// 2. Completed shift with overtime: 08:00 to 20:00 VN (UTC 01:00 to 13:00)
{
  const shiftStart = new Date('2026-10-25T01:00:00.000Z'); // 08:00 VN
  const shiftEnd = new Date('2026-10-25T13:00:00.000Z');   // 20:00 VN
  const res = calculateDayWorkMetrics({
    shiftStart,
    shiftEnd,
    status: 'ENDED',
    dateStr: '2026-10-25',
    todayStr: '2026-10-25',
  });

  assert.strictEqual(res.workHours, 8.0, 'Work hours should be capped at standard 8.0h');
  assert.strictEqual(res.overtimeHours, 2.5, 'Overtime from 17:30 to 20:00 = 2.5h');
  assert.strictEqual(res.isForgotEndShift, false, 'Ended shift -> not forgot');
  console.log('✅ PASS: Shift 08:00-20:00 = 8.0h work, 2.5h overtime');
}

// 3. Ongoing shift at 18:30 VN (UTC 11:30): regular vs OVERTIME status
{
  const shiftStart = new Date('2026-10-25T01:00:00.000Z'); // 08:00 VN
  const now1830 = new Date('2026-10-25T11:30:00.000Z');   // 18:30 VN

  // 3a. Regular status: forgotten shift after 17:30
  const regularRes = calculateDayWorkMetrics({
    shiftStart,
    shiftEnd: null,
    status: 'ACTIVE',
    dateStr: '2026-10-25',
    todayStr: '2026-10-25',
    now: now1830,
  });
  assert.strictEqual(regularRes.isForgotEndShift, true, 'Regular shift without end time at 18:30 is forgot-end');

  // 3b. OVERTIME status: NOT forgotten at 18:30, OT accumulated
  const overtimeRes = calculateDayWorkMetrics({
    shiftStart,
    shiftEnd: null,
    status: 'OVERTIME',
    dateStr: '2026-10-25',
    todayStr: '2026-10-25',
    now: now1830,
  });
  assert.strictEqual(overtimeRes.isForgotEndShift, false, 'OVERTIME shift at 18:30 should NOT be forgot-end');
  assert.strictEqual(overtimeRes.workHours, 8.0, 'Standard work hours capped at 8.0');
  assert.strictEqual(overtimeRes.overtimeHours, 1.0, 'Overtime from 17:30 to 18:30 = 1.0h');
  console.log('✅ PASS: At 18:30, ACTIVE = forgot-end, OVERTIME = NOT forgot-end (1.0h OT)');
}

// 4. Ongoing OVERTIME shift after 22:00 cutoff (e.g. 22:15 VN = UTC 15:15)
{
  const shiftStart = new Date('2026-10-25T01:00:00.000Z'); // 08:00 VN
  const now2215 = new Date('2026-10-25T15:15:00.000Z');   // 22:15 VN

  const overtimeCutoffRes = calculateDayWorkMetrics({
    shiftStart,
    shiftEnd: null,
    status: 'OVERTIME',
    dateStr: '2026-10-25',
    todayStr: '2026-10-25',
    now: now2215,
  });
  assert.strictEqual(overtimeCutoffRes.isForgotEndShift, true, 'OVERTIME shift past 22:00 must be marked forgot-end');
  assert.strictEqual(overtimeCutoffRes.workHours, 8.0, 'Work hours capped at 8.0');
  assert.strictEqual(overtimeCutoffRes.overtimeHours, 4.5, 'Overtime capped at 22:00 max (17:30 to 22:00 = 4.5h)');
  console.log('✅ PASS: OVERTIME shift past 22:00 = forgot-end, capped at 4.5h OT');
}

console.log('\nALL WORK METRICS TESTS PASSED! 🎉\n');
