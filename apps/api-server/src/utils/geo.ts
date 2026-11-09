/**
 * Ray-casting algorithm to check if a point is inside a polygon.
 * @param latitude The latitude of the point
 * @param longitude The longitude of the point
 * @param polygonCoords Array of [longitude, latitude] coordinates representing the polygon
 */
export function isPointInPolygon(latitude: number, longitude: number, polygonCoords: [number, number][]): boolean {
  let isInside = false;
  const ptX = longitude;
  const ptY = latitude;
  
  for (let i = 0, j = polygonCoords.length - 1; i < polygonCoords.length; j = i++) {
    const xi = polygonCoords[i][0], yi = polygonCoords[i][1];
    const xj = polygonCoords[j][0], yj = polygonCoords[j][1];
    
    const intersect = ((yi > ptY) !== (yj > ptY))
        && (ptX < (xj - xi) * (ptY - yi) / (yj - yi) + xi);
    if (intersect) isInside = !isInside;
  }

  return isInside;
}

/** Great-circle (haversine) distance between two points, in metres. */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * True when the point is inside the geofence: its GeoJSON polygon, or its circle (centre + radius in metres).
 * Same rule as the web (geoUtils.findGeofenceForPoint) and the timesheet place names.
 */
export function isPointInGeofence(
  latitude: number,
  longitude: number,
  fence: { polygon?: unknown; centerLat?: number | null; centerLng?: number | null; radius?: number | null }
): boolean {
  const coords = (fence.polygon as any)?.coordinates?.[0];
  if (Array.isArray(coords) && isPointInPolygon(latitude, longitude, coords)) return true;
  return fence.centerLat != null && fence.centerLng != null && !!fence.radius
    && distanceMeters(latitude, longitude, fence.centerLat, fence.centerLng) <= fence.radius;
}
