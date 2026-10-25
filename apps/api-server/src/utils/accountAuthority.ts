/** Account administration must not grant control over a more privileged role. */
export function canManageAccountRole(actorRole: string, targetRole: string): boolean {
  if (actorRole === 'IT') return true;
  if (targetRole === 'IT') return false;
  if (targetRole === 'SUPER_ADMIN') return actorRole === 'SUPER_ADMIN';
  return true;
}
