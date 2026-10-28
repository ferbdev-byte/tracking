export function employeeCodeChanges(users: { id: string; employeeCode: string | null }[]) {
  const seen = new Set<string>();
  const changes: { id: string; before: string; after: string }[] = [];
  for (const user of users) {
    if (!user.employeeCode) continue;
    const normalized = user.employeeCode.trim().toUpperCase();
    if (!normalized || seen.has(normalized)) throw new Error('EMPLOYEE_CODE_COLLISION');
    seen.add(normalized);
    if (normalized !== user.employeeCode) changes.push({ id: user.id, before: user.employeeCode, after: normalized });
  }
  return changes;
}
