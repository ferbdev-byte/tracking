import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import { spawn, ChildProcess } from 'child_process';

const prisma = new PrismaClient();
const API_URL = 'http://127.0.0.1:4000/api/v1';
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';

let spawnedServer: ChildProcess | null = null;

async function ensureServerRunning() {
  try {
    await axios.get('http://127.0.0.1:4000/health', { timeout: 1000 });
    return;
  } catch (e) {
    console.log("Starting API server for manager-assignment tests...");
    spawnedServer = spawn('npx', ['ts-node', 'src/index.ts'], { cwd: process.cwd(), shell: true, stdio: 'ignore' });
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 500));
      try {
        await axios.get('http://127.0.0.1:4000/health', { timeout: 500 });
        console.log("API Server ready on port 4000.");
        return;
      } catch (err) {}
    }
    throw new Error('Failed to start API server for testing');
  }
}

async function runManagerAssignmentTests() {
  const postfix = Date.now().toString();
  let testsFailed = 0;
  
  const assert = (cond: boolean, msg: string) => {
    if (cond) { console.log(`✅ PASS: ${msg}`); }
    else { console.error(`❌ FAIL: ${msg}`); testsFailed++; }
  };

  const assertReject = async (promise: Promise<any>, expectedStatus: number, msg: string) => {
    try {
      await promise;
      console.error(`❌ FAIL: Expected error ${expectedStatus}, but request succeeded - ${msg}`);
      testsFailed++;
    } catch (e: any) {
      if (e.response && e.response.status === expectedStatus) {
        console.log(`✅ PASS: ${msg}`);
      } else {
        console.error(`❌ FAIL: Expected error ${expectedStatus}, got ${e.response?.status} - ${msg}`);
        testsFailed++;
      }
    }
  };

  try {
    await ensureServerRunning();

    console.log("Setting up Orgs...");
    assertTestDbStillActive();
    const orgA = await prisma.organization.create({ data: { name: `Test Org A ${postfix}` } });
    const orgB = await prisma.organization.create({ data: { name: `Test Org B ${postfix}` } });
    
    // Roles
    const roleAdminA = await prisma.role.create({ data: { name: `ADMIN_A_${postfix}`, isSystem: true, organizationId: orgA.id } });
    const roleManagerA = await prisma.role.create({ data: { name: `MGR_A_${postfix}`, isSystem: true, organizationId: orgA.id } });
    
    const permSysManage = await prisma.permission.upsert({
      where: { action: 'system.manage' },
      update: {},
      create: { action: 'system.manage' }
    });
    
    await prisma.rolePermission.create({ data: { roleId: roleAdminA.id, permissionId: permSysManage.id } });
    await prisma.rolePermission.create({ data: { roleId: roleManagerA.id, permissionId: permSysManage.id } });
    
    // Users
    const adminA = await prisma.user.create({ data: { username: `adminA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleAdminA.id } });
    const managerA = await prisma.user.create({ data: { username: `managerA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleManagerA.id } });
    const managerB = await prisma.user.create({ data: { username: `managerB_${postfix}`, password: '123', organizationId: orgB.id, roleId: roleAdminA.id } });
    
    const tokenAdminA = jwt.sign({ userId: adminA.id, role: 'ADMIN' }, JWT_SECRET);
    const tokenManagerA = jwt.sign({ userId: managerA.id, role: 'MANAGER' }, JWT_SECRET);
    
    const headersAdminA = { Authorization: `Bearer ${tokenAdminA}` };
    const headersManagerA = { Authorization: `Bearer ${tokenManagerA}` };
    
    // Create Depts and Teams
    const deptA1 = await prisma.department.create({ data: { name: 'Dept A1', organizationId: orgA.id } });
    const deptA2 = await prisma.department.create({ data: { name: 'Dept A2', organizationId: orgA.id } });
    const teamA1 = await prisma.team.create({ data: { name: 'Team A1', departmentId: deptA1.id, organizationId: orgA.id } });
    
    const deptB1 = await prisma.department.create({ data: { name: 'Dept B1', organizationId: orgB.id } });
    const teamB1 = await prisma.team.create({ data: { name: 'Team B1', departmentId: deptB1.id, organizationId: orgB.id } });

    console.log("--- MANAGER ASSIGNMENT ---");
    
    // valid department assignment -> ALLOW
    const resDept = await axios.post(`${API_URL}/admin/manager-assignments`, { managerId: managerA.id, departmentId: deptA1.id }, { headers: headersAdminA });
    assert(resDept.status === 201, "valid department assignment -> ALLOW");
    
    // valid team assignment -> ALLOW
    const resTeam = await axios.post(`${API_URL}/admin/manager-assignments`, { managerId: managerA.id, teamId: teamA1.id }, { headers: headersAdminA });
    assert(resTeam.status === 201, "valid team assignment -> ALLOW");
    
    // both departmentId + teamId -> DENY
    await assertReject(axios.post(`${API_URL}/admin/manager-assignments`, { managerId: managerA.id, departmentId: deptA1.id, teamId: teamA1.id }, { headers: headersAdminA }), 400, "both departmentId + teamId -> DENY");
    
    // neither -> DENY
    await assertReject(axios.post(`${API_URL}/admin/manager-assignments`, { managerId: managerA.id }, { headers: headersAdminA }), 400, "neither -> DENY");
    
    // manager cross-org -> DENY
    await assertReject(axios.post(`${API_URL}/admin/manager-assignments`, { managerId: managerB.id, departmentId: deptA1.id }, { headers: headersAdminA }), 400, "manager cross-org -> DENY (Invalid manager)");
    
    // department cross-org -> DENY
    await assertReject(axios.post(`${API_URL}/admin/manager-assignments`, { managerId: managerA.id, departmentId: deptB1.id }, { headers: headersAdminA }), 400, "department cross-org -> DENY (Invalid department)");
    
    // team cross-org -> DENY
    await assertReject(axios.post(`${API_URL}/admin/manager-assignments`, { managerId: managerA.id, teamId: teamB1.id }, { headers: headersAdminA }), 400, "team cross-org -> DENY (Invalid team)");
    
    // Manager cannot self-expand scope -> DENY
    await assertReject(axios.post(`${API_URL}/admin/manager-assignments`, { managerId: managerA.id, departmentId: deptA2.id }, { headers: headersManagerA }), 403, "Manager cannot self-expand scope -> DENY");
    
    // revoke assignment -> scope removed
    const revokeRes = await axios.delete(`${API_URL}/admin/manager-assignments/${resDept.data.id}`, { headers: headersAdminA });
    assert(revokeRes.status === 200, "revoke assignment -> scope removed");
    
    await assertReject(axios.delete(`${API_URL}/admin/manager-assignments/${resTeam.data.id}`, { headers: headersManagerA }), 403, "Manager cannot self-revoke scope -> DENY");

    // Cleanup
    await prisma.rolePermission.deleteMany({ where: { roleId: { in: [roleAdminA.id, roleManagerA.id] }, permissionId: permSysManage.id } });
    await prisma.user.deleteMany({ where: { id: { in: [adminA.id, managerA.id, managerB.id] } } });
    await prisma.role.deleteMany({ where: { id: { in: [roleAdminA.id, roleManagerA.id] } } });
    await prisma.team.deleteMany({ where: { id: { in: [teamA1.id, teamB1.id] } } });
    await prisma.department.deleteMany({ where: { id: { in: [deptA1.id, deptA2.id, deptB1.id] } } });
    await prisma.organization.deleteMany({ where: { id: { in: [orgA.id, orgB.id] } } });
    
  } catch (error: any) {
    console.error("Test execution failed:", error);
    testsFailed++;
  } finally {
    if (spawnedServer && spawnedServer.pid) {
      try {
        const { execSync } = require('child_process');
        execSync(`taskkill /pid ${spawnedServer.pid} /T /F`, { stdio: 'ignore' });
      } catch (e) {}
    }
    await prisma.$disconnect();
    if (testsFailed > 0) {
      console.error(`\n❌ gap004-manager-assignment.test.ts: ${testsFailed} tests failed.`);
      process.exit(1);
    } else {
      console.log(`\n✅ gap004-manager-assignment.test.ts: All tests passed.`);
      process.exit(0);
    }
  }
}

runManagerAssignmentTests();
