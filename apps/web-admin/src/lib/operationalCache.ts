/**
 * Operational Cache & Request Deduplication
 * Khử trùng lặp các yêu cầu GET giữa Sidebar, NotificationCenter, AlertAssistant, useRealtimeTracking:
 * - Chia sẻ promise đang bay (in-flight deduplication)
 * - Cache bộ nhớ TTL tối đa 30s, key gồm đường dẫn đầy đủ kèm query
 * - Hỗ trợ maxAgeMs cho poll định kỳ (ví dụ maxAgeMs = 10_000): nếu cache còn tươi hơn 10s thì dùng luôn,
 *   tránh các timer lệch nhịp bắn trùng lặp.
 * - peekOperationalCache trả dữ liệu kể cả hết hạn để phục vụ SWR (Stale-While-Revalidate)
 * - Xóa sạch cache khi nhận window event 'leaves-updated', 'auth-logout', 'auth-account-changed'
 * - Sau một lệnh ghi (event 'api-written' từ authFetch): đánh dấu cũ các bản đọc cùng khu API (markWrittenArea)
 * - Không lưu localStorage (100% in-memory)
 * - Lỗi không được cache
 */

import { authFetch } from './auth';

interface CachedEntry {
  data: unknown;
  status: number;
  statusText: string;
  headers: [string, string][];
  cachedAt: number;
  expiresAt: number;
  /** có lệnh ghi sau lượt đọc này (markWrittenArea): phải đọc lại trước khi dùng */
  stale?: boolean;
}

const memoryCache = new Map<string, CachedEntry>();
const inFlightPromises = new Map<string, Promise<Response>>();

const DEFAULT_TTL_MS = 30_000; // Tối đa 30 giây

export function registerOperationalCacheWindowListeners(): void {
  if (typeof window === 'undefined') return;

  window.addEventListener('leaves-updated', () => {
    invalidateOperationalCache('/leaves');
  });

  window.addEventListener('auth-logout', () => {
    clearOperationalCache();
  });

  window.addEventListener('auth-account-changed', () => {
    clearOperationalCache();
  });

  window.addEventListener('auth-login', () => {
    clearOperationalCache();
  });

  // B255: authFetch báo khi một lệnh ghi đã được máy chủ nhận (lib/auth.ts)
  window.addEventListener('api-written', (event) => {
    markWrittenArea(String((event as CustomEvent).detail ?? ''));
  });
}

if (typeof window !== 'undefined') {
  registerOperationalCacheWindowListeners();
}

let currentGeneration = 0;

export function clearOperationalCache(): void {
  currentGeneration++;
  memoryCache.clear();
  inFlightPromises.clear();
}

export function invalidateOperationalCache(urlPattern?: string): void {
  currentGeneration++;
  if (!urlPattern) {
    clearOperationalCache();
    return;
  }
  for (const key of memoryCache.keys()) {
    if (key.includes(urlPattern)) {
      memoryCache.delete(key);
    }
  }
  for (const key of inFlightPromises.keys()) {
    if (key.includes(urlPattern)) {
      inFlightPromises.delete(key);
    }
  }
}

/**
 * B255: sau một lệnh ghi tới `url`, các bản đọc đang giữ của cùng khu API (`/api/v1/<khu>`) thành bản cũ: operationalFetch đọc
 * lại, còn peekOperationalCache vẫn trả bản cũ để trang hiện số liệu trước đó cho tới khi có số mới.
 * Lượt đọc đang bay có thể đã đi trước lệnh ghi, nên kết quả của nó không được giữ.
 */
