/**
 * Helper dùng chung để chuẩn hóa và ẩn thông tin công việc của nhân viên
 * khi user có cờ hideJobInfo = true (áp dụng cho mọi viewer kể cả ADMIN / SUPER_ADMIN).
 */
export function sanitizeUserForViewer<T extends Record<string, any>>(user: T | null | undefined): T | null | undefined {
  if (!user) return user;

  const employeeCode = user.employeeCode ? String(user.employeeCode).trim().toUpperCase() : user.employeeCode;

  if (user.hideJobInfo) {
    return {
      ...user,
      employeeCode,
      position: null,
      department: null,
      departmentId: null,
      departmentName: null,
      team: null,
      teamId: null,
      teamName: null,
      orgDepartment: null,
      managerAssignments: Array.isArray(user.managerAssignments) ? [] : user.managerAssignments ? null : undefined,
      attendanceExemptNote: null,
    };
  }

  if (user.employeeCode !== employeeCode) {
    return {
      ...user,
      employeeCode,
    };
  }

  return user;
}

export function sanitizeUsersForViewer<T extends Record<string, any>>(users: T[]): T[] {
  if (!Array.isArray(users)) return users;
  return users.map(u => sanitizeUserForViewer(u)!);
}
