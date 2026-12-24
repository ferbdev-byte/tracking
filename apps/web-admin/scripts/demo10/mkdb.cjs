// B239d load test: creates the local test database (default p0test_b239d_e2e) on the local Postgres 55433 if missing.
// Run from the worktree root with node_modules present: node apps/web-admin/scripts/demo10/mkdb.cjs
'use strict';
const { Client } = require('pg');
const seed = require('../../../api-server/scripts/e2e-local.seed.example.json');
const DB = process.env.DEMO10_DB || 'p0test_b239d_e2e';
if (!/^p0test_[a-z0-9_]+$/.test(DB)) throw new Error('DEMO10_DB must look like p0test_<name>');
(async () => {
  const client = new Client({ host: '127.0.0.1', port: 55433, user: seed.database.user, password: seed.database.password, database: 'postgres' });
  await client.connect();
  const { rows } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB]);
  if (!rows.length) await client.query(`CREATE DATABASE "${DB}" TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER icu ICU_LOCALE 'und' LOCALE 'C'`);
  console.log(rows.length ? `${DB} already there` : `${DB} created`);
  await client.end();
})().catch((error) => { console.error(error.message); process.exit(1); });
