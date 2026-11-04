import './helpers/requireTestDb';
import assert from 'assert';
import { execSync } from 'child_process';
import { prisma } from '../src/db';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { startShift, endShift, startBreak, endBreak, startOvertime } from '../src/controllers/attendance';
import { processLocationBatch } from '../src/controllers/locations';

import { prepareMigrateChildEnv, verifyTestDatabaseSafety } from './helpers/migrateSafety';

// Helper tạo mock req, res cho Express controller
function createMockReqRes(body: any, user: any) {
  let statusCode = 200;
  let responseData: any = null;
  const req: any = {
    body,
    authUser: user,
  };
  const res: any = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(data: any) {
      responseData = data;
      return this;
    },
  };
  return {
    req,
    res,
    getStatusCode: () => statusCode,
    getData: () => responseData,
  };
}

async function runSmokeTest() {
  console.log('🚀 [SMOKE TEST] Bắt đầu Smoke Test Tích Hợp Shift Lifecycle...');

  // 1. Kiểm tra an toàn guard trước khi ghi
  assertTestDbStillActive();

  // 2. Chạy migration trên test DB localhost sau khi thẩm tra tên DB thực tế là fieldpulse_test
  const testDbUrl = process.env.TEST_DATABASE_URL!;
  console.log('🔍 [1/8] Verifying test database safety and identity via PostgreSQL connection...');
  await verifyTestDatabaseSafety(testDbUrl);

  console.log('📦 [1/8] Deploying Prisma migrations on TEST_DATABASE_URL with isolated child env...');
  const childEnv = prepareMigrateChildEnv(testDbUrl);
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: childEnv,
  });

  const runSuffix = Date.now().toString().slice(-6);
  const createdIds = {
    orgId: '',
    userId: '',
    attendanceIds: [] as string[],
    locationEventIds: [] as string[],
  };

  try {
    // 3. Seed Org & User
    console.log('👤 [2/8] Seeding test Organization & User...');
    assertTestDbStillActive();
    const testOrg = await prisma.organization.create({
      data: {
        name: `Smoke Org ${runSuffix}`,
      },
    });
    createdIds.orgId = testOrg.id;

    const testUser = await prisma.user.create({
      data: {
        username: `smoke_user_${runSuffix}`,
        password: 'mock_password_hash',
        role: 'USER',
        organizationId: testOrg.id,
      },
    });
    createdIds.userId = testUser.id;

    const authUser = {
      id: testUser.id,
      username: testUser.username,
      organizationId: testOrg.id,
      role: 'USER',
      attendanceMode: 'STANDARD',
      allowTrackingWithoutShift: false,
    };

    // 4. Start ca
    console.log('🟢 [3/8] Calling startShift (08:00)...');
    const startDevTime = new Date('2026-10-25T01:00:00.000Z'); // 08:00 UTC+7
    const mockStart = createMockReqRes(
      {
        eventId: `smoke-start-${runSuffix}`,
        userId: testUser.id,
        latitude: 10.762622,
        longitude: 106.660172,
        deviceTime: startDevTime.toISOString(),
      },
      authUser
    );
    await startShift(mockStart.req, mockStart.res);
    assert.strictEqual(mockStart.getStatusCode(), 200, 'startShift must succeed with 200');
    const shiftData = mockStart.getData().data;
    assert(shiftData && shiftData.id, 'Shift ID must exist');
    createdIds.attendanceIds.push(shiftData.id);
    assert.strictEqual(shiftData.status, 'ACTIVE', 'Shift initial status must be ACTIVE');
    assert.strictEqual(shiftData.endTime, null, 'Shift initial endTime must be null');

    // 5. Break start & vị trí trong break (bị bỏ nhưng accepted)
    console.log('⏸️ [4/8] Calling startBreak & sending location during break...');
    const mockBreakStart = createMockReqRes({ reason: 'Lunch' }, authUser);
    await startBreak(mockBreakStart.req, mockBreakStart.res);
    assert.strictEqual(mockBreakStart.getStatusCode(), 200, 'startBreak must succeed with 200');
    assert.strictEqual(mockBreakStart.getData().data.status, 'ON_BREAK', 'Status must be ON_BREAK');

    // Gửi điểm vị trí trong break (deviceTime = 12:15 UTC+7)
    const breakLocEventId = `smoke-loc-break-${runSuffix}`;
    createdIds.locationEventIds.push(breakLocEventId);
    const mockBreakLoc = createMockReqRes(
      {
        locations: [
          {
            eventId: breakLocEventId,
            userId: testUser.id,
            latitude: 10.762,
            longitude: 106.660,
            deviceTime: new Date().toISOString(), // Trong khoảng break hiện tại
          },
        ],
      },
      authUser
    );
    await processLocationBatch(mockBreakLoc.req, mockBreakLoc.res);
    assert.strictEqual(mockBreakLoc.getStatusCode(), 200, 'processLocationBatch during break must return 200');
    const breakLocAccepted = mockBreakLoc.getData().acceptedEventIds || [];
    assert(breakLocAccepted.includes(breakLocEventId), 'Break location must be accepted in response');

    // Kiểm tra DB: bảng Location không được lưu điểm trong break
    const locInDb = await prisma.location.findFirst({ where: { eventId: breakLocEventId } });
    assert.strictEqual(locInDb, null, 'Location during break must NOT be persisted in DB');

    // 6. Break end & vị trí hợp lệ ngoài break (nhận & lưu)
    console.log('▶️ [5/8] Calling endBreak & sending valid location outside break...');
    const mockBreakEnd = createMockReqRes({}, authUser);
    await endBreak(mockBreakEnd.req, mockBreakEnd.res);
    assert.strictEqual(mockBreakEnd.getStatusCode(), 200, 'endBreak must succeed with 200');
    assert.strictEqual(mockBreakEnd.getData().data.status, 'ACTIVE', 'Status must return to ACTIVE');

    const validLocEventId = `smoke-loc-valid-${runSuffix}`;
    createdIds.locationEventIds.push(validLocEventId);
    const mockValidLoc = createMockReqRes(
      {
        locations: [
          {
            eventId: validLocEventId,
            userId: testUser.id,
            latitude: 10.7629,
            longitude: 106.6609,
            deviceTime: new Date().toISOString(),
          },
        ],
      },
      authUser
    );
    await processLocationBatch(mockValidLoc.req, mockValidLoc.res);
    assert.strictEqual(mockValidLoc.getStatusCode(), 200, 'Valid location must return 200');
    const validLocAccepted = mockValidLoc.getData().acceptedEventIds || [];
    assert(validLocAccepted.includes(validLocEventId), 'Valid location must be accepted');

    const validLocInDb = await prisma.location.findFirst({ where: { eventId: validLocEventId } });
    assert(validLocInDb !== null, 'Valid location outside break MUST be persisted in DB');

    // 7. Overtime start trong cửa sổ 17:00-17:29 (dùng clock giả) & điểm 17:45
    console.log('⏰ [6/8] Calling startOvertime in 17:00-17:29 window (with mocked clock)...');
    const RealDate = global.Date;
    // 17:15 UTC+7 ngày bắt đầu ca (2026-10-25T10:15:00.000Z)
    const fake1715Time = new Date('2026-10-25T10:15:00.000Z').getTime();
    class MockDate extends RealDate {
      constructor(...args: any[]) {
        if (args.length === 0) {
          super(fake1715Time);
        } else {
          // @ts-ignore
          super(...args);
        }
      }
      static now() {
        return fake1715Time;
      }
    }
    // Gắn fake clock
    (global as any).Date = MockDate;

    try {
      const mockOvertime = createMockReqRes({}, authUser);
      await startOvertime(mockOvertime.req, mockOvertime.res);
      assert.strictEqual(mockOvertime.getStatusCode(), 200, 'startOvertime must succeed in 17:00-17:29 window');
      assert.strictEqual(mockOvertime.getData().data.status, 'OVERTIME', 'Status must be OVERTIME');
    } finally {
      // Khôi phục clock thật
      global.Date = RealDate;
    }

    // Gửi điểm 17:45 (10:45 UTC) khi ca đang OVERTIME -> phải nhận
    console.log('📍 [7/8] Sending location at 17:45 during OVERTIME...');
    const overtimeLocEventId = `smoke-loc-ot-${runSuffix}`;
    createdIds.locationEventIds.push(overtimeLocEventId);
    const mockOtLoc = createMockReqRes(
      {
        locations: [
          {
            eventId: overtimeLocEventId,
            userId: testUser.id,
            latitude: 10.763,
            longitude: 106.661,
            deviceTime: '2026-10-25T10:45:00.000Z', // 17:45 UTC+7
          },
        ],
      },
      authUser
    );
    await processLocationBatch(mockOtLoc.req, mockOtLoc.res);
    assert.strictEqual(mockOtLoc.getStatusCode(), 200, 'Overtime location must return 200');
    const otAccepted = mockOtLoc.getData().acceptedEventIds || [];
    assert(otAccepted.includes(overtimeLocEventId), 'Overtime location at 17:45 must be accepted');

    // 8. End ca & kiểm tra bất biến endTime != null <=> status == ENDED
    console.log('🏁 [8/8] Calling endShift & asserting invariant endTime != null <=> status == ENDED...');
    const mockEnd = createMockReqRes(
      {
        eventId: `smoke-end-${runSuffix}`,
        userId: testUser.id,
        latitude: 10.762,
        longitude: 106.660,
        deviceTime: '2026-10-25T11:00:00.000Z',
      },
      authUser
    );
    await endShift(mockEnd.req, mockEnd.res);
    assert.strictEqual(mockEnd.getStatusCode(), 200, 'endShift must succeed with 200');

    // Kiểm tra bất biến trên tất cả bản ghi Attendance trong DB
    const allAttendances = await prisma.attendance.findMany({
      where: { userId: testUser.id },
    });
    assert(allAttendances.length > 0, 'Must have at least one attendance record');
    for (const att of allAttendances) {
      const hasEndTime = att.endTime !== null;
      const isEnded = att.status === 'ENDED';
      assert.strictEqual(
        hasEndTime,
        isEnded,
        `Invariant violated for attendance ${att.id}: endTime is ${att.endTime}, but status is ${att.status} (expected endTime != null <=> status == ENDED)`
      );
    }

    console.log('🎉 [SMOKE TEST] All lifecycle assertions PASSED successfully!');
  } finally {
    // Dọn dẹp dữ liệu đúng theo IDs đã tạo
    console.log('🧹 [CLEANUP] Cleaning up created test entities by explicit ID...');
    try {
      assertTestDbStillActive();
      if (createdIds.locationEventIds.length > 0) {
        await prisma.location.deleteMany({
          where: { eventId: { in: createdIds.locationEventIds } },
        });
      }
      for (const attId of createdIds.attendanceIds) {
        await prisma.attendanceBreak.deleteMany({ where: { attendanceId: attId } });
        await prisma.attendance.deleteMany({ where: { id: attId } });
      }
      if (createdIds.userId) {
        await prisma.user.deleteMany({ where: { id: createdIds.userId } });
      }
      if (createdIds.orgId) {
        await prisma.organization.deleteMany({ where: { id: createdIds.orgId } });
      }
      console.log('🧹 [CLEANUP] Done cleaning test entities.');
    } catch (cleanErr) {
      console.error('⚠️ [CLEANUP] Error during cleanup:', cleanErr);
    }
  }
}

runSmokeTest().catch((err) => {
  console.error('❌ [SMOKE TEST FAILED]:', err);
  process.exit(1);
});
