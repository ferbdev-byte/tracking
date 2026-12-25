/**
 * A receipt photo for an accounting record (Giai đoạn 3): taken with the camera or chosen from the phone's photos, then shrunk
 * to the document size (larger than check-in photos) so it uploads fast on mobile data and stays under the server's 2 MB limit.
 * Returns null when the person cancels, or the reason when the phone refused (no camera permission, no camera).
 */
import * as ImagePicker from 'expo-image-picker';
import { DOCUMENT_PHOTO, shrinkCheckinPhoto } from './checkinPhoto';

export type ReceiptPick = { uri: string } | { error: string } | null;

export async function pickReceiptPhoto(source: 'camera' | 'library'): Promise<ReceiptPick> {
  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return { error: 'Cần quyền camera để chụp chứng từ. Bật trong cài đặt của máy.' };
    }
    const shot = source === 'camera'
      ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (shot.canceled || !shot.assets?.[0]) return null;
    const a = shot.assets[0];
    return { uri: await shrinkCheckinPhoto({ uri: a.uri, width: a.width, height: a.height }, DOCUMENT_PHOTO) };
  } catch {
    return { error: source === 'camera' ? 'Không mở được camera.' : 'Không mở được thư viện ảnh.' };
  }
}

/** The server's answer in plain words, or the network case; never a fake success. */
export function sendError(e: any, fallback: string) {
  const status = e?.response?.status;
  return e?.response?.data?.error || (status ? `${fallback} (máy chủ trả ${status}).` : `${fallback}. Không có mạng hoặc mạng chập chờn: thử lại khi có sóng, bấm lại không ghi trùng.`);
}
