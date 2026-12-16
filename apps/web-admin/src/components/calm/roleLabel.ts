/** Tên vai trò hiển thị trên khung (header, rail). Mã vai trò giữ nguyên trong dữ liệu, quyền và màn Tài khoản. */
export const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Quản trị cấp cao',
  ADMIN: 'Quản trị viên',
  MANAGER: 'Quản lý',
  ACCOUNTANT: 'Kế toán',
  OFFICE: 'Văn phòng',
  IT: 'Kỹ thuật (IT)',
  USER: 'Nhân viên',
  EMPLOYEE: 'Nhân viên',
};

export function roleLabel(role: string | null | undefined): string {
  if (!role) return '';
  return ROLE_LABELS[role] ?? role;
}
