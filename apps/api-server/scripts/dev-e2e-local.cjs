#!/usr/bin/env node
'use strict';
/**
 * Local E2E stack for web-admin — throwaway PostgreSQL in Docker (container `tracking_e2e`), NEVER production.
 *
 *   node scripts/dev-e2e-local.cjs                   start api-server (`npm run dev`) on the e2e port with the e2e environment
 *   node scripts/dev-e2e-local.cjs setup [--reset]   prisma db push + raw SQL migrations (bank tables, CHECKs, RLS) + prisma generate
 *   node scripts/dev-e2e-local.cjs seed              organisation, roles, permissions, accounts and sample data (idempotent)
 *   node scripts/dev-e2e-local.cjs smoke [--as u]    GET /health + POST /api/v1/auth/login against the running api (default: SUPER_ADMIN)
 *   node scripts/dev-e2e-local.cjs env               print the injected environment (secrets masked)
 *   node scripts/dev-e2e-local.cjs run <cmd...>      run any command with the e2e environment (e.g. `run npx prisma studio`)
 *
 * Every value comes from scripts/e2e-local.seed.example.json (local-only, not real secrets). Safety rules:
 *   - This file never reads `.env` (which points at production on this machine).
 *   - Every variable `.env` defines is set explicitly here; dotenv never overrides an existing variable, so no production
 *     value can slip in. Additionally the api is started with NODE_OPTIONS=--require <this file>, which turns
 *     `dotenv.config()` into a no-op inside the api process (see installDotenvGuard).
 *   - Schema commands go through scripts/safe-prisma.js (DATABASE_URL and DIRECT_URL explicit, local throwaway DB only).
 *   - Bank providers: LIVE connections, webhooks, polling and the inbox worker are all off; storage is the local mock.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const apiRoot = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'e2e-local.seed.example.json');
const win = process.platform === 'win32';

// ---------------------------------------------------------------------------------------------------------------------
// Preload mode (NODE_OPTIONS=--require): make dotenv.config() inert so apps/api-server/.env is never parsed.
// ---------------------------------------------------------------------------------------------------------------------
function installDotenvGuard() {
  if (process.env.TRACKING_E2E_LOCAL !== '1') return;
  try {
    const dotenv = require('dotenv');
    let warned = false;
    dotenv.config = function guardedConfig(options) {
      if (!warned) {
        warned = true;
        console.error(`[e2e] dotenv.config() bypassed for ${options && options.path ? options.path : '.env'} - environment comes from dev-e2e-local.cjs only`);
      }
      return { parsed: {} };
    };
  } catch {
    /* dotenv not resolvable from here: nothing to guard */
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Configuration and environment
// ---------------------------------------------------------------------------------------------------------------------
function loadConfig() {
  const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const u = new URL(cfg.database.url);
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(u.hostname)) throw new Error('e2e database host must be local');
  if (u.hostname !== '127.0.0.1') console.error('[e2e] note: use 127.0.0.1 rather than localhost (first connect through localhost can trip Prisma P2028)');
  return cfg;
}

function mask(url) {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.username ? u.username + ':***@' : ''}${u.hostname}${u.port ? ':' + u.port : ''}${u.pathname}`;
  } catch {
    return '<invalid url>';
  }
}

const SECRET_KEYS = new Set(['JWT_SECRET', 'BANK_SECRETS_KEY', 'BANK_SECRETS_KEY_PREVIOUS', 'DATABASE_URL', 'DIRECT_URL']);

function e2eEnv(cfg, extra = {}) {
  const api = `http://127.0.0.1:${cfg.api.port}`;
  const webOrigins = [`http://127.0.0.1:${cfg.webAdmin.port}`, `http://localhost:${cfg.webAdmin.port}`];
  const developer = cfg.accounts.find((a) => a.developer);
  if (!developer) throw new Error('config has no developer (IT) account');
  const preload = win ? __filename.replace(/\\/g, '/') : __filename;
  const nodeOptions = [process.env.NODE_OPTIONS, `--require ${/\s/.test(preload) ? JSON.stringify(preload) : preload}`].filter(Boolean).join(' ');
  return {
    ...process.env,
    TRACKING_E2E_LOCAL: '1',
    NODE_OPTIONS: nodeOptions,
    NODE_ENV: 'development',
    // database (both URLs: Prisma must never fall back to .env for either)
    DATABASE_URL: cfg.database.url,
    DIRECT_URL: cfg.database.url,
    SAFE_PRISMA_ALLOW_DATABASES: cfg.database.name,
    PRISMA_HIDE_UPDATE_MESSAGE: '1',
    // server
    PORT: String(cfg.api.port),
    API_LISTEN_HOST: '127.0.0.1', // the e2e API stays off the LAN and Tailscale
    NEXT_PUBLIC_API_URL: api,
    EXPO_PUBLIC_API_URL: api,
    JWT_SECRET: cfg.api.jwtSecret,
    CORS_ORIGIN: webOrigins.join(','),
    WEB_ADMIN_ORIGIN: webOrigins[0],
    RATE_LIMIT_LOGIN: '1000',
    RATE_LIMIT_API: '5000',
    PERF_LOG: '',
    // storage: local mock only, no Supabase client is created (both keys present but empty)
    SUPABASE_URL: '',
    SUPABASE_SERVICE_ROLE_KEY: '',
    SUPABASE_SALARY_BUCKET: '',
    TEST_MODE_MOCK_STORAGE: 'true',
    // developer tools (IT user with username `vongoccuong` whose id is listed in DEV_USER_IDS)
    DEV_TOOLS_ENABLED: 'true',
    DEV_USER_IDS: developer.id,
    DEV_SNAPSHOTS_ENABLED: 'true',
    AUTH_SESSIONS_ENABLED: 'true',
    // bank providers: sandbox only, nothing polls or listens
    BANK_LIVE_ENABLED: 'false',
    BANK_WEBHOOKS_ENABLED: 'false',
    BANK_WORKER_ENABLED: 'false',
    BANK_POLLING_ENABLED: 'false',
    BANK_SECRETS_KEY: cfg.api.bankSecretsKey,
    BANK_SECRETS_KEY_PREVIOUS: '',
    // jobs / identity: off
    LOCATION_RETENTION_ENABLED: 'false',
    LOCATION_RETENTION_DAYS: '90',
    SELF_REGISTRATION_ENABLED: 'false',
    SELF_REGISTRATION_ORGANIZATION_ID: '',
    SELF_REGISTRATION_ROLE_ID: '',
    FIREBASE_AUTH_PROJECT_ID: '',
    ...extra,
  };
}

