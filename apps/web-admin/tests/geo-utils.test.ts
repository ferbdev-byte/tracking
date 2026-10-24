import assert from 'assert';
import {
  toLngLat,
  toLatLng,
  isValidLatitude,
  isValidLongitude,
  calculateLngLatBounds,
  calculateCumulativeDistances,
  indexToDistanceFraction,
} from '../src/lib/geoUtils';

console.log('=== RUNNING GEO UTILS TESTS (MAPLIBRE / LEAFLET COORDINATES) ===\n');

// 1. Basic Inversion Test ([lat, lng] -> [lng, lat])
console.log('--- 1. Basic Inversion [lat, lng] -> [lng, lat] ---');
{
  // Hanoi coordinates: Lat 21.0285, Lng 105.8542
  const hanoiLatLng: [number, number] = [21.0285, 105.8542];
  const result = toLngLat(hanoiLatLng);
  assert.notStrictEqual(result, null);
  assert.strictEqual(result![0], 105.8542); // Longitude first
  assert.strictEqual(result![1], 21.0285);  // Latitude second

  // Reverse conversion
  const reversed = toLatLng(result);
  assert.notStrictEqual(reversed, null);
  assert.strictEqual(reversed![0], 21.0285);
  assert.strictEqual(reversed![1], 105.8542);

  // Negative coordinates (Sydney: Lat -33.8688, Lng 151.2093)
  const sydneyLatLng: [number, number] = [-33.8688, 151.2093];
  const sydneyResult = toLngLat(sydneyLatLng);
  assert.deepStrictEqual(sydneyResult, [151.2093, -33.8688]);

  console.log('✅ PASS: Basic coordinate inversion and reverse');
}

// 2. Physical Earth Boundary Tests
console.log('\n--- 2. Physical Earth Boundary Tests ---');
{
  // Exact boundaries (Equator, Prime Meridian, Poles, Antimeridian)
  assert.deepStrictEqual(toLngLat([0, 0]), [0, 0]);
  assert.deepStrictEqual(toLngLat([90, 180]), [180, 90]);
  assert.deepStrictEqual(toLngLat([-90, -180]), [-180, -90]);
  assert.deepStrictEqual(toLngLat([90, -180]), [-180, 90]);
  assert.deepStrictEqual(toLngLat([-90, 180]), [180, -90]);

  // Out of bounds: Lat > 90 or < -90
  assert.strictEqual(toLngLat([90.0001, 105.0]), null);
  assert.strictEqual(toLngLat([-90.0001, 105.0]), null);
  assert.strictEqual(toLngLat([120, 50]), null);

  // Out of bounds: Lng > 180 or < -180
  assert.strictEqual(toLngLat([21.0, 180.0001]), null);
  assert.strictEqual(toLngLat([21.0, -180.0001]), null);
  assert.strictEqual(toLngLat([21.0, 200]), null);

  console.log('✅ PASS: Boundary coordinates & out-of-bound rejections');
}

// 3. Null, NaN, Infinity & Malformed Input Handling
console.log('\n--- 3. Null, NaN, Infinity & Malformed Input ---');
{
  assert.strictEqual(toLngLat(null), null);
  assert.strictEqual(toLngLat(undefined), null);
  assert.strictEqual(toLngLat([] as any), null);
  assert.strictEqual(toLngLat([21.0] as any), null);

  // NaN values
  assert.strictEqual(toLngLat([NaN, 105.0]), null);
  assert.strictEqual(toLngLat([21.0, NaN]), null);
  assert.strictEqual(toLngLat([NaN, NaN]), null);

  // Infinite values
  assert.strictEqual(toLngLat([Infinity, 105.0]), null);
  assert.strictEqual(toLngLat([21.0, -Infinity]), null);

  // Null inside tuple
  assert.strictEqual(toLngLat([null as any, 105.0]), null);
  assert.strictEqual(toLngLat([21.0, undefined as any]), null);

  console.log('✅ PASS: Robust handling of NaN, Infinity, null, undefined, malformed inputs');
}

