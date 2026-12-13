// Which key opens the hub's read gate (routes/hubAccounting.ts), over HTTP on the PGlite fixture: HUB_READ_TOKEN; while it is unset, the
// hub's write key HUB_WRITE_TOKEN; never both at once; off (404) when neither is 32+ characters; and the answer still carries counts only.
// Which organisation: HUB_ORG_ID; else the only one; else the one with the single active website connection (as the blog gate); else 404.
// ACCOUNTING_TEST_PGLITE points to an isolated @electric-sql/pglite installation; no real database is touched.
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const express = require('express');

(async () => {
  const fx = await require('./accounting-fixture.cjs')(false);
  const root = path.resolve(__dirname, '..');
  for (const k of ['HUB_READ_TOKEN', 'HUB_WRITE_TOKEN', 'HUB_ORG_ID']) delete process.env[k];
  const { default: router, gateKey, hubOrg } = fx.load(path.join(root, 'src/routes/hubAccounting.ts'));
  const sites = fx.load(path.join(root, 'src/services/website/sites.ts'));
  await fx.db.exec(`CREATE TABLE IF NOT EXISTS "AuditLog" (id TEXT PRIMARY KEY,"organizationId" TEXT,"actorUserId" TEXT,action TEXT,"resourceType" TEXT,"resourceId" TEXT,metadata TEXT,"timestamp" TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  const app = express();
  app.use('/api/v1/hub/accounting', router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/hub/accounting';
  const realLog = console.log;
  console.log = () => {};
  const hub = async (key) => {
    const r = await fetch(base, { headers: key ? { authorization: 'Bearer ' + key } : {} });
    return { status: r.status, text: await r.text() };
  };
  const READ = 'hub-read-' + randomUUID() + randomUUID(), WRITE = 'hub-write-' + randomUUID() + randomUUID();
  const env = (read, write) => {
    for (const [k, v] of [['HUB_READ_TOKEN', read], ['HUB_WRITE_TOKEN', write]]) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  };
  process.env.HUB_ORG_ID = 'org-a';

  let failed = 0;
  const check = async (name, fn) => { try { await fn(); realLog('PASS: ' + name); } catch (error) { failed++; realLog('FAIL: ' + name + '\n  ' + String(error.stack || error.message).split('\n').join('\n  ')); } };

  await check('gateKey: read key wins; write key only while the read key is unset; short keys turn the gate off', async () => {
    assert.equal(gateKey({}), '');
    assert.equal(gateKey({ HUB_READ_TOKEN: READ, HUB_WRITE_TOKEN: WRITE }), READ);
    assert.equal(gateKey({ HUB_WRITE_TOKEN: WRITE }), WRITE);
    assert.equal(gateKey({ HUB_READ_TOKEN: '', HUB_WRITE_TOKEN: WRITE }), WRITE);
    assert.equal(gateKey({ HUB_WRITE_TOKEN: 'w'.repeat(31) }), '');
    assert.equal(gateKey({ HUB_READ_TOKEN: 'r'.repeat(31), HUB_WRITE_TOKEN: WRITE }), '', 'a short read key is a mistake to fix, not a reason to fall back');
  });

  await check('no key at all, or only a short write key: 404', async () => {
    env(undefined, undefined);
    assert.equal((await hub(WRITE)).status, 404);
    env(undefined, 'w'.repeat(31));
    assert.equal((await hub('w'.repeat(31))).status, 404);
  });

  await check('only HUB_WRITE_TOKEN set: it opens the read gate, the answer is counts only; a wrong key is 401', async () => {
    env(undefined, WRITE);
    const r = await hub(WRITE);
    assert.equal(r.status, 200, r.text);
    const json = JSON.parse(r.text);
    assert.deepEqual(Object.keys(json).sort(), ['at', 'groups', 'v']);
    for (const g of json.groups) assert.deepEqual(Object.keys(g).sort(), ['id', 'title', 'total']);
    assert.equal((await hub(WRITE + 'x')).status, 401);
    assert.equal((await hub(null)).status, 401);
    assert.equal((await hub(READ)).status, 401);
  });

  await check('both set: only the read key opens it; the write key is refused', async () => {
    env(READ, WRITE);
    assert.equal((await hub(READ)).status, 200);
    assert.equal((await hub(WRITE)).status, 401);
  });

  await check('no HUB_ORG_ID and several organisations: the organisation of the one active website connection; none or two is 404', async () => {
    env(undefined, WRITE);
    delete process.env.HUB_ORG_ID;
    assert.equal(await hubOrg(), null, 'org-a and org-b, no site: no guess');
    assert.equal((await hub(WRITE)).status, 404);
    await fx.prisma.$transaction((tx) => sites.create(tx, fx.actors.checker, { name: 'vi-du.vn' }));
    assert.equal(await hubOrg(), 'org-a');
    const r = await hub(WRITE);
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(Object.keys(JSON.parse(r.text)).sort(), ['at', 'groups', 'v']);
    process.env.HUB_ORG_ID = 'org-b';
    assert.equal(await hubOrg(), 'org-b', 'HUB_ORG_ID still decides');
    process.env.HUB_ORG_ID = 'khong-co';
    assert.equal(await hubOrg(), null, 'an unknown HUB_ORG_ID is not replaced by the site');
    delete process.env.HUB_ORG_ID;
    await fx.prisma.$transaction((tx) => sites.create(tx, fx.actors.outsiderOwner, { name: 'khac.vn' }));
    assert.equal(await hubOrg(), null, 'two organisations with an active site: no guess');
    assert.equal((await hub(WRITE)).status, 404);
  });

  server.close();
  console.log = realLog;
  console.log(failed ? failed + ' failed' : 'all passed (hub accounting key choice)');
  process.exit(failed ? 1 : 0);
})();