function printEnv(cfg) {
  const env = e2eEnv(cfg);
  const keys = Object.keys(env).filter((k) => !(k in process.env) || k === 'NODE_OPTIONS' || k === 'PORT' || k === 'NODE_ENV');
  for (const k of keys.sort()) {
    const v = env[k];
    const shown = SECRET_KEYS.has(k) ? (k.endsWith('_URL') ? mask(v) : v ? '***' : '(empty)') : v === '' ? '(empty)' : v;
    console.log(`${k}=${shown}`);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------------------------------
// On Windows `.cmd` shims need a shell; pass ONE command string there (args are simple tokens) to avoid DEP0190.
function spawnWith(fn, cmd, args, opts) {
  const bin = win && (cmd === 'npm' || cmd === 'npx') ? cmd + '.cmd' : cmd;
  return win ? fn([bin, ...args].join(' '), { ...opts, shell: true }) : fn(bin, args, opts);
}

function runSync(cfg, cmd, args, opts = {}) {
  const r = spawnWith(spawnSync, cmd, args, { cwd: apiRoot, stdio: 'inherit', env: e2eEnv(cfg, opts.extraEnv) });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} exited with ${r.status === null ? 'signal ' + r.signal : r.status}`);
}

async function pgClient(cfg) {
  const { Client } = require('pg');
  const client = new Client({ connectionString: cfg.database.url, connectionTimeoutMillis: 4000 });
  await client.connect();
  return client;
}

async function waitForDb(cfg, attempts = 20) {
  for (let i = 1; i <= attempts; i++) {
    try {
      const c = await pgClient(cfg);
      await c.query('SELECT 1');
      await c.end();
      return;
    } catch (err) {
      if (i === attempts) {
        throw new Error(`database ${mask(cfg.database.url)} is not reachable (${err.message}). Start it with:\n` +
          `  docker run -d --name ${cfg.database.container} -e POSTGRES_PASSWORD=${cfg.database.password} -e POSTGRES_DB=${cfg.database.name} -p 127.0.0.1:${cfg.database.port}:5432 ${cfg.database.image}\n` +
          `  (or: docker start ${cfg.database.container})`);
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// setup: db push (schema.prisma) + raw SQL that schema.prisma cannot describe + prisma generate
// ---------------------------------------------------------------------------------------------------------------------
// Tables/columns/constraints/triggers that exist only in migration SQL (compare tests/accounting-fixture.cjs:28-34).
// 20261030 (internal accounting), 20261102 (parties) and 20261103 (accounts) are covered by schema.prisma models.
const RAW_MIGRATIONS = [
  '20261031090000_accounting_bank',           // AccountingBankTransaction, AccountingBankHistory
  '20261104090000_accounting_bank_m1',        // statement columns, AccountingBankImport
  '20261105090000_bank_provider_integration', // BankConnection, BankWebhookInbox, AccountingFundingTransfer, triggers
  '20261106090000_bank_polling',              // polling columns on BankConnection
  '20261107090000_accounting_m2_posting',     // idempotent: FKs/CHECK on columns db push already created
  '20261108090000_accounting_direct_post_check', // self-approve CHECK as production has it
];
// db push does not enable RLS; production migrations do (the server connects as owner, so RLS is inert either way).
const RLS_TABLES = ['AccountingEntry', 'AccountingSettlement', 'AccountingMovement', 'AccountingDocument', 'AccountingHistory',
  'AccountingAdjustment', 'AccountingParty', 'AccountingAccount'];

async function setup(cfg, reset) {
  await waitForDb(cfg);
  const client = await pgClient(cfg);
  const exists = async (table) => (await client.query('SELECT to_regclass($1) AS r', [`public."${table}"`])).rows[0].r !== null;
  if (await exists('User')) {
    if (!reset) {
      await client.end();
      throw new Error('the e2e database already has tables. Re-run with `setup --reset` to drop schema public and rebuild it (e2e data only).');
    }
    console.error('[e2e] --reset: dropping schema public of the e2e database');
    await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  }
  await client.end();

  console.error('[e2e] prisma db push (guarded by scripts/safe-prisma.js)');
  runSync(cfg, 'node', ['scripts/safe-prisma.js', 'db', 'push', '--skip-generate']);

  const c2 = await pgClient(cfg);
  for (const name of RAW_MIGRATIONS) {
    const file = path.join(apiRoot, 'prisma', 'migrations', name, 'migration.sql');
    console.error(`[e2e] applying raw SQL ${name}`);
    await c2.query(fs.readFileSync(file, 'utf8'));
  }
  for (const t of RLS_TABLES) await c2.query(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY`);
  const tables = (await c2.query(`SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'`)).rows[0].n;
  const checks = (await c2.query(`SELECT count(*)::int AS n FROM pg_constraint WHERE contype='c' AND conrelid::regclass::text LIKE '%Accounting%'`)).rows[0].n;
  await c2.end();
  console.error(`[e2e] schema ready: ${tables} tables; ${checks} CHECK constraints on Accounting* tables (a db-push DB lacks the CHECKs of 20261030_internal_accounting, e.g. approvedBy<>createdBy)`);

  console.error('[e2e] prisma generate');
  runSync(cfg, 'npx', ['prisma', 'generate']);
}

