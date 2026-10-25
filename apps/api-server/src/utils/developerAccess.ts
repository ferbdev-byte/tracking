export function isDeveloper(user: { id: string; role: string; username?: string }): boolean {
  if (process.env.DEV_TOOLS_ENABLED !== 'true' || user.role !== 'IT' || user.username !== 'vongoccuong') return false;
  const ids = (process.env.DEV_USER_IDS || '').split(',').map(id => id.trim()).filter(Boolean);
  return ids.includes(user.id);
}
