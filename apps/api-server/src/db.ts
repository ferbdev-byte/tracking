import { PrismaClient } from '@prisma/client';

// The API (Render) is far from the database (Supabase): one query costs about 0.5 s, so a money write of ~20 queries takes
// ~10 s. Prisma's default 5 s limit rolled such writes back (P2028, answered 503). Routes that need more pass their own.
export const prisma = new PrismaClient({ transactionOptions: { maxWait: 10000, timeout: 30000 } });
