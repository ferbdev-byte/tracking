// B255: DATABASE_URL gets connection_limit=10 and pool_timeout=20 unless it already names them (and is never logged), and a
// signed-in answer carries Server-Timing with its own Prisma call count: after a JSON body, through compression, side by side.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), { once } = require('node:events');
const ts = require('typescript'), express = require('express'), compression = require('compression');
const root = path.resolve(__dirname, '..'), logged = [];
const consoleSpy = new Proxy({}, { get: () => (...args) => logged.push(args.map(String).join(' ')) });
function load(file, mocks, env) {
  const mod = { exports: {} };
  const js = ts.transpileModule(fs.readFileSync(path.join(root, 'src', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { module: mod, exports: mod.exports, process: { env }, console: consoleSpy, performance, require: (id) => (id in mocks ? mocks[id] : require(id)) });
  return mod.exports;
}
const timing = load('utils/requestTiming.ts', {}, {});
function loadDb(env) {
  const made = [];
  class PrismaClient { constructor(options) { this.options = options; this.middleware = []; made.push(this); } $use(fn) { this.middleware.push(fn); } }
  const db = load('db.ts', { '@prisma/client': { PrismaClient }, './utils/requestTiming': timing }, env);
  return { db, client: made[0] };
}
// one Prisma call passing through the middleware db.ts registered
const call = (client, ms) => client.middleware.reduceRight((next, mw) => (params) => mw(params, next), async () => { await new Promise((r) => setTimeout(r, ms)); return 1; })({ action: 'queryRaw' });

(async () => {
  const url = 'postgresql://user:pw-secret@db.example.test:6543/postgres?pgbouncer=true';
  const { db, client } = loadDb({ DATABASE_URL: url });
  assert.equal(client.options.datasourceUrl, `${url}&connection_limit=10&pool_timeout=20`);
  assert.deepEqual({ ...client.options.transactionOptions }, { maxWait: 10000, timeout: 30000 }, 'the transaction limits stay');
  assert.equal(db.withPoolParams('postgresql://u@h/db'), 'postgresql://u@h/db?connection_limit=10&pool_timeout=20');
  assert.equal(db.withPoolParams('postgresql://u@h/db?connection_limit=5'), 'postgresql://u@h/db?connection_limit=5&pool_timeout=20', 'a limit already in the URL wins');
  assert.equal(db.withPoolParams('postgresql://u@h/db?pool_timeout=0&connection_limit=3'), 'postgresql://u@h/db?pool_timeout=0&connection_limit=3');
  // no DATABASE_URL in the environment: Prisma reads it from .env itself, as before
  assert.equal('datasourceUrl' in loadDb({}).client.options, false);

  const app = express();
  app.use(compression({ threshold: 1024 }));
  app.use(express.json());
  app.use(timing.serverTiming);
  app.use((req, _res, next) => { if (req.headers.authorization) req.authUser = { id: 'user-A' }; next(); });
  app.get('/page', async (_req, res) => { await Promise.all([call(client, 5), call(client, 5)]); await call(client, 5); res.json({ ok: true }); });
  app.get('/big', async (_req, res) => { await call(client, 1); res.json({ rows: 'x'.repeat(5000) }); });
  app.post('/save', async (req, res) => { await call(client, 1); res.json({ got: req.body.n }); });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`, auth = { authorization: 'Bearer test' };
  const save = () => fetch(`${base}/save`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ n: 7 }) });
  try {
    let r = await fetch(`${base}/page`, { headers: auth });
    assert.match(r.headers.get('server-timing'), /^total;dur=\d+\.\d, db;dur=\d+\.\d;desc="queries=3"$/);
    const [, total, dbMs] = /^total;dur=(\d+\.\d), db;dur=(\d+\.\d)/.exec(r.headers.get('server-timing')).map(Number);
    // two 5 ms calls side by side, then one more: about 10 ms with a call open (the sum, 15 ms, exceeded the request's own total)
    assert.ok(dbMs >= 9 && dbMs <= total, `db is the time with a call open, at most the total: ${r.headers.get('server-timing')}`);
    r = await fetch(`${base}/page`);
    assert.equal(r.headers.get('server-timing'), null, 'no header on an anonymous answer');
    r = await fetch(`${base}/big`, { headers: { ...auth, 'accept-encoding': 'gzip' } });
    assert.equal(r.headers.get('content-encoding'), 'gzip');
    assert.match(r.headers.get('server-timing'), /desc="queries=1"/, 'kept on a compressed answer');
    r = await save();
    assert.deepEqual(await r.json(), { got: 7 });
    assert.match(r.headers.get('server-timing'), /desc="queries=1"/, 'counted after the JSON body is read');
    const [a, b] = await Promise.all([fetch(`${base}/page`, { headers: auth }), save()]);
    assert.match(a.headers.get('server-timing'), /desc="queries=3"/, 'requests at the same time keep their own count');
    assert.match(b.headers.get('server-timing'), /desc="queries=1"/);
    // a call outside any request (cron, startup) still runs and is counted nowhere
    assert.equal(await call(client, 1), 1);
  } finally { server.close(); }
  assert.ok(!logged.some((line) => line.includes('pw-secret')), 'the database URL never reaches the log');
  console.log('PASS: pool params added unless already in DATABASE_URL (never logged); Server-Timing with the Prisma call count per signed-in request');
})().catch((e) => { console.error(e); process.exitCode = 1; });
