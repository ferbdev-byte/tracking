import assert from 'node:assert/strict';
import { canViewPayroll, canPreparePayroll, canManagePayroll } from '../src/lib/auth';
// Ranh giới vai trò lương (lib/auth.ts hôm nay, khớp backend requirePayrollOrAccountant / requirePayrollAdmin
// và parity 00-RBAC-CROSS-CHECK §4.5): chỉ ACCOUNTANT + SUPER_ADMIN lập lương; IT bị loại cả FE lẫn BE;
// hành động phá hủy / phát hành bảng công chỉ SUPER_ADMIN. Trước đây test kỳ vọng IT được phép — kỳ vọng cũ
// đã lỗi thời so với auth.ts, test được sửa để khớp hành vi hiện tại (không đổi lib/auth.ts).
for (const role of ['ACCOUNTANT', 'SUPER_ADMIN']) {
  assert.equal(canViewPayroll(role), true);
  assert.equal(canPreparePayroll(role), true);
  assert.equal(canManagePayroll(role), role === 'SUPER_ADMIN');
}
for (const role of ['IT', 'ADMIN', 'MANAGER', 'USER', 'EMPLOYEE', '', undefined]) {
  assert.equal(canViewPayroll(role), false, `canViewPayroll(${role})`);
  assert.equal(canPreparePayroll(role), false, `canPreparePayroll(${role})`);
  assert.equal(canManagePayroll(role), false, `canManagePayroll(${role})`);
}
console.log('PASS: finance roles (ACCOUNTANT, SUPER_ADMIN) prepare payroll; IT excluded; destructive period controls remain SUPER_ADMIN-only');
