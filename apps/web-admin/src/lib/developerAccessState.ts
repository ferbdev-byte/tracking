let generation = 0;
let allowed = false;
// false until the server has answered for this account: the route guard says "checking" instead of "no access" meanwhile
let checked = false;
const listeners = new Set<() => void>();
export const getDeveloperAccess = () => allowed;
export const getDeveloperChecked = () => checked;
export const getDeveloperGeneration = () => generation;
export function subscribeDeveloperAccess(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function resetDeveloperAccess() { generation++; allowed = false; checked = false; listeners.forEach(listener => listener()); }
export function applyDeveloperAccess(value: unknown, expectedGeneration: number) {
  if (generation !== expectedGeneration) return;
  allowed = value === true; checked = true; listeners.forEach(listener => listener());
}
