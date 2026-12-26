/**
 * Chụp giấy tờ (26/12/2026, B240e): Android's own document scanner, ML Kit in Google Play services, on the phone and free.
 * It finds the page edges, crops, straightens and cleans each page, several pages in a row, and gives them back as image
 * files in order. Null when the person closes it. No screen calls it yet: the native part ships in APK 1.0.8 so the
 * screen can come later by an update. The pages are full size; shrink them before an upload (the server takes 2 MB).
 */
import type DocumentScanner from 'react-native-document-scanner-plugin';

export type DocumentScan = { pages: string[] } | { error: string } | null;

export async function scanDocuments(): Promise<DocumentScan> {
  let scanner: typeof DocumentScanner;
  try {
    // loaded here: the module throws as it loads on a build without the scanner (the web demo, a dev build made before it)
    scanner = require('react-native-document-scanner-plugin').default;
  } catch {
    return { error: 'Bản app này chưa quét được giấy tờ. Cài bản app mới nhất rồi thử lại.' };
  }
  try {
    const res = await scanner.scanDocument();
    return res.status === 'success' && res.scannedImages?.length ? { pages: res.scannedImages } : null;
  } catch {
    return { error: 'Không mở được trình quét giấy tờ. Máy cần Google Play và có mạng ở lần quét đầu.' };
  }
}
