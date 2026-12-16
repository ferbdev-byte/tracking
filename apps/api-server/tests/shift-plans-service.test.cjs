// B116 GĐ2: shift plans on a schema built from the real migration files (PGlite via accounting-fixture.cjs, which replays
// 20261216090000_shift_plans). Checks the admin writes, the person > team > department > default order, organisation
// isolation and the audit trail. ACCOUNTING_TEST_PGLITE points to an isolated @electric-sql/pglite; no real database.
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const { db, prisma, load } = await require('./accounting-fixture.cjs')(false);
  const root = path.resolve(__dirname, '..');
  await db.exec(`CREATE TABLE "Team" (id TEXT PRIMARY KEY,"organizationId" TEXT); CREATE TABLE "Department" (id TEXT PRIMARY KEY,"organizationId" TEXT);
    INSERT INTO "Team" VALUES ('team-a','org-a'),('team-b','org-b'); INSERT INTO "Department" VALUES ('dept-a','org-a');`);
  const plans = load(path.join(root, 'src/services/shiftPlans.ts'));
  const A = { id: 'admin', organizationId: 'org-a' }, B = { id: 'outsiderOwner', organizationId: 'org-b' };
  const tx = (fn, ...args) => prisma.$transaction((t) => fn(t, ...args));
  const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
  let failed = 0;
  const check = async (name, fn) => { try { await fn(); console.log('PASS: ' + name); } catch (e) { failed++; console.log('FAIL: ' + name + '\n  ' + String(e.stack || e.message).split('\n').slice(0, 4).join('\n  ')); } };
  const refuses = async (p, code) => { await assert.rejects(p, (e) => { assert.equal(e.code, code); return true; }); };

  const sang = { name: 'Ca sáng', start: '07:00', end: '16:00', breakStart: '11:00', breakEnd: '12:00', lateGraceMinutes: 10, days: [1, 2, 3, 4, 5] };
  let sangId, chieuId, macDinhId;

  await check('a valid plan is saved with its hours in minutes and an audit row', async () => {
    sangId = (await tx(plans.create, A, sang)).id;
    const [p] = await rows('SELECT * FROM "ShiftPlan" WHERE id=$1', [sangId]);
    assert.deepEqual([p.organizationId, p.startMinute, p.endMinute, p.breakStartMinute, p.breakEndMinute, p.lateGraceMinutes, p.days, p.isDefault, p.version], ['org-a', 420, 960, 660, 720, 10, [1, 2, 3, 4, 5], false, 1]);
    const audit = await rows(`SELECT action,"organizationId","actorUserId" FROM "AuditLog" WHERE "resourceId"=$1`, [sangId]);
    assert.deepEqual(audit, [{ action: 'SHIFT_PLAN_CREATE', organizationId: 'org-a', actorUserId: 'admin' }]);
  });

  await check('bad input is refused and nothing is written', async () => {
    const before = (await rows('SELECT count(*)::int n FROM "ShiftPlan"'))[0].n;
    await refuses(tx(plans.create, A, { ...sang, end: '06:00' }), 'INVALID_END');
    await refuses(tx(plans.create, A, { ...sang, breakStart: '06:30' }), 'INVALID_BREAK');
    await refuses(tx(plans.create, A, { ...sang, breakEnd: undefined, breakStart: '11:00' }), 'INVALID_BREAKEND');
    await refuses(tx(plans.create, A, { ...sang, days: [] }), 'INVALID_DAYS');
    await refuses(tx(plans.create, A, { ...sang, days: [0, 1] }), 'INVALID_DAYS');
    await refuses(tx(plans.create, A, { ...sang, start: '25:00' }), 'INVALID_START');
    await refuses(tx(plans.create, A, { ...sang, name: '   ' }), 'INVALID_NAME');
    await refuses(tx(plans.create, A, { ...sang, lateGraceMinutes: -1 }), 'INVALID_LATEGRACEMINUTES');
    assert.equal((await rows('SELECT count(*)::int n FROM "ShiftPlan"'))[0].n, before);
  });

  await check('the database refuses a plan that skips the service checks', async () => {
    await assert.rejects(db.query(`INSERT INTO "ShiftPlan" (id,"organizationId",name,"startMinute","endMinute") VALUES ('x','org-a','x',600,500)`));
    await assert.rejects(db.query(`INSERT INTO "ShiftPlanAssignment" (id,"organizationId","shiftPlanId","userId","teamId") VALUES ('y','org-a',$1,'user','team-a')`, [sangId]));
  });

  await check('person > team > department > organisation default > built-in day', async () => {
    chieuId = (await tx(plans.create, A, { name: 'Ca chiều', start: '13:00', end: '21:00', days: [1, 2, 3, 4, 5, 6, 7] })).id;
    macDinhId = (await tx(plans.create, A, { name: 'Ca công ty', start: '07:30', end: '17:00', breakStart: '11:30', breakEnd: '13:00', isDefault: true })).id;
    await tx(plans.assign, A, { departmentId: 'dept-a', shiftPlanId: sangId });
    await tx(plans.assign, A, { teamId: 'team-a', shiftPlanId: chieuId });
    await tx(plans.assign, A, { userId: 'maker', shiftPlanId: sangId });
    const got = await plans.resolveForUsers(prisma, 'org-a', [
      { id: 'maker', teamId: 'team-a', departmentId: 'dept-a' },
      { id: 'checker', teamId: 'team-a', departmentId: 'dept-a' },
      { id: 'manager', teamId: null, departmentId: 'dept-a' },
      { id: 'user', teamId: null, departmentId: null },
    ]);
    assert.equal(got.get('maker').startMinute, 420, 'own plan');
    assert.equal(got.get('checker').startMinute, 780, 'team plan beats department');
    assert.equal(got.get('manager').startMinute, 420, 'department plan');
    assert.equal(got.get('user').startMinute, 450, 'organisation default');
    const other = await plans.resolveForUsers(prisma, 'org-b', [{ id: 'outsider', teamId: 'team-b' }]);
    assert.deepEqual(other.get('outsider'), load(path.join(root, 'src/utils/workMetrics.ts')).DEFAULT_SHIFT, 'org-b sees none of org-a plans');
  });

  await check('taking a person\'s plan back falls back to the team', async () => {
    await tx(plans.assign, A, { userId: 'maker', shiftPlanId: null });
    const got = await plans.resolveForUsers(prisma, 'org-a', [{ id: 'maker', teamId: 'team-a', departmentId: 'dept-a' }]);
    assert.equal(got.get('maker').startMinute, 780);
    const audit = await rows(`SELECT action FROM "AuditLog" WHERE action LIKE 'SHIFT_PLAN_%ASSIGN' ORDER BY "timestamp"`);
    assert.deepEqual(audit.map((r) => r.action), ['SHIFT_PLAN_ASSIGN', 'SHIFT_PLAN_ASSIGN', 'SHIFT_PLAN_ASSIGN', 'SHIFT_PLAN_UNASSIGN']);
  });

  await check('another organisation cannot use, edit or assign these plans', async () => {
    await refuses(tx(plans.assign, B, { teamId: 'team-b', shiftPlanId: sangId }), 'NOT_FOUND');
    await refuses(tx(plans.assign, A, { teamId: 'team-b', shiftPlanId: sangId }), 'TARGET_NOT_FOUND');
    await refuses(tx(plans.assign, A, { userId: 'outsider', shiftPlanId: sangId }), 'TARGET_NOT_FOUND');
    await refuses(tx(plans.update, B, sangId, { ...sang, version: 1 }), 'NOT_FOUND');
    assert.deepEqual((await plans.list(prisma, B)).plans, []);
    await refuses(tx(plans.assign, A, { teamId: 'team-a', userId: 'maker', shiftPlanId: sangId }), 'INVALID_TARGET');
  });

  await check('edit needs the current version; switching a plan off drops it from every timesheet', async () => {
    await refuses(tx(plans.update, A, chieuId, { name: 'Ca chiều', start: '13:00', end: '21:00', version: 0 }), 'STALE');
    await tx(plans.update, A, chieuId, { name: 'Ca chiều', start: '13:00', end: '21:00', days: [1, 2, 3, 4, 5, 6, 7], version: 1, isActive: false });
    const [p] = await rows('SELECT "isActive",version FROM "ShiftPlan" WHERE id=$1', [chieuId]);
    assert.deepEqual(p, { isActive: false, version: 2 });
    const got = await plans.resolveForUsers(prisma, 'org-a', [{ id: 'checker', teamId: 'team-a', departmentId: 'dept-a' }]);
    assert.equal(got.get('checker').startMinute, 420, 'team plan off: department plan applies');
    await refuses(tx(plans.assign, A, { teamId: 'team-a', shiftPlanId: chieuId }), 'NOT_FOUND');
    const actions = (await rows(`SELECT action FROM "AuditLog" WHERE "resourceId"=$1`, [chieuId])).map((r) => r.action);
    assert.ok(actions.includes('SHIFT_PLAN_DISABLE'));
  });

  await check('only one default plan per organisation', async () => {
    await tx(plans.create, A, { name: 'Ca mới', start: '08:00', end: '17:00', isDefault: true });
    const defaults = await rows(`SELECT name FROM "ShiftPlan" WHERE "organizationId"='org-a' AND "isDefault"`);
    assert.deepEqual(defaults, [{ name: 'Ca mới' }]);
  });

  await check('list returns clock times for the screen', async () => {
    const { plans: list, defaultShift } = await plans.list(prisma, A);
    const s = list.find((p) => p.id === sangId);
    assert.deepEqual([s.start, s.end, s.breakStart, s.breakEnd], ['07:00', '16:00', '11:00', '12:00']);
    assert.deepEqual([defaultShift.start, defaultShift.end, defaultShift.breakStart, defaultShift.breakEnd], ['08:00', '17:30', '11:30', '13:00']);
  });

  if (failed) { console.log(failed + ' check(s) failed'); process.exitCode = 1; }
})().catch((e) => { console.error(e); process.exitCode = 1; });
