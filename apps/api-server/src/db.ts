import { PrismaClient } from '@prisma/client';
import { dbTiming } from './utils/requestTiming';

// B255: 10 pooled connections, waiting up to 20 s for a free one. Prisma's default (2 x CPUs + 1, ~5 on Render) made the 9 calls
// a page sends at once queue behind each other. A value already in DATABASE_URL wins. Never print or log the URL.
export function withPoolParams(url: string) {
  let out = url;
  for (const [key, value] of [['connection_limit', '10'], ['pool_timeout', '20']]) {
    if (!new RegExp(`[?&]${key}=`).test(out)) out += `${out.includes('?') ? '&' : '?'}${key}=${value}`;
  }
  return out;
}
const databaseUrl = process.env.DATABASE_URL;

// The API (Render) is far from the database (Supabase): one query costs about 0.5 s, so a money write of ~20 queries takes
// ~10 s. Prisma's default 5 s limit rolled such writes back (P2028, answered 503). Routes that need more pass their own.
export const prisma = new PrismaClient({ ...(databaseUrl ? { datasourceUrl: withPoolParams(databaseUrl) } : {}), transactionOptions: { maxWait: 10000, timeout: 30000 } });

// B255: each Prisma call (raw SQL included) is counted in the request's Server-Timing header (utils/requestTiming.ts), and the
// time any of them was open is added there once.
prisma.$use(async (params, next) => {
  const store = dbTiming.getStore();
  if (!store) return next(params);
  if (store.open++ === 0) store.since = performance.now();
  try { return await next(params); } finally { store.calls++; if (--store.open === 0) store.ms += performance.now() - store.since; }
});
