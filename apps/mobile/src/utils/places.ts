/**
 * Điểm làm việc (owner 04/11/2026): which work place a position is at, from GET /places (the organization's
 * active geofences). Same rules as the server's timesheet: inside the polygon, or within the circle's radius.
 * Only used on the phone to show a hint; nothing here is sent anywhere.
 */
export interface Place { id: string; name: string; centerLat: number | null; centerLng: number | null; radius: number | null; polygon: [number, number][] | null }

export function metersBetween(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Ray casting on [lng, lat] pairs (GeoJSON order, as the server stores them). */
export function inPolygon(lat: number, lng: number, coords: [number, number][]) {
  let inside = false;
  for (let i = 0, j = coords.length - 1; i < coords.length; j = i++) {
    const [xi, yi] = coords[i], [xj, yj] = coords[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function center(p: Place): [number, number] | null {
  if (p.centerLat != null && p.centerLng != null) return [p.centerLat, p.centerLng];
  if (p.polygon?.length) {
    const pts = p.polygon;
    return [pts.reduce((s, q) => s + q[1], 0) / pts.length, pts.reduce((s, q) => s + q[0], 0) / pts.length];
  }
  return null;
}

export interface PlaceMatch { at: Place | null; nearest: { place: Place; meters: number } | null }
export function placeAt(lat: number, lng: number, places: Place[]): PlaceMatch {
  let nearest: PlaceMatch['nearest'] = null;
  for (const p of places) {
    if (p.polygon && p.polygon.length >= 3 && inPolygon(lat, lng, p.polygon)) return { at: p, nearest: { place: p, meters: 0 } };
    const c = center(p);
    if (!c) continue;
    const m = metersBetween(lat, lng, c[0], c[1]);
    if (!p.polygon && p.radius && m <= p.radius) return { at: p, nearest: { place: p, meters: m } };
    const edge = !p.polygon && p.radius ? Math.max(0, m - p.radius) : m;
    if (!nearest || edge < nearest.meters) nearest = { place: p, meters: edge };
  }
  return { at: null, nearest };
}

export const distanceText = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(Math.round(m / 100) / 10).toLocaleString('vi-VN')} km`);

/** The line shown above "Check-in ảnh"; null = nothing to say (no places configured or no position). */
export function placeLine(match: PlaceMatch | null, accuracy?: number | null): { text: string; tone: 'ok' | 'warn' } | null {
  if (!match || (!match.at && !match.nearest)) return null;
  const rough = accuracy && accuracy > 100 ? ` · GPS sai số ~${Math.round(accuracy)} m` : '';
  if (match.at) return { text: `Đang ở ${match.at.name}${rough}`, tone: 'ok' };
  return { text: `Ngoài điểm làm việc · gần nhất ${match.nearest!.place.name}, ${distanceText(match.nearest!.meters)}${rough}`, tone: 'warn' };
}
