let generation = 0;
let allowed = false;
let userId: string | null = null;
const listeners = new Set<() => void>();
const requests = new Set<AbortController>();
export const getDeveloperAccess = () => allowed;
export const getDeveloperGeneration = () => generation;
export const getDeveloperUserId = () => userId;
export function subscribeDeveloperAccess(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function resetDeveloperAccess() {
  generation++; allowed = false; userId = null;
  requests.forEach(controller => controller.abort()); requests.clear();
  listeners.forEach(listener => listener());
}
export function applyDeveloperUser(user: { id?: string; username?: unknown; role?: unknown; isDeveloper?: unknown }, expectedGeneration: number) {
  if (generation !== expectedGeneration) return;
  allowed = user.isDeveloper === true && !!user.id && user.username === 'vongoccuong' && user.role === 'IT'; userId = user.id || null;
  if (!allowed) { requests.forEach(controller => controller.abort()); requests.clear(); }
  listeners.forEach(listener => listener());
}
export function registerDeveloperRequest(controller: AbortController) {
  requests.add(controller); return () => { requests.delete(controller); };
}
