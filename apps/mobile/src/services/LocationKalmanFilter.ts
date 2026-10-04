/**
 * LocationKalmanFilter.ts
 *
 * A lightweight 2D Kalman filter for GPS coordinates.
 * This is the same mathematical model Google Maps uses internally to smooth
 * the blue dot movement and eliminate GPS jitter.
 *
 * How it works:
 *   - PREDICT: estimate where we think we are based on previous state
 *   - UPDATE:  incorporate the new GPS measurement, weighted by our trust in it
 *   - The "trust" (Kalman gain K) is derived from:
 *       - R = measurement noise (GPS accuracy in meters)
 *       - Q = process noise (how fast we expect the user to move)
 *       - P = error covariance (our running uncertainty)
 *
 * Result: jitter-free, smooth tracking that reacts quickly to real movement
 * but ignores GPS noise.
 */
export class LocationKalmanFilter {
  // Process noise: how much we expect position to change per step.
  // Higher = reacts faster to movement but less smoothing.
  private Q: number;

  // Measurement noise: baseline trust in GPS accuracy.
  // Higher = more smoothing, slower to react to real movement.
  private R: number;

  private latEstimate: number = 0;
  private lngEstimate: number = 0;
  private P: number = 1; // Error covariance
  private initialized: boolean = false;

  constructor(
    processNoise: number = 0.0001, // good default for pedestrian speeds
    measurementNoise: number = 0.01
  ) {
    this.Q = processNoise;
    this.R = measurementNoise;
  }

  /**
   * Feed a raw GPS reading through the filter.
   * Returns the smoothed lat/lng estimate.
   *
   * @param lat Raw latitude from GPS hardware
   * @param lng Raw longitude from GPS hardware
   * @param accuracy GPS accuracy in meters (from Location API)
   */
  process(
    lat: number,
    lng: number,
    accuracy: number
  ): { latitude: number; longitude: number } {
    if (!this.initialized) {
      this.latEstimate = lat;
      this.lngEstimate = lng;
      this.initialized = true;
      return { latitude: lat, longitude: lng };
    }

    // Scale measurement noise by accuracy: worse GPS signal = more noise
    const dynamicR = this.R + accuracy / 50000;

    // --- PREDICT step ---
    // Project error covariance forward
    this.P = this.P + this.Q;

    // --- UPDATE step ---
    // Kalman gain: how much to trust the new measurement vs our prediction
    const K = this.P / (this.P + dynamicR);

    // Correct our estimate using the new measurement
    this.latEstimate = this.latEstimate + K * (lat - this.latEstimate);
    this.lngEstimate = this.lngEstimate + K * (lng - this.lngEstimate);

    // Update error covariance
    this.P = (1 - K) * this.P;

    return { latitude: this.latEstimate, longitude: this.lngEstimate };
  }

  /**
   * Reset filter state. Call this when the user starts a new shift
   * or when a large position jump is detected.
   */
  reset(): void {
    this.initialized = false;
    this.P = 1;
  }

  /**
   * Detect if a new GPS reading is implausibly far from the current estimate.
   * If so, the filter should be reset to adopt the new position immediately
   * instead of slowly drifting toward it.
   *
   * @param lat New GPS latitude
   * @param lng New GPS longitude
   * @param thresholdMeters Max plausible jump distance (default 300m)
   */
  shouldReset(lat: number, lng: number, thresholdMeters: number = 300): boolean {
    if (!this.initialized) return false;
    // Approximate distance in meters using equirectangular projection
    const dLat = (lat - this.latEstimate) * 111320;
    const dLng = (lng - this.lngEstimate) * 111320 * Math.cos(this.latEstimate * Math.PI / 180);
    return Math.sqrt(dLat * dLat + dLng * dLng) > thresholdMeters;
  }
}
