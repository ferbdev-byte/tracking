import { scanDocuments } from '../utils/documentScan';
import { DOCUMENT_PHOTO, shrinkCheckinPhoto } from '../utils/checkinPhoto';

/**
 * The scan step of Chụp giấy tờ (B240f): B240e's document scanner (ML Kit, APK 1.0.8) finds the edges and takes several
 * pages; each page is shrunk to the receipt size (small print stays readable, the upload stays small). A build without the
 * scanner gets B240e's own reason to install the new app. The web demo swaps this file for a simulated scanner
 * (scratch/web, outside git).
 */
export type ScanResult = { pages: string[] } | { error: string } | null;
export async function scanPaper(): Promise<ScanResult> {
  const r = await scanDocuments();
  return !r || 'error' in r ? r : { pages: await Promise.all(r.pages.map(uri => shrinkCheckinPhoto({ uri }, DOCUMENT_PHOTO))) };
}
