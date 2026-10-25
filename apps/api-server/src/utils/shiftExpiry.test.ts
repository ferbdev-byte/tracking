import assert from 'assert';
import http from 'http';
import { initSocket, getSocketService } from '../services/SocketService';
import { getShiftAutoEndCutoff, isShiftExpired, closeExpiredShift, ExpiredShiftCandidate } from './shiftExpiry';
import { prisma } from '../db';

async function runTests() {
  console.log('--- RUNNING SHIFT EXPIRY TESTS ---');

  // Khởi tạo mock server cho SocketService
  const dummyServer = http.createServer();
  initSocket(dummyServer);

  // 1. Test getShiftAutoEndCutoff & isShiftExpired
  // Ca bắt đầu 08:00 VN ngày 2026-10-24 (01:00 UTC)
  const startToday = new Date('2026-10-24T01:00:00.000Z');
  const cutoffToday = getShiftAutoEndCutoff(startToday);
  // Cutoff phải là 17:30 VN (10:30 UTC) ngày 2026-10-24
  assert.strictEqual(cutoffToday.toISOString(), '2026-10-24T10:30:00.000Z', 'Cutoff hôm nay phải là 10:30 UTC (17:30 VN)');

  // Ca bắt đầu 08:00 VN ngày 2026-10-23 (01:00 UTC)
  const startYesterday = new Date('2026-10-23T01:00:00.000Z');
  const cutoffYesterday = getShiftAutoEndCutoff(startYesterday);
  assert.strictEqual(cutoffYesterday.toISOString(), '2026-10-23T10:30:00.000Z', 'Cutoff hôm qua phải là 10:30 UTC ngày 23/10/2026');

  // Kiểm tra trước 17:30 VN (ví dụ 16:00 VN = 09:00 UTC)
  const nowBefore1730 = new Date('2026-10-24T09:00:00.000Z');
  assert.strictEqual(isShiftExpired(startToday, nowBefore1730), false, 'Lúc 16:00 VN thì ca hôm nay chưa hết hạn');

  // Kiểm tra sau 17:30 VN (ví dụ 17:31 VN = 10:31 UTC)
  const nowAfter1730 = new Date('2026-10-24T10:31:00.000Z');
  assert.strictEqual(isShiftExpired(startToday, nowAfter1730), true, 'Lúc 17:31 VN thì ca hôm nay đã hết hạn');

  // Ca hôm qua thì đến hôm nay luôn luôn hết hạn
  assert.strictEqual(isShiftExpired(startYesterday, nowBefore1730), true, 'Ca hôm qua phải luôn hết hạn khi sang hôm nay');

  console.log('✓ PASS: getShiftAutoEndCutoff và isShiftExpired');

  // 2. Mock Prisma và SocketService để test closeExpiredShift
  let updateManyCalledWith: any = null;
  let updateManyCount = 1;
  let socketEmitted: any = null;

  const originalUpdateMany = prisma.attendance.updateMany;
  const originalTransaction = prisma.$transaction;
  let breakClose: any = null;
  const socketInstance = getSocketService();
  const originalEmit = socketInstance.emitToAuthorizedScope;

  prisma.attendance.updateMany = (async (args: any) => {
    updateManyCalledWith = args;
    return { count: updateManyCount };
  }) as any;

  prisma.$transaction = (async (run: any) => run({
    attendance: { updateMany: prisma.attendance.updateMany },
    attendanceBreak: { updateMany: async (args: any) => { breakClose = args; return { count: 1 }; } },
  })) as any;

  socketInstance.emitToAuthorizedScope = ((event: string, payload: any, orgId: string) => {
    socketEmitted = { event, payload, orgId };
  }) as any;

  try {
    // TEST CASE A: Ca hôm qua, chạy đóng ca
    updateManyCalledWith = null;
    socketEmitted = null;
    updateManyCount = 1;

    const shiftYesterday: ExpiredShiftCandidate = {
      id: 'att_yesterday',
      userId: 'user_1',
      organizationId: 'org_1',
      startTime: startYesterday,
      endTime: null,
      user: { fullName: 'Nguyen Van A', username: 'vana' },
    };

    const resYesterday = await closeExpiredShift(shiftYesterday, nowBefore1730);
    assert.strictEqual(resYesterday.closed, true, 'Ca hôm qua phải được đóng');
    assert.strictEqual(resYesterday.cutoffTime.toISOString(), '2026-10-23T10:30:00.000Z', 'Ca hôm qua phải đóng ở 17:30:00 ngày hôm qua');
    assert.strictEqual(updateManyCalledWith.data.endTime.toISOString(), '2026-10-23T10:30:00.000Z');
    assert.strictEqual(updateManyCalledWith.data.endLatitude, null, 'endLatitude phải là null');
    assert.strictEqual(updateManyCalledWith.data.endLongitude, null, 'endLongitude phải là null');
    assert.strictEqual(updateManyCalledWith.data.endAccuracy, null, 'endAccuracy phải là null');
    assert.strictEqual(updateManyCalledWith.data.status, 'ENDED');
    assert.deepStrictEqual(breakClose.where, { attendanceId: 'att_yesterday', endTime: null });
    assert.strictEqual(breakClose.data.endTime.toISOString(), cutoffYesterday.toISOString());
    assert.strictEqual(socketEmitted?.event, 'new_activity', 'Phải phát socket new_activity');
    assert.strictEqual(socketEmitted?.payload.type, 'END_SHIFT', 'Socket event type phải là END_SHIFT');
    console.log('✓ PASS: Test Case A (Ca hôm qua -> đóng đúng 17:30 hôm qua, endLat=null, emit socket)');

    // TEST CASE B: Ca hôm nay sau 17:30
    updateManyCalledWith = null;
    socketEmitted = null;
    updateManyCount = 1;

    const shiftTodayAfter: ExpiredShiftCandidate = {
      id: 'att_today_after',
      userId: 'user_2',
      organizationId: 'org_1',
      startTime: startToday,
      endTime: null,
      user: { fullName: 'Tran Van B', username: 'vanb' },
    };

    const resTodayAfter = await closeExpiredShift(shiftTodayAfter, nowAfter1730);
    assert.strictEqual(resTodayAfter.closed, true, 'Ca hôm nay sau 17:30 phải được đóng');
    assert.strictEqual(resTodayAfter.cutoffTime.toISOString(), '2026-10-24T10:30:00.000Z');
    assert.strictEqual(updateManyCalledWith.data.endTime.toISOString(), '2026-10-24T10:30:00.000Z');
    assert.strictEqual(socketEmitted?.payload.type, 'END_SHIFT');
    console.log('✓ PASS: Test Case B (Ca hôm nay sau 17:30 -> đóng đúng 17:30 hôm nay)');

    // TEST CASE C: Ca hôm nay trước 17:30 (KHÔNG ĐƯỢC ĐÓNG)
    updateManyCalledWith = null;
    socketEmitted = null;

    const shiftTodayBefore: ExpiredShiftCandidate = {
      id: 'att_today_before',
      userId: 'user_3',
      organizationId: 'org_1',
      startTime: startToday,
      endTime: null,
      user: { fullName: 'Le Van C', username: 'vanc' },
    };

    const resTodayBefore = await closeExpiredShift(shiftTodayBefore, nowBefore1730);
    assert.strictEqual(resTodayBefore.closed, false, 'Ca hôm nay trước 17:30 KHÔNG được đóng');
    assert.strictEqual(updateManyCalledWith, null, 'Không được gọi updateMany');
    assert.strictEqual(socketEmitted, null, 'Không được phát socket');
    assert.strictEqual(shiftTodayBefore.endTime, null, 'endTime in-memory vẫn phải là null');
    console.log('✓ PASS: Test Case C (Ca hôm nay trước 17:30 -> giữ nguyên mở, không đóng)');

    // TEST CASE D: Chạy lần hai (Idempotency - đã đóng rồi hoặc count = 0)
    updateManyCalledWith = null;
    socketEmitted = null;
    updateManyCount = 0; // Giả lập tiến trình khác đã cập nhật trước hoặc đối tượng đã có endTime

    // D1: Shift object đã có endTime từ lần gọi trước
    const resRunTwice1 = await closeExpiredShift(shiftTodayAfter, nowAfter1730);
    assert.strictEqual(resRunTwice1.closed, false, 'Lần 2 khi shift đã có endTime -> không đóng lại');
    assert.strictEqual(updateManyCalledWith, null, 'Không gọi lại updateMany');
    assert.strictEqual(socketEmitted, null, 'Không phát lại socket');

    // D2: Shift object chưa có endTime nhưng DB update trả về count = 0 (trùng lặp tiến trình)
    const shiftConcurrent: ExpiredShiftCandidate = {
      id: 'att_concurrent',
      userId: 'user_4',
      organizationId: 'org_1',
      startTime: startToday,
      endTime: null,
      user: { fullName: 'Pham Van D', username: 'vand' },
    };
    updateManyCount = 0; // DB trả về 0 row
    const resConcurrent = await closeExpiredShift(shiftConcurrent, nowAfter1730);
    assert.strictEqual(resConcurrent.closed, false, 'Nếu count = 0 thì trả về closed: false');
    assert.strictEqual(socketEmitted, null, 'Không phát socket khi count = 0');
    console.log('✓ PASS: Test Case D (Chạy lần 2 / Trùng lặp tiến trình -> Idempotent, không lặp lại)');

    // TEST CASE E: Ca mở sau hoặc đúng 17:30 cùng ngày (Tăng ca) -> KHÔNG bị đóng
    updateManyCalledWith = null;
    socketEmitted = null;
    // Bắt đầu lúc 18:00 VN ngày 2026-10-24 (11:00 UTC)
    const startOvertime = new Date('2026-10-24T11:00:00.000Z');
    // Thời điểm hiện tại là 19:30 VN ngày 2026-10-24 (12:30 UTC)
    const nowOvertime = new Date('2026-10-24T12:30:00.000Z');

    assert.strictEqual(isShiftExpired(startOvertime, nowOvertime), false, 'Ca mở lúc 18:00 không tính là hết hạn lúc 19:30');

    const shiftOvertime: ExpiredShiftCandidate = {
      id: 'att_overtime',
      userId: 'user_5',
      organizationId: 'org_1',
      startTime: startOvertime,
      endTime: null,
      user: { fullName: 'Hoang Van E', username: 'vane' },
    };

    const resOvertime = await closeExpiredShift(shiftOvertime, nowOvertime);
    assert.strictEqual(resOvertime.closed, false, 'Ca mở lúc 18:00 (sau 17:30) KHÔNG được đóng bởi job 17:30');
    assert.strictEqual(updateManyCalledWith, null, 'Không được gọi updateMany với ca tăng ca');
    assert.strictEqual(socketEmitted, null, 'Không được phát socket với ca tăng ca');
    assert.strictEqual(shiftOvertime.endTime, null, 'endTime vẫn là null');

    // Ca bắt đầu đúng 17:30:00 VN
    const startExact1730 = new Date('2026-10-24T10:30:00.000Z');
    assert.strictEqual(isShiftExpired(startExact1730, nowOvertime), false, 'Ca mở đúng 17:30 không tính là hết hạn');
    console.log('✓ PASS: Test Case E (Ca có startTime >= 17:30 cùng ngày -> giữ nguyên, không bị đóng)');

  } finally {
    // Phục hồi hàm gốc
    prisma.attendance.updateMany = originalUpdateMany;
    prisma.$transaction = originalTransaction;
    prisma.$transaction = (async (run: any) => run({
    attendance: { updateMany: prisma.attendance.updateMany },
    attendanceBreak: { updateMany: async (args: any) => { breakClose = args; return { count: 1 }; } },
  })) as any;

  socketInstance.emitToAuthorizedScope = originalEmit;
    dummyServer.close();
  }

  console.log('\n========================================');
  console.log('🎉 TOÀN BỘ 4 TEST CASES CHO closeExpiredShift ĐÃ PASS 100%');
  console.log('========================================');
}

runTests().catch(err => {
  console.error('TEST ERROR:', err);
  process.exit(1);
});
