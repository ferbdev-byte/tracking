// calculate actual GPS distance using Haversine formula
export function calculateGpsDistance(locations: {latitude: number, longitude: number}[]): number {
  if (!locations || locations.length < 2) return 0;

  const toRad = (val: number) => val * Math.PI / 180;
  let totalDistance = 0;

  for (let i = 0; i < locations.length - 1; i++) {
    const lat1 = locations[i].latitude;
    const lon1 = locations[i].longitude;
    const lat2 = locations[i + 1].latitude;
    const lon2 = locations[i + 1].longitude;

    if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) continue;

    const R = 6371; // km
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const d = R * c;
    
    // Only add if reasonable (e.g. less than 10km between 2 points in 10s to avoid crazy jumps)
    // Actually, we'll just sum it all up for now unless we need extreme outlier filtering
    if (d < 50) { // filter out completely invalid jumps > 50km
      totalDistance += d;
    }
  }

  return totalDistance;
}
