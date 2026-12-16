// B116 GĐ2: chấm công gắn công trình, on a schema built from the real migration files (PGlite via accounting-fixture.cjs,
// which replays 20261216100000_site_checkin). Geofence and Attendance are stand-ins with the columns the service reads.
// ACCOUNTING_TEST_PGLITE points to an isolated @electric-sql/pglite; no real database is touched.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

(async () => {
  const { db, prisma, load } = await require('./accounting-fixture.cjs')(false);
  const root = path.resolve(__dirname, '..');
  await db.exec(`CREATE TABLE "Geofence" (id TEXT PRIMARY KEY,"organizationId" TEXT,name TEXT,polygon JSONB,radius DOUBLE PRECISION,"centerLat" DOUBLE PRECISION,"centerLng" DOUBLE PRECISION,"isActive" BOOLEAN NOT NULL DEFAULT TRUE);
    CREATE TABLE "Attendance" (id TEXT PRIMARY KEY,"organizationId" TEXT,"userId" TEXT,"startTime" TIMESTAMP(3));
    INSERT INTO "Geofence" VALUES ('bai-a','org-a','Bãi A (mẫu)',NULL,200,10.0,105.0,TRUE),('cu-a','org-a','Bãi cũ (mẫu)',NULL,200,10.5,105.5,FALSE),('bai-b','org-b','Bãi B (mẫu)',NULL,200,10.0,105.0,TRUE);`);
  const site = load(path.join(root, 'src/services/siteCheck.ts'));
  const A = { id: 'admin', organizationId: 'org-a' }, B = { id: 'outsiderOwner', organizationId: 'org-b' };
  const tx = (fn, ...args) => prisma.$transaction((t) => fn(t, ...args));
  const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
  let n = 0;
  const start = async (userId, lat, lng, org = 'org-a') => {
    const id = 'att-' + (++n);
    await db.query(`INSERT INTO "Attendance" VALUES ($1,$2,$3,NOW())`, [id, org, userId]);
    return { id, site: await site.recordStartSite(prisma, { organizationId: org, userId, attendanceId: id, latitude: lat, longitude: lng }) };
  };
  let failed = 0;
  const check = async (name, fn) => { try { await fn(); console.log('PASS: ' + name); } catch (e) { failed++; console.log('FAIL: ' + name + '\n  ' + String(e.stack || e.message).split('\n').slice(0, 4).join('\n  ')); } };
  const refuses = async (p, code) => { await assert.rejects(p, (e) => { assert.equal(e.code, code); return true; }); };

  await check('inside, outside and no usable position (rule only)', async () => {
    const fence = { centerLat: 10, centerLng: 105, radius: 200 };
    assert.equal(site.siteStatus(10.001, 105, fence).status, 'INSIDE', 'about 111 m from the centre');
    const far = site.siteStatus(10.01, 105, fence);
    assert.equal(far.status, 'OUTSIDE');
    assert.ok(far.distanceMeters > 1000 && far.distanceMeters < 1200, String(far.distanceMeters));
    assert.deepEqual({ ...site.siteStatus(0, 0, fence) }, { status: 'UNKNOWN', distanceMeters: null }, 'privacy-hidden start is 0/0');
    const square = { polygon: { coordinates: [[[105, 10], [105.01, 10], [105.01, 10.01], [105, 10.01], [105, 10]]] } };
    assert.equal(site.siteStatus(10.005, 105.005, square).status, 'INSIDE', 'polygon site');
    assert.equal(site.siteStatus(10.02, 105.005, square).status, 'OUTSIDE');
  });

  await check('a person with no site gets no check and nothing is written', async () => {
    const r = await start('user', 10.5, 106);
    assert.equal(r.site, null);
    assert.equal((await rows('SELECT count(*)::int c FROM "AttendanceSiteCheck"'))[0].c, 0);
  });

  await check('assigned person: inside is recorded quietly, outside is flagged with the distance', async () => {
    await tx(site.assign, A, { userId: 'maker', geofenceId: 'bai-a' });
    const inside = await start('maker', 10.0005, 105.0005);
    assert.deepEqual([inside.site.status, inside.site.name], ['INSIDE', 'Bãi A (mẫu)']);
    const outside = await start('maker', 10.02, 105);
    assert.equal(outside.site.status, 'OUTSIDE');
    assert.ok(outside.site.distanceMeters > 2000);
    const hidden = await start('maker', 0, 0);
    assert.equal(hidden.site.status, 'UNKNOWN');
    const stored = await rows(`SELECT "attendanceId",status,"organizationId","geofenceId" FROM "AttendanceSiteCheck" ORDER BY "attendanceId"`);
    assert.deepEqual(stored.map((r) => r.status), ['INSIDE', 'OUTSIDE', 'UNKNOWN']);
    assert.ok(stored.every((r) => r.organizationId === 'org-a' && r.geofenceId === 'bai-a'));
    await site.recordStartSite(prisma, { organizationId: 'org-a', userId: 'maker', attendanceId: inside.id, latitude: 10.02, longitude: 105 });
    assert.equal((await rows(`SELECT status FROM "AttendanceSiteCheck" WHERE "attendanceId"=$1`, [inside.id]))[0].status, 'INSIDE', 'a replayed start keeps the first result');
  });

  await check('the review list shows outside starts only, then marks them seen once', async () => {
    const { rows: list } = await site.listChecks(prisma, A);
    assert.equal(list.length, 1);
    assert.equal(list[0].status, 'OUTSIDE');
    assert.equal(list[0].siteName, 'Bãi A (mẫu)');
    assert.equal(list[0].fullName, 'Kế toán (mẫu)');
    assert.deepEqual({ ...(await tx(site.review, A, list[0].attendanceId, { note: 'Đi lấy hàng ở kho khác' })) }, { reviewed: true });
    assert.deepEqual({ ...(await tx(site.review, A, list[0].attendanceId, {})) }, { reviewed: false }, 'second review changes nothing');
    const [r] = await rows(`SELECT "reviewedById","reviewNote" FROM "AttendanceSiteCheck" WHERE "attendanceId"=$1`, [list[0].attendanceId]);
    assert.deepEqual(r, { reviewedById: 'admin', reviewNote: 'Đi lấy hàng ở kho khác' });
    assert.equal((await site.listChecks(prisma, A, { waitingOnly: true })).rows.length, 0);
    const audit = (await rows(`SELECT action FROM "AuditLog" WHERE "resourceType"='SITE_CHECKIN' ORDER BY "timestamp"`)).map((x) => x.action);
    assert.deepEqual(audit, ['SITE_ASSIGN', 'SITE_CHECKIN_REVIEW']);
  });

  await check('another organisation sees, reviews and assigns nothing of this one', async () => {
    assert.equal((await site.listChecks(prisma, B)).rows.length, 0);
    const [c] = await rows(`SELECT "attendanceId" FROM "AttendanceSiteCheck" WHERE status='OUTSIDE'`);
    await refuses(tx(site.review, B, c.attendanceId, {}), 'NOT_FOUND');
    await refuses(tx(site.assign, B, { userId: 'maker', geofenceId: 'bai-b' }), 'USER_NOT_FOUND');
    await refuses(tx(site.assign, A, { userId: 'user', geofenceId: 'bai-b' }), 'SITE_NOT_FOUND');
    await refuses(tx(site.assign, A, { userId: 'user', geofenceId: 'cu-a' }), 'SITE_NOT_FOUND');
    await refuses(tx(site.assign, A, { geofenceId: 'bai-a' }), 'INVALID_USER');
  });

  await check('taking the site away stops the checks', async () => {
    await tx(site.assign, A, { userId: 'maker', geofenceId: null });
    assert.equal((await start('maker', 10.02, 105)).site, null);
    assert.deepEqual((await site.listAssignments(prisma, A)).rows, []);
  });

  await check('startShift records the site after the shift exists, never blocks, and only adds a field', async () => {
    const src = fs.readFileSync(path.join(root, 'src/controllers/attendance.ts'), 'utf8');
    const startShift = src.slice(src.indexOf('export const startShift'), src.indexOf('export const endShift'));
    const create = startShift.indexOf('tx.attendance.create'), record = startShift.indexOf('recordStartSite(prisma');
    assert.ok(create > 0 && record > create, 'site check runs after the shift row is created');
    assert.match(startShift.slice(record), /^recordStartSite\(prisma, \{[\s\S]*?\}\)\.catch\(/, 'a failure is caught and only skips the flag');
    assert.ok(startShift.includes("data: { ...attendance, isLate, ...(site ? { site } : {}) }"), 'response keeps every old field');
    assert.ok(!/OUTSIDE[\s\S]{0,80}status\(4\d\d\)/.test(startShift), 'no refusal tied to the site');
  });

  if (failed) { console.log(failed + ' check(s) failed'); process.exitCode = 1; }
})().catch((e) => { console.error(e); process.exitCode = 1; });
