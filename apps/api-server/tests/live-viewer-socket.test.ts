import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { io as Client, Socket as ClientSocket } from 'socket.io-client';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { SocketService, LIVE_VIEWER_TTL_MS, LIVE_VIEWER_FAST_MS, LIVE_VIEWER_TEAM_MS } from '../src/services/SocketService';

// B239: "an admin is watching this employee". Who may switch it on (right person, wrong person, other organization),
// that it ends by itself, that it stays off outside tracked hours, and that a live point reaches the viewer with
// speed and heading in well under 5 s. Real Postgres, real sockets, made-up people and coordinates.
const prisma = new PrismaClient();
const PORT = 4011;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_live_viewer_0123456789abcdef';

// The tracking rule depends on the hour, so the server clock is moved to the latest 09:00 Viet Nam time that has passed
// (today's or yesterday's): the HTTP route refuses points whose time is still in the future on the real clock.
const realNow = Date.now.bind(Date);
const started = realNow();
const nineToday = Math.floor((started + 7 * 3600e3) / 86400e3) * 86400e3 + 2 * 3600e3;
const workTime = nineToday <= started ? nineToday : nineToday - 86400e3;
const night = workTime + 12 * 3600e3; // 21:00, nobody is tracked without overtime
Date.now = () => workTime + (realNow() - started);

const token = (userId: string) => jwt.sign({ userId }, process.env.JWT_SECRET as string, { expiresIn: '3d' });
const waitFor = (socket: ClientSocket, event: string, timeout = 1500): Promise<any> => new Promise(resolve => {
  const timer = setTimeout(() => resolve(null), timeout);
  socket.once(event, data => { clearTimeout(timer); resolve(data); });
});
// Waits for something the server itself did, so a slow database cannot turn a wrong answer into a pass.
const until = async (done: () => boolean, what: string) => {
  for (const end = realNow() + 5000; !done();) {
    assert.ok(realNow() < end, `timed out waiting: ${what}`);
    await new Promise(resolve => setTimeout(resolve, 10));
  }
};
const ready = (socket: ClientSocket) => new Promise(resolve => { socket.on('ready', () => resolve(true)); socket.on('connect_error', () => resolve(false)); });

