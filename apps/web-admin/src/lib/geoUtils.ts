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

// ============================================================================
// Coordinate conversion and validation utilities for MapLibre GL & Leaflet
// Standard convention:
// - Leaflet: [latitude, longitude]
// - MapLibre / GeoJSON: [longitude, latitude]
// ============================================================================

export type LatLngTuple = [number, number]; // [latitude, longitude]
export type LngLatTuple = [number, number]; // [longitude, latitude]
export type LngLatBounds = [[number, number], [number, number]]; // [[minLng, minLat], [maxLng, maxLat]]

/**
 * Validates whether a value is a finite number
 */
function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && !Number.isNaN(val);
}

/**
 * Validates whether a latitude is within the physical earth bounds [-90, 90]
 */
export function isValidLatitude(lat: number): boolean {
  return isFiniteNumber(lat) && lat >= -90 && lat <= 90;
}

/**
 * Validates whether a longitude is within the physical earth bounds [-180, 180]
 */
export function isValidLongitude(lng: number): boolean {
  return isFiniteNumber(lng) && lng >= -180 && lng <= 180;
}

/**
 * Converts a Leaflet-style [latitude, longitude] coordinate pair into a MapLibre/GeoJSON-style [longitude, latitude].
 * Returns null if the input is invalid, null/undefined, contains NaN/Infinity, or exceeds physical earth bounds.
 *
 * @param latLng [latitude, longitude] pair
 * @returns [longitude, latitude] tuple or null if invalid
 */
export function toLngLat(
  latLng: [number | null | undefined, number | null | undefined] | null | undefined
): LngLatTuple | null {
  if (!latLng || !Array.isArray(latLng) || latLng.length < 2) {
    return null;
  }

  const [lat, lng] = latLng;

  if (!isFiniteNumber(lat) || !isFiniteNumber(lng)) {
    return null;
  }

  // Validate bounds
  if (!isValidLatitude(lat) || !isValidLongitude(lng)) {
    return null;
  }

  return [lng, lat];
}

/**
 * Converts a MapLibre-style [longitude, latitude] back into a Leaflet-style [latitude, longitude].
 */
export function toLatLng(
  lngLat: [number | null | undefined, number | null | undefined] | null | undefined
): LatLngTuple | null {
  if (!lngLat || !Array.isArray(lngLat) || lngLat.length < 2) {
    return null;
  }

  const [lng, lat] = lngLat;

  if (!isFiniteNumber(lat) || !isFiniteNumber(lng)) {
    return null;
  }

  if (!isValidLatitude(lat) || !isValidLongitude(lng)) {
    return null;
  }

  return [lat, lng];
}

/**
 * Calculates a bounding box [[minLng, minLat], [maxLng, maxLat]] from an array of [lng, lat] coordinates.
 * Returns null if there are no valid coordinates.
 */
export function calculateLngLatBounds(
  coordinates: LngLatTuple[]
): LngLatBounds | null {
  if (!coordinates || coordinates.length === 0) {
    return null;
  }

  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let validCount = 0;

  for (const [lng, lat] of coordinates) {
    if (isFiniteNumber(lng) && isFiniteNumber(lat) && isValidLongitude(lng) && isValidLatitude(lat)) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      validCount++;
    }
  }

  if (validCount === 0) {
    return null;
  }

  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

/**
 * Calculates cumulative distance array along an array of [longitude, latitude] coordinates.
 * Uses the exact equirectangular formula matching MapRoute.measureRoute in map.tsx.
 * Handles: empty, single point, identical points (standing still), and invalid numbers.
 *
 * @param coordinates Array of [lng, lat] tuples
 * @returns { cumulative: number[], total: number }
 */
export function calculateCumulativeDistances(
  coordinates: (LngLatTuple | null | undefined)[] | null | undefined
): { cumulative: number[]; total: number } {
  if (!coordinates || !Array.isArray(coordinates) || coordinates.length === 0) {
    return { cumulative: [], total: 0 };
  }

  const cumulative: number[] = [];
  let total = 0;
  let lastValid: LngLatTuple | null = null;

  for (let i = 0; i < coordinates.length; i++) {
    const pt = coordinates[i];
    const isValid =
      pt &&
      Array.isArray(pt) &&
      pt.length >= 2 &&
      isValidLongitude(pt[0]) &&
      isValidLatitude(pt[1]);

    if (!isValid) {
      cumulative.push(total);
      continue;
    }

    if (lastValid !== null) {
      const [lng1, lat1] = lastValid;
      const [lng2, lat2] = pt;
      const midLat = ((lat1 + lat2) / 2) * (Math.PI / 180);
      const dist = Math.hypot((lng2 - lng1) * Math.cos(midLat), lat2 - lat1);
      total += dist;
    }

    cumulative.push(total);
    lastValid = pt as LngLatTuple;
  }

  return { cumulative, total };
}

/**
 * Converts a segment vertex index into a distance-based fraction [0, 1] along the route.
 * Handles edge cases: total === 0 (standing still/identical points), out of bounds index, empty coordinates.
 *
 * @param index Current route vertex index
 * @param cumulative Array of cumulative distances from calculateCumulativeDistances
 * @param total Total distance of the route
 * @returns Fraction strictly clamped between 0 and 1
 */
export function indexToDistanceFraction(
  index: number,
  cumulative: number[],
  total: number
): number {
  if (!cumulative || cumulative.length === 0 || total <= 0) {
    return 0;
  }
  if (!Number.isFinite(index) || index <= 0) {
    return 0;
  }
  if (index >= cumulative.length - 1) {
    return 1;
  }

  const dist = cumulative[index];
  if (!Number.isFinite(dist) || dist <= 0) {
    return 0;
  }

  const fraction = dist / total;
  return Math.min(1, Math.max(0, fraction));
}

/**
 * Converts internal Geofence definitions (polygons) into standard GeoJSON FeatureCollection
 * for rendering with MapGeoJSON in MapLibre GL.
 */
export function geofencesToGeoJson(
  geofences: Geofence[] | null | undefined
): GeoJSON.FeatureCollection {
  if (!geofences || !Array.isArray(geofences) || geofences.length === 0) {
    return { type: 'FeatureCollection', features: [] };
  }

  const features: GeoJSON.Feature[] = [];

  for (const gf of geofences) {
    if (gf.isActive === false) continue;

    if (gf.polygon) {
      let rawCoords: any = gf.polygon;
      if (rawCoords.coordinates && Array.isArray(rawCoords.coordinates[0])) {
        rawCoords = rawCoords.coordinates[0];
      }

      if (Array.isArray(rawCoords) && rawCoords.length >= 3) {
        const ring: [number, number][] = [];
        for (const pt of rawCoords) {
          if (!pt || !Array.isArray(pt) || pt.length < 2) continue;
          const [a, b] = pt;
          if (isValidLatitude(a) && isValidLongitude(b)) {
            ring.push([b, a]); // [lat, lng] -> [lng, lat]
          } else if (isValidLongitude(a) && isValidLatitude(b)) {
            ring.push([a, b]);
          }
        }

        if (ring.length >= 3) {
          const first = ring[0];
          const last = ring[ring.length - 1];
          if (first[0] !== last[0] || first[1] !== last[1]) {
            ring.push([first[0], first[1]]);
          }

          features.push({
            type: 'Feature',
            id: gf.id,
            properties: {
              id: gf.id,
              name: gf.name || 'Geofence',
              description: gf.description || '',
            },
            geometry: {
              type: 'Polygon',
              coordinates: [ring],
            },
          });
        }
      }
    }
  }

  return { type: 'FeatureCollection', features };
}