// ---------------------------------------------------------------------------------------------------------------------
// seed: organisation, roles, permissions, accounts, sample data
// ---------------------------------------------------------------------------------------------------------------------
const PERMISSIONS = [
  ['users.view', 'Xem danh sách nhân viên'], ['users.manage', 'Quản lý tài khoản nhân viên'],
  ['tracking.view', 'Xem vị trí'], ['tracking.live', 'Theo dõi trực tiếp'], ['tracking.history', 'Xem lịch sử di chuyển'],
  ['checkin.view', 'Xem điểm danh'], ['checkin.create', 'Điểm danh'],
  ['attendance.view', 'Xem chấm công'], ['reports.view', 'Xem báo cáo tổng hợp'],
  ['system.manage', 'Quản trị hệ thống'], ['schedule.manage', 'Quản lý lịch ca làm việc và giờ sẵn sàng theo tuần (109 & 110)'],
  ['leave.create', 'Create leave requests'], ['leave.view', 'View leave requests in scope'], ['leave.approve', 'Approve or reject leave requests'],
  ['report.create', 'Submit daily reports'], ['report.view', 'View reports in scope'],
];
const ALL = PERMISSIONS.map(([a]) => a);
const ROLE_PERMISSIONS = {
  SUPER_ADMIN: ALL, IT: ALL, ADMIN: ALL,
  MANAGER: ['users.view', 'tracking.view', 'tracking.live', 'tracking.history', 'checkin.view', 'attendance.view', 'reports.view',
    'leave.create', 'leave.view', 'leave.approve', 'report.create', 'report.view'],
  ACCOUNTANT: ['users.view', 'tracking.view', 'attendance.view', 'reports.view', 'leave.view', 'report.view'],
  EMPLOYEE: ['checkin.create', 'tracking.view', 'checkin.view', 'attendance.view', 'leave.create', 'leave.view', 'report.create', 'report.view'],
};
const RBAC_NAME = (role) => (role === 'USER' ? 'EMPLOYEE' : role);

const COMPANY = { lat: 9.9786998, lng: 105.1032723 };
const DEPARTMENTS = [
  { key: 'ky-thuat', id: 'e2e-dept-ky-thuat', name: 'Phòng Kỹ thuật' },
  { key: 'kinh-doanh', id: 'e2e-dept-kinh-doanh', name: 'Phòng Kinh doanh' },
  { key: 'ke-toan', id: 'e2e-dept-ke-toan', name: 'Phòng Kế toán – Hành chính' },
];
const TEAMS = [
  { key: 'thi-cong-a', id: 'e2e-team-thi-cong-a', department: 'ky-thuat', name: 'Đội thi công A' },
  { key: 'thi-cong-b', id: 'e2e-team-thi-cong-b', department: 'ky-thuat', name: 'Đội thi công B' },
  { key: 'kinh-doanh-1', id: 'e2e-team-kinh-doanh-1', department: 'kinh-doanh', name: 'Đội kinh doanh 1' },
];

// Calendar helpers in Asia/Ho_Chi_Minh (UTC+7)
function vnToday() {
  const d = new Date(Date.now() + 7 * 3600e3);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() };
}
const vnAt = (dayOffset, hour, minute = 0) => { const t = vnToday(); return new Date(Date.UTC(t.y, t.m, t.d + dayOffset, hour - 7, minute)); };
const vnDate = (dayOffset) => { const t = vnToday(); return new Date(Date.UTC(t.y, t.m, t.d + dayOffset)); };
const ymd = (dayOffset) => vnDate(dayOffset).toISOString().slice(0, 10);
const stripAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const normalizeName = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const hex = (n) => require('node:crypto').randomBytes(n).toString('hex');
// Accounting APIs validate ids as UUIDs, so seeded accounting rows get a stable UUID derived from a readable key.
const aid = (key) => { const h = require('node:crypto').createHash('md5').update(key).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };

