// B275 (02/01/2027): an old Android phone draws the frosted glass as opaque white (same shapes, same places) and leaves out the
// soft blobs of the ground. Android 9 and older (API < 29). RAM cannot be read without a native module (a new APK), so the
// system version is the one rule; an unmeasured phone keeps the glass. The try/catch keeps Node tests (no react-native) on the glass.
let weak = false;
try {
  const { Platform } = require('react-native');
  weak = Platform.OS === 'android' && Number(Platform.Version) < 29;
} catch { /* Node test: not a phone */ }
export const WEAK_DEVICE: boolean = weak;
