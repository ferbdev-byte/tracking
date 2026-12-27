// B254: chấm công bằng Wi-Fi công ty, on a schema built from the real migration files (PGlite via accounting-fixture.cjs, which replays
// 20261227070000_company_wifi). Geofence and Attendance are stand-ins with the columns the services read.
// All names and hardware addresses here are made up. ACCOUNTING_TEST_PGLITE points to an isolated @electric-sql/pglite.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

(async () => {
  const { db, prisma, load } = await require('./accounting-fixture.cjs')(false);
  const root = path.resolve(__dirname, '..');
  await db.exec(`CREATE TABLE "Geofence" (id TEXT PRIMARY KEY,"organizationId" TEXT,name TEXT,polygon JSONB,radius DOUBLE PRECISION,"centerLat" DOUBLE PRECISION,"centerLng" DOUBLE PRECISION,"isActive" BOOLEAN NOT NULL DEFAULT TRUE);
    CREATE TABLE "Attendance" (id TEXT PRIMARY KEY,"organizationId" TEXT,"userId" TEXT,"startTime" TIMESTAMP(3));
    INSERT INTO "Geofence" VALUES ('bai-a','org-a','Bãi A (mẫu)',NULL,200,10.0,105.0,TRUE);`);
  const wifi = load(path.join(root, 'src/services/companyWifi.ts'));
  const site = load(path.join(root, 'src/services/siteCheck.ts'));
  const boss = { id: 'boss', organizationId: 'org-a', role: 'SUPER_ADMIN' };
  const other = { id: 'bossB', organizationId: 'org-b', role: 'SUPER_ADMIN' };
  const tx = (fn, ...args) => prisma.$transaction((t) => fn(t, ...args));
  const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
  const refuses = async (p, code) => { await assert.rejects(p, (e) => { assert.equal(e.code, code); return true; }); };
  let failed = 0;
  const check = async (name, fn) => { try { await fn(); console.log('PASS: ' + name); } catch (e) { failed++; console.log('FAIL: ' + name + '\n  ' + String(e.stack || e.message).split('\n').slice(0, 4).join('\n  ')); } };
  const AP1 = 'AA:BB:CC:00:00:01', AP1_LOW = 'aa:bb:cc:00:00:01', AP2 = 'aa:bb:cc:00:00:02';

  await check('the address is read by shape: case and dashes are tolerated, hidden or broken ones are refused', () => {
    assert.equal(wifi.normalizeBssid(AP1), AP1_LOW);
    assert.equal(wifi.normalizeBssid('AA-BB-CC-00-00-01'), AP1_LOW);
    for (const bad of [null, undefined, 5, '', 'aa:bb', '02:00:00:00:00:00', '00:00:00:00:00:00', 'zz:bb:cc:00:00:01', AP1 + ':00']) assert.equal(wifi.normalizeBssid(bad), null, String(bad));
    assert.equal(wifi.cleanSsid('"Wi-Fi mẫu"'), 'Wi-Fi mẫu');
    for (const bad of [null, '', '  ', '<unknown ssid>', '0x']) assert.equal(wifi.cleanSsid(bad), null, String(bad));
  });

  await check('only SUPER_ADMIN, IT and ADMIN save, list or remove', async () => {
    for (const role of ['EMPLOYEE', 'MANAGER', 'ACCOUNTANT', 'OFFICE', undefined]) {
      const who = { ...boss, role };
      await refuses(tx(wifi.saveWifi, who, { ssid: 'Wi-Fi mẫu', bssid: AP1 }), 'FORBIDDEN');
      await refuses(wifi.listWifi(prisma, who), 'FORBIDDEN');
      await refuses(tx(wifi.removeWifi, who, 'x'), 'FORBIDDEN');
    }
    assert.equal((await rows('SELECT count(*)::int c FROM "CompanyWifi"'))[0].c, 0, 'nothing was written');
    for (const role of ['IT', 'ADMIN']) await tx(wifi.saveWifi, { ...boss, role }, { ssid: 'Wi-Fi ' + role, bssid: role === 'IT' ? AP2 : 'aa:bb:cc:00:00:03' });
    await db.query(`DELETE FROM "CompanyWifi"`);
  });

  await check('saving checks the input and saving twice leaves one row', async () => {
    await refuses(tx(wifi.saveWifi, boss, { ssid: 'Wi-Fi mẫu', bssid: '02:00:00:00:00:00' }), 'WIFI_UNREADABLE');
    await refuses(tx(wifi.saveWifi, boss, { ssid: '<unknown ssid>', bssid: AP1 }), 'WIFI_UNREADABLE');
    await refuses(tx(wifi.saveWifi, boss, { ssid: 'Wi-Fi mẫu', bssid: AP1, forRole: 'EVERYONE' }), 'INVALID_ROLE');
    const first = await tx(wifi.saveWifi, boss, { ssid: '"Wi-Fi mẫu"', bssid: AP1, name: 'Văn phòng (mẫu)', forRole: 'OFFICE' });
    const again = await tx(wifi.saveWifi, boss, { ssid: 'Wi-Fi mẫu', bssid: AP1_LOW, name: 'Văn phòng (mẫu)', forRole: 'OFFICE' });
    assert.equal(first.wifi.id, again.wifi.id);
    assert.deepEqual((await rows(`SELECT ssid,bssid,name,"forRole","organizationId","createdBy" FROM "CompanyWifi"`)).map((r) => ({ ...r })), [{ ssid: 'Wi-Fi mẫu', bssid: AP1_LOW, name: 'Văn phòng (mẫu)', forRole: 'OFFICE', organizationId: 'org-a', createdBy: 'boss' }]);
    assert.deepEqual((await rows(`SELECT action FROM "AuditLog" WHERE "resourceType"='COMPANY_WIFI' AND "resourceId"=$1 ORDER BY "timestamp"`, [first.wifi.id])).map((r) => r.action), ['COMPANY_WIFI_SAVE', 'COMPANY_WIFI_SAVE']);
    assert.ok(!JSON.stringify(await rows(`SELECT metadata FROM "AuditLog" WHERE "resourceType"='COMPANY_WIFI'`)).includes('aa:bb'), 'the log does not carry the address');
  });

  await check('start with the right Wi-Fi matches; a stranger, a hidden address or no Wi-Fi does not', async () => {
    await tx(wifi.saveWifi, boss, { ssid: 'Wi-Fi chung (mẫu)', bssid: AP2, name: 'Cổng chính (mẫu)' });
    const m = (bssid, role = 'EMPLOYEE', organizationId = 'org-a') => wifi.matchWifi(prisma, { organizationId, role, bssid });
    assert.equal((await m(AP2)).name, 'Cổng chính (mẫu)', 'for everyone');
    assert.equal((await m('AA:BB:CC:00:00:02')).name, 'Cổng chính (mẫu)', 'case does not matter');
    assert.equal(await m('aa:bb:cc:99:99:99'), null, 'only the address counts');
    for (const none of [null, undefined, '', '02:00:00:00:00:00']) assert.equal(await m(none), null);
  });

  await check('a Wi-Fi saved for one role does not match another role, and another organisation matches nothing', async () => {
    const m = (role, organizationId = 'org-a') => wifi.matchWifi(prisma, { organizationId, role, bssid: AP1 });
    assert.ok(await m('OFFICE'));
    assert.equal(await m('ACCOUNTANT'), null);
    assert.equal(await m('EMPLOYEE'), null);
    assert.equal(await m('OFFICE', 'org-b'), null);
    assert.deepEqual((await wifi.listWifi(prisma, other)).rows, []);
    await refuses(tx(wifi.removeWifi, other, (await wifi.listWifi(prisma, boss)).rows[0].id), 'NOT_FOUND');
  });

  let n = 0;
  const start = async (userId, lat, lng, via) => {
    const id = 'att-' + (++n);
    await db.query(`INSERT INTO "Attendance" VALUES ($1,'org-a',$2,NOW())`, [id, userId]);
    return { id, site: await site.recordStartSite(prisma, { organizationId: 'org-a', userId, attendanceId: id, latitude: lat, longitude: lng, viaWifi: via }) };
  };

  await check('company Wi-Fi makes the start inside the site, even with no GPS; without it the old rule stays', async () => {
    await tx(site.assign, { id: 'boss', organizationId: 'org-a' }, { userId: 'maker', geofenceId: 'bai-a' });
    assert.equal((await start('maker', 0, 0, false)).site.status, 'UNKNOWN', 'old flow, unchanged');
    assert.equal((await start('maker', 10.02, 105, undefined)).site.status, 'OUTSIDE', 'old flow, unchanged');
    assert.equal((await start('maker', 0, 0, true)).site.status, 'INSIDE', 'weak GPS inside the building');
    const far = await start('maker', 10.02, 105, true);
    assert.equal(far.site.status, 'INSIDE');
    assert.ok(far.site.distanceMeters > 2000, 'the GPS distance is still kept');
    assert.equal((await site.listChecks(prisma, { id: 'boss', organizationId: 'org-a' })).rows.length, 1, 'only the old outside start waits for review');
  });

  await check('the Wi-Fi start is logged for the admin', async () => {
    await wifi.recordWifiStart(prisma, { organizationId: 'org-a', userId: 'maker', attendanceId: 'att-3', wifi: { id: 'w1', name: 'Cổng chính (mẫu)' } });
    const [r] = await rows(`SELECT "actorUserId",action,"resourceType","resourceId",metadata FROM "AuditLog" WHERE action='WIFI_CHECKIN'`);
    assert.deepEqual([r.actorUserId, r.resourceType, r.resourceId], ['maker', 'ATTENDANCE', 'att-3']);
    const meta = typeof r.metadata === 'string' ? JSON.parse(r.metadata) : r.metadata;
    assert.deepEqual(meta, { source: 'wifi_cong_ty', wifiId: 'w1', name: 'Cổng chính (mẫu)' });
  });

  await check('removing a Wi-Fi stops matching and is logged', async () => {
    const [w] = (await wifi.listWifi(prisma, boss)).rows.filter((x) => x.bssid === AP2);
    await tx(wifi.removeWifi, boss, w.id);
    assert.equal(await wifi.matchWifi(prisma, { organizationId: 'org-a', role: 'EMPLOYEE', bssid: AP2 }), null);
    await refuses(tx(wifi.removeWifi, boss, w.id), 'NOT_FOUND');
    assert.equal((await rows(`SELECT 1 FROM "AuditLog" WHERE action='COMPANY_WIFI_REMOVE'`)).length, 1);
  });

  await check('startShift reads the Wi-Fi after the shift exists, never blocks, and keeps every old response field', async () => {
    const src = fs.readFileSync(path.join(root, 'src/controllers/attendance.ts'), 'utf8');
    const startShift = src.slice(src.indexOf('export const startShift'), src.indexOf('export const endShift'));
    const create = startShift.indexOf('tx.attendance.create'), match = startShift.indexOf('matchWifi(prisma'), record = startShift.indexOf('recordStartSite(prisma');
    assert.ok(create > 0 && match > create && record > match, 'order: shift row, Wi-Fi match, site check');
    assert.match(startShift.slice(match), /^matchWifi\(prisma, \{[\s\S]*?\}\)\s*\.catch\(/, 'a Wi-Fi failure is caught');
    assert.ok(startShift.includes('viaWifi: !!wifi'), 'the site check learns about the Wi-Fi');
    assert.ok(startShift.includes('data: { ...attendance, isLate, ...(site ? { site } : {}) }'), 'response keeps every old field');
    assert.ok(!/matchWifi[\s\S]{0,200}status\(4\d\d\)/.test(startShift), 'no refusal tied to the Wi-Fi');
    const validation = fs.readFileSync(path.join(root, 'src/utils/validation.ts'), 'utf8');
    assert.ok(/wifi:\s*z\.object/.test(validation) && /\.catch\(undefined\)/.test(validation), 'a bad wifi field is dropped, not refused');
  });

  await check('the routes sit below the web-admin gate (so the gate test keeps its four app routes), and the role comes from the token', () => {
    const src = fs.readFileSync(path.join(root, 'src/routes/admin.ts'), 'utf8');
    const line = src.indexOf('router.use(requireWebAdmin)');
    for (const r of ["router.get('/company-wifi'", "router.post('/company-wifi'", "router.delete('/company-wifi/:id'"]) { const i = src.indexOf(r); assert.ok(i > line && line > 0, r); }
    assert.equal(wifi.roleCode({ user: { role: 'it' }, authUser: { role: 'Quản trị viên' } }), 'IT', 'the token code wins over a display name');
    assert.equal(wifi.roleCode({ authUser: { role: 'office' } }), 'OFFICE');
    assert.equal(wifi.roleCode({}), '');
    assert.ok(fs.readFileSync(path.join(root, 'src/controllers/attendance.ts'), 'utf8').includes('role: roleCode(req), bssid: wifiInput?.bssid'), 'shift start reads the role the same way');
  });

  if (failed) { console.log(failed + ' check(s) failed'); process.exitCode = 1; }
})().catch((e) => { console.error(e); process.exitCode = 1; });
