/**
 * Operational Cache & Request Deduplication
 * Khử trùng lặp các yêu cầu GET giữa Sidebar, NotificationCenter, AlertAssistant, useRealtimeTracking:
 * - Chia sẻ promise đang bay (in-flight deduplication)
 * - Cache bộ nhớ TTL tối đa 30s, key gồm đường dẫn đầy đủ kèm query
 * - Xóa cache khi nhận window event 'leaves-updated' và 'auth-logout'
 * - Không lưu localStorage (100% in-memory)
 * - Lỗi không được cache
 */

import { authFetch } from './auth';

interface CachedEntry {
  data: any;
  status: number;
  statusText: string;
  headers: [string, string][];
  expiresAt: number;
}

const memoryCache = new Map<string, CachedEntry>();
const inFlightPromises = new Map<string, Promise<Response>>();

const DEFAULT_TTL_MS = 30_000; // Tối đa 30 giây

if (typeof window !== 'undefined') {
  window.addEventListener('leaves-updated', () => {
    for (const key of memoryCache.keys()) {
      if (key.includes('/leaves')) {
        memoryCache.delete(key);
      }
    }
    for (const key of inFlightPromises.keys()) {
      if (key.includes('/leaves')) {
        inFlightPromises.delete(key);
      }
    }
  });

  window.addEventListener('auth-logout', () => {
    memoryCache.clear();
    inFlightPromises.clear();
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
}

let networkRequestsCount = 0;
let inFlightHitsCount = 0;
let cacheHitsCount = 0;

export function getOperationalMetrics() {
  return {
    networkRequests: networkRequestsCount,
    inFlightHits: inFlightHitsCount,
    cacheHits: cacheHitsCount,
  };
}

export function resetOperationalMetrics() {
  networkRequestsCount = 0;
  inFlightHitsCount = 0;
  cacheHitsCount = 0;
}

/**
 * Fetch với in-flight dedup và memory caching (TTL 30s).
 * - force = false (mặc định / khi quay lại tab): Ưu tiên lấy từ cache RAM còn hạn.
 * - force = true (dành cho poll định kỳ): Bỏ qua cache RAM nhưng VẪN tham gia in-flight dedup nếu có request đang bay.
 * Trả về Response clone an toàn, có thể gọi .json() nhiều lần độc lập.
 */
export async function operationalFetch(
  url: string,
  init?: RequestInit,
  force: boolean = false
): Promise<Response> {
  const method = (init?.method || 'GET').toUpperCase();

  // Chỉ cache các request GET không có body
  if (method !== 'GET' || init?.body) {
    return authFetch(url, init);
  }

  const cacheKey = url;
  const now = Date.now();

  // 1. Kiểm tra cache còn hạn (bỏ qua nếu force = true)
  if (!force) {
    const cached = memoryCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      cacheHitsCount++;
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
    inFlightHitsCount++;
    const res = await existingPromise;
    return res.clone();
  }

  // 3. Thực hiện request mới
  networkRequestsCount++;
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

        memoryCache.set(cacheKey, {
          data: jsonData,
          status: response.status,
          statusText: response.statusText,
          headers: headerEntries,
          expiresAt: Date.now() + DEFAULT_TTL_MS,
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