(async () => {
  const server = createServer();
  const io = new SocketIOServer(server);
  const service = new SocketService(io);
  io.on('connection', socket => { void service.handleConnection(socket); });
  server.listen(PORT, '127.0.0.1');
  const clients: ClientSocket[] = [];
  const orgIds: string[] = [];
  let permissionId: string | undefined;
  let failed = false;
  try {
    assertTestDbStillActive();
    const ts = started;
    const orgA = await prisma.organization.create({ data: { name: `B239 Org A ${ts}` } });
    const orgB = await prisma.organization.create({ data: { name: `B239 Org B ${ts}` } });
    orgIds.push(orgA.id, orgB.id);
    const deptA1 = await prisma.department.create({ data: { name: 'Dept A1', organizationId: orgA.id } });
    const deptA2 = await prisma.department.create({ data: { name: 'Dept A2', organizationId: orgA.id } });
    const role = async (name: string, organizationId: string) => prisma.role.create({ data: { name, organizationId } });
    const [roleAdminA, roleManagerA, roleEmployeeA, roleAdminB] = [await role('ADMIN', orgA.id), await role('MANAGER', orgA.id), await role('EMPLOYEE', orgA.id), await role('ADMIN', orgB.id)];
    const permission = await prisma.permission.upsert({ where: { action: 'tracking.history' }, update: {}, create: { action: 'tracking.history' } });
    permissionId = permission.id;
    // The employee role gets the permission on purpose: its scope must still stop it at its own data.
    for (const r of [roleAdminA, roleManagerA, roleEmployeeA, roleAdminB]) await prisma.rolePermission.create({ data: { roleId: r.id, permissionId: permission.id } });
    const user = (name: string, organizationId: string, roleName: string, roleId: string, extra: object = {}) =>
      prisma.user.create({ data: { username: `${name}_${ts}`, password: 'x', organizationId, role: roleName as any, roleId, ...extra } });
    const adminA = await user('b239_adminA', orgA.id, 'ADMIN', roleAdminA.id);
    const managerA = await user('b239_managerA', orgA.id, 'MANAGER', roleManagerA.id);
    const emp1 = await user('b239_emp1', orgA.id, 'EMPLOYEE', roleEmployeeA.id, { departmentId: deptA1.id, allowTrackingWithoutShift: true });
    const emp2 = await user('b239_emp2', orgA.id, 'EMPLOYEE', roleEmployeeA.id, { departmentId: deptA2.id, allowTrackingWithoutShift: true });
    const adminB = await user('b239_adminB', orgB.id, 'ADMIN', roleAdminB.id);
    await prisma.managerAssignment.create({ data: { userId: managerA.id, organizationId: orgA.id, departmentId: deptA1.id } });
    const auth = (u: any, roleName: string) => ({ id: u.id, organizationId: u.organizationId, roleId: u.roleId, role: roleName, departmentId: u.departmentId, teamId: u.teamId });

    // 1. Who may watch (same rule as the history page).
    assert.equal(await service.watchEmployee(auth(emp2, 'EMPLOYEE'), emp1.id, workTime), false, 'another employee may not watch');
    assert.equal(await service.watchEmployee(auth(adminB, 'ADMIN'), emp1.id, workTime), false, 'an admin of another organization may not watch');
    assert.equal(await service.watchEmployee(auth(managerA, 'MANAGER'), emp2.id, workTime), false, 'a manager may not watch outside the assigned department');
    for (const bad of [undefined, null, 42, '', 'x'.repeat(65), { id: emp1.id }, `${emp1.id}' OR '1'='1`])
      assert.equal(await service.watchEmployee(auth(adminA, 'ADMIN'), bad, workTime), false, 'a malformed id is ignored');
    assert.equal(service.liveViewerMs(orgA.id, emp1.id, workTime), 0, 'refused requests leave no viewer behind');
    assert.equal(await service.watchEmployee(auth(adminA, 'ADMIN'), emp1.id, night), false, 'outside tracked hours nobody is told to speed up');
    assert.equal(await service.watchEmployee(auth(managerA, 'MANAGER'), emp1.id, workTime), true, 'the manager of the department may watch');
    assert.equal(service.liveViewerMs(orgA.id, emp1.id, workTime + 1000), LIVE_VIEWER_TTL_MS - 1000);
    assert.equal(service.liveViewerMs(orgB.id, emp1.id, workTime), 0, 'the entry is kept per organization');
    assert.equal(service.liveViewerMs(orgA.id, emp1.id, workTime + LIVE_VIEWER_TTL_MS), 0, 'it ends by itself after 2 minutes');
    assert.equal(service.liveViewerMs(orgA.id, emp1.id, workTime + 1000), 0, 'and is forgotten once ended');
    console.log('PASS 1: right person / wrong person / other organization / malformed id / outside hours / 2-minute expiry');

    // 2. Over real sockets: only the watched employee's phone hears it.
    const connect = (u: any) => { const c = Client(`http://127.0.0.1:${PORT}`, { auth: { token: token(u.id) }, forceNew: true }); clients.push(c); return c; };
    const [cAdminA, cEmp1, cEmp2, cAdminB] = [connect(adminA), connect(emp1), connect(emp2), connect(adminB)];
    assert.deepEqual(await Promise.all([cAdminA, cEmp1, cEmp2, cAdminB].map(ready)), [true, true, true, true]);
    // Every watch a socket starts is kept, with the server's own answer.
    const single: Promise<boolean>[] = [], team: Promise<number>[] = [];
    const watchEmployee = service.watchEmployee.bind(service), watchTeam = service.watchTeam.bind(service);
    service.watchEmployee = (...args) => { const answer = watchEmployee(...args); single.push(answer); return answer; };
    service.watchTeam = (...args) => { const answer = watchTeam(...args); team.push(answer); return answer; };
    let emp1Heard: any[] = [];
    const emp2Heard: any[] = [], adminBHeard: any[] = [];
    cEmp1.on('live_viewer', payload => emp1Heard.push(payload));
    cEmp2.on('live_viewer', payload => emp2Heard.push(payload));
    cAdminB.on('live_viewer', payload => adminBHeard.push(payload));
    cAdminB.emit('watch_employee', { userId: emp1.id });
    cEmp2.emit('watch_employee', { userId: emp1.id });
    await until(() => single.length === 2, 'both refused requests reached the server');
    assert.deepEqual(await Promise.all(single), [false, false], 'other organization and other employee: the server refuses');
    assert.equal(service.liveViewerMs(orgA.id, emp1.id), 0);
    const quiet = waitFor(cAdminA, 'live_viewer', 600);
    cAdminA.emit('watch_employee', { userId: emp1.id });
    await until(() => emp1Heard.length === 1, 'the watched phone hears the viewer');
    assert.deepEqual(emp1Heard, [{ ttlMs: LIVE_VIEWER_TTL_MS, everyMs: LIVE_VIEWER_FAST_MS }], 'one signal only: the refused requests sent none');
    assert.equal(await quiet, null, 'the viewer is not told');
    assert.ok(service.liveViewerMs(orgA.id, emp1.id) > LIVE_VIEWER_TTL_MS - 5000);
    // The budget is per viewer, not per socket: 4 requests in 5 s, and a fifth from a second tab of the same admin is dropped too.
    for (let i = 0; i < 3; i++) cAdminA.emit('watch_employee', { userId: emp1.id });
    await until(() => single.length === 6, 'four requests of one viewer are let through');
    const cAdminA2 = connect(adminA);
    assert.equal(await ready(cAdminA2), true);
    cAdminA2.emit('watch_employee', { userId: emp1.id });
    cAdminA2.emit('watch_dashboard', { userIds: [] }); // handled after the line above: once the server has it, the fifth request was handled too
    await until(() => team.length === 1, 'the second tab reached the server');
    assert.equal(single.length, 6, 'the fifth request inside 5 s never reached the database, although it came from another socket');
    assert.deepEqual(await Promise.all(single.slice(2)), [true, true, true, true]);
    assert.equal(await team[0], 0, 'an empty list reaches nobody');
    await until(() => emp1Heard.length === 4, 'the phone hears the four requests that were let through');
    assert.deepEqual([emp2Heard.length, adminBHeard.length], [0, 0], 'nobody else is told');
    console.log('PASS 2: watch_employee reaches only the watched phone; the budget is per viewer across sockets');

    // 3. A live point from the phone reaches the viewer at once, with speed and heading; junk values are left out.
    const deviceTime = new Date(Date.now()).toISOString();
    let point = waitFor(cAdminA, 'user_location_update');
    const leak = waitFor(cAdminB, 'user_location_update', 800);
    const sentAt = realNow();
    cEmp1.emit('client_location_update', { latitude: 10.7769, longitude: 106.7009, accuracy: 8, speed: 7.5, heading: 123, deviceTime });
    const got = await point;
    const delayMs = realNow() - sentAt;
    assert.ok(got, 'the viewer receives the point');
    assert.equal(got.userId, emp1.id);
    assert.deepEqual([got.latitude, got.longitude, got.speed, got.heading], [10.7769, 106.7009, 7.5, 123]);
    assert.ok(delayMs < 5000, `phone -> viewer took ${delayMs} ms`);
    assert.equal(await leak, null, 'another organization never receives it');
    await new Promise(resolve => setTimeout(resolve, 300)); // per-socket limit: 4 points a second
    point = waitFor(cAdminA, 'user_location_update');
    cEmp1.emit('client_location_update', { latitude: 10.777, longitude: 106.701, accuracy: 8, speed: '7; DROP TABLE', heading: 999, deviceTime: new Date(Date.now()).toISOString() });
    const junk = await point;
    assert.ok(junk, 'the point itself is still shown');
    assert.deepEqual([junk.speed, junk.heading], [undefined, undefined], 'out-of-range extras are dropped, not passed on');
    console.log(`PASS 3: live point with speed/heading reached the viewer in ${delayMs} ms (same machine, no network); junk extras dropped`);

    // 4. The dashboard watches a list of people. Each one is checked like a single watch; nobody's uploads are sped up.
    assert.equal(await service.watchTeam(auth(adminA, 'ADMIN'), [emp2.id, adminB.id, 'junk', 42, null, emp2.id], workTime), 1, 'only the people the viewer may see are counted, once each');
    assert.equal(service.liveViewerMs(orgA.id, emp2.id, workTime), 0, 'the dashboard does not ask the phone for faster uploads');
    assert.equal(await service.watchTeam(auth(managerA, 'MANAGER'), [emp1.id, emp2.id], workTime), 1, 'a manager reaches only the assigned department');
    assert.equal(await service.watchTeam(auth(emp2, 'EMPLOYEE'), [emp1.id], workTime), 0, 'another employee reaches nobody');
    assert.equal(await service.watchTeam(auth(adminB, 'ADMIN'), [emp1.id, emp2.id], workTime), 0, 'another organization reaches nobody');
    assert.equal(await service.watchTeam(auth(adminA, 'ADMIN'), [emp1.id, emp2.id], night), 0, 'outside tracked hours nobody is asked');
    for (const bad of [undefined, null, 'x', 42, { 0: emp1.id, length: 1 }]) assert.equal(await service.watchTeam(auth(adminA, 'ADMIN'), bad, workTime), 0, 'a malformed list is ignored');
    assert.equal(await service.watchTeam(auth(adminA, 'ADMIN'), [...Array.from({ length: 50 }, (_, i) => `nobody-${i}`), emp1.id], workTime), 0, 'only the first 50 ids are looked at');
    const cManagerA = connect(managerA);
    assert.equal(await ready(cManagerA), true);
    await until(() => emp1Heard.length === 5 && emp2Heard.length === 1, 'the signals of the direct calls above arrived (manager -> emp1, admin -> emp2)');
    emp1Heard = [];
    emp2Heard.length = 0;
    const teamFrom = team.length, singleFrom = single.length;
    cManagerA.emit('watch_dashboard', { userIds: [emp1.id, emp2.id, adminB.id] });
    await until(() => team.length === teamFrom + 1, 'the dashboard list reached the server');
    assert.equal(await team[teamFrom], 1, 'only the person the manager may see is asked');
    await until(() => emp1Heard.length === 1, 'that phone hears the dashboard');
    assert.deepEqual(emp1Heard, [{ ttlMs: LIVE_VIEWER_TTL_MS, everyMs: LIVE_VIEWER_TEAM_MS }]);
    cManagerA.emit('watch_dashboard', { userIds: [emp1.id] }); // a repeat inside 15 s
    cManagerA.emit('watch_employee', { userId: emp1.id }); // handled after the repeat on the server
    cEmp2.emit('watch_dashboard', { userIds: [emp1.id] });
    cAdminB.emit('watch_dashboard', { userIds: [emp1.id, emp2.id] });
    await until(() => team.length === teamFrom + 3 && single.length === singleFrom + 1, 'the server handled the repeat and both refused lists');
    assert.deepEqual(await Promise.all(team.slice(teamFrom + 1)), [0, 0], 'another employee and another organization reach nobody');
    assert.equal(await single[singleFrom], true);
    await until(() => emp1Heard.length === 2, 'the single watch sent after the repeat arrives');
    assert.deepEqual(emp1Heard[1], { ttlMs: LIVE_VIEWER_TTL_MS, everyMs: LIVE_VIEWER_FAST_MS }, 'the repeat inside 15 s sent nothing');
    await new Promise(resolve => setTimeout(resolve, 200)); // the server is done (awaited above); this only lets a wrongly sent signal arrive
    assert.deepEqual([emp1Heard.length, emp2Heard.length, adminBHeard.length], [2, 0, 0], 'nobody else heard the socket requests');
    console.log('PASS 4: watch_dashboard asks once for the whole list with the single-watch rule, takes at most 50, is limited per viewer and never speeds a phone up');

    // 5. The real HTTP answer of POST /location/batch tells the phone how long the viewer stays (apps whose socket is closed).
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { app, socketService: appSockets } = require('../src/index');
    const http = app.listen(0, '127.0.0.1');
    await new Promise(resolve => http.once('listening', resolve));
    try {
      const batch = async (u: any) => {
        const res = await fetch(`http://127.0.0.1:${http.address().port}/api/v1/location/batch`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token(u.id)}` },
          body: JSON.stringify({ locations: [{ eventId: randomUUID(), userId: u.id, latitude: 10.7769, longitude: 106.7009, accuracy: 8, speed: 0, heading: 0, deviceTime: new Date(Date.now()).toISOString() }] }),
        });
        return { status: res.status, body: await res.json() as any };
      };
      let answer = await batch(emp1);
      assert.equal(answer.status, 201, JSON.stringify(answer.body));
      assert.equal('liveViewerMs' in answer.body, false, 'nobody watching: the field is left out');
      assert.equal(await appSockets.watchEmployee(auth(adminB, 'ADMIN'), emp1.id), false);
      assert.equal('liveViewerMs' in (await batch(emp1)).body, false, 'a refused viewer changes nothing');
      assert.equal(await appSockets.watchEmployee(auth(adminA, 'ADMIN'), emp1.id), true);
      answer = await batch(emp1);
      assert.equal(answer.status, 201, JSON.stringify(answer.body));
      assert.ok(answer.body.liveViewerMs > LIVE_VIEWER_TTL_MS - 5000 && answer.body.liveViewerMs <= LIVE_VIEWER_TTL_MS, `liveViewerMs ${answer.body.liveViewerMs}`);
      assert.equal('liveViewerMs' in (await batch(emp2)).body, false, 'another employee is not told');
      console.log(`PASS 5: POST /location/batch answers liveViewerMs ${answer.body.liveViewerMs} only for the watched employee`);
    } finally {
      http.close();
    }
  } catch (error) {
    failed = true;
    console.error(error);
  } finally {
    clients.forEach(client => client.close());
    io.close();
    server.close();
    try {
      assertTestDbStillActive();
      if (permissionId) await prisma.rolePermission.deleteMany({ where: { permissionId, role: { organizationId: { in: orgIds } } } });
      for (const organizationId of orgIds) {
        await prisma.managerAssignment.deleteMany({ where: { organizationId } });
        await prisma.authSession.deleteMany({ where: { user: { organizationId } } }).catch(() => {});
        await prisma.location.deleteMany({ where: { organizationId } });
        await prisma.user.deleteMany({ where: { organizationId } });
        await prisma.role.deleteMany({ where: { organizationId } });
        await prisma.department.deleteMany({ where: { organizationId } });
        await prisma.organization.delete({ where: { id: organizationId } }).catch(() => {});
      }
    } catch (cleanupError) { console.warn('cleanup:', (cleanupError as Error).message); }
    await prisma.$disconnect();
    console.log(failed ? 'FAIL: live-viewer-socket' : 'PASS: live-viewer-socket');
    process.exit(failed ? 1 : 0);
  }
})();
