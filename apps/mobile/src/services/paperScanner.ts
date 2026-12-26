import { pickReceiptPhoto } from '../utils/receiptPhoto';

/**
 * The scan step of Chụp giấy tờ (đề xuất B240f). Today: the phone camera, one page. The document scanner with edge finding
 * and many pages (ML Kit) is B240e's native package; when it lands it replaces this function and nothing else changes.
 * The web demo swaps this file for a simulated scanner (scratch/web, outside git).
 */
export type ScanResult = { pages: string[] } | { error: string } | null;
export async function scanPaper(): Promise<ScanResult> {
  const r = await pickReceiptPhoto('camera');
  return !r ? null : 'error' in r ? r : { pages: [r.uri] };
}
