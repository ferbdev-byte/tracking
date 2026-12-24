import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { startApiServer, shiftPlanAt } from './helpers/apiServer';

const prisma = new PrismaClient();
const API_URL = 'http://127.0.0.1:4000/api/v1';
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';

async function runRegression() {
  console.log("Starting runRegression...");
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
    console.log("Creating Org A...");
    // 1. Setup Organizations
    assertTestDbStillActive();
    const orgA = await prisma.organization.create({ data: { name: `Test Org A ${postfix}` } });
    console.log("Org A created.");
    orgAId = orgA.id;
    const orgB = await prisma.organization.create({ data: { name: `Test Org B ${postfix}` } });
    orgBId = orgB.id;

    // Permissions
    const upsertPermission = async (action: string) => {
      let p = await prisma.permission.findUnique({ where: { action } });
      if (!p) p = await prisma.permission.create({ data: { action } });
      return p;
    };

    const pCheckinCreate = await upsertPermission(`checkin.create`);
    const pReportsView = await upsertPermission(`reports.view`);
    const pTrackingHistory = await upsertPermission(`tracking.history`);
    const pTrackingView = await upsertPermission(`tracking.view`);
    const pUsersView = await upsertPermission(`users.view`);
    const pUsersManage = await upsertPermission(`users.manage`);
    
    // Roles Org A
    const rEmployeeA = await prisma.role.create({ data: { name: `EMPLOYEE`, isSystem: true, organizationId: orgA.id } });
    const rManagerA = await prisma.role.create({ data: { name: `MANAGER`, isSystem: true, organizationId: orgA.id } });
    const rAdminA = await prisma.role.create({ data: { name: `ADMIN`, isSystem: true, organizationId: orgA.id } });
    
    // Roles Org B
    const rEmployeeB = await prisma.role.create({ data: { name: `EMPLOYEE`, isSystem: true, organizationId: orgB.id } });

    // Link permissions Org A
    await prisma.rolePermission.create({ data: { roleId: rEmployeeA.id, permissionId: pCheckinCreate.id } });
    await prisma.rolePermission.create({ data: { roleId: rEmployeeA.id, permissionId: pTrackingView.id } });

    await prisma.rolePermission.create({ data: { roleId: rManagerA.id, permissionId: pUsersView.id } });
    await prisma.rolePermission.create({ data: { roleId: rManagerA.id, permissionId: pTrackingView.id } });
    await prisma.rolePermission.create({ data: { roleId: rManagerA.id, permissionId: pTrackingHistory.id } });

    await prisma.rolePermission.create({ data: { roleId: rAdminA.id, permissionId: pCheckinCreate.id } });
    await prisma.rolePermission.create({ data: { roleId: rAdminA.id, permissionId: pReportsView.id } });
    await prisma.rolePermission.create({ data: { roleId: rAdminA.id, permissionId: pTrackingHistory.id } });
    await prisma.rolePermission.create({ data: { roleId: rAdminA.id, permissionId: pTrackingView.id } });
    await prisma.rolePermission.create({ data: { roleId: rAdminA.id, permissionId: pUsersView.id } });
    await prisma.rolePermission.create({ data: { roleId: rAdminA.id, permissionId: pUsersManage.id } });
    
    // Link permissions Org B
    await prisma.rolePermission.create({ data: { roleId: rEmployeeB.id, permissionId: pCheckinCreate.id } });

    // Departments & Teams Org A
    const dept1 = await prisma.department.create({ data: { name: 'Dept 1', organizationId: orgA.id } });
    const dept2 = await prisma.department.create({ data: { name: 'Dept 2', organizationId: orgA.id } });
    const team1 = await prisma.team.create({ data: { name: 'Team 1', departmentId: dept1.id, organizationId: orgA.id } });

    // Users Org A
    const emp1 = await prisma.user.create({ data: { username: `emp1_${postfix}`, password: '123', organizationId: orgA.id, roleId: rEmployeeA.id, departmentId: dept1.id, teamId: team1.id } });
    const emp2 = await prisma.user.create({ data: { username: `emp2_${postfix}`, password: '123', organizationId: orgA.id, roleId: rEmployeeA.id, departmentId: dept1.id } });
    const emp3 = await prisma.user.create({ data: { username: `emp3_${postfix}`, password: '123', organizationId: orgA.id, roleId: rEmployeeA.id, departmentId: dept2.id } });
    
    const mgr1 = await prisma.user.create({ data: { username: `mgr1_${postfix}`, password: '123', organizationId: orgA.id, roleId: rManagerA.id, role: 'MANAGER' } });
    await prisma.managerAssignment.create({ data: { userId: mgr1.id, organizationId: orgA.id, departmentId: dept1.id } }); // Mgr1 manages Dept1 (emp1, emp2)

    const admin = await prisma.user.create({ data: { username: `adm_${postfix}`, password: '123', organizationId: orgA.id, roleId: rAdminA.id, role: 'ADMIN' } });

    // Users Org B
    const empB = await prisma.user.create({ data: { username: `empB_${postfix}`, password: '123', organizationId: orgB.id, roleId: rEmployeeB.id } });
    
    // Tokens
    const getToken = (user: any) => jwt.sign({ userId: user.id }, JWT_SECRET);
    const tkEmp1 = getToken(emp1);
    const tkEmp2 = getToken(emp2);
    const tkMgr1 = getToken(mgr1);
    const tkAdmin = getToken(admin);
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

    console.log("--- B. EMPLOYEE SECURITY ---");
    // Mock Active shift to allow checkin
    // B116 5814cc2b: tracking only inside the shift's hours; a plan at the start time keeps "now" inside them
    const activeStart = new Date(Date.now() - 1000 * 60);
    const activeAtt = await prisma.attendance.create({ data: { userId: emp1.id, organizationId: orgA.id, startTime: activeStart, startLatitude: 10, startLongitude: 105, shiftPlan: shiftPlanAt(activeStart) } });
    
    // Self -> ALLOW
    let r = await callApi('POST', '/checkins/batch', tkEmp1, { checkins: [{ eventId: `chk123_${postfix}`, userId: emp1.id, latitude: 10, longitude: 105, deviceTime: new Date().toISOString() }] });
    assertStatus(r, 201, "Self Checkin -> ALLOW");
    
    // Other User -> DENY
    r = await callApi('POST', '/checkins/batch', tkEmp1, { checkins: [{ eventId: `chk124_${postfix}`, userId: emp2.id, latitude: 10, longitude: 105, deviceTime: new Date().toISOString() }] });
    assertStatus(r, 403, "Other User Checkin -> DENY");

    // Tasks Deferred Endpoint (IDOR protection check)
    r = await callApi('GET', `/tasks/${emp1.id}`, tkEmp1);
    assertStatus(r, 200, "Self Tasks -> ALLOW");
    r = await callApi('GET', `/tasks/${emp2.id}`, tkEmp1);
    assertStatus(r, 403, "Other User Tasks -> DENY");

    console.log("\n--- C. MANAGER SECURITY ---");
    // Manager getting scoped employees
    r = await callApi('GET', '/admin/employees', tkMgr1);
    assertStatus(r, 200, "Manager gets scoped employees");
    assert(r.data.some && r.data.some((u: any) => u.id === emp1.id) && r.data.some((u: any) => u.id === emp2.id), "Manager sees scoped employees");
    assert(!r.data.some || !r.data.some((u: any) => u.id === emp3.id), "Manager does NOT see outside-scope employee");

    // Manager getting scoped employee history
    r = await callApi('GET', `/admin/employees/${emp1.id}/history?date=2026-09-27`, tkMgr1);
    assertStatus(r, 200, "Manager gets scoped history -> ALLOW");
    
    r = await callApi('GET', `/admin/employees/${emp3.id}/history?date=2026-09-27`, tkMgr1);
    assertStatus(r, 403, "Manager gets out-of-scope history -> DENY");

    console.log("\n--- D. ADMIN & CROSS-ORG SECURITY ---");
    // Admin same org
    r = await callApi('GET', '/admin/employees', tkAdmin);
    assertStatus(r, 200, "Admin gets same org employees");
    assert(r.data.some && r.data.some((u: any) => u.id === emp1.id) && r.data.some((u: any) => u.id === emp3.id), "Admin sees all same-org employees");

    // Admin cross org
    r = await callApi('GET', `/admin/employees/${empB.id}/history?date=2026-09-27`, tkAdmin);
    assertStatus(r, 403, "Admin accessing Cross-Org History -> DENY");

    // Account creation is SUPER_ADMIN-only: an ADMIN is rejected, so no organization can be injected
    r = await callApi('POST', '/admin/accounts', tkAdmin, { username: `hacked_${postfix}`, password: '123', organizationId: orgBId });
    assertStatus(r, 403, "Admin cannot create accounts");
    assert(!(await prisma.user.findUnique({ where: { username: `hacked_${postfix}` } })), "Rejected account creation must not write a user");

    console.log("\n--- H, I, J. REGRESSION & IDOR & DATA BOUNDARY ---");
    // Location Batch
    r = await callApi('POST', '/location/batch', tkEmp1, { locations: [{ eventId: `loc123_${postfix}`, userId: emp2.id, latitude: 10, longitude: 105, deviceTime: new Date().toISOString() }] });
    assertStatus(r, 403, "Location Batch fake userId -> DENY");
    
    r = await callApi('POST', '/location/batch', tkEmp1, { locations: [{ eventId: `loc124_${postfix}`, userId: emp1.id, latitude: 10, longitude: 105, deviceTime: new Date().toISOString() }] });
    assertStatus(r, 201, "Location Batch self -> ALLOW");

    // Attendance Start
    r = await callApi('POST', '/attendance/start', tkEmp1, { eventId: `att123_${postfix}`, userId: emp2.id, latitude: 10, longitude: 105, deviceTime: new Date().toISOString() });
    assertStatus(r, 403, "Attendance Start fake userId -> DENY");
    
    // 30586b63: start returns an open shift instead of creating one, so close the mocked shift; B116 5814cc2b: Org A's default plan starts now (±45 min window)
    await prisma.attendance.update({ where: { id: activeAtt.id }, data: { endTime: new Date() } });
    await prisma.shiftPlan.create({ data: { id: randomUUID(), organizationId: orgA.id, name: `Test plan ${postfix}`, ...shiftPlanAt(new Date()), isDefault: true } });
    r = await callApi('POST', '/attendance/start', tkEmp1, { eventId: `att124_${postfix}`, userId: emp1.id, latitude: 10, longitude: 105, deviceTime: new Date().toISOString() });
    assertStatus(r, 201, "Attendance Start self -> ALLOW");

    // Verify OrganizationID of Checkins and Attendance
    const chk = await prisma.checkin.findFirst({ where: { userId: emp1.id } });
    assert(chk?.organizationId === orgA.id, "Checkin has correct Organization ID (AuthContext driven)");
    // The shift the API just created; a lookup by user would read back the mocked shift and could never fail
    const att = await prisma.attendance.findUnique({ where: { startEventId: `att124_${postfix}` } });
    assert(att?.organizationId === orgA.id, "Attendance has correct Organization ID (AuthContext driven)");

    // Data Retention (88215ce6: data is kept at least 90 days, days < 90 is a 400)
    r = await callApi('DELETE', '/admin/data/retention?days=90', tkEmp1);
    assertStatus(r, 403, "Employee cannot delete data retention -> DENY");
    r = await callApi('DELETE', '/admin/data/retention?days=90', tkAdmin);
    assertStatus(r, 200, "Admin can delete data retention -> ALLOW");
    // Verify it didn't delete Org B (we didn't insert Org B data here, but the code was verified in review)

  } catch(error: any) {
    console.error("Test failed", error.message);
    testsFailed++;
  } finally {
    if (orgAId) await prisma.organization.deleteMany({ where: { id: orgAId } }).catch(()=>{});
    if (orgBId) await prisma.organization.deleteMany({ where: { id: orgBId } }).catch(()=>{});
    await prisma.permission.deleteMany({ where: { action: { endsWith: postfix } } }).catch(() => {});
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
