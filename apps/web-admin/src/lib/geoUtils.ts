export interface Geofence {
  id: string;
  name: string;
  description?: string | null;
  polygon?: any;
  radius?: number | null;
  centerLat?: number | null;
  centerLng?: number | null;
  isActive?: boolean;
}

/**
 * Ray-casting algorithm to check if a point is inside a polygon.
 * Expects polygonCoords as GeoJSON [[lng, lat], ...]
 */
export function isPointInPolygon(
  latitude: number,
  longitude: number,
  polygonCoords: [number, number][]
): boolean {
  if (!polygonCoords || polygonCoords.length < 3) return false;
  let isInside = false;
  const ptX = longitude;
  const ptY = latitude;

  for (let i = 0, j = polygonCoords.length - 1; i < polygonCoords.length; j = i++) {
    const xi = polygonCoords[i][0];
    const yi = polygonCoords[i][1];
    const xj = polygonCoords[j][0];
    const yj = polygonCoords[j][1];

    const intersect =
      yi > ptY !== yj > ptY &&
      ptX < ((xj - xi) * (ptY - yi)) / (yj - yi) + xi;
    if (intersect) isInside = !isInside;
  }

  return isInside;
}

/**
 * Great-circle distance between two coordinates in meters
 */
export function getDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Find matching geofence for given point
 */
export function findGeofenceForPoint(
  lat: number | null | undefined,
  lng: number | null | undefined,
  geofences: Geofence[]
): Geofence | null {
  if (lat == null || lng == null || isNaN(lat) || isNaN(lng)) return null;
  if (!geofences || geofences.length === 0) return null;

  for (const fence of geofences) {
    if (fence.isActive === false) continue;

    // 1. Check polygon
    if (fence.polygon) {
      const coords =
        fence.polygon.coordinates?.[0] ||
        (Array.isArray(fence.polygon) && Array.isArray(fence.polygon[0])
          ? fence.polygon[0]
          : fence.polygon);

      if (Array.isArray(coords) && coords.length >= 3) {
        if (isPointInPolygon(lat, lng, coords)) {
          return fence;
        }
      }
    }

    // 2. Check circle
    if (fence.centerLat != null && fence.centerLng != null && fence.radius) {
      const dist = getDistanceMeters(lat, lng, fence.centerLat, fence.centerLng);
      if (dist <= fence.radius) {
        return fence;
      }
    }
  }

  return null;
}

/**
 * Get display name for point coordinates
 */
export function getPointNameForCoordinates(
  lat: number | null | undefined,
  lng: number | null | undefined,
  geofences: Geofence[]
): string {
  if (lat == null || lng == null || isNaN(lat) || isNaN(lng) || (lat === 0 && lng === 0)) {
    return 'Chưa xác định';
  }
  const match = findGeofenceForPoint(lat, lng, geofences);
  if (match) return match.name;
  return 'Ngoài điểm';
}
