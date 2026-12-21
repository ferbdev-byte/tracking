/**
 * Helper dùng chung để chuẩn hóa và xử lý dữ liệu nhân viên trước khi trả về client:
 * 1. Chuẩn hóa employeeCode luôn viết hoa.
 * 2. Nếu user có hideAttendanceMode = true, bỏ ghi chú miễn chấm công (attendanceExemptNote) khỏi response
 *    cho mọi người xem (kể cả ADMIN / SUPER_ADMIN). attendanceMode được GIỮ (B179): app và web cần nó để
 *    không nhắc, không cảnh báo người miễn chấm công; nhãn trên màn hình vẫn ẩn theo hideAttendanceMode.
 * 3. Mọi thông tin công việc khác (phòng ban, chức vụ, đội nhóm...) GIỮ NGUYÊN như bình thường.
 */
export function sanitizeUserForViewer<T extends Record<string, any>>(user: T | null | undefined): T | null | undefined {
  if (!user) return user;

  const employeeCode = user.employeeCode ? String(user.employeeCode).trim().toUpperCase() : user.employeeCode;

  const result: any = {
    ...user,
    ...(employeeCode !== user.employeeCode ? { employeeCode } : {})
  };

  if (result.hideAttendanceMode) delete result.attendanceExemptNote;

  return result;
}

export function sanitizeUsersForViewer<T extends Record<string, any>>(users: T[]): T[] {
  if (!Array.isArray(users)) return users;
  return users.map(u => sanitizeUserForViewer(u)!);
}
