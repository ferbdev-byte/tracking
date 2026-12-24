import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import { 
  getExemptStandardWorkDays, 
  isExemptScheduledDayOff, 
  calcExemptOvertime,
  getVNUTCDayOfWeek
} from '../src/utils/workMetrics';
import { AuthorizationService } from '../src/services/AuthorizationService';

const prisma = new PrismaClient();

async function runTests() {
  console.log('====================================================');
  console.log('🧪 BẮT ĐẦU KIỂM THỬ HỆ THỐNG ATTENDANCE_MODE = EXEMPT');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;
  let skipped = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
      failed++;
    }
  }

  // An item this DB cannot check: print why and count it as SKIP, never as PASS.
  function skip(item: string, why: string) {
    console.log(`  ⏭️ SKIP ${item}: ${why}`);
    skipped++;
  }

  // ----------------------------------------------------
  // TEST 1: Số ngày công chuẩn (Tháng 28/29/30/31 ngày)
  // ----------------------------------------------------
  console.log('📋 NHÓM 1: Tính công chuẩn tháng (Số ngày trong tháng - 4)');
  assert(getExemptStandardWorkDays('2023-02') === 24, 'Tháng 2 năm thường (28 ngày) = 24 công');
  assert(getExemptStandardWorkDays('2024-02') === 25, 'Tháng 2 năm nhuận (29 ngày) = 25 công');
  assert(getExemptStandardWorkDays('2026-04') === 26, 'Tháng 30 ngày (Tháng 4) = 26 công');
  assert(getExemptStandardWorkDays('2026-10') === 27, 'Tháng 31 ngày (Tháng 10) = 27 công');

  // ----------------------------------------------------
  // TEST 2: Tính thứ trong tuần độc lập timezone server (getVNUTCDayOfWeek)
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 2: Tính thứ trong tuần server timezone-agnostic');
  assert(getVNUTCDayOfWeek('2026-10-04') === 0, '2026-10-04 là Chủ nhật (0)');
  assert(getVNUTCDayOfWeek('2026-10-05') === 1, '2026-10-05 là Thứ 2 (1)');
  assert(getVNUTCDayOfWeek('2026-10-10') === 6, '2026-10-10 là Thứ 7 (6)');
  assert(getVNUTCDayOfWeek('2026-10-11') === 0, '2026-10-11 là Chủ nhật (0)');

  // ----------------------------------------------------
  // TEST 3: Ngày nghỉ linh hoạt — tháng cũ (trước 11/2026): hạn mức 2 ngày khai báo + bù Chủ nhật
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 3: Ngày nghỉ linh hoạt và cơ chế tự động bù');
  // Trường hợp 0 ngày khai báo: bù bằng 2 Chủ nhật đầu tháng
  const r0_sun1 = isExemptScheduledDayOff('2026-10-04', []);
  const r0_sun2 = isExemptScheduledDayOff('2026-10-11', []);
  const r0_sun3 = isExemptScheduledDayOff('2026-10-18', []);
  const r0_work = isExemptScheduledDayOff('2026-10-05', []);

  assert(r0_sun1.isDayOff === true && r0_sun1.isDefaultFallback === true, 'Chưa khai báo: Chủ nhật thứ 1 (04/10) được bù tự động');
  assert(r0_sun2.isDayOff === true && r0_sun2.isDefaultFallback === true, 'Chưa khai báo: Chủ nhật thứ 2 (11/10) được bù tự động');
  assert(r0_sun3.isDayOff === false, 'Chưa khai báo: Chủ nhật thứ 3 (18/10) KHÔNG được bù (chỉ bù đúng 2 ngày)');
  assert(r0_work.isDayOff === false, 'Chưa khai báo: Ngày thường (05/10) là ngày làm việc');

  // Trường hợp chọn 1 ngày ('2026-10-08')
  const r1_chosen = isExemptScheduledDayOff('2026-10-08', ['2026-10-08']);
  const r1_sun1 = isExemptScheduledDayOff('2026-10-04', ['2026-10-08']);
  const r1_sun2 = isExemptScheduledDayOff('2026-10-11', ['2026-10-08']);

  assert(r1_chosen.isDayOff === true && r1_chosen.isDefaultFallback === false, 'Đã chọn 1 ngày (08/10): ngày chọn là ngày nghỉ thực sự');
  assert(r1_sun1.isDayOff === true && r1_sun1.isDefaultFallback === true, 'Đã chọn 1 ngày: bù đúng 1 Chủ nhật đầu tháng (04/10)');
  assert(r1_sun2.isDayOff === false, 'Đã chọn 1 ngày: Chủ nhật thứ 2 (11/10) là ngày làm việc bình thường');

  // Trường hợp chọn 2 ngày ('2026-10-08', '2026-10-22')
  const r2_d1 = isExemptScheduledDayOff('2026-10-08', ['2026-10-08', '2026-10-22']);
  const r2_d2 = isExemptScheduledDayOff('2026-10-22', ['2026-10-08', '2026-10-22']);
  const r2_sun1 = isExemptScheduledDayOff('2026-10-04', ['2026-10-08', '2026-10-22']);
  const r2_sun2 = isExemptScheduledDayOff('2026-10-11', ['2026-10-08', '2026-10-22']);

  assert(r2_d1.isDayOff === true && r2_d1.isDefaultFallback === false, 'Đã chọn 2 ngày: ngày thứ 1 (08/10) là ngày nghỉ');
  assert(r2_d2.isDayOff === true && r2_d2.isDefaultFallback === false, 'Đã chọn 2 ngày: ngày thứ 2 (22/10) là ngày nghỉ');
  assert(r2_sun1.isDayOff === false, 'Đã chọn đủ 2 ngày: KHÔNG bù Chủ nhật thứ 1');
  assert(r2_sun2.isDayOff === false, 'Đã chọn đủ 2 ngày: KHÔNG bù Chủ nhật thứ 2');

  // Trường hợp chọn đúng Chủ nhật thứ 1 làm ngày khai báo
  const r_pick_sun1 = isExemptScheduledDayOff('2026-10-04', ['2026-10-04']);
  const r_pick_sun2 = isExemptScheduledDayOff('2026-10-11', ['2026-10-04']);
  assert(r_pick_sun1.isDayOff === true && r_pick_sun1.isDefaultFallback === false, 'Chọn CN 04/10: tính là ngày khai báo');
  assert(r_pick_sun2.isDayOff === true && r_pick_sun2.isDefaultFallback === true, 'Chọn CN 04/10: bù tiếp CN 11/10 để đủ 2 ngày');

  // Từ tháng 11/2026: nghỉ đúng 4 Chủ nhật đầu tháng (01, 08, 15, 22), Chủ nhật thứ 5 (29) đi làm, ngày khai báo bị bỏ qua
  for (const sun of ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22']) {
    assert(isExemptScheduledDayOff(sun, []).isDayOff === true, `Từ 11/2026: Chủ nhật ${sun} là ngày nghỉ`);
  }
  assert(isExemptScheduledDayOff('2026-11-29', []).isDayOff === false, 'Từ 11/2026: Chủ nhật thứ 5 (29/11) là ngày làm việc');
  assert(isExemptScheduledDayOff('2026-11-05', ['2026-11-05']).isDayOff === false, 'Từ 11/2026: ngày đã khai báo (05/11) không còn được tính nghỉ');

  // ----------------------------------------------------
  // TEST 4: Hàm tính OT dùng chung calcExemptOvertime
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 4: Hàm OT dùng chung calcExemptOvertime');
  // Không có chấm công
  assert(calcExemptOvertime(null, null) === 0, 'Không có chấm công: OT = 0');
  assert(calcExemptOvertime('2026-10-14T08:00:00+07:00', null) === 0, 'Chỉ có giờ vào: OT = 0');

  // Ca làm bình thường kết thúc đúng 17:30 (10:30 UTC = 17:30 GMT+7)
  const normEnd = calcExemptOvertime('2026-10-14T01:00:00.000Z', '2026-10-14T10:30:00.000Z');
  assert(normEnd === 0, 'Ca kết thúc lúc 17:30: OT = 0');

  // Ca làm kết thúc 19:30 (12:30 UTC = 19:30 GMT+7) -> 2.0h OT
  const otEnd = calcExemptOvertime('2026-10-14T01:00:00.000Z', '2026-10-14T12:30:00.000Z');
  assert(otEnd === 2.0, `Ca kết thúc lúc 19:30: OT = 2.0h (thực tế: ${otEnd})`);

  // Ca làm ban đêm từ 18:00 đến 21:00 (11:00 UTC đến 14:00 UTC) -> 3.0h OT
  const nightShift = calcExemptOvertime('2026-10-14T11:00:00.000Z', '2026-10-14T14:00:00.000Z');
  assert(nightShift === 3.0, `Ca ban đêm 18:00-21:00: OT = 3.0h (thực tế: ${nightShift})`);

  // ----------------------------------------------------
  // TEST 5: Tính bất biến / Deterministic (Không random)
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 5: Tính bất biến / Deterministic (Cùng dữ liệu xuất 2 lần giống hệt nhau)');
  const declaredList = ['2026-10-06', '2026-10-20'];
  const dates = Array.from({ length: 31 }, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`);

  const run1 = dates.map(d => isExemptScheduledDayOff(d, declaredList));
  const run2 = dates.map(d => isExemptScheduledDayOff(d, declaredList));
  const isIdentical = JSON.stringify(run1) === JSON.stringify(run2);
  assert(isIdentical, 'Xuất cùng 1 tháng 2 lần cho kết quả 100% giống hệt nhau, không có random');

  // ----------------------------------------------------
  // TEST 6: User vongoccuong trong Database
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 6: Kiểm tra tài khoản vongoccuong trong Database');
  const user = await prisma.user.findFirst({
    where: { username: 'vongoccuong' },
    select: {
      id: true,
      username: true,
      employeeCode: true,
      role: true,
      attendanceMode: true,
      attendanceExemptNote: true,
      isActive: true,
      organizationId: true
    }
  });

  // vongoccuong is a real production account (item added in 3e7392fd); a local test DB has none, so items 6 and 7 are SKIP with a reason, not PASS.
  if (!user) skip('muc 6', 'cần tài khoản thật vongoccuong (nv000025, EXEMPT), DB thử nghiệm không có; bài chỉ được chạy trên DB thử nghiệm');
  if (user) {
    assert(user.attendanceMode === 'EXEMPT', `attendanceMode của vongoccuong = EXEMPT (thực tế: ${user.attendanceMode})`);
    assert(user.employeeCode === 'nv000025', `employeeCode của vongoccuong = nv000025 (thực tế: ${user.employeeCode})`);
    assert(user.attendanceExemptNote !== null, `attendanceExemptNote có giá trị: "${user.attendanceExemptNote}"`);
  }

  // ----------------------------------------------------
  // TEST 7: Hạn mức bảng ExemptDayOff và validation
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 7: Kiểm tra bảng ExemptDayOff (ghi/đếm ngày nghỉ khai báo)');
  if (user) {
    // Dọn dẹp dữ liệu test cũ nếu có
    assertTestDbStillActive();
    await prisma.exemptDayOff.deleteMany({
      where: {
        userId: user.id,
        date: { in: ['2026-11-05', '2026-11-12', '2026-11-19'] }
      }
    });

    // Thêm ngày 1
    const d1 = await prisma.exemptDayOff.create({
      data: {
        userId: user.id,
        organizationId: user.organizationId,
        date: '2026-11-05',
        note: 'Nghỉ linh hoạt đợt 1',
        createdById: user.id
      }
    });
    assert(!!d1.id, 'Tạo thành công ngày nghỉ thứ 1 trong tháng 11');

    // Thêm ngày 2
    const d2 = await prisma.exemptDayOff.create({
      data: {
        userId: user.id,
        organizationId: user.organizationId,
        date: '2026-11-12',
        note: 'Nghỉ linh hoạt đợt 2',
        createdById: user.id
      }
    });
    assert(!!d2.id, 'Tạo thành công ngày nghỉ thứ 2 trong tháng 11');

    // Đếm số ngày trong tháng 11
    const countInMonth = await prisma.exemptDayOff.count({
      where: {
        userId: user.id,
        date: { startsWith: '2026-11' }
      }
    });
    assert(countInMonth === 2, `Đã chọn đủ 2 ngày trong tháng (thực tế: ${countInMonth})`);

    // Dọn dẹp bản ghi test
    await prisma.exemptDayOff.deleteMany({
      where: {
        userId: user.id,
        date: { in: ['2026-11-05', '2026-11-12'] }
      }
    });
    console.log('  🧹 Đã dọn dẹp các bản ghi test trong ExemptDayOff');
  } else skip('muc 7', 'cần tài khoản vongoccuong của mục 6');

  // ----------------------------------------------------
  // TEST 8: Kiểm tra Permission attendance.exempt.manage
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 8: Kiểm tra Permission attendance.exempt.manage');
  const perm = await prisma.permission.findUnique({
    where: { action: 'attendance.exempt.manage' }
  });
  assert(!!perm, 'Permission attendance.exempt.manage đã được seed vào cơ sở dữ liệu');

  // Tổng kết
  console.log('\n====================================================');
  console.log(`🎉 KẾT QUẢ: ${passed} PASS, ${failed} FAIL, ${skipped} SKIP`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests()
  .catch((e) => {
    console.error('Unhandled test failure:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