// 4. Calculate Bounding Box (fitBounds helper)
console.log('\n--- 4. calculateLngLatBounds for MapLibre fitBounds ---');
{
  assert.strictEqual(calculateLngLatBounds([]), null);

  const coords: [number, number][] = [
    [105.8500, 21.0200],
    [105.8600, 21.0300],
    [105.8400, 21.0100],
  ];

  const bounds = calculateLngLatBounds(coords);
  assert.notStrictEqual(bounds, null);
  // [[minLng, minLat], [maxLng, maxLat]]
  assert.strictEqual(bounds![0][0], 105.8400); // minLng
  assert.strictEqual(bounds![0][1], 21.0100);  // minLat
  assert.strictEqual(bounds![1][0], 105.8600); // maxLng
  assert.strictEqual(bounds![1][1], 21.0300);  // maxLat

  console.log('✅ PASS: calculateLngLatBounds accurate min/max calculations');
}

// 5. Cumulative Distance & Replay Fraction Tests
console.log('\n--- 5. Cumulative Distance & Index-to-Fraction Conversion ---');
{
  // 5.1 Empty and Single Point
  const emptyRes = calculateCumulativeDistances([]);
  assert.deepStrictEqual(emptyRes.cumulative, []);
  assert.strictEqual(emptyRes.total, 0);
  assert.strictEqual(indexToDistanceFraction(0, emptyRes.cumulative, emptyRes.total), 0);

  const singleRes = calculateCumulativeDistances([[105.85, 21.02]]);
  assert.deepStrictEqual(singleRes.cumulative, [0]);
  assert.strictEqual(singleRes.total, 0);
  assert.strictEqual(indexToDistanceFraction(0, singleRes.cumulative, singleRes.total), 0);

  // 5.2 Two points
  const twoPoints: [number, number][] = [
    [105.80, 21.00],
    [105.80, 21.10], // Moved north 0.1 degree
  ];
  const twoRes = calculateCumulativeDistances(twoPoints);
  assert.strictEqual(twoRes.cumulative.length, 2);
  assert.strictEqual(twoRes.cumulative[0], 0);
  assert.ok(twoRes.total > 0);
  assert.strictEqual(twoRes.cumulative[1], twoRes.total);

  assert.strictEqual(indexToDistanceFraction(0, twoRes.cumulative, twoRes.total), 0);
  assert.strictEqual(indexToDistanceFraction(1, twoRes.cumulative, twoRes.total), 1);
  assert.strictEqual(indexToDistanceFraction(-1, twoRes.cumulative, twoRes.total), 0); // Out of bounds negative
  assert.strictEqual(indexToDistanceFraction(99, twoRes.cumulative, twoRes.total), 1); // Out of bounds positive

  // 5.3 Completely Identical Points (Standing still entire shift)
  const stillPoints: [number, number][] = [
    [105.85, 21.02],
    [105.85, 21.02],
    [105.85, 21.02],
    [105.85, 21.02],
  ];
  const stillRes = calculateCumulativeDistances(stillPoints);
  assert.strictEqual(stillRes.total, 0);
  assert.deepStrictEqual(stillRes.cumulative, [0, 0, 0, 0]);
  // When total is 0, fraction must safely return 0 without NaN or DivisionByZero
  assert.strictEqual(indexToDistanceFraction(0, stillRes.cumulative, stillRes.total), 0);
  assert.strictEqual(indexToDistanceFraction(2, stillRes.cumulative, stillRes.total), 0);
  assert.strictEqual(indexToDistanceFraction(3, stillRes.cumulative, stillRes.total), 0);

  // 5.4 Standing still at start, moving in middle, standing still at end
  // Segment A: (0,0) to (0,0) [0m]
  // Segment B: (0,0) to (0,1) [1 unit]
  // Segment C: (0,1) to (0,1) [0m]
  const mixedPoints: [number, number][] = [
    [105.0, 20.0], // 0: Start
    [105.0, 20.0], // 1: Still
    [105.0, 21.0], // 2: Moved
    [105.0, 21.0], // 3: Still
  ];
  const mixedRes = calculateCumulativeDistances(mixedPoints);
  assert.strictEqual(mixedRes.cumulative[0], 0);
  assert.strictEqual(mixedRes.cumulative[1], 0); // Still at 0
  assert.ok(mixedRes.cumulative[2] > 0);
  assert.strictEqual(mixedRes.cumulative[3], mixedRes.cumulative[2]); // Still at destination

  assert.strictEqual(indexToDistanceFraction(0, mixedRes.cumulative, mixedRes.total), 0);
  assert.strictEqual(indexToDistanceFraction(1, mixedRes.cumulative, mixedRes.total), 0); // Still at start!
  assert.strictEqual(indexToDistanceFraction(2, mixedRes.cumulative, mixedRes.total), 1); // Reached destination
  assert.strictEqual(indexToDistanceFraction(3, mixedRes.cumulative, mixedRes.total), 1); // Still at destination

  // 5.5 Handling null, undefined, NaN elements in coordinate array
  const dirtyPoints = [
    [105.0, 20.0],
    null,
    [NaN, 20.0],
    [105.0, 21.0],
  ] as any;
  const dirtyRes = calculateCumulativeDistances(dirtyPoints);
  assert.strictEqual(dirtyRes.cumulative.length, 4);
  assert.ok(!isNaN(dirtyRes.total));
  assert.ok(dirtyRes.total > 0);

  console.log('✅ PASS: calculateCumulativeDistances and indexToDistanceFraction passed all edge cases (null, NaN, standing still, overlap, 1-2 points)');
}

