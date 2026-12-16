/** Role codes the server compares against (requireAccounting, payroll, website, scopes, sockets...). */
export const ROLE_CODES = ['SUPER_ADMIN', 'IT', 'ADMIN', 'ACCOUNTANT', 'MANAGER', 'OFFICE', 'EMPLOYEE'];

// The account form stores 'USER' for an employee; the system RBAC row is called 'EMPLOYEE', which checks have always seen.
const norm = (v?: string | null) => (v === 'USER' ? 'EMPLOYEE' : v || '');

/**
 * The account's role code. User.role is written by the account form as a code, while the RBAC role's name is free text
 * the owner may rename ("Kế toán", "Quản trị viên"), so the name is never trusted as a code. The name is used only for
 * old rows whose User.role holds no known code (e.g. 'STAFF'), exactly as before.
 */
export function roleCode(user: { role?: string | null; rbacRole?: { name?: string | null } | null }): string {
  const col = norm(user.role);
  if (ROLE_CODES.includes(col)) return col;
  const name = norm(user.rbacRole?.name);
  if (ROLE_CODES.includes(name)) return name;
  return user.rbacRole?.name || user.role || '';
}
