/**
 * Check-in photos straight from the camera are 12 MP (e.g. 3072x4096). That is far more than the evidence needs and
 * makes the upload slow on mobile data and weak phones. Shrink the longer edge to CHECKIN_PHOTO_MAX_EDGE before upload.
 * Any failure (old binary without the native module, decode error) keeps the original photo: never block a check-in.
 */
export const CHECKIN_PHOTO_MAX_EDGE = 960; // B244c (owner 25/12: check-in under 3 s)
export const CHECKIN_PHOTO_QUALITY = 0.5;
/** Receipts and task photos keep the larger size: small print on a receipt has to stay readable. */
export const DOCUMENT_PHOTO = { maxEdge: 1280, quality: 0.6 };

type CameraPhoto = { uri: string; width?: number; height?: number };

export function checkinResize(width = 0, height = 0, maxEdge = CHECKIN_PHOTO_MAX_EDGE): { width: number } | { height: number } | null {
  if (width && height && Math.max(width, height) <= maxEdge) return null;
  if (!width || !height) return { width: Math.round(maxEdge * 0.75) }; // unknown size: assume portrait 3:4
  return width >= height ? { width: maxEdge } : { height: maxEdge };
}

export async function shrinkCheckinPhoto(photo: CameraPhoto, size = { maxEdge: CHECKIN_PHOTO_MAX_EDGE, quality: CHECKIN_PHOTO_QUALITY }): Promise<string> {
  const resize = checkinResize(photo.width, photo.height, size.maxEdge);
  if (!resize) return photo.uri;
  try {
    // Lazy require: importing at the top would crash the screen if a binary lacked the native module.
    const { manipulateAsync, SaveFormat } = require('expo-image-manipulator');
    const out = await manipulateAsync(photo.uri, [{ resize }], { compress: size.quality, format: SaveFormat.JPEG });
    return out?.uri || photo.uri;
  } catch (error) {
    console.warn('[Checkin] Photo shrink failed, uploading original:', error);
    return photo.uri;
  }
}
