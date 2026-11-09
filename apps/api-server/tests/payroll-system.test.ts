import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import { PayrollService, PayrollItemInput } from '../src/services/PayrollService';
import { requirePayrollAdmin } from '../src/routes/payroll';

// =========================================================================
// CHỐT CHẶN BẢO VỆ ALLOWLIST: CHỐNG CHẠY TEST LÊN PRODUCTION DATABASE
// =========================================================================
export const PROD_PROJECT_REF = 'xeetniywuqndwmuprvck';

// Ghi nhận các biến bắt buộc đã có sẵn từ môi trường PowerShell (bỏ lệ thuộc .env hoàn toàn)
const hasInitialDbUrl = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
const hasInitialDirectUrl = Boolean(process.env.DIRECT_URL && process.env.DIRECT_URL.trim().length > 0);
const hasInitialDevRef = Boolean(process.env.PAYROLL_DEV_PROJECT_REF && process.env.PAYROLL_DEV_PROJECT_REF.trim().length > 0);
const hasInitialAllowTest = Boolean(process.env.ALLOW_PAYROLL_TEST === '1');

if (!hasInitialDbUrl || !hasInitialDirectUrl || !hasInitialDevRef || !hasInitialAllowTest) {
  console.error('\n🚨 ===============================================================');
  console.error('🚨 [TỪ CHỐI CHẠY] Biến môi trường chưa được cấp trực tiếp từ PowerShell!');
  console.error('   Bộ test BẮT BUỘC nhận biến trực tiếp từ terminal PowerShell để tránh đọc nhầm .env production:');
  if (!hasInitialDbUrl) console.error('   - Thiếu $env:DATABASE_URL trong PowerShell');
  if (!hasInitialDirectUrl) console.error('   - Thiếu $env:DIRECT_URL trong PowerShell');
  if (!hasInitialDevRef) console.error('   - Thiếu $env:PAYROLL_DEV_PROJECT_REF trong PowerShell');
  if (!hasInitialAllowTest) console.error('   - Thiếu $env:ALLOW_PAYROLL_TEST="1" trong PowerShell');
  console.error('===============================================================\n');
  process.exit(1);
}