// 6. Verification: Route with null/NaN in the middle aligns 1:1 with filtered points
console.log('\n--- 6. Null/NaN in Middle: Verify Filtered Route Fraction Alignment ---');
{
  // Raw GPS route points with null/corrupted points in between
  const rawGpsPoints: (([number, number, number, number | null, number | null]) | null | undefined)[] = [
    [21.0000, 105.8000, 1000, 10, 5], // P0: Start
    [21.0100, 105.8000, 2000, 10, 5], // P1: North 0.01
    null,                              // Corrupted point
    [NaN, 105.8000, 3000, 0, 10] as any, // Corrupted point
    [21.0200, 105.8000, 4000, 10, 5], // P2: North another 0.01 (Total 0.02)
  ];

  // 1. Strict filtering (identical to MapLibreRoute)
  const filteredRoutePoints = rawGpsPoints.filter(
    (p): p is [number, number, number, number | null, number | null] =>
      Boolean(
        p &&
          Array.isArray(p) &&
          p.length >= 3 &&
          isFinite(p[0]) &&
          isFinite(p[1]) &&
          p[0] >= -90 && p[0] <= 90 &&
          p[1] >= -180 && p[1] <= 180
      )
  );

  // Filtered array must have exactly 3 valid points: P0, P1, P2
  assert.strictEqual(filteredRoutePoints.length, 3);
  assert.strictEqual(filteredRoutePoints[0][0], 21.0000);
  assert.strictEqual(filteredRoutePoints[1][0], 21.0100);
  assert.strictEqual(filteredRoutePoints[2][0], 21.0200);

  // 2. Generate routeCoordinates [lng, lat]
  const routeCoordinates = filteredRoutePoints.map(p => [p[1], p[0]] as [number, number]);
  assert.strictEqual(routeCoordinates.length, 3);

  // 3. Compute cumulative distances
  const distances = calculateCumulativeDistances(routeCoordinates);
  assert.strictEqual(distances.cumulative.length, 3);
  assert.strictEqual(distances.cumulative[0], 0);

  // Segment 1 (P0 -> P1) and Segment 2 (P1 -> P2) are equal lengths (0.01 deg lat straight north)
  const seg1 = distances.cumulative[1] - distances.cumulative[0];
  const seg2 = distances.cumulative[2] - distances.cumulative[1];
  assert.ok(Math.abs(seg1 - seg2) < 1e-9);

  // 4. Verify fraction of point AFTER corrupted gap (P2 at safeIndex = 2)
  const frac0 = indexToDistanceFraction(0, distances.cumulative, distances.total);
  const frac1 = indexToDistanceFraction(1, distances.cumulative, distances.total);
  const frac2 = indexToDistanceFraction(2, distances.cumulative, distances.total);

  assert.strictEqual(frac0, 0.0);
  assert.strictEqual(Math.round(frac1 * 100) / 100, 0.5); // Midpoint of route
  assert.strictEqual(frac2, 1.0); // Exact endpoint of route

  // Verify that safeIndex 2 maps precisely to P2 coordinates on the route line
  // At fraction = 0.5: position is exactly P1 [105.8000, 21.0100]
  // At fraction = 1.0: position is exactly P2 [105.8000, 21.0200]
  assert.strictEqual(routeCoordinates[1][1], 21.0100); // Lat of P1
  assert.strictEqual(routeCoordinates[2][1], 21.0200); // Lat of P2

  console.log('✅ PASS: Route with null/NaN in middle aligns 1:1 with filtered vertices (fraction of P2 after gap is exact 1.0)');
}

console.log('\n🎉 ALL GEO UTILS UNIT TESTS PASSED SUCCESSFULLY!');


