/**
 * The staff pages' API call (/cham-cong, /cong-viec): same API as the app, with the staff token kept apart from the admin one
 * (chamCong PUNCH_TOKEN_KEY). A null status means no answer (no network, timeout), so the page can say "check the network".
 */
import { DEVICE_LABEL } from './chamCong';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

/** fetch with a timeout that older iPhones understand (no AbortSignal.timeout). A FormData body keeps the browser's own Content-Type. */
export async function call(path: string, init: RequestInit, token?: string | null, timeoutMs = 15000): Promise<{ status: number | null; body: any }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: {
        ...(typeof init.body === 'string' || init.body === undefined ? { 'Content-Type': 'application/json' } : {}),
        'X-Device-Label': DEVICE_LABEL,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch {
    return { status: null, body: null };
  } finally {
    clearTimeout(timer);
  }
}