export function extractDatabaseUrlRef(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    if (parsed.username && parsed.username.includes('.')) {
      const parts = parsed.username.split('.');
      if (parts[0] === 'postgres' && parts[1] && parts[1].trim().length > 0) {
        return parts[1].trim();
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function extractDirectUrlRef(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);

    // Cổng 6543 tuyệt đối không được dùng cho DIRECT_URL
    if (parsed.port === '6543') {
      return null;
    }

    // Dạng (a): Host direct db.<ref>.supabase.co
    if (parsed.hostname.startsWith('db.') && parsed.hostname.endsWith('.supabase.co')) {
      const parts = parsed.hostname.split('.');
      if (parts.length >= 3 && parts[0] === 'db' && parts[1] && parts[1].trim().length > 0) {
        return parts[1].trim();
      }
    }

    // Dạng (b): Session pooler: host *.pooler.supabase.com, cổng 5432, username postgres.<ref>
    if (parsed.hostname.endsWith('.pooler.supabase.com') || parsed.hostname === 'pooler.supabase.com') {
      if (parsed.port !== '5432' && parsed.port !== '') {
        return null;
      }
      if (parsed.username && parsed.username.includes('.')) {
        const parts = parsed.username.split('.');
        if (parts[0] === 'postgres' && parts[1] && parts[1].trim().length > 0) {
          return parts[1].trim();
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function verifyDatabaseSafety() {
  const dbUrl = process.env.DATABASE_URL;
  const directUrl = process.env.DIRECT_URL;
  const expectedDevRef = process.env.PAYROLL_DEV_PROJECT_REF;

  const dbRef = dbUrl ? extractDatabaseUrlRef(dbUrl) : null;
  const directRef = directUrl ? extractDirectUrlRef(directUrl) : null;

  // In ra cả 2 ref (không in mật khẩu) trước khi làm gì
  console.log('\n🔍 ===============================================================');
  console.log('🔍 KIỂM TRA ĐỐI CHIẾU REF DATABASE TRƯỚC KHI TEST:');
  console.log(`   - Production Ref (CẤM CHẠY):      ${PROD_PROJECT_REF}`);
  console.log(`   - DATABASE_URL Project Ref:       ${dbRef || 'KHÔNG BÓC TÁCH ĐƯỢC'}`);
  console.log(`   - DIRECT_URL Project Ref:         ${directRef || 'KHÔNG BÓC TÁCH ĐƯỢC'}`);
  console.log(`   - PAYROLL_DEV_PROJECT_REF:        ${expectedDevRef || 'CHƯA ĐẶT'}`);
  console.log('===============================================================\n');

  // 1. Kiểm tra thiếu biến môi trường URL
  if (!dbUrl) {
    console.error('❌ [TỪ CHỐI] Thiếu biến môi trường DATABASE_URL.\n');
    process.exit(1);
  }

  if (!directUrl) {
    console.error('❌ [TỪ CHỐI] Thiếu biến môi trường DIRECT_URL (bắt buộc kết nối trực tiếp db.<ref>.supabase.co hoặc session pooler *.pooler.supabase.com:5432).\n');
    process.exit(1);
  }

  // 2. Kiểm tra thiếu biến môi trường PAYROLL_DEV_PROJECT_REF
  if (!expectedDevRef || expectedDevRef.trim().length === 0) {
    console.error('🚨 [TỪ CHỐI] Thiếu biến môi trường PAYROLL_DEV_PROJECT_REF.');
    console.error('   Vui lòng đặt $env:PAYROLL_DEV_PROJECT_REF="<ref-db-dev>" trước khi chạy test.\n');
    process.exit(1);
  }

  // 3. Kiểm tra không bóc tách được ref
  if (!dbRef) {
    console.error('🚨 [TỪ CHỐI] Không bóc tách được Project Ref từ DATABASE_URL (yêu cầu username dạng postgres.<ref>).\n');
    process.exit(1);
  }
  if (!directRef) {
    console.error('🚨 [TỪ CHỐI] Không bóc tách được Project Ref từ DIRECT_URL (yêu cầu host dạng db.<ref>.supabase.co hoặc session pooler *.pooler.supabase.com:5432; cấm dùng cổng 6543).\n');
    process.exit(1);
  }

  // 4. Kiểm tra trùng với production
  if (dbRef === PROD_PROJECT_REF || directRef === PROD_PROJECT_REF || expectedDevRef.trim() === PROD_PROJECT_REF) {
    console.error('🚨 ===============================================================');
    console.error('🚨 [BÁO ĐỘNG ĐỎ] DATABASE_URL HOẶC DIRECT_URL TRÙNG VỚI PRODUCTION:');
    console.error(`   Production Ref: ${PROD_PROJECT_REF}`);
    console.error('   Script test TỰ ĐỘNG TỪ CHỐI CHẠY ĐỂ BẢO VỆ PRODUCTION!');
    console.error('===============================================================\n');
    process.exit(1);
  }

  // 5. Kiểm tra dbRef và directRef phải BẰNG NHAU
  if (dbRef !== directRef) {
    console.error('🚨 [TỪ CHỐI] DATABASE_URL và DIRECT_URL không cùng trỏ về một Project Ref:');
    console.error(`   DATABASE_URL ref: ${dbRef}`);
    console.error(`   DIRECT_URL ref:   ${directRef}`);
    console.error('   Dừng lại để bảo vệ an toàn dữ liệu!\n');
    process.exit(1);
  }

  // 6. Kiểm tra ref phải bằng PAYROLL_DEV_PROJECT_REF
  if (dbRef !== expectedDevRef.trim()) {
    console.error('🚨 [TỪ CHỐI] Project Ref của Database không khớp với PAYROLL_DEV_PROJECT_REF:');
    console.error(`   Ref thực tế: ${dbRef}`);
    console.error(`   Khai báo:    ${expectedDevRef.trim()}`);
    console.error('   Dừng lại ngay lập tức!\n');
    process.exit(1);
  }

  // 7. Yêu cầu cờ xác nhận ALLOW_PAYROLL_TEST="1"
  if (process.env.ALLOW_PAYROLL_TEST !== '1') {
    console.error('🚨 [TỪ CHỐI] Yêu cầu biến môi trường ALLOW_PAYROLL_TEST="1" để xác nhận thực thi test.');
    console.error('   Ví dụ PowerShell: $env:ALLOW_PAYROLL_TEST="1"; $env:PAYROLL_DEV_PROJECT_REF="<ref>"; npx ts-node tests/payroll-system.test.ts\n');
    process.exit(1);
  }

  console.log('✅ XÁC THỰC ALLOWLIST THÀNH CÔNG: Đang kết nối đúng DB Dev độc lập.\n');
}

// Chạy chốt chặn bảo vệ NGAY LẬP TỨC trước khi khởi tạo Prisma Client
verifyDatabaseSafety();

const prisma = new PrismaClient();
const payrollService = new PayrollService(prisma);

async function runPayrollTests() {
  verifyDatabaseSafety();

  console.log('===============================================================');
  console.log('💼 BỘ KIỂM THỬ BẢO MẬT & NGHIỆP VỤ PHIẾU LƯƠNG TRÊN DB DEV');
  console.log('===============================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName} ${detail ? `-> (${detail})` : ''}`);
      failed++;
    }
  }

  const TEST_PREFIX = 'TEST_PAYROLL_';
  const orgId = `${TEST_PREFIX}ORG_${Date.now()}`;
  const otherOrgId = `${TEST_PREFIX}OTHER_ORG_${Date.now()}`;
  const superAdminId = `${TEST_PREFIX}SA_${Date.now()}`;
  const empAId = `${TEST_PREFIX}EMPA_${Date.now()}`;
  const empBId = `${TEST_PREFIX}EMPB_${Date.now()}`;
  const empCId = `${TEST_PREFIX}EMPC_${Date.now()}`;

  try {
    // -------------------------------------------------------------
    // KHỞI TẠO DỮ LIỆU GIẢ CHO TEST TRÊN DB DEV
    // -------------------------------------------------------------
    assertTestDbStillActive();
    await prisma.organization.createMany({
      data: [
        { id: orgId, name: 'Tổ chức Kiểm thử Payroll' },
        { id: otherOrgId, name: 'Tổ chức Khác (Cross-Tenant Test)' }
      ]
    });

    await prisma.user.createMany({
      data: [
        {
          id: superAdminId,
          organizationId: orgId,
          username: `sa_${Date.now()}`,
          password: 'hashedpassword',
          role: 'SUPER_ADMIN',
          fullName: 'Super Admin Test',
          employeeCode: 'NV_SA'
        },
        {
          id: empAId,
          organizationId: orgId,
          username: `empa_${Date.now()}`,
          password: 'hashedpassword',
          role: 'USER',
          fullName: 'Nhân viên A Test',
          employeeCode: 'NV_001'
        },
        {
          id: empBId,
          organizationId: orgId,
          username: `empb_${Date.now()}`,
          password: 'hashedpassword',
          role: 'USER',
          fullName: 'Nhân viên B Test',
          employeeCode: 'NV_002'
        },
        {
          id: empCId,
          organizationId: otherOrgId,
          username: `empc_${Date.now()}`,
          password: 'hashedpassword',
          role: 'USER',
          fullName: 'Nhân viên C (Thuộc Org Khác)',
          employeeCode: 'NV_003'
        }
      ]
    });

    // =============================================================
    // CA 1: Phân quyền Deny-by-default (IT/ADMIN/MANAGER/USER => 403, SA => 200)
    // =============================================================
    console.log('📋 CA 1: Phân quyền Deny-by-default');
    const testRoles = ['IT', 'ADMIN', 'MANAGER', 'EMPLOYEE', 'USER'];
    for (const role of testRoles) {
      let statusCode: any = 200;
      let nextCalled: any = false;
      const fakeReq: any = { authUser: { id: 'u-1', role, organizationId: orgId } };
      const fakeRes: any = {
        status: (c: number) => { statusCode = c; return fakeRes; },
        json: () => fakeRes
      };
      requirePayrollAdmin(fakeReq, fakeRes, () => { nextCalled = true; });
      assert(statusCode === 403 && !nextCalled, `Chặn role ${role} truy cập endpoint admin payroll (403 Forbidden)`);
    }

    {
      let saAllowed: any = false;
      let statusCode: any = 200;
      const saReq: any = { authUser: { id: superAdminId, role: 'SUPER_ADMIN', organizationId: orgId } };
      const saRes: any = { status: (c: number) => { statusCode = c; return saRes; }, json: () => saRes };
      requirePayrollAdmin(saReq, saRes, () => { saAllowed = true; });
      assert(saAllowed === true && statusCode === 200, 'Cho phép role SUPER_ADMIN truy cập endpoint admin payroll');
    }

    // =============================================================
    // CA 2: Công thức Thực lãnh ví dụ đề bài (5.500.000đ) & Validation số tiền
    // =============================================================
    console.log('\n📋 CA 2: Công thức Thực lãnh (Ví dụ: 5.500.000đ) & Validation số tiền');
    {
      const items: PayrollItemInput[] = [
        { group: 'INCOME', name: 'Lương cơ bản', amount: 3000000 },
        { group: 'INCOME', name: 'Phụ cấp', amount: 1000000 },
        { group: 'INCOME', name: 'Thưởng năng suất', amount: 1000000 },
        { group: 'OTHER', name: 'Khoản hỗ trợ khác', amount: 500000 },
        { group: 'DEDUCTION', name: 'Giảm trừ', amount: 0 }
      ];
      const totals = payrollService.calculateTotals(items);
      assert(totals.totalIncome === BigInt(5000000), 'Tổng INCOME = 5.000.000đ');
      assert(totals.totalOther === BigInt(500000), 'Tổng OTHER = 500.000đ');
      assert(totals.totalDeduction === BigInt(0), 'Tổng DEDUCTION = 0đ');
      assert(totals.netSalary === BigInt(5500000), 'Thực lãnh = 5.000.000 + 500.000 - 0 = 5.500.000đ');
    }

    {
      let negativeThrew = false;
      try {
        payrollService.calculateTotals([{ group: 'INCOME', name: 'Khoản âm', amount: -1000 }]);
      } catch {
        negativeThrew = true;
      }
      assert(negativeThrew, 'Từ chối khoản mục có số tiền âm (< 0đ)');
    }

    // =============================================================
    // CA 3: Phát kỳ lương rỗng (0 phiếu) => Bị chặn lỗi 400
    // =============================================================
    console.log('\n📋 CA 3: Phát kỳ lương rỗng (0 phiếu) => Chặn lỗi 400');
    const emptyPeriod = await payrollService.createPeriod(orgId, superAdminId, {
      month: 1,
      year: 2026,
      name: 'Kỳ lương rỗng tháng 01/2026'
    });

    let emptyPublishThrew = false;
    let emptyPublishErrorMsg = '';
    try {
      await payrollService.publishPeriod(orgId, emptyPeriod.id, superAdminId);
    } catch (e: any) {
      emptyPublishThrew = true;
      emptyPublishErrorMsg = e.message;
    }
    assert(
      emptyPublishThrew && emptyPublishErrorMsg.includes('chưa có phiếu lương nào'),
      'Chặn phát hành kỳ lương rỗng (0 phiếu)',
      emptyPublishErrorMsg
    );

    // =============================================================
    // CA 4: Phát kỳ lương có netSalary âm => Bị chặn 400 (kèm danh sách slipId)
    // =============================================================
    console.log('\n📋 CA 4: Phát kỳ lương có netSalary âm => Chặn lỗi 400 kèm chi tiết lỗi');
    const negPeriod = await payrollService.createPeriod(orgId, superAdminId, {
      month: 2,
      year: 2026,
      name: 'Kỳ lương có lương âm tháng 02/2026'
    });

    await payrollService.upsertSlip(orgId, negPeriod.id, {
      userId: empAId,
      items: [
        { group: 'INCOME', name: 'Lương', amount: 1000000 },
        { group: 'DEDUCTION', name: 'Phạt lớn', amount: 2000000 }
      ]
    });

    let negSalaryThrew = false;
    let negSalaryErrorCode = '';
    let negSalaryDetails: any = null;
    try {
      await payrollService.publishPeriod(orgId, negPeriod.id, superAdminId);
    } catch (e: any) {
      negSalaryThrew = true;
      negSalaryErrorCode = e.code;
      negSalaryDetails = e.details;
    }
    assert(
      negSalaryThrew && negSalaryErrorCode === 'NEGATIVE_SALARY_DETECTED' && Array.isArray(negSalaryDetails) && negSalaryDetails.length > 0,
      'Chặn phát hành kỳ lương khi có nhân viên bị thực lãnh âm (kèm mã NEGATIVE_SALARY_DETECTED & chi tiết slipId)',
      `Code: ${negSalaryErrorCode}`
    );

    // =============================================================
    // CA 5: Thu hồi kỳ lương thiếu reason => Bị chặn 400
    // =============================================================
    console.log('\n📋 CA 5: Thu hồi kỳ lương thiếu reason => Bị chặn 400');
    const validPeriod = await payrollService.createPeriod(orgId, superAdminId, {
      month: 3,
      year: 2026,
      name: 'Kỳ lương chuẩn tháng 03/2026'
    });

    await payrollService.upsertSlip(orgId, validPeriod.id, {
      userId: empAId,
      items: [
        { group: 'INCOME', name: 'Lương cơ bản', amount: 3000000 },
        { group: 'INCOME', name: 'Phụ cấp', amount: 1000000 },
        { group: 'INCOME', name: 'Thưởng', amount: 1000000 },
        { group: 'OTHER', name: 'Khoản khác', amount: 500000 }
      ]
    });

    await payrollService.publishPeriod(orgId, validPeriod.id, superAdminId);

    let revokeNoReasonThrew = false;
    try {
      await payrollService.revokePeriod(orgId, validPeriod.id, superAdminId, '');
    } catch {
      revokeNoReasonThrew = true;
    }
    assert(revokeNoReasonThrew, 'Từ chối thu hồi khi lý do (reason) bị để trống');

    let revokeShortReasonThrew = false;
    try {
      await payrollService.revokePeriod(orgId, validPeriod.id, superAdminId, 'ok');
    } catch {
      revokeShortReasonThrew = true;
    }
    assert(revokeShortReasonThrew, 'Từ chối thu hồi khi lý do (reason) quá ngắn (< 3 ký tự)');

    const revokeResult = await payrollService.revokePeriod(orgId, validPeriod.id, superAdminId, 'Điều chỉnh lại số liệu phụ cấp');
    assert(revokeResult.status === 'REVOKED', 'Thu hồi thành công khi có lý do hợp lệ');

    // =============================================================
    // CA 6: Sửa phiếu khi kỳ lương đang ở PUBLISHED => Bị chặn 400/409
    // =============================================================
    console.log('\n📋 CA 6: Sửa phiếu khi kỳ đang ở PUBLISHED => Chặn');
    await payrollService.reopenPeriod(orgId, validPeriod.id, superAdminId, 'Mở lại để test');
    await payrollService.publishPeriod(orgId, validPeriod.id, superAdminId);

    let editPublishedThrew = false;
    let editPublishedMsg = '';
    try {
      await payrollService.upsertSlip(orgId, validPeriod.id, {
        userId: empAId,
        items: [{ group: 'INCOME', name: 'Lương sửa lén', amount: 9999999 }]
      });
    } catch (e: any) {
      editPublishedThrew = true;
      editPublishedMsg = e.message;
    }
    assert(
      editPublishedThrew && editPublishedMsg.includes('trạng thái bản nháp'),
      'Chặn sửa phiếu lương khi kỳ lương đã ở trạng thái PUBLISHED',
      editPublishedMsg
    );

    // =============================================================
    // CA 7: Bảo mật Nhân viên: Xem phiếu người khác / DRAFT / REVOKED / Khác Org => 404
    // =============================================================
    console.log('\n📋 CA 7: Bảo mật Endpoint Nhân viên (Xem phiếu người khác/DRAFT/REVOKED/Khác Org => 404)');

    const publishedPeriodDetail = await payrollService.getPeriodById(orgId, validPeriod.id);
    const slipA = publishedPeriodDetail.slips.find((s: any) => s.userId === empAId);

    // 7.1. Nhân viên B xem phiếu của Nhân viên A (cùng org) => Trả về null (HTTP 404)
    const empBViewSlipA = await payrollService.getMySlipDetail(orgId, empBId, slipA.id);
    assert(empBViewSlipA === null, 'Nhân viên B xem phiếu của Nhân viên A nhận NULL (HTTP 404 Not Found)');

    // 7.2. Nhân viên C thuộc ORGANIZATION KHÁC xem phiếu của Nhân viên A => Trả về null (HTTP 404)
    const empCViewSlipA = await payrollService.getMySlipDetail(otherOrgId, empCId, slipA.id);
    assert(empCViewSlipA === null, 'Nhân viên C thuộc ORGANIZATION KHÁC xem phiếu của Nhân viên A nhận NULL (HTTP 404 Not Found)');

    // 7.3. Nhân viên A xem đúng phiếu của mình khi kỳ PUBLISHED => Thành công, thấy đúng 5.500.000đ
    const empAViewSelf = await payrollService.getMySlipDetail(orgId, empAId, slipA.id);
    assert(
      empAViewSelf !== null && empAViewSelf.netSalary === 5500000,
      'Nhân viên A xem đúng phiếu của mình khi PUBLISHED nhận đầy đủ dữ liệu (Thực lãnh = 5.500.000đ)'
    );

    // 7.4. Thu hồi kỳ lương (REVOKED) => Nhân viên A xem lại phiếu của mình nhận NULL (HTTP 404)
    await payrollService.revokePeriod(orgId, validPeriod.id, superAdminId, 'Thu hồi để kiểm tra 404 nhân viên');
    const empAViewRevoked = await payrollService.getMySlipDetail(orgId, empAId, slipA.id);
    assert(empAViewRevoked === null, 'Nhân viên A xem phiếu của mình khi kỳ REVOKED nhận NULL (HTTP 404 Not Found)');

    // 7.5. Phiếu trong kỳ DRAFT => Nhân viên xem nhận NULL (HTTP 404)
    const draftPeriod = await payrollService.createPeriod(orgId, superAdminId, {
      month: 4,
      year: 2026,
      name: 'Kỳ lương nháp tháng 04/2026'
    });
    const draftSlip = await payrollService.upsertSlip(orgId, draftPeriod.id, {
      userId: empAId,
      items: [{ group: 'INCOME', name: 'Lương nháp', amount: 5000000 }]
    });
    const empAViewDraft = await payrollService.getMySlipDetail(orgId, empAId, draftSlip.id);
    assert(empAViewDraft === null, 'Nhân viên A xem phiếu trong kỳ DRAFT nhận NULL (HTTP 404 Not Found)');

    // CA 8: Đã phát hành phiếu lương (bảng công vẫn DRAFT) => không sửa/xóa được nữa
    console.log('\n📋 CA 8: Phiếu lương đã phát hành bị khóa sửa/xóa');
    const salaryPeriod = await payrollService.createPeriod(orgId, superAdminId, {
      month: 5,
      year: 2026,
      name: 'Kỳ lương đã phát hành tháng 05/2026'
    });
    const salarySlip = await payrollService.upsertSlip(orgId, salaryPeriod.id, {
      userId: empAId,
      items: [{ group: 'INCOME', name: 'Lương', amount: 7000000 }]
    });
    await payrollService.publishSalaryPeriod(orgId, salaryPeriod.id, superAdminId);

    const lockedAttempts: Array<[string, () => Promise<unknown>]> = [
      ['upsertSlip', () => payrollService.upsertSlip(orgId, salaryPeriod.id, {
        userId: empAId,
        items: [{ group: 'INCOME', name: 'Lương', amount: 1 }]
      })],
      ['overridePayrollItem', () => payrollService.overridePayrollItem(orgId, salarySlip.id, {
        itemId: salarySlip.items[0].id,
        amount: 1
      })],
      ['deleteSlip', () => payrollService.deleteSlip(orgId, salarySlip.id)],
      ['deletePeriod', () => payrollService.deletePeriod(orgId, salaryPeriod.id)]
    ];
    for (const [name, attempt] of lockedAttempts) {
      let message = '';
      try {
        await attempt();
      } catch (e: any) {
        message = e.message;
      }
      assert(message.includes('đã phát hành'), `${name} bị chặn khi phiếu lương đã phát hành`, message || 'không ném lỗi');
    }
    // Import lại bảng công: bỏ qua NV_001 (đã phát hành), vẫn nhập NV_002
    const reimport = await payrollService.importTimesheet(orgId, superAdminId, {
      month: 5,
      year: 2026,
      rows: [
        { employeeCode: 'NV_001', standardWorkDays: 26, actualWorkDays: 20 },
        { employeeCode: 'NV_002', standardWorkDays: 26, actualWorkDays: 26 }
      ]
    });
    assert(
      reimport.matchedCount === 1 &&
        reimport.unmatchedRows.length === 1 &&
        reimport.unmatchedRows[0].employeeCode === 'NV_001',
      'Import lại bảng công bỏ qua người đã phát hành lương, vẫn nhập người còn lại',
      JSON.stringify(reimport.unmatchedRows)
    );

    const stillThere = await prisma.payrollSlip.findUnique({ where: { id: salarySlip.id } });
    assert(stillThere?.netSalary === BigInt(7000000),'Phiếu lương đã phát hành giữ nguyên 7.000.000đ');

    // Thu hồi phiếu lương => nhân viên không thấy nữa, kế toán sửa lại được
    const revoked = await payrollService.revokeSalaryPeriod(orgId, salaryPeriod.id, superAdminId, 'Nhập sai lương');
    assert(revoked.revokedSlipCount === 1, 'Thu hồi phiếu lương trả về đúng 1 phiếu');
    const mySlipsAfterRevoke = await payrollService.getMySalarySlips(orgId, empAId);
    assert(
      !mySlipsAfterRevoke.some((s: any) => s.id === salarySlip.id),
      'Nhân viên không còn thấy phiếu lương đã thu hồi'
    );
    const fixed = await payrollService.overridePayrollItem(orgId, salarySlip.id, {
      itemId: salarySlip.items[0].id,
      amount: 7500000
    });
    assert(fixed.netSalary === 7500000, 'Sau khi thu hồi, kế toán sửa được khoản lương (7.500.000đ)');
    let revokeTwiceMessage = '';
    try {
      await payrollService.revokeSalaryPeriod(orgId, salaryPeriod.id, superAdminId, 'Thu hồi lần 2');
    } catch (e: any) {
      revokeTwiceMessage = e.message;
    }
    assert(revokeTwiceMessage.includes('Chỉ thu hồi được'), 'Không thu hồi được kỳ chưa phát hành phiếu lương');

    // Bảng công đã phát hành nhưng phiếu lương còn nháp => vẫn sửa được khoản lương
    await payrollService.publishPeriod(orgId, salaryPeriod.id, superAdminId);
    const fixedAfterTimesheet = await payrollService.overridePayrollItem(orgId, salarySlip.id, {
      itemId: salarySlip.items[0].id,
      amount: 7600000
    });
    assert(fixedAfterTimesheet.netSalary === 7600000, 'Bảng công đã phát hành vẫn sửa được khoản khi phiếu lương còn nháp');

  } catch (err) {
    console.error('❌ LỖI TRONG QUÁ TRÌNH KIỂM THỬ:', err);
    failed++;
  } finally {
    console.log('\n🧹 Đang dọn dẹp dữ liệu test khỏi DB dev...');
    try {
      await prisma.payrollItem.deleteMany({
        where: { slip: { organizationId: { in: [orgId, otherOrgId] } } }
      });
      await prisma.payrollStatusHistory.deleteMany({
        where: { period: { organizationId: { in: [orgId, otherOrgId] } } }
      });
      await prisma.payrollSlip.deleteMany({
        where: { organizationId: { in: [orgId, otherOrgId] } }
      });
      await prisma.payrollPeriod.deleteMany({
        where: { organizationId: { in: [orgId, otherOrgId] } }
      });
      await prisma.user.deleteMany({
        where: { organizationId: { in: [orgId, otherOrgId] } }
      });
      await prisma.organization.deleteMany({
        where: { id: { in: [orgId, otherOrgId] } }
      });
      console.log('✨ Đã dọn dẹp sạch sẽ dữ liệu test!');
    } catch (cleanupErr) {
      console.error('⚠️ Lỗi khi dọn dẹp dữ liệu test:', cleanupErr);
    }
    await prisma.$disconnect();
  }

  console.log('\n===============================================================');
  console.log(`📊 TỔNG KẾT KIỂM THỬ: ${passed} PASS, ${failed} FAIL`);
  console.log('===============================================================\n');

  if (failed > 0) process.exit(1);
}

runPayrollTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
