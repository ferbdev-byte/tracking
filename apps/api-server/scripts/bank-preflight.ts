/**
 * Pre-flight check for a STAGING deployment of the bank integration. Read-only: it never writes, never calls a bank or SePay,
 * and never prints a secret (the database URL is shown without its password).
 *
 *   npx tsx scripts/bank-preflight.ts --staging                  # checks for a staging that must stay on SePay Test mode
 *   npx tsx scripts/bank-preflight.ts --staging --live-rehearsal # checks for the day ONE real ACB account is linked on staging
 *
 * It refuses to run against a database whose host is listed in BANK_PREFLIGHT_PRODUCTION_HOSTS (comma separated), and it refuses to run at all
 * without --staging: a production database must never be the target of a "rehearsal".
 */
import { evaluate, redactUrl, type Facts } from "./lib/bankPreflightRules";

async function collectFacts(url: string): Promise<Facts> {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { PrismaClient } = require("@prisma/client");
  const db = new PrismaClient({ datasources: { db: { url } } });
  try {
    const cols = (t: string) => db.$queryRawUnsafe(`SELECT column_name FROM information_schema.columns WHERE table_name='${t}'`).then((r: any[]) => r.map((x) => x.column_name));
    const idx = await db.$queryRawUnsafe(`SELECT indexname FROM pg_indexes WHERE schemaname='public'`).then((r: any[]) => r.map((x) => x.indexname));
    const cons = await db.$queryRawUnsafe(`SELECT conname FROM pg_constraint`).then((r: any[]) => r.map((x) => x.conname));
    const tables = await db.$queryRawUnsafe(`SELECT relname,relrowsecurity FROM pg_class WHERE relkind='r' AND relnamespace='public'::regnamespace`);
    const live = await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "BankConnection" WHERE "environment"='LIVE' AND "status"='ACTIVE'`).then((r: any[]) => r[0].n).catch(() => null);
    const sandboxActive = await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "BankConnection" WHERE "environment"='SANDBOX' AND "status"='ACTIVE'`).then((r: any[]) => r[0].n).catch(() => null);
    const plain = await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "BankConnection" WHERE ("apiTokenEnc" IS NOT NULL AND "apiTokenEnc" NOT LIKE 'v1:%' AND "apiTokenEnc" NOT LIKE 'v2:%') OR ("webhookSecretEnc" IS NOT NULL AND "webhookSecretEnc" NOT LIKE 'v1:%' AND "webhookSecretEnc" NOT LIKE 'v2:%')`).then((r: any[]) => r[0].n).catch(() => null);
    return {
      columns: { BankConnection: await cols("BankConnection"), AccountingBankTransaction: await cols("AccountingBankTransaction"), AccountingEntry: await cols("AccountingEntry"), AccountingMovement: await cols("AccountingMovement") },
      indexes: idx, constraints: cons,
      rls: Object.fromEntries((tables as any[]).map((t) => [t.relname, Boolean(t.relrowsecurity)])),
      activeLive: live, activeSandbox: sandboxActive, unencryptedSecrets: plain,
    };
  } finally {
    await db.$disconnect();
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  if (!args.has("--staging")) { console.error("Refusing to run without --staging (this check is for a staging environment only)."); process.exit(2); }
  const url = process.env.DATABASE_URL || "";
  const mode = args.has("--live-rehearsal") ? "LIVE_REHEARSAL" : "SANDBOX_ONLY";
  let facts: Facts | null = null;
  let dbError: string | null = null;
  const refusal = evaluate({ env: process.env, facts: null, mode }).find((c) => c.id === "DB_NOT_PRODUCTION" && !c.ok);
  if (refusal) { console.error(`❌ ${refusal.message}\nNothing was read.`); process.exit(1); }
  try { facts = await collectFacts(url); } catch (e: any) { dbError = String(e?.message ?? e).split("\n").pop() ?? "database error"; }
  const checks = evaluate({ env: process.env, facts, mode, dbError });
  console.log(`Target database: ${redactUrl(url)}\nMode: ${mode}\n`);
  for (const c of checks) console.log(`${c.ok ? "✅" : c.severity === "WARN" ? "⚠️ " : "❌"} ${c.message}`);
  const failed = checks.filter((c) => !c.ok && c.severity === "FAIL");
  console.log(failed.length ? `\n❌ ${failed.length} blocking problem(s): do NOT continue.` : "\n✅ Nothing blocks this staging run (warnings, if any, are for a person to read).");
  process.exit(failed.length ? 1 : 0);
}

if (require.main === module) void main();