async function seed(cfg) {
  // This process writes through PrismaClient itself: give it the e2e environment first, then let the shared guard
  // confirm the target is local (without this it would fall back to .env, i.e. production, and refuse).
  const { NODE_OPTIONS: _ignored, ...env } = e2eEnv(cfg);
  Object.assign(process.env, env);
  require('./lib/assert-local-write-target')(__filename);
  await waitForDb(cfg);
  let PrismaClient, bcrypt;
  try {
    ({ PrismaClient } = require('@prisma/client'));
    bcrypt = require('bcryptjs');
  } catch (err) {
    throw new Error(`cannot load @prisma/client / bcryptjs (${err.message}). Run \`node scripts/dev-e2e-local.cjs setup\` first.`);
  }
  const prisma = new PrismaClient({ datasources: { db: { url: cfg.database.url } } });
  const org = cfg.organization;
  const by = (username) => cfg.accounts.find((a) => a.username === username);
  const ids = Object.fromEntries(cfg.accounts.map((a) => [a.username, a.id]));
  const dept = Object.fromEntries(DEPARTMENTS.map((d) => [d.key, d.id]));
  const team = Object.fromEntries(TEAMS.map((t) => [t.key, t.id]));
  const up = (model, id, data) => prisma[model].upsert({ where: { id }, update: data, create: { id, ...data } });

  try {
    // 1. permissions + system roles + grants
    for (const [action, description] of PERMISSIONS) {
      await prisma.permission.upsert({ where: { action }, update: { description }, create: { action, description } });
    }
    const roleIds = {};
    for (const name of Object.keys(ROLE_PERMISSIONS)) {
      let role = await prisma.role.findFirst({ where: { name, isSystem: true, organizationId: null } });
      if (!role) role = await prisma.role.create({ data: { name, isSystem: true, description: `System ${name} role` } });
      roleIds[name] = role.id;
    }
    const perms = await prisma.permission.findMany();
    const permId = Object.fromEntries(perms.map((p) => [p.action, p.id]));
    let grants = 0;
    for (const [name, actions] of Object.entries(ROLE_PERMISSIONS)) {
      for (const action of actions) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: roleIds[name], permissionId: permId[action] } },
          update: {}, create: { roleId: roleIds[name], permissionId: permId[action] },
        });
        grants++;
      }
    }
    console.log(`[seed] permissions ${perms.length}, system roles ${Object.keys(roleIds).length}, grants ${grants}`);

    // 2. organisation, departments, teams
    await up('organization', org.id, { name: org.name });
    for (const d of DEPARTMENTS) await up('department', d.id, { organizationId: org.id, name: d.name });
    for (const t of TEAMS) await up('team', t.id, { organizationId: org.id, departmentId: dept[t.department], name: t.name });

    // 3. accounts (shared e2e password; bcrypt like the real login path)
    const hash = await bcrypt.hash(cfg.password, 10);
    for (const a of cfg.accounts) {
      const deptName = DEPARTMENTS.find((d) => d.key === a.department)?.name || null;
      const data = {
        username: a.username, password: hash, role: a.role, isActive: a.isActive !== false,
        fullName: a.fullName, employeeCode: a.employeeCode, position: a.position || null, department: deptName,
        email: `${a.username}@e2e.local`, phone: `09${String(a.employeeCode.replace(/\D/g, '')).padStart(8, '0').slice(-8)}`,
        attendanceMode: a.attendanceMode || 'NORMAL',
        attendanceExemptNote: a.attendanceMode === 'EXEMPT' ? 'Nhân viên kinh doanh làm việc bên ngoài (mẫu)' : null,
        organizationId: org.id, roleId: roleIds[RBAC_NAME(a.role)],
        departmentId: a.department ? dept[a.department] : null, teamId: a.team ? team[a.team] : null,
      };
      await prisma.user.upsert({ where: { id: a.id }, update: data, create: { id: a.id, ...data } });
    }
    await prisma.user.updateMany({ where: { organizationId: org.id, id: { in: cfg.accounts.filter((a) => a.username !== 'superadmin').map((a) => a.id) } }, data: { createdById: ids.superadmin } });
    // manager scope: department Kỹ thuật (XOR constraint: department only)
    await up('managerAssignment', 'e2e-mgr-assign-1', { userId: ids.manager, organizationId: org.id, departmentId: dept['ky-thuat'], teamId: null });
    console.log(`[seed] organisation ${org.id}, ${DEPARTMENTS.length} departments, ${TEAMS.length} teams, ${cfg.accounts.length} accounts`);

    // 4. geofences, tasks
    await up('geofence', 'e2e-geo-1', { organizationId: org.id, name: 'Trụ sở công ty', description: 'Bán kính 300 m quanh văn phòng', radius: 300, centerLat: COMPANY.lat, centerLng: COMPANY.lng, isActive: true, polygon: null });
    await up('geofence', 'e2e-geo-2', { organizationId: org.id, name: 'Công trình Khu A', description: 'Vùng đa giác công trình', radius: null, centerLat: null, centerLng: null, isActive: true,
      // GeoJSON [lng, lat], closed ring — same shape the web Leaflet-Draw flow saves.
      polygon: { type: 'Polygon', coordinates: [[[COMPANY.lng + 0.004, COMPANY.lat + 0.004], [COMPANY.lng + 0.010, COMPANY.lat + 0.004], [COMPANY.lng + 0.010, COMPANY.lat + 0.009], [COMPANY.lng + 0.004, COMPANY.lat + 0.009], [COMPANY.lng + 0.004, COMPANY.lat + 0.004]]] } });
    await up('task', 'e2e-task-1', { organizationId: org.id, name: 'Bảo trì trạm phát sóng Q1', description: 'Kiểm tra tín hiệu và bảo trì định kỳ', status: 'IN_PROGRESS', assignedTo: ids.nv01 });
    await up('task', 'e2e-task-2', { organizationId: org.id, name: 'Giao vật tư công trình Khu A', description: 'Chuyển 20 cuộn cáp và phụ kiện', status: 'PENDING', assignedTo: ids.nv03 });
    await up('taskPoint', 'e2e-task-1-p1', { taskId: 'e2e-task-1', name: 'Bảo Long Scrap (Công ty)', latitude: COMPANY.lat, longitude: COMPANY.lng, order: 1, status: 'ARRIVED' });
    await up('taskPoint', 'e2e-task-1-p2', { taskId: 'e2e-task-1', name: 'Trạm BTS Khu A', latitude: COMPANY.lat + 0.006, longitude: COMPANY.lng + 0.007, order: 2, status: 'PENDING' });
    await up('taskPoint', 'e2e-task-2-p1', { taskId: 'e2e-task-2', name: 'Kho vật tư', latitude: COMPANY.lat - 0.003, longitude: COMPANY.lng + 0.002, order: 1, status: 'PENDING' });

    // 5. work shifts (this week), weekly availability, exempt day
    const monday = -(((new Date(Date.now() + 7 * 3600e3).getUTCDay() + 6) % 7)); // offset of this week's Monday
    const workers = ['nv01', 'nv02', 'nv03', 'nv04', 'manager'];
    let shifts = 0;
    for (const u of workers) {
      for (let i = 0; i < 6; i++) {
        const off = monday + i;
        const status = off < 0 ? 'COMPLETED' : 'SCHEDULED';
        await up('workShift', `e2e-shift-${u}-${i}`, { userId: ids[u], organizationId: org.id, title: i === 5 ? 'Ca sáng thứ Bảy' : 'Ca hành chính',
          startTime: vnAt(off, 8), endTime: vnAt(off, i === 5 ? 12 : 17), location: u === 'nv04' ? 'Văn phòng' : 'Công trình Khu A', notes: null, status });
        shifts++;
      }
    }
    for (let day = 1; day <= 5; day++) await up('weeklyAvailability', `e2e-avail-nv01-${day}`, { userId: ids.nv01, organizationId: org.id, dayOfWeek: day, startMinute: 480, endMinute: 1020 });
    await prisma.exemptDayOff.upsert({ where: { userId_date: { userId: ids.nv05, date: ymd(0) } }, update: {}, create: { id: 'e2e-exempt-1', userId: ids.nv05, organizationId: org.id, date: ymd(0), note: 'Nghỉ linh hoạt (mẫu)', createdById: ids.admin } });
    console.log(`[seed] ${shifts} work shifts, weekly availability, exempt day`);

    // 6. attendance (yesterday ended, today active), locations, check-ins
    const near = (i, k = 1) => ({ lat: COMPANY.lat + Math.sin(i / 3) * 0.002 * k, lng: COMPANY.lng + Math.cos(i / 4) * 0.002 * k });
    for (const [idx, u] of ['nv01', 'nv02', 'nv03', 'nv04'].entries()) {
      await up('attendance', `e2e-att-${u}-y`, { userId: ids[u], organizationId: org.id, status: 'ENDED', startTime: vnAt(-1, 8, 2 + idx), endTime: vnAt(-1, 17, 5 + idx),
        startLatitude: COMPANY.lat, startLongitude: COMPANY.lng, startAccuracy: 8, endLatitude: near(idx).lat, endLongitude: near(idx).lng, endAccuracy: 12, lastHeartbeatAt: vnAt(-1, 17, 5 + idx) });
      await up('attendanceBreak', `e2e-att-${u}-y-break`, { attendanceId: `e2e-att-${u}-y`, startTime: vnAt(-1, 12), endTime: vnAt(-1, 13), reason: 'Nghỉ trưa' });
    }
    for (const [idx, u] of ['nv01', 'nv02'].entries()) {
      await up('attendance', `e2e-att-${u}-t`, { userId: ids[u], organizationId: org.id, status: 'ACTIVE', startTime: vnAt(0, 8, 5 + idx), endTime: null,
        startLatitude: COMPANY.lat, startLongitude: COMPANY.lng, startAccuracy: 6, endLatitude: null, endLongitude: null, endAccuracy: null, lastHeartbeatAt: new Date() });
      for (let i = 0; i < 12; i++) {
        const p = near(i + idx * 5, 1 + idx);
        await prisma.location.upsert({ where: { eventId: `e2e-loc-${u}-${i}` }, update: {}, create: { eventId: `e2e-loc-${u}-${i}`, userId: ids[u], organizationId: org.id,
          latitude: p.lat, longitude: p.lng, accuracy: 10 + i, speed: 1.2, heading: (i * 30) % 360, deviceTime: vnAt(0, 8, 10 + i * 5), serverTime: vnAt(0, 8, 10 + i * 5) } });
      }
    }
    const checkins = [['nv01', 'e2e-chk-1', vnAt(0, 8, 6)], ['nv03', 'e2e-chk-2', vnAt(0, 9, 15)], ['nv04', 'e2e-chk-3', vnAt(-1, 8, 1)]];
    for (const [u, eventId, t] of checkins) {
      await prisma.checkin.upsert({ where: { eventId }, update: {}, create: { eventId, userId: ids[u], organizationId: org.id, type: 'REGULAR', latitude: COMPANY.lat, longitude: COMPANY.lng, accuracy: 5, deviceTime: t, serverTime: t, imageUrl: null, syncStatus: 'SYNCED' } });
    }
    console.log('[seed] attendance (4 ended, 2 active), 24 GPS points, 3 check-ins');

    // 7. leave requests, daily reports, notifications, audit log
    const leaves = [
      ['e2e-leave-1', 'nv01', 'ANNUAL', 3, 4, 'Về quê có việc gia đình', 'PENDING'],
      ['e2e-leave-2', 'nv02', 'SICK', -2, -2, 'Khám bệnh định kỳ', 'APPROVED'],
      ['e2e-leave-3', 'nv03', 'UNPAID', 7, 9, 'Việc riêng', 'PENDING'],
      ['e2e-leave-4', 'nv04', 'ANNUAL', -10, -8, 'Nghỉ phép năm', 'APPROVED'],
      ['e2e-leave-5', 'nv02', 'OTHER', 1, 1, 'Đi học bổ túc', 'REJECTED'],
    ];
    for (const [id, u, type, s, e, reason, status] of leaves) {
      await up('leaveRequest', id, { userId: ids[u], organizationId: org.id, type, startDate: vnDate(s), endDate: vnDate(e), reason, status, rejectReason: status === 'REJECTED' ? 'Trùng lịch thi công' : null });
    }
    const reports = [['nv01', -1, 'Hoàn thành kiểm tra 2 trạm BTS, ghi nhận 1 trạm tín hiệu yếu.'], ['nv02', -1, 'Thay cáp quang đoạn Khu A, chờ nghiệm thu.'], ['nv03', -2, 'Giao 20 cuộn cáp cho công trình.'], ['nv04', -1, 'Gặp 3 khách hàng, chốt 1 hợp đồng.']];
    for (const [u, off, content] of reports) {
      await prisma.dailyReport.upsert({ where: { userId_date: { userId: ids[u], date: vnDate(off) } }, update: { content }, create: { id: `e2e-report-${u}-${-off}`, userId: ids[u], organizationId: org.id, date: vnDate(off), content, imageUrls: '[]' } });
    }
    const notes = [['e2e-notif-1', 'superadmin', 'LEAVE_REQUEST', 'Đơn nghỉ phép mới', 'Nguyễn Văn An gửi đơn nghỉ phép năm (2 ngày).'], ['e2e-notif-2', 'superadmin', 'PAYROLL', 'Điều chỉnh lương chờ duyệt', 'Kế toán đề nghị điều chỉnh phiếu lương của Trần Thị Bình.'], ['e2e-notif-3', 'admin', 'SYSTEM', 'Tài khoản bị khóa', 'Tài khoản nv06 đã bị vô hiệu hóa.']];
    for (const [id, u, type, title, body] of notes) await up('notification', id, { organizationId: org.id, userId: ids[u], type, title, body, isRead: false });
    const audits = [['e2e-audit-1', 'USER_CREATE', 'User', ids.nv06], ['e2e-audit-2', 'LEAVE_APPROVE', 'LeaveRequest', 'e2e-leave-2'], ['e2e-audit-3', 'PAYROLL_PUBLISH', 'PayrollPeriod', 'e2e-payroll-prev']];
    for (const [id, action, resourceType, resourceId] of audits) await up('auditLog', id, { organizationId: org.id, actorUserId: ids.superadmin, action, resourceType, resourceId, metadata: JSON.stringify({ source: 'e2e-seed' }), ipAddress: '127.0.0.1' });
    console.log(`[seed] ${leaves.length} leave requests, ${reports.length} daily reports, ${notes.length} notifications, ${audits.length} audit rows`);

    // 8. payroll: previous month published, current month draft, salary profiles, one pending adjustment
    const t = vnToday();
    const prev = new Date(Date.UTC(t.y, t.m - 1, 1));
    const periods = [
      { id: 'e2e-payroll-prev', month: prev.getUTCMonth() + 1, year: prev.getUTCFullYear(), status: 'PUBLISHED', salaryStatus: 'PUBLISHED' },
      { id: 'e2e-payroll-cur', month: t.m + 1, year: t.y, status: 'DRAFT', salaryStatus: 'DRAFT' },
    ];
    for (const p of periods) {
      const published = p.status === 'PUBLISHED';
      await prisma.payrollPeriod.upsert({ where: { organizationId_month_year: { organizationId: org.id, month: p.month, year: p.year } },
        update: {}, create: { id: p.id, organizationId: org.id, name: `Bảng công tháng ${p.month}/${p.year}`, month: p.month, year: p.year, status: p.status, salaryStatus: p.salaryStatus,
          note: published ? 'Đã phát hành (dữ liệu mẫu)' : 'Đang lập', createdById: ids.superadmin, publishedAt: published ? vnAt(-5, 9) : null, publishedById: published ? ids.superadmin : null,
          salaryPublishedAt: published ? vnAt(-4, 9) : null, salaryPublishedById: published ? ids.superadmin : null } });
    }
    const prevPeriod = await prisma.payrollPeriod.findFirst({ where: { organizationId: org.id, month: periods[0].month, year: periods[0].year } });
    const curPeriod = await prisma.payrollPeriod.findFirst({ where: { organizationId: org.id, month: periods[1].month, year: periods[1].year } });
    await up('payrollStatusHistory', 'e2e-payroll-hist-1', { periodId: prevPeriod.id, fromStatus: 'DRAFT', toStatus: 'PUBLISHED', actorId: ids.superadmin, reason: 'Phát hành bảng công (mẫu)' });
    const salaries = { nv01: [8000000, 500000, 0, 24], nv02: [8500000, 500000, 300000, 25], nv03: [7000000, 800000, 0, 26], nv04: [9000000, 0, 500000, 22] };
    for (const [u, [base, pos, resp, days]] of Object.entries(salaries)) {
      await prisma.employeeSalaryProfile.upsert({ where: { organizationId_userId: { organizationId: org.id, userId: ids[u] } }, update: {}, create: { id: `e2e-salary-${u}`, organizationId: org.id, userId: ids[u], baseSalary: BigInt(base), positionBonus: BigInt(pos), responsibilityBonus: BigInt(resp), note: null } });
      const income = BigInt(base + pos + resp), other = BigInt(300000), deduction = BigInt(Math.round(base * 0.105));
      const slipId = `e2e-slip-prev-${u}`;
      await prisma.payrollSlip.upsert({ where: { periodId_userId: { periodId: prevPeriod.id, userId: ids[u] } }, update: {}, create: { id: slipId, organizationId: org.id, periodId: prevPeriod.id, userId: ids[u], status: 'PUBLISHED', salaryStatus: 'PUBLISHED',
        standardWorkDays: 26, actualWorkDays: days, overtimeHours: u === 'nv01' ? 6 : 0, leaveDays: 26 - days, leaveHours: 0, remainingAdvance: BigInt(u === 'nv01' ? 2000000 : 0),
        totalIncome: income, totalOther: other, totalDeduction: deduction, netSalary: income + other - deduction, note: null, hasSalaryProfile: true, autoCalculatedAt: vnAt(-6, 10),
        publishedAt: vnAt(-5, 9), publishedById: ids.superadmin, salaryPublishedAt: vnAt(-4, 9), salaryPublishedById: ids.superadmin } });
      const items = [['INCOME', 'Lương cơ bản', base, 1], ['INCOME', 'Phụ cấp chức vụ', pos, 2], ['INCOME', 'Phụ cấp trách nhiệm', resp, 3], ['OTHER', 'Thưởng chuyên cần', 300000, 1], ['DEDUCTION', 'BHXH, BHYT, BHTN (10,5%)', Math.round(base * 0.105), 1]];
      for (const [group, name, amount, order] of items) await up('payrollItem', `${slipId}-${group}-${order}`, { slipId, group, name, amount: BigInt(amount), order, note: null, isManualOverride: false });
      if (u === 'nv01' || u === 'nv02') {
        await prisma.payrollSlip.upsert({ where: { periodId_userId: { periodId: curPeriod.id, userId: ids[u] } }, update: {}, create: { id: `e2e-slip-cur-${u}`, organizationId: org.id, periodId: curPeriod.id, userId: ids[u], status: 'DRAFT', salaryStatus: 'DRAFT', standardWorkDays: 26, actualWorkDays: 3, hasSalaryProfile: true } });
      }
    }
    const nv02Slip = await prisma.payrollSlip.findFirst({ where: { periodId: prevPeriod.id, userId: ids.nv02 } });
    await up('payrollAdjustment', 'e2e-payroll-adj-1', { organizationId: org.id, slipId: nv02Slip.id, periodId: prevPeriod.id, status: 'PENDING', reason: 'Trừ tạm ứng chưa quyết toán (mẫu)', requestedById: ids.accountant, originalNetSalary: nv02Slip.netSalary, deltaNetSalary: BigInt(-200000) });
    await up('payrollAdjustmentLine', 'e2e-payroll-adj-1-l1', { adjustmentId: 'e2e-payroll-adj-1', itemId: null, group: 'DEDUCTION', name: 'Trừ tạm ứng', beforeAmount: BigInt(0), afterAmount: BigInt(200000) });
    console.log(`[seed] payroll: 2 periods (${periods[0].month}/${periods[0].year} published, ${periods[1].month}/${periods[1].year} draft), 6 slips, 4 salary profiles, 1 pending adjustment`);

    // 9. accounting: parties, accounts, entries, movements, settlement, history
    const parties = [[aid('e2e-party-1'), 'Công ty Vật tư Minh Phát', '0301234567'], [aid('e2e-party-2'), 'Khách hàng Hòa Bình', null], [aid('e2e-party-3'), 'Nhà xe Thành Công', null]];
    for (const [id, name, taxCode] of parties) await up('accountingParty', id, { organizationId: org.id, name, normalizedName: normalizeName(name), searchName: normalizeName(stripAccents(name)), taxCode, phone: null, note: 'Đối tác mẫu', isActive: true, createdBy: ids.accountant });
    const accounts = [
      [aid('e2e-acct-bank'), 'Vietcombank – TK công ty ...1234', 'BANK', 'Vietcombank', '1234', 'VCB1234', 50000000],
      [aid('e2e-acct-cash'), 'Quỹ tiền mặt văn phòng', 'CASH', null, null, null, 5000000],
    ];
    for (const [id, name, type, bankName, last4, statementKey, opening] of accounts) {
      await up('accountingAccount', id, { organizationId: org.id, name, normalizedName: normalizeName(name), type, bankName, accountLast4: last4, statementKey, holderType: 'COMPANY', holderNote: '', bookTreatment: 'COMPANY', openingBalance: BigInt(opening), openingDate: prev, isActive: true, version: 1, createdBy: ids.accountant });
    }
    const E = (id, kind, title, party, partyId, amount, dayOff, extra = {}) => ({ id, kind, title, party, partyId, amount, dayOff, ...extra });
    const entries = [
      E(aid('e2e-acc-entry-1'), 'EXPENSE', 'Chi vận chuyển vật tư công trình', 'Nhà xe Thành Công', aid('e2e-party-3'), 1800000, -3, { status: 'DRAFT', category: 'Chi phí vận chuyển', missingDocumentReason: 'Hóa đơn đang bổ sung' }),
      E(aid('e2e-acc-entry-2'), 'ADVANCE', 'Tạm ứng công tác phí – đội thi công A', 'Nguyễn Văn An', null, 3000000, -6, { status: 'APPROVED', category: 'Ứng công tác' }),
      E(aid('e2e-acc-entry-3'), 'PAYABLE', 'Tiền vật tư tháng trước – Minh Phát', 'Công ty Vật tư Minh Phát', aid('e2e-party-1'), 10000000, -8, { status: 'APPROVED', category: 'Vật tư', dueOff: 7 }),
      E(aid('e2e-acc-entry-4'), 'RECEIVABLE', 'Phải thu công trình Hòa Bình', 'Khách hàng Hòa Bình', aid('e2e-party-2'), 6000000, -2, { status: 'SUBMITTED', category: 'Doanh thu công trình', dueOff: 14 }),
      E(aid('e2e-acc-entry-5'), 'INCOME', 'Thu tiền khách hàng Hòa Bình đợt 1', 'Khách hàng Hòa Bình', aid('e2e-party-2'), 2000000, -4, { status: 'APPROVED', category: 'Doanh thu công trình' }),
    ];
    let histories = 0;
    for (const e of entries) {
      const approved = e.status === 'APPROVED';
      await up('accountingEntry', e.id, { organizationId: org.id, createdBy: ids.accountant, kind: e.kind, title: e.title, party: e.party, partyId: e.partyId, category: e.category, workplace: 'Công trình Khu A',
        amount: BigInt(e.amount), date: vnDate(e.dayOff), dueDate: e.dueOff ? vnDate(e.dueOff) : null, status: e.status, note: 'Dữ liệu minh họa; không phải giao dịch thật.', missingDocumentReason: e.missingDocumentReason || '',
        approvedBy: approved ? ids.superadmin : null, approvedAt: approved ? vnAt(e.dayOff + 1, 9) : null, postedDirectly: false, version: approved ? 3 : e.status === 'SUBMITTED' ? 2 : 1, createdAt: vnAt(e.dayOff, 8, 30) });
      const steps = [['CREATE', ids.accountant, 0]];
      if (e.status !== 'DRAFT') steps.push(['SUBMIT', ids.accountant, 0]);
      if (approved) steps.push(['APPROVE', ids.superadmin, 1]);
      for (const [i, [action, actorId, dOff]] of steps.entries()) {
        await up('accountingHistory', `${e.id}-h${i + 1}`, { entryId: e.id, organizationId: org.id, actorId, action, detail: { note: `${action} (mẫu)`, version: i + 1 }, createdAt: vnAt(e.dayOff + dOff, 9, i * 5) });
        histories++;
      }
    }
    const movements = [
      [aid('e2e-acc-mv-2'), aid('e2e-acc-entry-2'), 'OUT', 3000000, 'CASH', 'E2E-UNG-001', aid('e2e-acct-cash'), -5],
      [aid('e2e-acc-mv-3'), aid('e2e-acc-entry-3'), 'OUT', 4000000, 'BANK', 'E2E-NCC-001', aid('e2e-acct-bank'), -7],
      [aid('e2e-acc-mv-5'), aid('e2e-acc-entry-5'), 'IN', 2000000, 'BANK', 'E2E-THU-001', aid('e2e-acct-bank'), -3],
    ];
    for (const [id, entryId, direction, amount, method, reference, accountId, dayOff] of movements) {
      await up('accountingMovement', id, { entryId, organizationId: org.id, createdBy: ids.accountant, kind: 'PAYMENT', direction, amount: BigInt(amount), method, reference, date: vnDate(dayOff), note: 'Thanh toán minh họa', requestHash: hex(16), accountId, createdAt: vnAt(dayOff, 10) });
      await up('accountingHistory', `${entryId}-pay`, { entryId, organizationId: org.id, actorId: ids.accountant, action: 'PAY', detail: { movementId: id, amount, method, reference }, createdAt: vnAt(dayOff, 10) });
      histories++;
    }
    await up('accountingSettlement', aid('e2e-acc-settle-2'), { entryId: aid('e2e-acc-entry-2'), organizationId: org.id, createdBy: ids.accountant, kind: 'EXPENSE', amount: BigInt(700000), date: vnDate(-2), note: 'Xăng xe và vận chuyển (mẫu)', status: 'RECORDED', requestHash: hex(16), createdAt: vnAt(-2, 15) });
    console.log(`[seed] accounting: ${parties.length} parties, ${accounts.length} accounts, ${entries.length} entries, ${movements.length} movements, 1 settlement, ${histories} history rows`);

    // 10. bank statement lines (raw tables that schema.prisma does not describe) — MANUAL, scope REAL, not sandbox
    const pg = await pgClient(cfg);
    const bankLines = [
      [aid('e2e-bank-tx-1'), 'OUT', 4000000, 'E2E-NCC-001', 'CK thanh toan vat tu Minh Phat', -7, 46000000, 'EXPENSE', aid('e2e-acc-mv-3')],
      [aid('e2e-bank-tx-2'), 'IN', 2000000, 'E2E-THU-001', 'Hoa Binh chuyen tien dot 1', -3, 48000000, 'REVENUE', aid('e2e-acc-mv-5')],
      [aid('e2e-bank-tx-3'), 'IN', 20000000, 'E2E-GOP-001', 'Gop von dau ky', -9, 70000000, 'FUNDING', null],
      [aid('e2e-bank-tx-4'), 'OUT', 1250000, 'E2E-FEE-001', 'Phi dich vu ngan hang', -1, 46750000, 'UNCLASSIFIED', null],
    ];
    await pg.query(`INSERT INTO "AccountingBankImport" ("id","organizationId","accountId","fileName","fileHash","rowCount","imported","duplicate","importedBy","createdAt")
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT ("id") DO NOTHING`,
      [aid('e2e-bank-import-1'), org.id, aid('e2e-acct-bank'), 'sao-ke-vcb-thang-truoc.csv', hex(16), bankLines.length, bankLines.length, 0, ids.accountant, vnAt(-1, 16)]);
    for (const [id, direction, amount, reference, description, dayOff, balanceAfter, classification, movementId] of bankLines) {
      await pg.query(`INSERT INTO "AccountingBankTransaction"
        ("id","organizationId","account","reference","date","direction","amount","description","importedBy","createdAt","movementId","matchedBy","matchedAt",
         "accountId","balanceAfter","referenceSource","classification","classifiedBy","classifiedAt","importId","source","isSandbox","visibility","verification","scope","occurredAt")
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'STATEMENT',$16,$17,$18,$19,'MANUAL',FALSE,'SHARED','MANUAL','REAL',$20) ON CONFLICT ("id") DO NOTHING`,
        [id, org.id, 'VCB ...1234', reference, vnDate(dayOff), direction, amount, description, ids.accountant, vnAt(-1, 16), movementId, movementId ? ids.accountant : null, movementId ? vnAt(-1, 16, 30) : null,
          aid('e2e-acct-bank'), balanceAfter, classification, classification === 'UNCLASSIFIED' ? null : ids.accountant, classification === 'UNCLASSIFIED' ? null : vnAt(-1, 16, 20), aid('e2e-bank-import-1'), vnAt(dayOff, 10, 15)]);
      await pg.query(`INSERT INTO "AccountingBankHistory" ("id","organizationId","transactionId","actorId","action","detail","createdAt") VALUES ($1,$2,$3,$4,'IMPORT',$5,$6) ON CONFLICT ("id") DO NOTHING`,
        [`${id}-h1`, org.id, id, ids.accountant, JSON.stringify({ importId: aid('e2e-bank-import-1') }), vnAt(-1, 16)]);
    }
    await pg.end();
    console.log(`[seed] bank: 1 import, ${bankLines.length} statement lines (2 matched to movements), 0 provider connections (create a SANDBOX one from the UI as SUPER_ADMIN)`);
  } finally {
    await prisma.$disconnect();
  }

  // 11. existing permission scripts (idempotent) — they need the system roles created above
  console.log('[seed] running scripts/seed-leave-report-permissions.ts, scripts/seed-schedule-permissions.ts, scripts/sync-org-permissions.js');
  runSync(cfg, 'npx', ['ts-node', '--transpile-only', 'scripts/seed-leave-report-permissions.ts']);
  runSync(cfg, 'npx', ['ts-node', '--transpile-only', 'scripts/seed-schedule-permissions.ts']);
  runSync(cfg, 'node', ['scripts/sync-org-permissions.js']);

  console.log('\n[seed] done. Accounts (password: see scripts/e2e-local.seed.example.json → "password"):');
  for (const a of cfg.accounts) console.log(`  ${a.username.padEnd(12)} ${a.role.padEnd(12)} ${a.webLogin ? 'web-admin: yes' : 'web-admin: blocked'}${a.developer ? ' (developer)' : ''}${a.isActive === false ? ' (disabled)' : ''}`);
}

