/**
 * Operational Cache & Request Deduplication
 * Khử trùng lặp các yêu cầu GET giữa Sidebar, NotificationCenter, AlertAssistant, useRealtimeTracking:
 * - Chia sẻ promise đang bay (in-flight deduplication)
 * - Cache bộ nhớ TTL tối đa 30s, key gồm đường dẫn đầy đủ kèm query
 * - Hỗ trợ maxAgeMs cho poll định kỳ (ví dụ maxAgeMs = 10_000): nếu cache còn tươi hơn 10s thì dùng luôn,
 *   tránh các timer lệch nhịp bắn trùng lặp.
 * - peekOperationalCache trả dữ liệu kể cả hết hạn để phục vụ SWR (Stale-While-Revalidate)
 * - Xóa sạch cache khi nhận window event 'leaves-updated', 'auth-logout', 'auth-account-changed'
 * - Không lưu localStorage (100% in-memory)
 * - Lỗi không được cache
 */

import { authFetch } from './auth';

interface CachedEntry {
  data: any;
  status: number;
  statusText: string;
  headers: [string, string][];
  cachedAt: number;
  expiresAt: number;
}

const memoryCache = new Map<string, CachedEntry>();
const inFlightPromises = new Map<string, Promise<Response>>();

const DEFAULT_TTL_MS = 30_000; // Tối đa 30 giây

if (typeof window !== 'undefined') {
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
}

export function clearOperationalCache(): void {
  memoryCache.clear();
  inFlightPromises.clear();
}

export function invalidateOperationalCache(urlPattern?: string): void {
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
 * Đọc dữ liệu từ memory cache đồng bộ (dùng cho SWR):
 * Trả về data cached kể cả khi đã quá TTL, giúp trang render ngay dữ liệu cũ
 * trong khi background revalidation đang chạy.
 * Trả về undefined nếu chưa từng có cache cho URL này.
 */
export function peekOperationalCache<T = any>(url: string): T | undefined {
  const cached = memoryCache.get(url);
  return cached ? (cached.data as T) : undefined;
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
  if (cached) {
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

        const cachedAt = Date.now();
        memoryCache.set(cacheKey, {
          data: jsonData,
          status: response.status,
          statusText: response.statusText,
          headers: headerEntries,
          cachedAt: cachedAt,
          expiresAt: cachedAt + DEFAULT_TTL_MS,
        });

        return new Response(JSON.stringify(jsonData), {
          status: response.status,
          statusText: response.statusText,
          headers: new Headers(headerEntries),
        });
      }

      return response;
    } finally {
      inFlightPromises.delete(cacheKey);
    }
  })();

  inFlightPromises.set(cacheKey, fetchPromise);
  const result = await fetchPromise;
  return result.clone();
}
