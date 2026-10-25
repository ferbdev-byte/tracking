import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {
  getUnifiedEmployeeStatus,
  isEmployeeNeedsAttention,
  matchesUnifiedFilter,
} from '../src/lib/trackingStatusUtils';

console.log('\n=== RUNNING TRACKING STATUS TIME-DECAY LOGIC TESTS ===\n');

// Cố định dữ liệu nhân viên đang trong ca với mốc thời gian thiết bị T0
const T0_ISO = '2026-10-12T10:00:00.000Z';
const T0_MS = new Date(T0_ISO).getTime();

const testEmployee = {
  id: 'emp-001',
  fullName: 'Nguyen Van A',
  status: 'WORKING',
  shift: {
    status: 'WORKING' as const,
    startTime: '2026-10-12T08:00:00.000Z',
  },
  deviceTime: T0_ISO,
};

// 1. Kiểm tra trạng thái LIVE khi thiết bị vừa gửi GPS (30s)
const now1 = T0_MS + 30 * 1000;
const status1 = getUnifiedEmployeeStatus(testEmployee, now1);
assert.strictEqual(status1.category, 'LIVE', 'T0 + 30s phai co category la LIVE');
assert.strictEqual(status1.trackingStatus, 'LIVE', 'T0 + 30s phai co trackingStatus la LIVE');
assert.strictEqual(isEmployeeNeedsAttention(testEmployee, now1), false, 'T0 + 30s khong can chu y');
assert.strictEqual(matchesUnifiedFilter(testEmployee, 'LIVE', now1), true, 'T0 + 30s match bo loc LIVE');
assert.strictEqual(matchesUnifiedFilter(testEmployee, 'STALE', now1), false, 'T0 + 30s khong match bo loc STALE');
assert.strictEqual(matchesUnifiedFilter(testEmployee, 'OFFLINE', now1), false, 'T0 + 30s khong match bo loc OFFLINE');
console.log('✅ PASS: Cung du lieu, tai now = T0 + 30s -> category=LIVE, isAttention=false');

// 2. Kiểm tra trạng thái RECENT khi thiết bị gửi GPS 2 phút trước (120s)
const now2 = T0_MS + 120 * 1000;
const status2 = getUnifiedEmployeeStatus(testEmployee, now2);
assert.strictEqual(status2.category, 'LIVE', 'T0 + 120s van thuoc category LIVE');
assert.strictEqual(status2.trackingStatus, 'RECENT', 'T0 + 120s phai co trackingStatus la RECENT');
assert.strictEqual(isEmployeeNeedsAttention(testEmployee, now2), false, 'T0 + 120s khong can chu y');
console.log('✅ PASS: Cung du lieu, tai now = T0 + 2m -> category=LIVE (RECENT), isAttention=false');

// 3. Kiểm tra trạng thái STALE khi thiết bị không gửi GPS trong 10 phút (600s)
const now3 = T0_MS + 600 * 1000;
const status3 = getUnifiedEmployeeStatus(testEmployee, now3);
assert.strictEqual(status3.category, 'STALE', 'T0 + 10m phai chuyen sang category STALE');
assert.strictEqual(status3.trackingStatus, 'STALE', 'T0 + 10m phai co trackingStatus la STALE');
assert.strictEqual(isEmployeeNeedsAttention(testEmployee, now3), true, 'T0 + 10m phai can chu y (isAttention=true)');
assert.strictEqual(matchesUnifiedFilter(testEmployee, 'LIVE', now3), false, 'T0 + 10m khong con la LIVE');
assert.strictEqual(matchesUnifiedFilter(testEmployee, 'STALE', now3), true, 'T0 + 10m match bo loc STALE');
console.log('✅ PASS: Cung du lieu, tai now = T0 + 10m -> category=STALE, isAttention=true (chuyen sang Can chu y)');