// ---------------------------------------------------------------------------------------------------------------------
// smoke: health + login against a running api
// ---------------------------------------------------------------------------------------------------------------------
async function smoke(cfg, asUser) {
  const base = `http://127.0.0.1:${cfg.api.port}`;
  const account = cfg.accounts.find((a) => (asUser ? a.username === asUser : a.role === 'SUPER_ADMIN'));
  if (!account) throw new Error(`unknown e2e account: ${asUser}`);
  // `connection: close` so no keep-alive socket outlives the run (process.exit() during a closing handle trips a libuv assertion on Windows)
  const headers = { connection: 'close', 'X-Device-Label': 'e2e-smoke' };
  const health = await fetch(`${base}/health`, { headers });
  console.log(`GET ${base}/health -> ${health.status} ${await health.text()}`);
  const res = await fetch(`${base}/api/v1/auth/login`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ username: account.username, password: cfg.password }) });
  const body = await res.json().catch(() => ({}));
  const token = typeof body.token === 'string' ? body.token : null;
  console.log(`POST /api/v1/auth/login (${account.username}) -> ${res.status} ${token ? `token ok (${token.length} chars, 3 jwt parts: ${token.split('.').length === 3})` : `no token: ${JSON.stringify(body).slice(0, 200)}`}`);
  if (body.user) console.log(`  user: ${JSON.stringify({ username: body.user.username, role: body.user.role, isDeveloper: body.user.isDeveloper, organizationId: body.user.organizationId })}`);
  let ok = health.status === 200 && res.status === 200 && !!token;
  if (token) {
    const me = await fetch(`${base}/api/v1/auth/me`, { headers: { ...headers, authorization: `Bearer ${token}` } });
    await me.text();
    console.log(`GET /api/v1/auth/me -> ${me.status}`);
    ok = ok && me.status === 200;
  }
  process.exitCode = ok ? 0 : 1; // let the event loop drain instead of process.exit()
}

