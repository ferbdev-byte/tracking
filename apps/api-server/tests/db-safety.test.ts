/**
 * Guard for Prisma schema/migration commands (scripts/safe-prisma.js). It encodes the incident of
 * 02/11/2026: `prisma db push` fell back to DIRECT_URL from `.env` (production) because only
 * DATABASE_URL had been exported. No database is contacted by this test.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const guard = require('../scripts/lib/db-target-guard.js');
const schemaText = fs.readFileSync(path.resolve(__dirname, '../prisma/schema.prisma'), 'utf8');
const script = path.resolve(__dirname, '../scripts/safe-prisma.js');

const SECRET = 'S3cretPassw0rd-DoNotLeak';
const PROD_REF = guard.KNOWN_PRODUCTION_REFS[0];
const local = 'postgresql://postgres:p0test_local@localhost:55432/p0test';
const prodPooler = `postgresql://postgres.${PROD_REF}:${SECRET}@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true`;
const prodDirect = `postgresql://postgres.${PROD_REF}:${SECRET}@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres`;
const otherRef = 'abcdefghijklmnopqrst';
const stagingPooler = `postgresql://postgres.${otherRef}:${SECRET}@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres`;

const decide = (env: Record<string, string>, args = ['db', 'push']) => guard.evaluate({ args, env, schemaText });

let passed = 0;
const failures: string[] = [];
function test(name: string, fn: () => void) {
  try { fn(); passed++; console.log(`✅ PASS: ${name}`); }
  catch (error: any) { failures.push(name); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}

test('schema reads DATABASE_URL and DIRECT_URL (the guard checks every name the schema uses)', () => {
  assert.deepEqual(guard.schemaEnvNames(schemaText).sort(), ['DATABASE_URL', 'DIRECT_URL']);
});

test('INCIDENT: only DATABASE_URL given ⇒ refused (DIRECT_URL would silently come from .env)', () => {
  const d = decide({ DATABASE_URL: local });
  assert.equal(d.allowed, false);
  assert.match(d.reasons.join(' '), /DIRECT_URL: chưa được cấp trực tiếp/);
});

test('local throw-away database on both URLs ⇒ allowed', () => {
  const d = decide({ DATABASE_URL: local, DIRECT_URL: local });
  assert.equal(d.allowed, true, d.reasons.join('|'));
  assert.deepEqual(d.targets.map((t: any) => t.kind), ['local-test', 'local-test']);
});

test('production ref is refused on either URL, whatever else is set', () => {
  for (const env of [{ DATABASE_URL: prodPooler, DIRECT_URL: prodDirect }, { DATABASE_URL: local, DIRECT_URL: prodDirect }, { DATABASE_URL: prodPooler, DIRECT_URL: local }]) {
    const d = decide(env);
    assert.equal(d.allowed, false);
    assert.match(d.reasons.join(' '), /PRODUCTION/);
  }
});

test('production stays blocked even if someone allow-lists its ref', () => {
  const d = decide({ DATABASE_URL: prodPooler, DIRECT_URL: prodDirect, SAFE_PRISMA_ALLOWED_REFS: PROD_REF });
  assert.equal(d.allowed, false);
});

test('extra production refs can be declared with PROD_PROJECT_REFS', () => {
  const d = decide({ DATABASE_URL: stagingPooler, DIRECT_URL: stagingPooler, SAFE_PRISMA_ALLOWED_REFS: otherRef, PROD_PROJECT_REFS: otherRef });
  assert.equal(d.allowed, false);
});

test('unknown remote Supabase project is refused until explicitly allow-listed; then allowed', () => {
  assert.equal(decide({ DATABASE_URL: stagingPooler, DIRECT_URL: stagingPooler }).allowed, false);
  assert.equal(decide({ DATABASE_URL: stagingPooler, DIRECT_URL: stagingPooler, SAFE_PRISMA_ALLOWED_REFS: otherRef }).allowed, true);
});

test('unknown / unparseable / non-local hosts are refused', () => {
  for (const url of ['not a url', 'postgresql://u:p@db.example.com:5432/app_test', 'postgresql://u:p@10.0.0.5:5432/x_test', '']) {
    assert.equal(decide({ DATABASE_URL: url, DIRECT_URL: url }).allowed, false, url);
  }
});

test('a developer\'s real local database (e.g. tracking_db, postgres) is refused unless named explicitly', () => {
  const dev = 'postgresql://tracking_user:x@localhost:5432/tracking_db';
  assert.equal(decide({ DATABASE_URL: dev, DIRECT_URL: dev }).allowed, false);
  assert.equal(decide({ DATABASE_URL: 'postgresql://u:p@localhost:5432/postgres', DIRECT_URL: 'postgresql://u:p@localhost:5432/postgres' }).allowed, false);
  assert.equal(decide({ DATABASE_URL: dev, DIRECT_URL: dev, SAFE_PRISMA_ALLOW_DATABASES: 'tracking_db' }).allowed, true);
});

test('DATABASE_URL and DIRECT_URL pointing at different targets are refused', () => {
  const d = decide({ DATABASE_URL: local, DIRECT_URL: 'postgresql://postgres:x@localhost:55433/other_test' });
  assert.equal(d.allowed, false);
  assert.match(d.reasons.join(' '), /hai đích khác nhau/);
});

test('migrate dev/diff/reset also require an explicit, safe SHADOW_DATABASE_URL', () => {
  for (const args of [['migrate', 'dev'], ['migrate', 'diff'], ['migrate', 'reset']]) {
    assert.equal(decide({ DATABASE_URL: local, DIRECT_URL: local }, args).allowed, false, args.join(' '));
    assert.equal(decide({ DATABASE_URL: local, DIRECT_URL: local, SHADOW_DATABASE_URL: local }, args).allowed, true, args.join(' '));
    assert.equal(decide({ DATABASE_URL: local, DIRECT_URL: local, SHADOW_DATABASE_URL: prodDirect }, args).allowed, false, `${args.join(' ')} prod shadow`);
  }
});

test('offline commands (generate, validate) pass; unknown commands are refused', () => {
  assert.equal(decide({}, ['generate']).allowed, true);
  assert.equal(decide({}, ['validate']).allowed, true);
  assert.equal(decide({ DATABASE_URL: local, DIRECT_URL: local }, ['db', 'seed']).allowed, false);
  assert.equal(decide({ DATABASE_URL: local, DIRECT_URL: local }, []).allowed, false);
});

test('credentials never appear in the masked targets or in refusal reasons', () => {
  const d = decide({ DATABASE_URL: prodPooler, DIRECT_URL: prodDirect });
  const blob = JSON.stringify(d);
  assert.ok(!blob.includes(SECRET));
  assert.ok(!blob.includes(PROD_REF), 'full production ref is not echoed (only a short prefix)');
  assert.match(guard.mask(prodPooler), /:\*\*\*@/);
  assert.ok(!guard.mask(prodPooler).includes(SECRET));
});

// ---- the real entry point, executed as a subprocess (never reaches Prisma when refused)
function run(env: Record<string, string>, args: string[]) {
  const clean: NodeJS.ProcessEnv = { ...process.env };
  for (const key of ['DATABASE_URL', 'DIRECT_URL', 'SHADOW_DATABASE_URL', 'SAFE_PRISMA_ALLOWED_REFS', 'SAFE_PRISMA_ALLOW_DATABASES', 'PROD_PROJECT_REFS']) delete clean[key];
  return spawnSync(process.execPath, [script, ...args], { env: { ...clean, ...env }, encoding: 'utf8' });
}
test('entry point: reproduces the incident and exits 3 without running Prisma or leaking secrets', () => {
  const r = run({ DATABASE_URL: local }, ['--check-only', 'db', 'push']);
  assert.equal(r.status, 3);
  assert.match(r.stderr, /TỪ CHỐI thực thi/);
  assert.ok(!(r.stdout + r.stderr).includes('p0test_local'), 'password never printed');
});
test('entry point: production target ⇒ exit 3, secret and full ref absent from output', () => {
  const r = run({ DATABASE_URL: prodPooler, DIRECT_URL: prodDirect }, ['db', 'push']);
  assert.equal(r.status, 3);
  assert.ok(!(r.stdout + r.stderr).includes(SECRET));
  assert.ok(!(r.stdout + r.stderr).includes(PROD_REF));
  assert.match(r.stderr, /PRODUCTION/);
});
test('entry point: safe local target ⇒ exit 0 in --check-only and masks the password', () => {
  const r = run({ DATABASE_URL: local, DIRECT_URL: local }, ['--check-only', 'db', 'push']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /localhost:55432\/p0test/);
  assert.ok(!(r.stdout + r.stderr).includes('p0test_local'));
});
test('entry point: --audit-env classifies .env URLs without printing secrets', () => {
  const r = run({}, ['--audit-env']);
  assert.equal(r.status, 0);
  assert.ok(!/postgres\.[a-z0-9]{20}:[^*]/.test(r.stdout), 'no password in audit output');
  assert.ok(!/:[^:@\s*]{8,}@/.test(r.stdout), 'no credential-looking segment in audit output');
});
test('package.json routes db:push through the guard', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf8'));
  assert.match(pkg.scripts['db:push'], /safe-prisma\.js db push/);
  assert.ok(pkg.scripts['db:check-target']);
});

// ---- writing maintenance scripts (cleanup, seeds, resets) must not reach a non-local database
// eslint-disable-next-line @typescript-eslint/no-var-requires
const scriptGuard = require('../scripts/lib/assert-local-write-target.js');
import os from 'node:os';
function tempRoot(envText: string | null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-root-'));
  if (envText !== null) fs.writeFileSync(path.join(dir, '.env'), envText);
  return dir;
}
test('scripts: production URL in the environment is refused (no query is ever made)', () => {
  const d = scriptGuard.evaluateScriptTarget({ DATABASE_URL: prodPooler }, []);
  assert.equal(d.allowed, false);
  assert.ok(!JSON.stringify(d).includes(SECRET));
});
test('scripts: with nothing exported, a production URL in .env is detected the way Prisma would pick it up', () => {
  const root = tempRoot(`DATABASE_URL="${prodPooler}"
`);
  const d = scriptGuard.evaluateScriptTarget({}, [root]);
  assert.equal(d.allowed, false);
  assert.equal(d.source.endsWith('.env'), true);
  assert.ok(!JSON.stringify(d).includes(SECRET), 'secret not echoed');
});
test('scripts: exported local URL wins over a production .env; any local database name is accepted for dev tools', () => {
  const root = tempRoot(`DATABASE_URL="${prodPooler}"
`);
  assert.equal(scriptGuard.evaluateScriptTarget({ DATABASE_URL: 'postgresql://u:p@localhost:5432/tracking_db' }, [root]).allowed, true);
});
test('scripts: no URL at all, or a remote non-Supabase host, is refused', () => {
  assert.equal(scriptGuard.evaluateScriptTarget({}, [tempRoot(null)]).allowed, false);
  assert.equal(scriptGuard.evaluateScriptTarget({ DATABASE_URL: 'postgresql://u:p@db.example.com:5432/app' }, []).allowed, false);
});
test('scripts: every maintenance script that writes through Prisma/pg carries a target guard', () => {
  const dirs = [path.resolve(__dirname, '../scripts'), path.resolve(__dirname, '../prisma')];
  const unguarded: string[] = [];
  for (const dir of dirs) {
    for (const f of fs.readdirSync(dir)) {
      if (!/\.(js|ts)$/.test(f)) continue;
      const text = fs.readFileSync(path.join(dir, f), 'utf8');
      const usesDb = /PrismaClient|require\('pg'\)|from 'pg'/.test(text);
      const writes = /\.(create|update|updateMany|delete|deleteMany|upsert|createMany)\(|INSERT |UPDATE |DELETE FROM|TRUNCATE|executeRaw/i.test(text);
      const guarded = /assert-local-write-target|db-target-guard|PROD_PROJECT_REF|safe-prisma/.test(text);
      if (usesDb && writes && !guarded) unguarded.push(f);
    }
  }
  assert.deepEqual(unguarded, [], `unguarded writing scripts: ${unguarded.join(', ')}`);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
