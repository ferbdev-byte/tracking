import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import { startApiServer, shiftPlanAt } from './helpers/apiServer';

const prisma = new PrismaClient();
const API_URL = 'http://127.0.0.1:4000/api/v1';
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';

async function runRegression() {
  console.log("Starting GAP-007 runRegression...");
  const stopServer = await startApiServer(); // wait for /health, not a fixed sleep
  console.log("Server wait finished.");
  const postfix = Date.now().toString();
  let orgAId, orgBId;
  let testsFailed = 0;
  
  const assert = (cond: boolean, msg: string) => {
    if (cond) { console.log(`✅ PASS: ${msg}`); }
    else { console.error(`❌ FAIL: ${msg}`); testsFailed++; }
  }

  try {
    console.log("Setting up Org A & B...");
    assertTestDbStillActive();
    const orgA = await prisma.organization.create({ data: { name: `Test Org A ${postfix}` } });
    orgAId = orgA.id;
    const orgB = await prisma.organization.create({ data: { name: `Test Org B ${postfix}` } });
    orgBId = orgB.id;

    const upsertPermission = async (action: string) => {
      let p = await prisma.permission.findUnique({ where: { action } });
      if (!p) p = await prisma.permission.create({ data: { action } });
      return p;
    };

    const pCheckinCreate = await upsertPermission(`checkin.create`);
    
    const rEmployeeA = await prisma.role.create({ data: { name: `EMPLOYEE`, isSystem: true, organizationId: orgA.id } });
    const rEmployeeB = await prisma.role.create({ data: { name: `EMPLOYEE`, isSystem: true, organizationId: orgB.id } });

    await prisma.rolePermission.create({ data: { roleId: rEmployeeA.id, permissionId: pCheckinCreate.id } });
    await prisma.rolePermission.create({ data: { roleId: rEmployeeB.id, permissionId: pCheckinCreate.id } });

    // Users Org A
    const emp1 = await prisma.user.create({ data: { username: `emp1_${postfix}`, password: '123', organizationId: orgA.id, roleId: rEmployeeA.id } });
    const emp2 = await prisma.user.create({ data: { username: `emp2_${postfix}`, password: '123', organizationId: orgA.id, roleId: rEmployeeA.id } });

    // Users Org B
    const empB = await prisma.user.create({ data: { username: `empB_${postfix}`, password: '123', organizationId: orgB.id, roleId: rEmployeeB.id } });
    
    // Tokens
    const getToken = (user: any) => jwt.sign({ userId: user.id }, JWT_SECRET);
    const tkEmp1 = getToken(emp1);
    const tkEmpB = getToken(empB);

    const callApi = async (method: string, path: string, token: string, data: any = {}) => {
      try {
        const res = await axios({ method, url: `${API_URL}${path}`, data, headers: { Authorization: `Bearer ${token}` } });
        return { status: res.status, data: res.data };
      } catch (err: any) {
        return { status: err.response?.status, data: err.response?.data, error: err.message };
      }
    };

    const assertStatus = (r: any, expected: number, msg: string) => {
      if (r.status === expected) {
        console.log(`✅ PASS: ${msg}`);
      } else {
        console.error(`❌ FAIL: ${msg} | Expected ${expected} got ${r.status} | Data: ${JSON.stringify(r.data)}`);
        testsFailed++;
      }
    };

    console.log("--- TEST SCENARIOS ---");
    // Create attendance for emp1
    // B116 5814cc2b: check-ins only inside the shift's hours; a plan at the start time keeps "now" inside them
    const startEmp1 = new Date(Date.now() - 1000 * 60);
    await prisma.attendance.create({ data: { userId: emp1.id, organizationId: orgA.id, startTime: startEmp1, startLatitude: 10, startLongitude: 105, shiftPlan: shiftPlanAt(startEmp1) } });
    // No attendance for emp2

    // A. Single valid check-in -> ALLOW
    let r = await callApi('POST', '/checkins/batch', tkEmp1, { checkins: [{ eventId: `chk_A_${postfix}`, userId: emp1.id, latitude: 10, longitude: 105, deviceTime: new Date().toISOString() }] });
    assertStatus(r, 201, "A. Single valid check-in -> ALLOW");

    // B. Valid batch cùng một authorized user -> ALLOW
    r = await callApi('POST', '/checkins/batch', tkEmp1, { checkins: [
      { eventId: `chk_B1_${postfix}`, userId: emp1.id, latitude: 10, longitude: 105, deviceTime: new Date().toISOString() },
      { eventId: `chk_B2_${postfix}`, userId: emp1.id, latitude: 11, longitude: 106, deviceTime: new Date().toISOString() }
    ] });
    assertStatus(r, 201, "B. Valid batch same user -> ALLOW");
    const countB = await prisma.checkin.count({ where: { eventId: { in: [`chk_B1_${postfix}`, `chk_B2_${postfix}`] } } });
    assert(countB === 2, "B. Should create 2 checkins");

    // C. Employee gửi batch chứa user khác -> DENY
    r = await callApi('POST', '/checkins/batch', tkEmp1, { checkins: [
      { eventId: `chk_C_${postfix}`, userId: emp2.id, latitude: 10, longitude: 105, deviceTime: new Date().toISOString() }
    ] });
    assertStatus(r, 403, "C. Employee batch for other user -> DENY");
    const countC = await prisma.checkin.count({ where: { eventId: `chk_C_${postfix}` } });
    assert(countC === 0, "C. Other user checkin should not be created");

    // D. Mixed batch A+B từ Employee A -> DENY
    r = await callApi('POST', '/checkins/batch', tkEmp1, { checkins: [
      { eventId: `chk_D1_${postfix}`, userId: emp1.id, latitude: 10, longitude: 105, deviceTime: new Date().toISOString() },
      { eventId: `chk_D2_${postfix}`, userId: emp2.id, latitude: 11, longitude: 106, deviceTime: new Date().toISOString() }
    ] });
    assertStatus(r, 403, "D. Mixed user batch from same employee -> DENY");
    const countD = await prisma.checkin.count({ where: { eventId: `chk_D2_${postfix}` } });
    assert(countD === 0, "D. Checkin for emp2 must NOT be created");

    // E. Cross-org user -> DENY
    r = await callApi('POST', '/checkins/batch', tkEmp1, { checkins: [
      { eventId: `chk_E_${postfix}`, userId: empB.id, latitude: 10, longitude: 105, deviceTime: new Date().toISOString() }
    ] });
    assertStatus(r, 403, "E. Cross-org user batch -> DENY");
    const countE = await prisma.checkin.count({ where: { eventId: `chk_E_${postfix}` } });
    assert(countE === 0, "E. Cross-org checkin must NOT be created");

    // F. Attendance validation được thực hiện theo đúng user
    // We create attendance for emp2, but not for empB.
    // Self check-in for emp1 (active attendance)
    // Create attendance for empB
    const startEmpB = new Date(Date.now() - 1000 * 60);
    await prisma.attendance.create({ data: { userId: empB.id, organizationId: orgB.id, startTime: startEmpB, startLatitude: 10, startLongitude: 105, shiftPlan: shiftPlanAt(startEmpB) } });

    // Now empB checks in, but without an active shift at the time of checkin?
    // Let's do: empB tries to check-in in the future where shift is not active
    // f5c6f2c6: a point outside the fixed day is dropped with 201 (count 0), so use yesterday 10:00 VN: working hours, no shift running.
    const yesterdayTen = Math.floor((Date.now() + 25200000) / 86400000) * 86400000 - 25200000 - 86400000 + 10 * 3600000;
    r = await callApi('POST', '/checkins/batch', tkEmpB, { checkins: [
      { eventId: `chk_F1_${postfix}`, userId: empB.id, latitude: 10, longitude: 105, deviceTime: new Date(yesterdayTen).toISOString() }
    ] });
    assertStatus(r, 403, "F. Check-in without active shift time -> DENY (403)");
    
    // Valid checkin for empB -> ALLOW
    r = await callApi('POST', '/checkins/batch', tkEmpB, { checkins: [
      { eventId: `chk_F2_${postfix}`, userId: empB.id, latitude: 10, longitude: 105, deviceTime: new Date().toISOString() }
    ] });
    assertStatus(r, 201, "F. Check-in within active shift time -> ALLOW");

  } catch(error: any) {
    console.error("Test failed", error.message);
    testsFailed++;
  } finally {
    if (orgAId) await prisma.organization.deleteMany({ where: { id: orgAId } }).catch(()=>{});
    if (orgBId) await prisma.organization.deleteMany({ where: { id: orgBId } }).catch(()=>{});
    await prisma.$disconnect();
    if (testsFailed > 0) {
      stopServer();
      process.exit(1);
    } else {
      stopServer();
      process.exit(0);
    }
  }
}

runRegression().then(() => {
  // Test finished
}).catch(err => {
  console.error(err);
  process.exit(1);
});
