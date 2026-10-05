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
