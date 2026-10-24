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
    console.log("Starting API server for org-crud tests...");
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

async function runOrgCrudTests() {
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
    const roleAdminB = await prisma.role.create({ data: { name: `ADMIN_B_${postfix}`, isSystem: true, organizationId: orgB.id } });
    const roleEmpA = await prisma.role.create({ data: { name: `EMP_A_${postfix}`, isSystem: true, organizationId: orgA.id } });
    
    // Create system.manage permission and attach to Admin A and Admin B
    const permSysManage = await prisma.permission.upsert({
      where: { action: 'system.manage' },
      update: {},
      create: { action: 'system.manage' }
    });
    
    await prisma.rolePermission.create({ data: { roleId: roleAdminA.id, permissionId: permSysManage.id } });
    await prisma.rolePermission.create({ data: { roleId: roleAdminB.id, permissionId: permSysManage.id } });
    // Note: Employee does NOT get system.manage
    
    // Users
    const adminA = await prisma.user.create({ data: { username: `adminA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleAdminA.id } });
    const adminB = await prisma.user.create({ data: { username: `adminB_${postfix}`, password: '123', organizationId: orgB.id, roleId: roleAdminB.id } });
    const empA = await prisma.user.create({ data: { username: `empA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleEmpA.id } });
    
    const tokenAdminA = jwt.sign({ userId: adminA.id, role: 'ADMIN' }, JWT_SECRET);
    const tokenAdminB = jwt.sign({ userId: adminB.id, role: 'ADMIN' }, JWT_SECRET);
    const tokenEmpA = jwt.sign({ userId: empA.id, role: 'EMPLOYEE' }, JWT_SECRET);
    
    const headersAdminA = { Authorization: `Bearer ${tokenAdminA}` };
    const headersAdminB = { Authorization: `Bearer ${tokenAdminB}` };
    const headersEmpA = { Authorization: `Bearer ${tokenEmpA}` };

    console.log("--- 1. ORGANIZATION ---");
    const getOrgRes = await axios.get(`${API_URL}/admin/organization`, { headers: headersAdminA });
    assert(getOrgRes.data.id === orgA.id, "same-org GET -> ALLOW");
    
    await assertReject(axios.put(`${API_URL}/admin/organization`, { name: 'New Name' }, { headers: headersEmpA }), 403, "unauthorized update -> DENY");
    
    const putOrgRes = await axios.put(`${API_URL}/admin/organization`, { name: 'Updated Org A' }, { headers: headersAdminA });
    assert(putOrgRes.data.name === 'Updated Org A', "same-org update -> ALLOW");

    console.log("--- 2. DEPARTMENT ---");
    const createDeptRes = await axios.post(`${API_URL}/admin/departments`, { name: 'Dept A1' }, { headers: headersAdminA });
    assert(createDeptRes.data.organizationId === orgA.id, "same-org create -> ALLOW");
    const deptA1 = createDeptRes.data.id;
    
    const listDeptRes = await axios.get(`${API_URL}/admin/departments`, { headers: headersAdminA });
    assert(listDeptRes.data.length > 0 && listDeptRes.data.some((d: any) => d.id === deptA1), "admin same-org list -> ALLOW");
    
    const updateDeptRes = await axios.put(`${API_URL}/admin/departments/${deptA1}`, { name: 'Dept A1 Updated' }, { headers: headersAdminA });
    assert(updateDeptRes.data.name === 'Dept A1 Updated', "same-org update -> ALLOW");
    
    await assertReject(axios.get(`${API_URL}/admin/departments/${deptA1}`, { headers: headersAdminB }), 404, "cross-org read -> DENY");
    await assertReject(axios.put(`${API_URL}/admin/departments/${deptA1}`, { name: 'Hacked' }, { headers: headersAdminB }), 404, "cross-org update -> DENY");
    await assertReject(axios.delete(`${API_URL}/admin/departments/${deptA1}`, { headers: headersAdminB }), 404, "cross-org dept delete -> DENY");
    
    console.log("--- 3. TEAM ---");
    const createTeamRes = await axios.post(`${API_URL}/admin/teams`, { name: 'Team A1.1', departmentId: deptA1 }, { headers: headersAdminA });
    assert(createTeamRes.data.organizationId === orgA.id, "same-org create -> ALLOW");
    const teamA1_1 = createTeamRes.data.id;
    
    await assertReject(axios.post(`${API_URL}/admin/teams`, { name: 'Team Hack', departmentId: deptA1 }, { headers: headersAdminB }), 400, "cross-org department reference -> DENY (Invalid department)");
    
    const updateTeamRes = await axios.put(`${API_URL}/admin/teams/${teamA1_1}`, { name: 'Team A1.1 Updated' }, { headers: headersAdminA });
    assert(updateTeamRes.data.name === 'Team A1.1 Updated', "same-org team update -> ALLOW");
    
    await assertReject(axios.put(`${API_URL}/admin/teams/${teamA1_1}`, { name: 'Hack' }, { headers: headersAdminB }), 404, "cross-org team update -> DENY");
    
    await assertReject(axios.delete(`${API_URL}/admin/teams/${teamA1_1}`, { headers: headersAdminB }), 404, "cross-org team delete -> DENY");

    // DELETE SAFETY: cannot delete department when it still has team
    await assertReject(axios.delete(`${API_URL}/admin/departments/${deptA1}`, { headers: headersAdminA }), 409, "delete department with existing team -> 409 Conflict");
    
    const delTeamRes = await axios.delete(`${API_URL}/admin/teams/${teamA1_1}`, { headers: headersAdminA });
    assert(delTeamRes.status === 200, "same-org team delete -> ALLOW");
    
    const delDeptRes = await axios.delete(`${API_URL}/admin/departments/${deptA1}`, { headers: headersAdminA });
    assert(delDeptRes.status === 200, "same-org dept delete -> ALLOW (behavior verified)");

    // Cleanup
    await prisma.rolePermission.deleteMany({ where: { roleId: { in: [roleAdminA.id, roleAdminB.id] }, permissionId: permSysManage.id } });
    await prisma.user.deleteMany({ where: { id: { in: [adminA.id, adminB.id, empA.id] } } });
    await prisma.role.deleteMany({ where: { id: { in: [roleAdminA.id, roleAdminB.id, roleEmpA.id] } } });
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
      console.error(`\n❌ gap004-org-crud.test.ts: ${testsFailed} tests failed.`);
      process.exit(1);
    } else {
      console.log(`\n✅ gap004-org-crud.test.ts: All tests passed.`);
      process.exit(0);
    }
  }
}

runOrgCrudTests();
