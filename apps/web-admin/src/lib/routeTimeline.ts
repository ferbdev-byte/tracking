export type RoutePoint = [number, number, number, number | null, number | null];
export const ROUTE_GAP_MS = 5 * 60 * 1000;
export function normalizeRoute(points: RoutePoint[]): RoutePoint[] {
  const ordered = points.filter(p => Number.isFinite(p[0]) && Math.abs(p[0]) <= 90 && Number.isFinite(p[1]) && Math.abs(p[1]) <= 180 &&
    !(p[0] === 0 && p[1] === 0) && Number.isFinite(p[2])).slice().sort((a, b) => a[2] - b[2]);
  return ordered.filter((point, index) => index === 0 || point[2] !== ordered[index - 1][2]);
}
export function splitRoute(points: RoutePoint[]): RoutePoint[][] {
  const segments: RoutePoint[][] = [];
  for (const point of points) {
    const last = segments[segments.length - 1];
    if (!last || point[2] - last[last.length - 1][2] >= ROUTE_GAP_MS) segments.push([point]);
    else last.push(point);
  }
  return segments;
}
export function routeIndexAt(points: RoutePoint[], time: number): number {
  let low = 0, high = points.length;
  while (low < high) { const mid = (low + high) >>> 1; if (points[mid][2] <= time) low = mid + 1; else high = mid; }
  return Math.max(0, low - 1);
}
export function advanceRouteTime(points: RoutePoint[], time: number, elapsed: number): number {
  if (!points.length) return 0;
  const target = Math.min(points[points.length - 1][2], time + elapsed);
  const index = routeIndexAt(points, target), next = points[index + 1];
  return next && next[2] - points[index][2] >= ROUTE_GAP_MS && target > points[index][2] ? next[2] : target;
}
export const routeTimeLabel = (time: number) => new Date(time).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
