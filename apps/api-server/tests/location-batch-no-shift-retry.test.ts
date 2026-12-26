import assert from 'node:assert';
import http from 'node:http';
import { initSocket } from '../src/services/SocketService';
import { processLocationBatch } from '../src/controllers/locations';
import { prisma } from '../src/db';

console.log('\n=== RUNNING LOCATION BATCH RETRYABLE & NO-SHIFT TESTS ===\n');

// Pin "now" to 10/12/2026 12:00 VN. The cases use "yesterday 08:01"; by the real clock that point is older than
// LOCATION_MAX_AGE_HOURS (36 h) after 20:01 and the next-day points lie in the future before 10:00.
const FIXED_NOW = Date.parse('2026-12-10T12:00:00.000+07:00');
const RealDate = Date;
class FixedDate extends RealDate {
  constructor(...args: any[]) {
    if (args.length === 0) super(FIXED_NOW);
    else super(...(args as [string]));
  }
  static now() { return FIXED_NOW; }
}
globalThis.Date = FixedDate as DateConstructor;

// Khởi tạo mock socket server cho test
initSocket(http.createServer());

// Mock helpers for Request & Response
function createMockReqRes(body: any, authUser: any) {
  const req: any = {
    body,
    authUser,
  };
  let statusCode = 200;
  let responseData: any = null;

  const res: any = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: any) {
      responseData = data;
      return res;
    },
  };

  return {
    req,
    res,
    getStatusCode: () => statusCode,
    getResponseData: () => responseData,
  };
}

