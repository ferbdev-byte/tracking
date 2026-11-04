let generation = 0;
let allowed = false;
const listeners = new Set<() => void>();
export const getDeveloperAccess = () => allowed;
export const getDeveloperGeneration = () => generation;
export function subscribeDeveloperAccess(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function resetDeveloperAccess() { generation++; allowed = false; listeners.forEach(listener => listener()); }
export function applyDeveloperAccess(value: unknown, expectedGeneration: number) {
  if (generation !== expectedGeneration) return;
  allowed = value === true; listeners.forEach(listener => listener());
}