// 4. Kiểm tra trạng thái OFFLINE khi thiết bị vượt ngưỡng 15 phút (> 900s)
// Ngưỡng chuyển sang OFFLINE trong code là effectiveSec > 900s; ở đây dùng mốc kiểm thử 1000s (> 900s).
const now4 = T0_MS + 1000 * 1000;
const status4 = getUnifiedEmployeeStatus(testEmployee, now4);
assert.strictEqual(status4.category, 'OFFLINE', 'T0 + 1000s (> 900s) phai chuyen sang category OFFLINE');
assert.strictEqual(status4.trackingStatus, 'OFFLINE', 'T0 + 1000s (> 900s) phai co trackingStatus la OFFLINE');
assert.strictEqual(isEmployeeNeedsAttention(testEmployee, now4), true, 'T0 + 1000s (> 900s) van thuoc nhom can chu y');
assert.strictEqual(matchesUnifiedFilter(testEmployee, 'OFFLINE', now4), true, 'T0 + 1000s (> 900s) match bo loc OFFLINE');
assert.strictEqual(matchesUnifiedFilter(testEmployee, 'STALE', now4), false, 'T0 + 1000s (> 900s) khong con la STALE');
console.log('✅ PASS: Cung du lieu, tai now = T0 + 1000s (vuot nguong 900s) -> category=OFFLINE, isAttention=true');

// 5. Xác nhận tính bất biến của dữ liệu gốc khi now thay đổi
assert.notStrictEqual(status1.category, status3.category, 'Ket qua status1 va status3 phai khac nhau');
assert.notStrictEqual(status1.category, status4.category, 'Ket qua status1 va status4 phai khac nhau');
assert.notStrictEqual(isEmployeeNeedsAttention(testEmployee, now1), isEmployeeNeedsAttention(testEmployee, now3), 'isAttention phai doi tu false sang true khi thoi gian troi');
console.log('✅ PASS: Khang dinh 100%: Dữ liệu giữ nguyên, now thay đổi -> kết quả trạng thái & Attention thay đổi chính xác!\n');

// 6. Kiểm tra tĩnh: Đảm bảo cả 4 useMemo trong src/app/page.tsx đều chứa 'now' trong deps
console.log('--- 6. Static Check: Bat loi bo now khoi useMemo deps trong app/page.tsx ---');
const pageSource = fs.readFileSync(path.resolve(process.cwd(), 'src/app/page.tsx'), 'utf-8');

const baseMarkerDeps = pageSource.match(/const baseMarkerList = useMemo\([\s\S]*?\},\s*\[([\s\S]*?)\]\);/);
assert.ok(baseMarkerDeps && baseMarkerDeps[1].includes('now'), 'LỖI: baseMarkerList thiếu now trong dependency array!');

const filteredMarkersDeps = pageSource.match(/const filteredMarkers = useMemo\([\s\S]*?\},\s*\[([\s\S]*?)\]\);/);
assert.ok(filteredMarkersDeps && filteredMarkersDeps[1].includes('now'), 'LỖI: filteredMarkers thiếu now trong dependency array!');

const attentionDeps = pageSource.match(/const \{\s*attentionMarkers,\s*normalMarkers\s*\} = useMemo\([\s\S]*?\},\s*\[([\s\S]*?)\]\);/);
assert.ok(attentionDeps && attentionDeps[1].includes('now'), 'LỖI: attentionMarkers thiếu now trong dependency array!');

const countDeps = pageSource.match(/const \{\s*countCheckedIn[\s\S]*?\} = useMemo\([\s\S]*?\},\s*\[([\s\S]*?)\]\);/);
assert.ok(countDeps && countDeps[1].includes('now'), 'LỖI: countCheckedIn/KPI counts thiếu now trong dependency array!');

console.log('✅ PASS: Ca 4 useMemo trong app/page.tsx deu chua now trong dependency array, bat regression thanh cong!\n');


// An API/socket snapshot's zero age must not freeze GPS freshness forever.
assert.strictEqual(getUnifiedEmployeeStatus({ ...testEmployee, secondsSinceLastGps: 0 }, T0_MS + 120_000).trackingStatus, 'RECENT');
assert.strictEqual(getUnifiedEmployeeStatus({ ...testEmployee, status: 'BACKGROUND', secondsSinceLastGps: 0 }, T0_MS + 1_000_000).category, 'OFFLINE');