async function runTests() {
  const testUserId = 'test-user-retry-123';
  const testOrgId = 'test-org-456';

  const authUser = {
    id: testUserId,
    username: 'test_retry_user',
    organizationId: testOrgId,
    allowTrackingWithoutShift: false,
    departmentId: null,
    teamId: null,
  };

  // State to simulate DB attendances & inserted locations
  let mockAttendances: any[] = [];
  let insertedLocations: any[] = [];

  // Mock prisma methods
  (prisma.attendance as any).findMany = async () => mockAttendances;
  (prisma.attendance as any).update = async () => ({});
  (prisma.attendanceBreak as any).updateMany = async () => ({ count: 0 });
  (prisma.auditLog as any).findMany = async () => [];
  (prisma as any).$queryRaw = async () => [];
  (prisma as any).$transaction = async (callbackOrArray: any) => {
    if (typeof callbackOrArray === 'function') {
      return callbackOrArray(prisma);
    }
    return [];
  };
  (prisma.geofence as any).findMany = async () => [];
  (prisma.location as any).createMany = async ({ data }: any) => {
    insertedLocations.push(...data);
    return { count: data.length };
  };
  // B251 L4: the batch first looks up earlier copies of its points; none are stored in this fake.
  (prisma.location as any).findMany = async () => [];

  // Dùng ngày hôm qua theo GMT+7 để chắc chắn deviceTime < now và không bị lỗi deviceTime in the future
  const now = new Date();
  const yesterdayMs = now.getTime() - 24 * 60 * 60 * 1000;
  const yesterday = new Date(yesterdayMs);
  const yStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(yesterday);

  const t0801 = new Date(`${yStr}T08:01:00.000+07:00`).toISOString();
  const t0800 = new Date(`${yStr}T08:00:00.000+07:00`);
  const t1000 = new Date(`${yStr}T10:00:00.000+07:00`);
  const t1015 = new Date(`${yStr}T10:15:00.000+07:00`).toISOString();
  const t1030 = new Date(`${yStr}T10:30:00.000+07:00`);
  const t1730 = new Date(`${yStr}T17:30:00.000+07:00`);
  const t1830 = new Date(`${yStr}T18:30:00.000+07:00`).toISOString();

  const pointBeforeStart = {
    eventId: 'evt-before-start-001',
    userId: testUserId,
    latitude: 10.762622,
    longitude: 106.660172,
    deviceTime: t0801,
    accuracy: 10,
  };

  // ----------------------------------------------------
  // TEST 1: Điểm tới trước START (chưa có ca nào trong DB)
  // ----------------------------------------------------
  console.log('--- TEST 1: Điểm tới trước START (chưa có ca nào trong DB) ---');
  mockAttendances = []; // Chưa có ca nào
  insertedLocations = [];

  const { req: req1, res: res1, getStatusCode: getCode1, getResponseData: getData1 } =
    createMockReqRes({ locations: [pointBeforeStart] }, authUser);

  await processLocationBatch(req1, res1);

  const status1 = getCode1();
  const data1 = getData1();

  assert.strictEqual(status1, 409, 'Chưa có ca nào thì server phải trả HTTP 409 Conflict');
  assert.strictEqual(data1?.retryable, true, 'Response body phải có retryable: true');
  assert.strictEqual(data1?.error, 'NO_ACTIVE_SHIFT', 'Error code phải là NO_ACTIVE_SHIFT');
  assert.strictEqual(insertedLocations.length, 0, 'Không được lưu vào DB');
  assert.ok(
    !data1?.acceptedEventIds || !data1.acceptedEventIds.includes('evt-before-start-001'),
    'Điểm chưa có ca KHÔNG được đưa vào acceptedEventIds (mobile giữ điểm trong queue)'
  );
  console.log('✅ PASS: Điểm tới trước START bị từ chối với HTTP 409 (retryable: true), không đưa vào accepted');

  // ----------------------------------------------------
  // TEST 2: User START ca lúc 08:00 VN, sau đó gửi lại điểm 08:01
  // ----------------------------------------------------
  console.log('\n--- TEST 2: START ca lúc 08:00 và gửi lại điểm 08:01 ---');
  mockAttendances = [
    {
      id: 'att-shift-001',
      userId: testUserId,
      organizationId: testOrgId,
      startTime: t0800, // 08:00:00 VN (điểm trước START không được nhận)
      endTime: t1730,   // Giả định ca diễn ra bình thường trong ngày hôm qua
      status: 'ENDED',
      overtimeStart: null,
      breaks: [],
    },
  ];
  insertedLocations = [];

  const { req: req2, res: res2, getStatusCode: getCode2, getResponseData: getData2 } =
    createMockReqRes({ locations: [pointBeforeStart] }, authUser);

  await processLocationBatch(req2, res2);

  const status2 = getCode2();
  const data2 = getData2();

  assert.strictEqual(status2, 201, 'Sau khi ca đã START, điểm 08:01 (sau START; điểm trước START không còn được dung sai) phải được nhận với 201');
  assert.strictEqual(data2?.count, 1, 'Số lượng điểm được chèn vào DB phải là 1');
  assert.strictEqual(insertedLocations.length, 1, 'Điểm phải được lưu vào Location table');
  assert.strictEqual(insertedLocations[0].eventId, 'evt-before-start-001');
  assert.ok(
    data2?.acceptedEventIds?.includes('evt-before-start-001'),
    'acceptedEventIds phải chứa eventId của điểm vừa chèn'
  );
  console.log('✅ PASS: Sau khi START ca, gửi lại điểm 08:01 được chấp nhận với HTTP 201 và lưu DB');

  // ----------------------------------------------------
  // TEST 3: Điểm trong AttendanceBreak (bỏ qua nhưng báo accepted để xóa queue)
  // ----------------------------------------------------
  console.log('\n--- TEST 3: Điểm trong AttendanceBreak ---');
  mockAttendances = [
    {
      id: 'att-shift-001',
      userId: testUserId,
      organizationId: testOrgId,
      startTime: t0800,
      endTime: t1730,
      status: 'ENDED',
      overtimeStart: null,
      breaks: [
        {
          id: 'brk-001',
          startTime: t1000,
          endTime: t1030,
        },
      ],
    },
  ];
  insertedLocations = [];

  const pointInBreak = {
    eventId: 'evt-in-break-002',
    userId: testUserId,
    latitude: 10.762622,
    longitude: 106.660172,
    deviceTime: t1015, // 10:15 VN (trong break)
    accuracy: 10,
  };

  const { req: req3, res: res3, getStatusCode: getCode3, getResponseData: getData3 } =
    createMockReqRes({ locations: [pointInBreak] }, authUser);

  await processLocationBatch(req3, res3);

  const status3 = getCode3();
  const data3 = getData3();

  assert.strictEqual(status3, 200, 'Điểm trong break phải trả HTTP 200');
  assert.strictEqual(data3?.count, 0, 'Điểm trong break không được lưu vào DB (count = 0)');
  assert.strictEqual(insertedLocations.length, 0, 'Không lưu điểm break vào DB');
  assert.ok(
    data3?.acceptedEventIds?.includes('evt-in-break-002'),
    'Điểm trong break PHẢI được đưa vào acceptedEventIds để client xóa queue'
  );
  console.log('✅ PASS: Điểm trong break không lưu DB nhưng được báo accepted (HTTP 200, count 0)');

  // ----------------------------------------------------
  // TEST 4: Điểm ngoài cửa sổ của một ca ĐÃ ĐÓNG (bỏ qua nhưng báo accepted để xóa queue)
  // ----------------------------------------------------
  console.log('\n--- TEST 4: Điểm ngoài cửa sổ của một ca ĐÃ ĐÓNG ---');
  mockAttendances = [
    {
      id: 'att-shift-001',
      userId: testUserId,
      organizationId: testOrgId,
      startTime: t0800,
      endTime: t1730, // Đóng ca lúc 17:30 VN
      status: 'ENDED',
      overtimeStart: null,
      breaks: [],
    },
  ];
  insertedLocations = [];

  const pointAfterClosedShift = {
    eventId: 'evt-after-closed-003',
    userId: testUserId,
    latitude: 10.762622,
    longitude: 106.660172,
    deviceTime: t1830, // 18:30 VN (sau khi ca đã đóng lúc 17:30)
    accuracy: 10,
  };

  const { req: req4, res: res4, getStatusCode: getCode4, getResponseData: getData4 } =
    createMockReqRes({ locations: [pointAfterClosedShift] }, authUser);

  await processLocationBatch(req4, res4);

  const status4 = getCode4();
  const data4 = getData4();

  assert.strictEqual(status4, 200, 'Điểm ngoài ca đã đóng phải trả HTTP 200');
  assert.strictEqual(data4?.count, 0, 'Điểm ngoài ca đã đóng không lưu vào DB (count = 0)');
  assert.strictEqual(insertedLocations.length, 0, 'Không lưu điểm ngoài ca đã đóng vào DB');
  assert.ok(
    data4?.acceptedEventIds?.includes('evt-after-closed-003'),
    'Điểm ngoài ca đã đóng PHẢI được đưa vào acceptedEventIds để client xóa queue'
  );
  console.log('✅ PASS: Điểm ngoài ca đã đóng được báo accepted để client xóa queue (HTTP 200, count 0)');

  // ----------------------------------------------------
  // TEST 5: Điểm 3 ngày tuổi (cũ hơn 36h) không thuộc ca nào -> báo accepted và bỏ (không trả 409 mãi)
  // ----------------------------------------------------
  console.log('\n--- TEST 5: Điểm 3 ngày tuổi không thuộc ca nào ---');
  mockAttendances = []; // Không có ca
  insertedLocations = [];

  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const oldPoint = {
    eventId: 'evt-old-point-3days',
    userId: testUserId,
    latitude: 10.762622,
    longitude: 106.660172,
    deviceTime: threeDaysAgo,
    accuracy: 10,
  };

  const { req: req5, res: res5, getStatusCode: getCode5, getResponseData: getData5 } =
    createMockReqRes({ locations: [oldPoint] }, authUser);

  await processLocationBatch(req5, res5);

  const status5 = getCode5();
  const data5 = getData5();

  assert.strictEqual(status5, 200, 'Điểm cũ > 36h không thuộc ca phải trả HTTP 200 để dọn queue');
  assert.strictEqual(data5?.count, 0, 'Không lưu điểm quá cũ vào DB');
  assert.ok(
    data5?.acceptedEventIds?.includes('evt-old-point-3days'),
    'Điểm quá cũ PHẢI được đưa vào acceptedEventIds để client xóa queue, không 409 lặp lại'
  );
  console.log('✅ PASS: Điểm 3 ngày tuổi được báo accepted (HTTP 200, count 0) để client xóa queue');

  // ----------------------------------------------------
  // TEST 6: Lô hỗn hợp: 1 điểm hợp lệ trong ca + 1 điểm retryable (chưa có ca)
  // ----------------------------------------------------
  console.log('\n--- TEST 6: Lô hỗn hợp (1 điểm hợp lệ + 1 điểm retryable) ---');
  mockAttendances = [
    {
      id: 'att-shift-001',
      userId: testUserId,
      organizationId: testOrgId,
      startTime: t0800,
      endTime: t1730,
      status: 'ENDED',
      overtimeStart: null,
      breaks: [],
    },
  ];
  insertedLocations = [];

  const validPoint = {
    eventId: 'evt-valid-in-shift',
    userId: testUserId,
    latitude: 10.762622,
    longitude: 106.660172,
    deviceTime: new Date(new Date(t0800).getTime() + 60 * 60 * 1000).toISOString(), // 09:00 VN
    accuracy: 10,
  };

  const futureRetryablePoint = {
    eventId: 'evt-retryable-tomorrow',
    userId: testUserId,
    latitude: 10.762622,
    longitude: 106.660172,
    deviceTime: new Date(t0800.getTime() + 25 * 60 * 60 * 1000).toISOString(), // 09:00 VN the next day: allowed hours, no shift
    accuracy: 10,
  };

  const { req: req6, res: res6, getStatusCode: getCode6, getResponseData: getData6 } =
    createMockReqRes({ locations: [validPoint, futureRetryablePoint] }, authUser);

  await processLocationBatch(req6, res6);

  const status6 = getCode6();
  const data6 = getData6();

  assert.strictEqual(status6, 201, 'Lô hỗn hợp có điểm hợp lệ phải trả HTTP 201');
  assert.strictEqual(data6?.count, 1, 'Số lượng chèn vào DB phải là 1');
  assert.strictEqual(insertedLocations.length, 1);
  assert.strictEqual(insertedLocations[0].eventId, 'evt-valid-in-shift');
  assert.ok(
    data6?.acceptedEventIds?.includes('evt-valid-in-shift'),
    'acceptedEventIds phải chứa điểm hợp lệ'
  );
  assert.ok(
    !data6?.acceptedEventIds?.includes('evt-retryable-tomorrow'),
    'Điểm retryable KHÔNG được nằm trong acceptedEventIds để client giữ lại retry'
  );
  console.log('✅ PASS: Lô hỗn hợp: Điểm hợp lệ được nhận (201), điểm retryable được giữ lại');

  // ----------------------------------------------------
  // TEST 7: Lô toàn retryable có lẫn điểm trong break -> 409 body kèm ID điểm break trong acceptedEventIds
  // ----------------------------------------------------
  console.log('\n--- TEST 7: Lô toàn retryable có lẫn điểm trong break ---');
  mockAttendances = [
    {
      id: 'att-shift-001',
      userId: testUserId,
      organizationId: testOrgId,
      startTime: t0800,
      endTime: t1730,
      status: 'ENDED',
      overtimeStart: null,
      breaks: [
        {
          id: 'brk-001',
          startTime: t1000,
          endTime: t1030,
        },
      ],
    },
  ];
  insertedLocations = [];

  const breakPoint = {
    eventId: 'evt-inside-break-777',
    userId: testUserId,
    latitude: 10.762622,
    longitude: 106.660172,
    deviceTime: t1015, // 10:15 VN (trong break)
    accuracy: 10,
  };

  const retryPoint = {
    eventId: 'evt-retry-outside-today',
    userId: testUserId,
    latitude: 10.762622,
    longitude: 106.660172,
    deviceTime: new Date(t0800.getTime() + 26 * 60 * 60 * 1000).toISOString(), // 10:00 VN the next day: allowed hours, no shift
    accuracy: 10,
  };

  const { req: req7, res: res7, getStatusCode: getCode7, getResponseData: getData7 } =
    createMockReqRes({ locations: [breakPoint, retryPoint] }, authUser);

  await processLocationBatch(req7, res7);

  const status7 = getCode7();
  const data7 = getData7();

  assert.strictEqual(status7, 409, 'Lô toàn retryable (không có điểm hợp lệ chèn DB) phải trả HTTP 409');
  assert.strictEqual(data7?.retryable, true);
  assert.ok(
    data7?.acceptedEventIds?.includes('evt-inside-break-777'),
    'Điểm trong break PHẢI nằm trong acceptedEventIds của response 409 để client xóa queue'
  );
  assert.ok(
    !data7?.acceptedEventIds?.includes('evt-retry-outside-today'),
    'Điểm retryable KHÔNG nằm trong acceptedEventIds'
  );
  console.log('✅ PASS: Lô 409 retryable kèm đúng ID điểm break trong acceptedEventIds');

  console.log('\n====================================================');
  console.log('🎉 TẤT CẢ CÁC TEST LOCATION BATCH RETRY ĐÃ PASS 100%!');
  console.log('====================================================\n');
}

runTests().catch((err) => {
  console.error('Test failed with error:', err);
  process.exit(1);
});
