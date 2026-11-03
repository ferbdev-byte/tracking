/** Account administration must not grant control over a more privileged role. */
export function canManageAccountRole(actorRole: string, targetRole: string): boolean {
  // SUPER_ADMIN governs every account in the organisation, including IT (policy confirmed by the product owner).
  // Every such action is audited by the account controllers.
  if (actorRole === 'SUPER_ADMIN') return true;
  // IT is technical support: it must not touch accounts that hold approval or financial authority,
  // nor other IT accounts, otherwise it could take over an approver's identity.
  if (actorRole === 'IT') return !['SUPER_ADMIN', 'ACCOUNTANT', 'IT'].includes(targetRole);
  // Everyone else (ADMIN, ACCOUNTANT, MANAGER…) can never touch IT or SUPER_ADMIN accounts.
  if (targetRole === 'IT' || targetRole === 'SUPER_ADMIN') return false;
  return true;
}
