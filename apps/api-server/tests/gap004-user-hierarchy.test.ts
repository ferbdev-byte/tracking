import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import { spawn, ChildProcess } from 'child_process';
import { AuthorizationService } from '../src/services/AuthorizationService';

const prisma = new PrismaClient();
const API_URL = 'http://127.0.0.1:4000/api/v1';
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';

let spawnedServer: ChildProcess | null = null;

async function ensureServerRunning() {
  try {
    await axios.get('http://127.0.0.1:4000/health', { timeout: 1000 });
    return;
  } catch (e) {
    console.log("Starting API server for user-hierarchy tests...");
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

async function runUserHierarchyTests() {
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
    const roleAdminA = await prisma.role.create({ data: { name: `ADMIN`, isSystem: true, organizationId: orgA.id } });
    const roleManagerA = await prisma.role.create({ data: { name: `MANAGER`, isSystem: true, organizationId: orgA.id } });
    
    const permUsersManage = await prisma.permission.upsert({
      where: { action: 'users.manage' },
      update: {},
      create: { action: 'users.manage' }
    });
    const permUsersView = await prisma.permission.upsert({
      where: { action: 'users.view' },
      update: {},
      create: { action: 'users.view' }
    });
    
    await prisma.rolePermission.create({ data: { roleId: roleAdminA.id, permissionId: permUsersManage.id } });
    await prisma.rolePermission.create({ data: { roleId: roleAdminA.id, permissionId: permUsersView.id } });
    await prisma.rolePermission.create({ data: { roleId: roleManagerA.id, permissionId: permUsersView.id } });
    
    // Users
    const adminA = await prisma.user.create({ data: { username: `adminA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleAdminA.id } });
    const managerA = await prisma.user.create({ data: { username: `managerA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleManagerA.id } });
    const empA = await prisma.user.create({ data: { username: `empA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleManagerA.id } });
    
    const tokenAdminA = jwt.sign({ userId: adminA.id, role: 'ADMIN' }, JWT_SECRET);
    const headersAdminA = { Authorization: `Bearer ${tokenAdminA}` };
    
    // Create Depts and Teams
    const deptA1 = await prisma.department.create({ data: { name: 'Dept A1', organizationId: orgA.id } });
    const deptA2 = await prisma.department.create({ data: { name: 'Dept A2', organizationId: orgA.id } });
    const teamA1 = await prisma.team.create({ data: { name: 'Team A1', departmentId: deptA1.id, organizationId: orgA.id } });
    
    const deptB1 = await prisma.department.create({ data: { name: 'Dept B1', organizationId: orgB.id } });
    const teamB1 = await prisma.team.create({ data: { name: 'Team B1', departmentId: deptB1.id, organizationId: orgB.id } });
    
    // Assign Manager A to Dept A1
    await prisma.managerAssignment.create({ data: { userId: managerA.id, organizationId: orgA.id, departmentId: deptA1.id } });

    console.log("--- USER HIERARCHY ---");
    
    // assign user to department -> ALLOW
    const resDept = await axios.put(`${API_URL}/admin/accounts/${empA.id}/profile`, { departmentId: deptA1.id }, { headers: headersAdminA });
    assert(resDept.status === 200 && resDept.data.departmentId === deptA1.id, "assign user to department -> ALLOW");
    
    // assign user to team -> ALLOW (also setting department)
    const resTeam = await axios.put(`${API_URL}/admin/accounts/${empA.id}/profile`, { departmentId: deptA1.id, teamId: teamA1.id }, { headers: headersAdminA });
    assert(resTeam.status === 200 && resTeam.data.teamId === teamA1.id, "assign user to team -> ALLOW");
    
    // team/department mismatch -> DENY
    await assertReject(axios.put(`${API_URL}/admin/accounts/${empA.id}/profile`, { departmentId: deptA2.id, teamId: teamA1.id }, { headers: headersAdminA }), 400, "team/department mismatch -> DENY");
    
    // cross-org department -> DENY
    await assertReject(axios.put(`${API_URL}/admin/accounts/${empA.id}/profile`, { departmentId: deptB1.id }, { headers: headersAdminA }), 400, "cross-org department -> DENY");
    
    // cross-org team -> DENY
    await assertReject(axios.put(`${API_URL}/admin/accounts/${empA.id}/profile`, { departmentId: deptA1.id, teamId: teamB1.id }, { headers: headersAdminA }), 400, "cross-org team -> DENY");
    
    // AuthorizationService sees new scope immediately
    const authService = new AuthorizationService(prisma);
    const authManagerA = { id: managerA.id, organizationId: orgA.id, roleId: roleManagerA.id, role: 'MANAGER' };
    const canAccess = await authService.canAccessResource(authManagerA, 'users.view', 'User', empA.id);
    assert(canAccess === true, "after assignment, AuthorizationService sees new scope immediately -> ALLOW");

    // Cleanup
    await prisma.rolePermission.deleteMany({ where: { roleId: { in: [roleAdminA.id, roleManagerA.id] }, permissionId: { in: [permUsersManage.id, permUsersView.id] } } });
    await prisma.managerAssignment.deleteMany({ where: { userId: managerA.id } });
    await prisma.user.deleteMany({ where: { id: { in: [adminA.id, managerA.id, empA.id] } } });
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
      console.error(`\n❌ gap004-user-hierarchy.test.ts: ${testsFailed} tests failed.`);
      process.exit(1);
    } else {
      console.log(`\n✅ gap004-user-hierarchy.test.ts: All tests passed.`);
      process.exit(0);
    }
  }
}

runUserHierarchyTests();
