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
 * - B255: bản đọc của các mục chính còn được ghi ra kho trình duyệt (xem PERSIST_AREAS) để lần tải lại trang hiện ngay
 *   số liệu đã có, rồi đọc lại ngầm
 * - Lỗi không được cache
 */

import { authFetch, TOKEN_KEY } from './auth';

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

/*
 * B255 mục 11: bản đọc giữ qua lần tải lại trang. Ghi vào cùng kho với token (localStorage khi "ghi nhớ", sessionStorage khi
 * không), khóa theo bản build và userId trong token; không ghi token hay mật khẩu, chỉ các địa chỉ trong PERSIST_AREAS.
 * admin/dashboard và admin/employees mang vị trí GPS của nhân viên nên chỉ giữ trong bộ nhớ, không bao giờ ghi ra kho.
 * Bản nạp lại mang cờ stale: trang hiện ngay qua peekOperationalCache, còn operationalFetch vẫn đọc lại máy chủ.
 * Xóa khi đăng xuất, đăng nhập, đổi tài khoản; bản của người khác, của kho khác hay cũ quá 24 giờ bị bỏ lúc nạp.
 */
const PERSIST_PREFIX = 'fp_oc1:';
// mỗi bản build một vùng riêng: bản ghi từ bản cũ (dữ liệu có thể khác dạng) không được dựng lên trang mới
const PERSIST_BUILD = process.env.NEXT_PUBLIC_FP_BUILD || 'dev';
const PERSIST_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const PERSIST_MAX_CHARS = 400_000;
const PERSIST_AREAS = /\/api\/v1\/(admin\/(geofences|accounts|departments|teams|reports\/summary|payroll\/periods)|leaves|reports|accounting\/(context|tasks|flow))(\?|$)/;

function storageKeys(store: Storage): string[] {
  return Array.from({ length: store.length }, (_, i) => store.key(i) ?? '').filter((key) => key.startsWith(PERSIST_PREFIX));
}

/** Kho đang giữ token và chủ của nó (userId trong token); không có token thì không ghi gì. */
function persistTarget(): { store: Storage; prefix: string } | null {
  try {
    const store = localStorage.getItem(TOKEN_KEY) ? localStorage : sessionStorage.getItem(TOKEN_KEY) ? sessionStorage : null;
    const payload = store ? JSON.parse(atob(String(store.getItem(TOKEN_KEY)).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) : null;
    return payload?.userId ? { store: store!, prefix: `${PERSIST_PREFIX}${PERSIST_BUILD}:${payload.userId}:` } : null;
  } catch {
    return null;
  }
}

function forgetPersisted(urlPattern?: string): void {
  try {
    for (const store of [localStorage, sessionStorage]) {
      for (const key of storageKeys(store)) if (!urlPattern || key.includes(urlPattern)) store.removeItem(key);
    }
  } catch {
    // kho bị chặn: không có gì để xóa
  }
}

function persistEntry(url: string, entry: CachedEntry): void {
  const target = persistTarget();
  if (!target || !PERSIST_AREAS.test(url)) return;
  try {
    const text = JSON.stringify({ d: entry.data, s: entry.status, t: entry.statusText, h: entry.headers, c: entry.cachedAt });
    if (text.length > PERSIST_MAX_CHARS) target.store.removeItem(target.prefix + url);
    else target.store.setItem(target.prefix + url, text);
  } catch {
    forgetPersisted(); // kho đầy hoặc bị chặn: bỏ các bản đã ghi, bộ nhớ trong vẫn chạy như cũ
  }
}

function parseSaved(text: string | null): { d: unknown; s: number; t: string; h: [string, string][]; c: number } | null {
  try {
    return JSON.parse(text || 'null');
  } catch {
    return null; // bản ghi hỏng: bị bỏ như bản quá hạn
  }
}

/** Nạp các bản đã ghi của đúng người, đúng kho vào memoryCache (cờ stale); bỏ mọi bản khác. Chạy một lần khi tải trang. */
export function hydratePersistedCache(): void {
  const target = persistTarget();
  try {
    for (const store of [localStorage, sessionStorage]) {
      for (const key of storageKeys(store)) {
        const mine = !!target && store === target.store && key.startsWith(target.prefix);
        const saved = mine ? parseSaved(store.getItem(key)) : null;
        if (!saved || typeof saved.c !== 'number' || Date.now() - saved.c > PERSIST_MAX_AGE_MS) {
          store.removeItem(key);
          continue;
        }
        const url = key.slice(target!.prefix.length);
        if (!memoryCache.has(url)) {
          memoryCache.set(url, { data: saved.d, status: saved.s, statusText: saved.t, headers: saved.h, cachedAt: saved.c, expiresAt: saved.c + DEFAULT_TTL_MS, stale: true });
        }
      }
    }
  } catch {
    // kho bị chặn: chạy như chưa có gì
  }
}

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
  hydratePersistedCache();
}

let currentGeneration = 0;

export function clearOperationalCache(): void {
  currentGeneration++;
  memoryCache.clear();
  inFlightPromises.clear();
  forgetPersisted();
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
  forgetPersisted(urlPattern);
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

const refreshTimers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * B255 mục 14: máy chủ báo qua socket là số liệu đã đổi. Sau `waitMs` (gom các tin liền nhau làm một lượt), các bản đang giữ
 * khớp `urlPattern` thành bản cũ và được đọc lại ngầm, để lần mở mục đó sau đã có số mới; tab đang ẩn thì chỉ đánh dấu cũ.
 * Lượt đọc đang bay có thể mang số trước thay đổi, nên kết quả của nó không được giữ.
 */
export function refreshKept(urlPattern: string, waitMs = 3_000): void {
  if (refreshTimers.has(urlPattern)) return;
  refreshTimers.set(urlPattern, setTimeout(() => {
    refreshTimers.delete(urlPattern);
    const keys = [...memoryCache.keys()].filter((key) => key.includes(urlPattern));
    if (!keys.length) return;
    currentGeneration++;
    const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
    for (const key of keys) {
      memoryCache.get(key)!.stale = true;
      inFlightPromises.delete(key);
      if (visible) void operationalFetch(key).catch(() => {});
    }
  }, waitMs));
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
          const entry: CachedEntry = {
            data: jsonData,
            status: response.status,
            statusText: response.statusText,
            headers: headerEntries,
            cachedAt: cachedAt,
            expiresAt: cachedAt + DEFAULT_TTL_MS,
          };
          memoryCache.set(cacheKey, entry);
          persistEntry(cacheKey, entry);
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
