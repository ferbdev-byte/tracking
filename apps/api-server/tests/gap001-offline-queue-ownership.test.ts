import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
/**
 * GAP-001 Offline Queue Ownership Test
 *
 * Verifies that the server-side API rejects requests where the userId
 * in the payload does not match the authenticated user (JWT).
 *
 * This prevents the scenario where:
 *   User A creates offline events → logout → User B login →
 *   sync sends A's data under B's token → server must DENY
 *
 * Scenarios tested:
 *   A. Location batch with mismatched userId → DENY
 *   B. Checkin batch with mismatched userId → DENY
 *   C. Attendance start with mismatched userId → DENY
 *   D. Self location batch → ALLOW
 *   E. Self checkin batch → ALLOW
 *   F. Self attendance → ALLOW
 *   G. Cross-org queue data → DENY
 */
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { startApiServer, shiftPlanAt } from './helpers/apiServer';

const prisma = new PrismaClient();
const API_URL = 'http://127.0.0.1:4000/api/v1';
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';

async function runTest() {
  console.log("\n=== GAP-001 OFFLINE QUEUE OWNERSHIP TEST ===\n");

  const stopServer = await startApiServer(); // wait for /health, not a fixed sleep
  const postfix = Date.now().toString();
  let testsFailed = 0;
  let orgA: any, orgB: any, userA: any, userB: any, userC: any;

  const assert = (cond: boolean, msg: string, data?: any) => {
    if (cond) { console.log(`✅ PASS: ${msg}`); }
    else {
      console.error(`❌ FAIL: ${msg}`);
      if (data) console.error(`   Data:`, JSON.stringify(data).substring(0, 200));
      testsFailed++;
    }
  };

  const callApi = async (method: string, path: string, token: string, body?: any) => {
    try {
      const res = await axios({
        method, url: `${API_URL}${path}`,
        headers: { Authorization: `Bearer ${token}` },
        data: body,
      });
      return { status: res.status, data: res.data };
    } catch (err: any) {
      return { status: err.response?.status, data: err.response?.data };
    }
  };

  try {
    // Setup
    assertTestDbStillActive();
    orgA = await prisma.organization.create({ data: { name: `OrgA QueueOwn ${postfix}` } });
    orgB = await prisma.organization.create({ data: { name: `OrgB QueueOwn ${postfix}` } });

    const roleA = await prisma.role.create({ data: { name: 'EMPLOYEE', isSystem: true } });
    const roleB = await prisma.role.create({ data: { name: 'EMPLOYEE', isSystem: true } });

    // Setup permission for checkin.create
    const upsertPermission = async (action: string) => {
      let p = await prisma.permission.findUnique({ where: { action } });
      if (!p) p = await prisma.permission.create({ data: { action } });
      return p;
    };
    const pCheckinCreate = await upsertPermission('checkin.create');
    await prisma.rolePermission.create({ data: { roleId: roleA.id, permissionId: pCheckinCreate.id } });
    await prisma.rolePermission.create({ data: { roleId: roleB.id, permissionId: pCheckinCreate.id } });

    userA = await prisma.user.create({
      data: {
        username: `queue_userA_${postfix}`, password: 'pass',
        fullName: 'Queue User A', organizationId: orgA.id, roleId: roleA.id,
      }
    });
    userB = await prisma.user.create({
      data: {
        username: `queue_userB_${postfix}`, password: 'pass',
        fullName: 'Queue User B', organizationId: orgA.id, roleId: roleA.id,
      }
    });
    userC = await prisma.user.create({
      data: {
        username: `queue_userC_${postfix}`, password: 'pass',
        fullName: 'Queue User C', organizationId: orgB.id, roleId: roleB.id,
      }
    });

    // B116 5814cc2b: without an assigned shift Vào ca opens only 07:30-08:15; OrgA's default plan starts now (±45 min window)
    await prisma.shiftPlan.create({ data: { id: randomUUID(), organizationId: orgA.id, name: `Test plan ${postfix}`, ...shiftPlanAt(new Date()), isDefault: true } });

    const tokenA = jwt.sign({ userId: userA.id }, JWT_SECRET);
    const tokenB = jwt.sign({ userId: userB.id }, JWT_SECRET);
    const tokenC = jwt.sign({ userId: userC.id }, JWT_SECRET);

    const now = new Date().toISOString();

    // ─── Scenario A: Location batch with mismatched userId ─────────────
    console.log("\n--- SCENARIO A: Location batch userId mismatch ---");
    let r = await callApi('POST', '/location/batch', tokenB, {
      locations: [{
        eventId: `evt_loc_mismatch_${postfix}`,
        userId: userA.id,  // A's userId but B's token
        latitude: 10.0, longitude: 106.0, accuracy: 10,
        speed: 0, heading: 0, deviceTime: now,
      }]
    });
    assert(r.status === 403, "A. Location batch with A's userId under B's token → DENY", r);

    // ─── Scenario B: Checkin batch with mismatched userId ─────────────
    console.log("\n--- SCENARIO B: Checkin batch userId mismatch ---");
    // First create an active attendance for B so the checkin doesn't fail for shift reasons
    await callApi('POST', '/attendance/start', tokenB, {
      eventId: `evt_att_start_b_${postfix}`,
      userId: userB.id,
      latitude: 10.0, longitude: 106.0, accuracy: 10,
      deviceTime: now,
    });

    r = await callApi('POST', '/checkins/batch', tokenB, {
      checkins: [{
        eventId: `evt_chk_mismatch_${postfix}`,
        userId: userA.id,  // A's userId but B's token
        latitude: 10.0, longitude: 106.0, accuracy: 10,
        deviceTime: now,
      }]
    });
    assert(r.status === 403, "B. Checkin batch with A's userId under B's token → DENY", r);

    // ─── Scenario C: Attendance start with mismatched userId ─────────────
    console.log("\n--- SCENARIO C: Attendance start userId mismatch ---");
    r = await callApi('POST', '/attendance/start', tokenB, {
      eventId: `evt_att_mismatch_${postfix}`,
      userId: userA.id,  // A's userId but B's token
      latitude: 10.0, longitude: 106.0, accuracy: 10,
      deviceTime: now,
    });
    assert(r.status === 403, "C. Attendance start with A's userId under B's token → DENY", r);

    // ─── Scenario D: Self location batch ─────────────
    console.log("\n--- SCENARIO D: Self location batch ---");
    // 0fcb84f8: points are kept only inside a shift (else 409 NO_ACTIVE_SHIFT), so A starts the shift before D, not at E
    const startA = await callApi('POST', '/attendance/start', tokenA, {
      eventId: `evt_att_start_a_${postfix}`,
      userId: userA.id,
      latitude: 10.0, longitude: 106.0, accuracy: 10,
      deviceTime: now,
    });
    assert(startA.status === 201 && !!startA.data?.data?.id, "D. A starts its own shift → 201", startA);

    r = await callApi('POST', '/location/batch', tokenA, {
      locations: [{
        eventId: `evt_loc_self_${postfix}`,
        userId: userA.id,
        latitude: 10.0, longitude: 106.0, accuracy: 10,
        speed: 0, heading: 0, deviceTime: now,
      }]
    });
    assert(r.status === 200 || r.status === 201, "D. Self location batch → ALLOW", r);

    // B251 L4: the same fix (user + deviceTime + coordinates) queued again under new eventIds is stored once, and every
    // copy is acknowledged so the phone stops resending it.
    const fixB = { userId: userA.id, latitude: 10.0001, longitude: 106.0, accuracy: 10, speed: 0, heading: 0, deviceTime: now };
    const dupInBatch = await callApi('POST', '/location/batch', tokenA, { locations: [{ ...fixB, eventId: `evt_loc_dup1_${postfix}` }, { ...fixB, eventId: `evt_loc_dup2_${postfix}` }] });
    const dupOfD = await callApi('POST', '/location/batch', tokenA, { locations: [{ userId: userA.id, latitude: 10.0, longitude: 106.0, accuracy: 10, speed: 0, heading: 0, deviceTime: now, eventId: `evt_loc_dup3_${postfix}` }] });
    const rowsB = await prisma.location.count({ where: { userId: userA.id, deviceTime: new Date(now), latitude: 10.0001, longitude: 106.0 } });
    const rowsD = await prisma.location.count({ where: { userId: userA.id, deviceTime: new Date(now), latitude: 10.0, longitude: 106.0 } });
    assert([200, 201].includes(dupInBatch.status) && [200, 201].includes(dupOfD.status) && rowsB === 1 && rowsD === 1, 'B251 L4. Same user + time + coordinates under new eventIds → one Location row', { dupInBatch, dupOfD, rowsB, rowsD });
    assert([`evt_loc_dup1_${postfix}`, `evt_loc_dup2_${postfix}`].every(id => dupInBatch.data?.acceptedEventIds?.includes(id)) && dupOfD.data?.acceptedEventIds?.includes(`evt_loc_dup3_${postfix}`), 'B251 L4. Dropped copies are acknowledged', { dupInBatch: dupInBatch.data, dupOfD: dupOfD.data });

    // ─── Scenario E: Self checkin batch ─────────────
    console.log("\n--- SCENARIO E: Self checkin batch ---");
    // A's shift was started before D
    r = await callApi('POST', '/checkins/batch', tokenA, {
      checkins: [{
        eventId: `evt_chk_self_${postfix}`,
        userId: userA.id,
        latitude: 10.0, longitude: 106.0, accuracy: 10,
        deviceTime: now,
      }]
    });
    assert(r.status === 200 || r.status === 201, "E. Self checkin batch → ALLOW", r);

    // ─── Scenario F: Self attendance ─────────────
    console.log("\n--- SCENARIO F: Self attendance ---");
    // End the existing one and start fresh. B225: the end was not checked and the start took 200 too, which is also
    // "Shift already active" (the end failed) and "Already processed" (an event id sent before).
    r = await callApi('POST', '/attendance/end', tokenA, {
      eventId: `evt_att_end_a_${postfix}`,
      userId: userA.id,
      latitude: 10.0, longitude: 106.0, accuracy: 10,
      deviceTime: now,
    });
    assert(r.status === 200 && r.data?.data?.id === startA.data?.data?.id && r.data?.data?.status === 'ENDED', "F. Self attendance end → 200, ends the shift A started", r);
    r = await callApi('POST', '/attendance/start', tokenA, {
      eventId: `evt_att_self_${postfix}`,
      userId: userA.id,
      latitude: 10.0, longitude: 106.0, accuracy: 10,
      deviceTime: now,
    });
    assert(r.status === 201 && !!r.data?.data?.id && r.data.data.id !== startA.data?.data?.id, "F. Self attendance start → 201, a new shift", r);

    // ─── Scenario G: Cross-org queue data ─────────────
    console.log("\n--- SCENARIO G: Cross-org queue data ---");
    r = await callApi('POST', '/location/batch', tokenC, {
      locations: [{
        eventId: `evt_loc_crossorg_${postfix}`,
        userId: userA.id,  // A is in OrgA, C is in OrgB
        latitude: 10.0, longitude: 106.0, accuracy: 10,
        speed: 0, heading: 0, deviceTime: now,
      }]
    });
    assert(r.status === 403, "G. Cross-org location (C token, A userId) → DENY", r);

    r = await callApi('POST', '/checkins/batch', tokenC, {
      checkins: [{
        eventId: `evt_chk_crossorg_${postfix}`,
        userId: userA.id,
        latitude: 10.0, longitude: 106.0, accuracy: 10,
        deviceTime: now,
      }]
    });
    assert(r.status === 403, "G. Cross-org checkin (C token, A userId) → DENY", r);

    r = await callApi('POST', '/attendance/start', tokenC, {
      eventId: `evt_att_crossorg_${postfix}`,
      userId: userA.id,
      latitude: 10.0, longitude: 106.0, accuracy: 10,
      deviceTime: now,
    });
    assert(r.status === 403, "G. Cross-org attendance (C token, A userId) → DENY", r);

    // ─── Summary ─────────────
    console.log(`\n=== QUEUE OWNERSHIP TEST COMPLETE: ${testsFailed === 0 ? 'ALL PASSED' : testsFailed + ' FAILED'} ===\n`);

  } catch (error: any) {
    console.error("Test framework error:", error.message);
    testsFailed++;
  } finally {
    // Cleanup
    if (userA) await prisma.attendance.deleteMany({ where: { userId: userA.id } }).catch(() => {});
    if (userB) await prisma.attendance.deleteMany({ where: { userId: userB.id } }).catch(() => {});
    if (userC) await prisma.attendance.deleteMany({ where: { userId: userC.id } }).catch(() => {});
    if (userA) await prisma.checkin.deleteMany({ where: { userId: userA.id } }).catch(() => {});
    if (userA) await prisma.location.deleteMany({ where: { userId: userA.id } }).catch(() => {});
    if (orgA) await prisma.user.deleteMany({ where: { organizationId: orgA.id } }).catch(() => {});
    if (orgB) await prisma.user.deleteMany({ where: { organizationId: orgB.id } }).catch(() => {});
    if (orgA) await prisma.role.deleteMany({ where: { id: { in: [userA?.roleId, userB?.roleId].filter(Boolean) } } }).catch(() => {});
    if (orgB) await prisma.role.deleteMany({ where: { id: { in: [userC?.roleId].filter(Boolean) } } }).catch(() => {});
    if (orgA) await prisma.organization.delete({ where: { id: orgA.id } }).catch(() => {});
    if (orgB) await prisma.organization.delete({ where: { id: orgB.id } }).catch(() => {});
    await prisma.$disconnect();
    stopServer();
    process.exit(testsFailed > 0 ? 1 : 0);
  }
}

runTest().catch(console.error);