export function markWrittenArea(url: string): void {
  const area = /\/api\/v1\/[^/?#]+/.exec(url)?.[0];
  if (!area) return;
  currentGeneration++;
  for (const [key, entry] of memoryCache) {
    if (key.includes(area)) entry.stale = true;
  }
  for (const key of inFlightPromises.keys()) {
    if (key.includes(area)) inFlightPromises.delete(key);
  }
}

/**
 * Đọc dữ liệu từ memory cache đồng bộ (dùng cho SWR):
 * Trả về data cached kể cả khi đã quá TTL, giúp trang render ngay dữ liệu cũ
 * trong khi background revalidation đang chạy.
 * @param url URL đầy đủ kèm query string
 * @param maxStaleMs Tuổi thọ cache tối đa cho phép chấp nhận stale (ms).
 *   Nếu cache cũ hơn maxStaleMs, coi như không có cache và trả về undefined (hiện skeleton).
 * Trả về undefined nếu chưa từng có cache hoặc cache đã quá maxStaleMs.
 */
export function peekOperationalCache<T = unknown>(url: string, maxStaleMs?: number): T | undefined {
  const cached = memoryCache.get(url);
  if (!cached) return undefined;
  if (maxStaleMs !== undefined) {
    const age = Date.now() - cached.cachedAt;
    if (age > maxStaleMs) {
      return undefined;
    }
  }
  return cached.data as T;
}


/**
 * Fetch với in-flight dedup và memory caching.
 * @param url URL đầy đủ kèm query string
 * @param init RequestInit (chỉ cache GET không body)
 * @param maxAgeMs Tuổi thọ cache tối đa chấp nhận được (ms).
 *   - undefined: Dùng DEFAULT_TTL_MS (30s) - thích hợp cho mount & quay lại tab.
 *   - 10_000: Dành cho poll định kỳ - nếu cache mới hơn 10s thì dùng luôn, tránh timer lệch nhịp bắn trùng.
 */
export async function operationalFetch(
  url: string,
  init?: RequestInit,
  maxAgeMs?: number
): Promise<Response> {
  const method = (init?.method || 'GET').toUpperCase();

  // Chỉ cache các request GET không có body
  if (method !== 'GET' || init?.body) {
    return authFetch(url, init);
  }

  const cacheKey = url;
  const now = Date.now();

  // 1. Kiểm tra cache còn hạn
  const cached = memoryCache.get(cacheKey);
  if (cached && !cached.stale) {
    const age = now - cached.cachedAt;
    const allowedAge = maxAgeMs !== undefined ? maxAgeMs : DEFAULT_TTL_MS;
    if (age <= allowedAge) {
      return new Response(JSON.stringify(cached.data), {
        status: cached.status,
        statusText: cached.statusText,
        headers: new Headers(cached.headers),
      });
    }
  }

  // 2. Kiểm tra promise đang bay (in-flight deduplication)
  const existingPromise = inFlightPromises.get(cacheKey);
  if (existingPromise) {
    const res = await existingPromise;
    return res.clone();
  }

  // 3. Thực hiện request mới
  const requestGen = currentGeneration;
  const fetchHolder: { current?: Promise<Response> } = {};
  const fetchPromise = (async () => {
    try {
      const response = await authFetch(url, init);

      // Nếu không ok (lỗi 4xx, 5xx): KHÔNG lưu cache
      if (!response.ok) {
        return response;
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const jsonData = await response.json();

        const headerEntries: [string, string][] = [];
        response.headers.forEach((val, key) => {
          headerEntries.push([key, val]);
        });

        // Chỉ lưu vào memoryCache nếu generation không thay đổi (chưa bị clearCache trong lúc đang bay)
        if (requestGen === currentGeneration) {
          const cachedAt = Date.now();
          memoryCache.set(cacheKey, {
            data: jsonData,
            status: response.status,
            statusText: response.statusText,
            headers: headerEntries,
            cachedAt: cachedAt,
            expiresAt: cachedAt + DEFAULT_TTL_MS,
          });
        }

        return new Response(JSON.stringify(jsonData), {
          status: response.status,
          statusText: response.statusText,
          headers: new Headers(headerEntries),
        });
      }

      return response;
    } finally {
      if (inFlightPromises.get(cacheKey) === fetchHolder.current) {
        inFlightPromises.delete(cacheKey);
      }
    }
  })();

  fetchHolder.current = fetchPromise;
  inFlightPromises.set(cacheKey, fetchPromise);
  const result = await fetchPromise;
  return result.clone();
}
