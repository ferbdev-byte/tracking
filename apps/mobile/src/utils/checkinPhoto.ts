/**
 * Check-in photos straight from the camera are 12 MP (e.g. 3072x4096). That is far more than the evidence needs and
 * makes the upload slow on mobile data and weak phones. Shrink the longer edge to CHECKIN_PHOTO_MAX_EDGE before upload.
 * Any failure (old binary without the native module, decode error) keeps the original photo: never block a check-in.
 */
export const CHECKIN_PHOTO_MAX_EDGE = 1280;
export const CHECKIN_PHOTO_QUALITY = 0.6;

type CameraPhoto = { uri: string; width?: number; height?: number };

export function checkinResize(width = 0, height = 0): { width: number } | { height: number } | null {
  if (width && height && Math.max(width, height) <= CHECKIN_PHOTO_MAX_EDGE) return null;
  if (!width || !height) return { width: Math.round(CHECKIN_PHOTO_MAX_EDGE * 0.75) }; // unknown size: assume portrait 3:4
  return width >= height ? { width: CHECKIN_PHOTO_MAX_EDGE } : { height: CHECKIN_PHOTO_MAX_EDGE };
}

export async function shrinkCheckinPhoto(photo: CameraPhoto): Promise<string> {
  const resize = checkinResize(photo.width, photo.height);
  if (!resize) return photo.uri;
  try {
    // Lazy require: importing at the top would crash the screen if a binary lacked the native module.
    const { manipulateAsync, SaveFormat } = require('expo-image-manipulator');
    const out = await manipulateAsync(photo.uri, [{ resize }], { compress: CHECKIN_PHOTO_QUALITY, format: SaveFormat.JPEG });
    return out?.uri || photo.uri;
  } catch (error) {
    console.warn('[Checkin] Photo shrink failed, uploading original:', error);
    return photo.uri;
  }
}