// ---------------------------------------------------------------------------------------------------------------------
// start: the existing dev command with the e2e environment
// ---------------------------------------------------------------------------------------------------------------------
async function start(cfg) {
  await waitForDb(cfg, 3);
  console.error(`[e2e] api-server → http://127.0.0.1:${cfg.api.port}   db → ${mask(cfg.database.url)}   dev tools on, bank sandbox only, production .env bypassed`);
  const child = spawnWith(spawn, 'npm', ['run', 'dev'], { cwd: apiRoot, env: e2eEnv(cfg), stdio: 'inherit' });
  const stop = () => {
    if (win) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill('SIGTERM');
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  child.on('exit', (code) => process.exit(code === null ? 1 : code));
}

async function main() {
  const cfg = loadConfig();
  const [cmd = 'start', ...rest] = process.argv.slice(2);
  switch (cmd) {
    case 'start': return start(cfg);
    case 'setup': return setup(cfg, rest.includes('--reset'));
    case 'seed': return seed(cfg);
    case 'smoke': return smoke(cfg, rest[rest.indexOf('--as') + 1] && rest.includes('--as') ? rest[rest.indexOf('--as') + 1] : undefined);
    case 'env': return printEnv(cfg);
    case 'run': {
      if (!rest.length) throw new Error('run: command missing');
      const r = spawnSync(rest.join(' '), { cwd: apiRoot, stdio: 'inherit', env: e2eEnv(cfg), shell: true });
      process.exit(r.status === null ? 1 : r.status);
    }
    // eslint-disable-next-line no-fallthrough
    default:
      console.error(`unknown command '${cmd}'. Commands: start | setup [--reset] | seed | smoke [--as <username>] | env | run <cmd...>`);
      process.exit(2);
  }
}

// Entry point last, so every top-level const above is initialised before any command runs.
if (require.main !== module) {
  installDotenvGuard();
} else {
  main().catch((err) => {
    console.error('[e2e] failed:', err && err.message ? err.message : err);
    process.exit(1);
  });
}
