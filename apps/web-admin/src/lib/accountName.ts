// GET /admin/accounts returns `fullName`; GET /admin/employees returns `name`. Accept both so a page never falls back to the id.
export function accountDisplayName(account: { fullName?: string | null; name?: string | null; username?: string | null } | null | undefined): string {
  return (account?.fullName || '').trim() || (account?.name || '').trim() || (account?.username || '').trim();
}
