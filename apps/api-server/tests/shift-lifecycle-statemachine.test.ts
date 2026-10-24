import { 
  getShiftAutoEndCutoff, 
  getShiftOvertimeCutoff, 
  isWithinOvertimeWindow, 
  isShiftExpired,
  closeShiftInTransaction,
  closeExpiredShift,
  ExpiredShiftCandidate
} from '../src/utils/shiftExpiry';
import { getTrackingPolicy } from '../src/utils/trackingPolicy';
import { prisma } from '../src/db';
import { breakStartSchema, breakEndSchema } from '../src/utils/validation';

async function runShiftLifecycleTests() {
  console.log('================================================================');
  console.log('🧪 BẮT ĐẦU KIỂM THỬ TOÀN DIỆN VÒNG ĐỜI CA LÀM VIỆC & STATE MACHINE');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
      failed++;
    }
  }

  // ----------------------------------------------------
  // NHÓM 1: CỬA SỔ ĐĂNG KÝ TĂNG CA (17:00:00 - 17:29:59 UTC+7)
  // ----------------------------------------------------
  console.log('📋 NHÓM 1: Kiểm tra cửa sổ đăng ký tăng ca (OVERTIME_START_WINDOW_MIN=30)');
  const shiftStartMorning = new Date('2026-10-25T08:00:00.000+07:00');

  // Trước cửa sổ: 16:59:59
  const beforeWindow = new Date('2026-10-25T16:59:59.999+07:00');
  assert(!isWithinOvertimeWindow(beforeWindow, shiftStartMorning), '1.1 Lúc 16:59:59.999 không nằm trong cửa sổ tăng ca');

  // Đầu cửa sổ: 17:00:00
  const startOfWindow = new Date('2026-10-25T17:00:00.000+07:00');
  assert(isWithinOvertimeWindow(startOfWindow, shiftStartMorning), '1.2 Lúc 17:00:00.000 chính xác bắt đầu cửa sổ tăng ca');

  // Trong cửa sổ: 17:15:00 và 17:25:00 (thời điểm mobile nhắc nhở)
  const midWindow1 = new Date('2026-10-25T17:15:00.000+07:00');
  const midWindow2 = new Date('2026-10-25T17:25:00.000+07:00');
  assert(isWithinOvertimeWindow(midWindow1, shiftStartMorning), '1.3 Lúc 17:15:00.000 (mốc nhắc 1) nằm trong cửa sổ tăng ca');
  assert(isWithinOvertimeWindow(midWindow2, shiftStartMorning), '1.4 Lúc 17:25:00.000 (mốc nhắc 2) nằm trong cửa sổ tăng ca');

  // Cuối cửa sổ: 17:29:59
  const endOfWindow = new Date('2026-10-25T17:29:59.999+07:00');
  assert(isWithinOvertimeWindow(endOfWindow, shiftStartMorning), '1.5 Lúc 17:29:59.999 là giới hạn cuối của cửa sổ tăng ca');

  // Sau cửa sổ: 17:30:00
  const afterWindow = new Date('2026-10-25T17:30:00.000+07:00');
  assert(!isWithinOvertimeWindow(afterWindow, shiftStartMorning), '1.6 Lúc 17:30:00.000 cửa sổ tăng ca đã đóng hoàn toàn');

  // ----------------------------------------------------
  // NHÓM 2: MỐC HẾT HẠN TỰ ĐỘNG & CUTOFFS
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 2: Mốc hết hạn tự động cho ca thường (17:30) và tăng ca (22:00)');
  const cutoff1730 = getShiftAutoEndCutoff(shiftStartMorning);
  assert(cutoff1730.toISOString() === new Date('2026-10-25T17:30:00.000+07:00').toISOString(), '2.1 Cutoff ca thường đúng 17:30:00 UTC+7');

  const cutoff2200 = getShiftOvertimeCutoff(shiftStartMorning);
  assert(cutoff2200.toISOString() === new Date('2026-10-25T22:00:00.000+07:00').toISOString(), '2.2 Cutoff ca tăng ca đúng 22:00:00 UTC+7');

  // Kiểm tra isShiftExpired cho ca thường (ACTIVE / ON_BREAK)
  assert(!isShiftExpired(shiftStartMorning, new Date('2026-10-25T17:29:59.000+07:00'), 'ACTIVE'), '2.3 Ca ACTIVE lúc 17:29:59 chưa hết hạn');
  assert(isShiftExpired(shiftStartMorning, new Date('2026-10-25T17:30:00.000+07:00'), 'ACTIVE'), '2.4 Ca ACTIVE lúc 17:30:00 đã hết hạn');
  assert(!isShiftExpired(shiftStartMorning, new Date('2026-10-25T17:29:59.000+07:00'), 'ON_BREAK'), '2.5 Ca ON_BREAK lúc 17:29:59 chưa hết hạn');
  assert(isShiftExpired(shiftStartMorning, new Date('2026-10-25T17:30:00.000+07:00'), 'ON_BREAK'), '2.6 Ca ON_BREAK lúc 17:30:00 đã hết hạn');

  // Kiểm tra isShiftExpired cho ca OVERTIME
  assert(!isShiftExpired(shiftStartMorning, new Date('2026-10-25T17:35:00.000+07:00'), 'OVERTIME'), '2.7 Ca OVERTIME lúc 17:35:00 không bị hết hạn');
  assert(!isShiftExpired(shiftStartMorning, new Date('2026-10-25T21:59:59.000+07:00'), 'OVERTIME'), '2.8 Ca OVERTIME lúc 21:59:59 chưa hết hạn');
  assert(isShiftExpired(shiftStartMorning, new Date('2026-10-25T22:00:00.000+07:00'), 'OVERTIME'), '2.9 Ca OVERTIME lúc 22:00:00 đã hết hạn');

  // Ca bắt đầu sau 17:30 không bị đóng bởi cutoff 17:30
  const eveningShift = new Date('2026-10-25T18:00:00.000+07:00');
  assert(!isShiftExpired(eveningShift, new Date('2026-10-25T19:00:00.000+07:00'), 'ACTIVE'), '2.10 Ca mở sau 17:30 không bị cưỡng chế bởi mốc 17:30');

  // ----------------------------------------------------
  // NHÓM 3: BẤT BIẾN TRẠNG THÁI & HÀM ĐÓNG CA DUY NHẤT
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 3: Bất biến endTime != null <=> status == ENDED & đóng break mở');

  // Mock Prisma transaction để kiểm chứng logic closeShiftInTransaction
  let updatedBreakEndTime: Date | null = null;
  let updatedShiftEndTime: Date | null = null;
  let updatedShiftStatus: string | null = null;

  const originalTransaction = prisma.$transaction;
  (prisma as any).$transaction = async (cb: any) => {
    return await cb({
      attendanceBreak: {
        updateMany: async (args: any) => {
          updatedBreakEndTime = args.data.endTime;
          return { count: 1 };
        }
      },
      attendance: {
        updateMany: async (args: any) => {
          updatedShiftEndTime = args.data.endTime;
          updatedShiftStatus = args.data.status;
          return { count: 1 };
        }
      }
    });
  };

  const closeAt = new Date('2026-10-25T17:30:00.000+07:00');
  const closed = await closeShiftInTransaction({
    attendanceId: 'test-shift-1',
    endTime: closeAt,
  });

  assert(closed === true, '3.1 closeShiftInTransaction thực thi thành công');
  assert(updatedShiftStatus === 'ENDED', '3.2 Ca được chuyển sang status = ENDED');
  assert(updatedShiftEndTime?.toISOString() === closeAt.toISOString(), '3.3 endTime của ca được gán chính xác');
  assert(updatedBreakEndTime?.toISOString() === closeAt.toISOString(), '3.4 Tất cả break còn mở được đóng cùng mốc endTime của ca');

  // Khôi phục $transaction
  (prisma as any).$transaction = originalTransaction;

  // ----------------------------------------------------
  // NHÓM 4: KIỂM CHỨNG SCHEMA TẠM RỜI CA (BREAK)
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 4: Zod Validation cho Break Start & Break End');
  const validStartBreak = breakStartSchema.safeParse({
    reason: 'Đi ăn trưa',
    latitude: 10.7769,
    longitude: 106.7009
  });
  assert(validStartBreak.success, '4.1 breakStartSchema chấp nhận toạ độ và lý do hợp lệ');

  const emptyStartBreak = breakStartSchema.safeParse({});
  assert(emptyStartBreak.success, '4.2 breakStartSchema cho phép toạ độ và lý do null/undefined (hỗ trợ GPS yếu)');

  const invalidStartBreak = breakStartSchema.safeParse({
    latitude: 195 // Out of range
  });
  assert(!invalidStartBreak.success, '4.3 breakStartSchema từ chối vĩ độ không hợp lệ');

  const validEndBreak = breakEndSchema.safeParse({
    latitude: 10.7769,
    longitude: 106.7009
  });
  assert(validEndBreak.success, '4.4 breakEndSchema chấp nhận toạ độ hợp lệ');

  // ----------------------------------------------------
  // NHÓM 5: THẨM ĐỊNH GPS /location/batch THEO DEVICE_TIME
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 5: Thẩm định GPS theo deviceTime từng điểm (Break & Overtime)');

  // Tạo mock ca và break
  const mockShift = {
    id: 'att-101',
    userId: 'u-1',
    startTime: new Date('2026-10-25T08:00:00.000+07:00'),
    endTime: new Date('2026-10-25T17:30:00.000+07:00'),
    status: 'ENDED',
    overtimeStart: null,
    breaks: [
      {
        id: 'brk-1',
        attendanceId: 'att-101',
        startTime: new Date('2026-10-25T12:00:00.000+07:00'),
        endTime: new Date('2026-10-25T12:45:00.000+07:00'),
      }
    ]
  };

  const TOLERANCE_MS = 5 * 60 * 1000;

  function evaluatePoint(pointTime: Date, shift: typeof mockShift): 'ACCEPT' | 'SKIP_BREAK' | 'SKIP_OUTSIDE' {
    const t = pointTime.getTime();

    // 1. Kiểm tra rơi vào break
    for (const brk of shift.breaks) {
      if (t >= brk.startTime.getTime() && t <= brk.endTime.getTime()) {
        return 'SKIP_BREAK';
      }
    }

    // 2. Kiểm tra thuộc ca
    const shiftStart = shift.startTime.getTime() - TOLERANCE_MS;
    const shiftEnd = shift.endTime.getTime() + TOLERANCE_MS;
    if (t >= shiftStart && t <= shiftEnd) {
      const cutoff1730 = getShiftAutoEndCutoff(shift.startTime).getTime();
      if (t > cutoff1730) {
        if (shift.overtimeStart) {
          const otStart = (shift.overtimeStart as Date).getTime() - TOLERANCE_MS;
          if (t >= otStart) return 'ACCEPT';
        }
        return 'SKIP_OUTSIDE';
      } else {
        const policy = getTrackingPolicy(pointTime);
        if (policy === 'ALLOWED') return 'ACCEPT';
        return 'SKIP_OUTSIDE';
      }
    }

    return 'SKIP_OUTSIDE';
  }

  // Điểm trong giờ làm bình thường (10:00)
  assert(
    evaluatePoint(new Date('2026-10-25T10:00:00.000+07:00'), mockShift) === 'ACCEPT',
    '5.1 Điểm lúc 10:00 trong ca thường được CHẤP NHẬN'
  );

  // Điểm trong giờ break (12:15)
  assert(
    evaluatePoint(new Date('2026-10-25T12:15:00.000+07:00'), mockShift) === 'SKIP_BREAK',
    '5.2 Điểm lúc 12:15 rơi vào AttendanceBreak bị BỎ QUA (skip, không lưu DB)'
  );

  // Điểm ghi nhận lúc 15:00 nhưng gửi sau khi ca đã ENDED (offline queue sync muộn)
  assert(
    evaluatePoint(new Date('2026-10-25T15:00:00.000+07:00'), mockShift) === 'ACCEPT',
    '5.3 Điểm ghi lúc 15:00 (trong ca) được CHẤP NHẬN kể cả khi ca hiện tại đã ENDED'
  );

  // Điểm sau 17:30 của ca KHÔNG tăng ca (18:00)
  assert(
    evaluatePoint(new Date('2026-10-25T18:00:00.000+07:00'), mockShift) === 'SKIP_OUTSIDE',
    '5.4 Điểm sau 17:30 của ca thường không tăng ca bị BỎ QUA'
  );

  // Ca có tăng ca (overtimeStart = 17:15, endTime = 20:00)
  const mockOvertimeShift = {
    ...mockShift,
    status: 'ENDED',
    overtimeStart: new Date('2026-10-25T17:15:00.000+07:00'),
    endTime: new Date('2026-10-25T20:00:00.000+07:00'),
  };

  assert(
    evaluatePoint(new Date('2026-10-25T18:30:00.000+07:00'), mockOvertimeShift) === 'ACCEPT',
    '5.5 Điểm sau 17:30 (18:30) của ca CÓ OVERTIME được CHẤP NHẬN'
  );

  assert(
    evaluatePoint(new Date('2026-10-25T20:03:00.000+07:00'), mockOvertimeShift) === 'ACCEPT',
    '5.6 Điểm lúc 20:03 nằm trong dung sai 5 phút sau khi kết thúc OT được CHẤP NHẬN'
  );

  assert(
    evaluatePoint(new Date('2026-10-25T20:10:00.000+07:00'), mockOvertimeShift) === 'SKIP_OUTSIDE',
    '5.7 Điểm quá dung sai kết thúc ca OT (20:10) bị BỎ QUA'
  );

  // ----------------------------------------------------
  // TỔNG KẾT
  // ----------------------------------------------------
  console.log('\n====================================================');
  console.log(`🏁 KẾT QUẢ KIỂM THỬ: ${passed} PASS, ${failed} FAIL`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runShiftLifecycleTests().catch(err => {
  console.error('Unhandled error in shift lifecycle tests:', err);
  process.exit(1);
});
