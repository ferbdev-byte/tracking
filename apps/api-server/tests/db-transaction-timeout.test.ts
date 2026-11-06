/**
 * Render (Oregon) is far from the Supabase database: one query costs about 0.5 s, so a money write of ~20 queries
 * (POST /accounting/entries/:id/payments) takes ~10 s. Prisma's default interactive-transaction limit of 5 s rolled such
 * a write back with P2028 and the API answered 503 ("Chưa xác nhận xử lý") although nothing was wrong (owner, 2026-11-06:
 * "gửi 1 yêu cầu ở kế toán khoảng 30s"). The shared client must let a slow transaction finish.
 *
 * Runs only against a local throwaway database whose name contains p0test:
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/db-transaction-timeout.test.ts
 */
import assert from 'node:assert/strict';

const url = new URL(process.env.P0_REALDB_URL || 'postgresql://invalid/none');
if (!url.pathname.includes('p0test') || !['127.0.0.1', 'localhost'].includes(url.hostname)) {
  throw new Error('P0_REALDB_URL must point at a local p0test database');
}
process.env.DATABASE_URL = url.toString();
process.env.DIRECT_URL = url.toString();

(async () => {
  const { prisma } = await import('../src/db');
  try {
    const started = Date.now();
    const value = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_sleep(6)`;
      return 1;
    });
    assert.equal(value, 1);
    console.log(`PASS: a transaction that runs 6 s commits (${Date.now() - started} ms)`);

    const waited = await prisma.$transaction(async (tx) => (await tx.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`)[0].ok, { timeout: 60000 });
    assert.equal(waited, 1);
    console.log('PASS: a route can still ask for its own longer limit');
  } finally {
    await prisma.$disconnect();
  }
})().catch((e) => {
  console.error(`FAIL: ${e?.code ?? ''} ${String(e?.message ?? e).split('\n').filter(Boolean).slice(-1)[0]}`);
  process.exitCode = 1;
});
