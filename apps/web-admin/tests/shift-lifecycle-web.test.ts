import assert from 'node:assert';
import {
  getUnifiedEmployeeStatus,
  isEmployeeNeedsAttention,
  matchesUnifiedFilter,
} from '../src/lib/trackingStatusUtils';

console.log('\n=== RUNNING WEB ADMIN SHIFT LIFECYCLE & STATUS TESTS ===\n');

// 1. Employee ON_BREAK
{
  const breakEmp = {
    id: 'emp-break',
    fullName: 'Le Van Break',
    shift: {
      status: 'ON_BREAK',
      startTime: '2026-10-25T08:00:00.000Z',
    },
    // No GPS while on break
    secondsSinceLastGps: null,
    deviceTime: null,
  };

  const status = getUnifiedEmployeeStatus(breakEmp);
  assert.strictEqual(status.category, 'LIVE', 'ON_BREAK should be category LIVE');
  assert.strictEqual(status.trackingStatus, 'ON_BREAK', 'trackingStatus should be ON_BREAK');
  assert.strictEqual(status.statusLabel, 'Tạm rời ca', 'statusLabel should be Tạm rời ca');
  assert.strictEqual(status.badgeClass, 'badge-warning', 'badgeClass should be badge-warning');
  assert.strictEqual(status.dotColor, '#f59e0b', 'dotColor should be #f59e0b');
  assert.strictEqual(status.isWorking, true, 'isWorking should be true');
  assert.strictEqual(status.isAttention, false, 'isAttention should be false (no false positive)');
  assert.strictEqual(isEmployeeNeedsAttention(breakEmp), false, 'should not need attention');
  assert.strictEqual(matchesUnifiedFilter(breakEmp, 'CHECKED_IN'), true, 'matches CHECKED_IN');
  assert.strictEqual(matchesUnifiedFilter(breakEmp, 'LIVE'), true, 'matches LIVE');
  console.log('✅ PASS: ON_BREAK status correctly mapped with no false alert');
}

// 2. Employee OVERTIME
{
  const otEmp = {
    id: 'emp-ot',
    fullName: 'Tran Van Overtime',
    shift: {
      status: 'OVERTIME',
      startTime: '2026-10-25T08:00:00.000Z',
    },
    deviceTime: '2026-10-25T11:45:00.000Z', // 18:45 VN
  };

  const status = getUnifiedEmployeeStatus(otEmp, Date.parse('2026-10-25T11:45:30Z'));
  assert.strictEqual(status.category, 'LIVE', 'OVERTIME should be category LIVE');
  assert.strictEqual(status.trackingStatus, 'OVERTIME', 'trackingStatus should be OVERTIME');
  assert.strictEqual(status.statusLabel, 'Tăng ca', 'statusLabel should be Tăng ca');
  assert.strictEqual(status.badgeClass, 'badge-overtime', 'badgeClass should be badge-overtime');
  assert.strictEqual(status.dotColor, '#c084fc', 'dotColor should be #c084fc');
  assert.strictEqual(status.isWorking, true, 'isWorking should be true');
  assert.strictEqual(status.isAttention, false, 'isAttention should be false');
  assert.strictEqual(matchesUnifiedFilter(otEmp, 'CHECKED_IN'), true, 'matches CHECKED_IN');
  assert.strictEqual(matchesUnifiedFilter(otEmp, 'LIVE', Date.parse('2026-10-25T11:45:30Z')), true, 'matches LIVE');
  assert.strictEqual(getUnifiedEmployeeStatus(otEmp, Date.parse('2026-10-25T12:10:01Z')).trackingStatus, 'OFFLINE', 'Overtime cannot hide a genuine GPS outage');
  console.log('✅ PASS: OVERTIME status correctly mapped');
}

// 3. Employee ACTIVE
{
  const activeEmp = {
    id: 'emp-active',
    fullName: 'Pham Van Active',
    shift: {
      status: 'ACTIVE',
      startTime: '2026-10-25T08:00:00.000Z',
    },
    secondsSinceLastGps: 20,
    deviceTime: new Date().toISOString(),
  };

  const status = getUnifiedEmployeeStatus(activeEmp);
  assert.strictEqual(status.isWorking, true, 'ACTIVE should be isWorking = true');
  assert.strictEqual(status.category, 'LIVE', 'ACTIVE with recent GPS should be LIVE');
  assert.strictEqual(matchesUnifiedFilter(activeEmp, 'CHECKED_IN'), true, 'matches CHECKED_IN');
  console.log('✅ PASS: ACTIVE status correctly mapped');
}

console.log('\nALL WEB ADMIN SHIFT LIFECYCLE TESTS PASSED! 🎉\n');
