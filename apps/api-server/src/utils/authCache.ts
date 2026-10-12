interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class BoundedMapCache<T> {
  private cache = new Map<string, CacheEntry<T>>();
  private readonly maxItems: number;
  private readonly ttlMs: number;
  private hits = 0;
  private misses = 0;

  constructor(maxItems = 1000, ttlMs = 30000) {
    this.maxItems = maxItems;
    this.ttlMs = ttlMs;
  }

  get(key: string): T | undefined {
    const entry = this.cache.get(key);
    if (!entry) {
      this.misses++;
      return undefined;
    }
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      this.misses++;
      return undefined;
    }
    this.hits++;
    return entry.value;
  }

  set(key: string, value: T): void {
    const now = Date.now();
    // Evict expired entries if size limit reached
    if (this.cache.size >= this.maxItems) {
      for (const [k, v] of this.cache.entries()) {
        if (now > v.expiresAt) {
          this.cache.delete(k);
        }
      }
      // If still exceeding maxItems, evict oldest entry (FIFO)
      if (this.cache.size >= this.maxItems) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey) {
          this.cache.delete(oldestKey);
        }
      }
    }
    this.cache.set(key, { value, expiresAt: now + this.ttlMs });
  }

  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  clearPrefix(prefix: string): void {
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }

  getStats() {
    const total = this.hits + this.misses;
    return {
      size: this.cache.size,
      maxItems: this.maxItems,
      hits: this.hits,
      misses: this.misses,
      hitRatio: total > 0 ? Number((this.hits / total).toFixed(3)) : 0
    };
  }
}

// Bounded in-memory caches (max 1000 items, TTL 30s)
export const authUserCache = new BoundedMapCache<any>(1000, 30000);
export const permissionCache = new BoundedMapCache<boolean>(1000, 30000);

/**
 * Invalidate cached auth user context.
 * Call this when a user's role, status, department, or team changes.
 * @param userId Optional userId to invalidate. If omitted, clears all cached users.
 */
export const invalidateAuthUserCache = (userId?: string): void => {
  if (userId) {
    authUserCache.delete(userId);
  } else {
    authUserCache.clear();
  }
};

/**
 * Invalidate cached permission checks.
 * Call this when role permissions change.
 * @param roleId Optional roleId to invalidate. If omitted, clears all cached permissions.
 */
export const invalidatePermissionCache = (roleId?: string): void => {
  if (roleId) {
    permissionCache.clearPrefix(`${roleId}:`);
  } else {
    permissionCache.clear();
  }
};
