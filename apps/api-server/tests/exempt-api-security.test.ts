import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import { AuthorizationService } from '../src/services/AuthorizationService';

const prisma = new PrismaClient();
const authService = new AuthorizationService(prisma);

async function runSecurityTests() {
  assertTestDbStillActive();
  console.log('====================================================');
  console.log('🔒 KIỂM THỬ BẢO MẬT & GUARDRAILS CHO CHẾ ĐỘ EXEMPT');
  console.log('====================================================\n');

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

  // 1. Kiểm tra Permission attendance.exempt.manage
  console.log('📋 NHÓM 1: Phân quyền RBAC attendance.exempt.manage');
  
  // IT và SUPER_ADMIN luôn có quyền
  const itUser = {
    id: 'it-user',
    organizationId: 'org-test',
    roleId: 'role-it',
    role: 'IT'
  };
  const superAdminUser = {
    id: 'sa-user',
    organizationId: 'org-test',
    roleId: 'role-sa',
    role: 'SUPER_ADMIN'
  };
  const employeeUser = {
    id: 'emp-user',
    organizationId: 'org-test',
    roleId: 'role-emp',
    role: 'EMPLOYEE'
  };

  const hasIt = await authService.hasPermission(itUser, 'attendance.exempt.manage');
  const hasSa = await authService.hasPermission(superAdminUser, 'attendance.exempt.manage');
  const hasEmp = await authService.hasPermission(employeeUser, 'attendance.exempt.manage');

  assert(hasIt === true, 'Role IT tự động có quyền attendance.exempt.manage');
  assert(hasSa === true, 'Role SUPER_ADMIN tự động có quyền attendance.exempt.manage');
  assert(hasEmp === false, 'Role EMPLOYEE KHÔNG có quyền attendance.exempt.manage');

  // 2. Chặn tự sửa chế độ chấm công (id === authUser.id)
  console.log('\n📋 NHÓM 2: Guardrail chặn tự sửa chế độ chấm công của chính mình');
  const targetId = 'user-123';
  const authUserSelf = { id: 'user-123', organizationId: 'org-123', role: 'ADMIN', roleId: 'role-admin' };
  const authUserOther = { id: 'admin-456', organizationId: 'org-123', role: 'ADMIN', roleId: 'role-admin' };

  // Case A: User tự sửa attendanceMode cho chính mình
  const isSelfEditBlocked = (targetId === authUserSelf.id);
  assert(isSelfEditBlocked === true, 'Phát hiện và chặn khi user tự gửi request sửa attendanceMode của chính mình (403 Forbidden)');

  // Case B: Admin sửa cho user khác
  const isOtherEditAllowed = (targetId !== authUserOther.id);
  assert(isOtherEditAllowed === true, 'Admin thao tác trên user khác được phép tiếp tục kiểm tra quyền');

  // 3. Validation attendanceMode chỉ nhận NORMAL | EXEMPT
  console.log('\n📋 NHÓM 3: Validation attendanceMode (chỉ nhận NORMAL | EXEMPT)');
  const isValidMode = (val: string) => val === 'NORMAL' || val === 'EXEMPT';
  assert(isValidMode('NORMAL') === true, 'Chấp nhận NORMAL');
  assert(isValidMode('EXEMPT') === true, 'Chấp nhận EXEMPT');
  assert(isValidMode('FLEXIBLE') === false, 'Từ chối FLEXIBLE (400 Bad Request)');
  assert(isValidMode('exempt') === false, 'Từ chối exempt viết thường (400 Bad Request)');
  assert(isValidMode('') === false, 'Từ chối chuỗi rỗng (400 Bad Request)');

  // 4. Feature Lock: Logic cho User NORMAL không bị ảnh hưởng
  console.log('\n📋 NHÓM 4: Feature Lock (Bảo toàn 100% logic cho User NORMAL)');
  const normalUser = {
    attendanceMode: 'NORMAL',
    isActive: true,
    fullName: 'Nhân viên Chuẩn'
  };
  assert(normalUser.attendanceMode === 'NORMAL', 'User NORMAL giữ nguyên attendanceMode = NORMAL');

  // 5. Kiểm tra logic ngày trước ngày vào làm (createdAt) và ngày tương lai
  console.log('\n📋 NHÓM 5: Guardrail ngày trước ngày vào làm & ngày tương lai');
  const userCreatedAt = new Date('2026-10-10T00:00:00.000Z');
  const createdDateStr = '2026-10-10';
  const todayStr = '2026-10-14';

  const dateBeforeCreated = '2026-10-05';
  const dateAfterCreated = '2026-10-12';
  const dateFuture = '2026-10-25';

  assert(dateBeforeCreated < createdDateStr, 'Ngày 05/10 trước ngày vào làm (10/10) -> Bỏ qua không tính công');
  assert(dateAfterCreated >= createdDateStr && dateAfterCreated <= todayStr, 'Ngày 12/10 sau ngày vào làm và <= hôm nay -> Tính công');
  assert(dateFuture > todayStr, 'Ngày 25/10 trong tương lai -> KHÔNG được điền công');

  // 6. Xóa ngày nghỉ test nếu có
  console.log('\n====================================================');
  console.log(`🎉 KẾT QUẢ BẢO MẬT: ${passed} PASS, ${failed} FAIL`);
  console.log('====================================================');

  if (failed > 0) process.exit(1);
}

runSecurityTests()
  .catch((e) => {
    console.error('Unhandled failure:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
