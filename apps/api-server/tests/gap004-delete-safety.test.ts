import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import { spawn, ChildProcess } from 'child_process';
import { AuthorizationService, AuthUser } from '../src/services/AuthorizationService';

const prisma = new PrismaClient();
const API_URL = 'http://127.0.0.1:4000/api/v1';
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';

let spawnedServer: ChildProcess | null = null;

async function ensureServerRunning() {
  try {
    await axios.get('http://127.0.0.1:4000/health', { timeout: 1000 });
    return;
  } catch (e) {
    console.log("Starting API server for delete safety tests...");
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

async function runDeleteSafetyTests() {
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
        console.log(`✅ PASS: ${msg} (HTTP ${expectedStatus})`);
      } else {
        console.error(`❌ FAIL: Expected error ${expectedStatus}, got ${e.response?.status} - ${msg}`);
        testsFailed++;
      }
    }
  };

  try {
    await ensureServerRunning();
    const authService = new AuthorizationService(prisma);

    console.log("Setting up Orgs & Data for Delete Safety Tests...");
    assertTestDbStillActive();
    const orgA = await prisma.organization.create({ data: { name: `Test Org Delete Safety A ${postfix}` } });
    const orgB = await prisma.organization.create({ data: { name: `Test Org Delete Safety B ${postfix}` } });
    
    // Roles
    const roleAdminA = await prisma.role.create({ data: { name: `ADMIN_A_${postfix}`, isSystem: true, organizationId: orgA.id } });
    const roleManagerA = await prisma.role.create({ data: { name: `MANAGER_A_${postfix}`, isSystem: true, organizationId: orgA.id } });
    const roleAdminB = await prisma.role.create({ data: { name: `ADMIN_B_${postfix}`, isSystem: true, organizationId: orgB.id } });
    
    // Permission
    const permSysManage = await prisma.permission.upsert({
      where: { action: 'system.manage' },
      update: {},
      create: { action: 'system.manage' }
    });
    
    await prisma.rolePermission.create({ data: { roleId: roleAdminA.id, permissionId: permSysManage.id } });
    await prisma.rolePermission.create({ data: { roleId: roleAdminB.id, permissionId: permSysManage.id } });
    
    // Users
    const adminA = await prisma.user.create({ data: { username: `adminA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleAdminA.id } });
    const managerA = await prisma.user.create({ data: { username: `managerA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleManagerA.id } });
    const adminB = await prisma.user.create({ data: { username: `adminB_${postfix}`, password: '123', organizationId: orgB.id, roleId: roleAdminB.id } });
    
    const tokenAdminA = jwt.sign({ userId: adminA.id, role: 'ADMIN' }, JWT_SECRET);
    const tokenAdminB = jwt.sign({ userId: adminB.id, role: 'ADMIN' }, JWT_SECRET);
    const headersAdminA = { Authorization: `Bearer ${tokenAdminA}` };
    const headersAdminB = { Authorization: `Bearer ${tokenAdminB}` };

    const managerAuthUser: AuthUser = {
      id: managerA.id,
      organizationId: orgA.id,
      roleId: roleManagerA.id,
      role: 'MANAGER'
    };

    console.log("\n==================================================");
    console.log("--- 1. DEPARTMENT DELETE SAFETY REGRESSION ---");
    console.log("==================================================");

    // 1. Department không có dependency -> DELETE ALLOW
    const dept1Res = await axios.post(`${API_URL}/admin/departments`, { name: 'Dept Clean No Dep' }, { headers: headersAdminA });
    const dept1Id = dept1Res.data.id;
    const del1Res = await axios.delete(`${API_URL}/admin/departments/${dept1Id}`, { headers: headersAdminA });
    assert(del1Res.status === 200, 'Dept 1: Department không có dependency -> DELETE ALLOW');
    const checkDept1 = await prisma.department.findUnique({ where: { id_organizationId: { id: dept1Id, organizationId: orgA.id } } });
    assert(checkDept1 === null, 'Dept 1: Department đã thực sự được xóa khỏi DB');

    // 2. Department có User -> 409
    const dept2Res = await axios.post(`${API_URL}/admin/departments`, { name: 'Dept With User' }, { headers: headersAdminA });
    const dept2Id = dept2Res.data.id;
    const userInDept = await prisma.user.create({
      data: { username: `user_dept2_${postfix}`, password: '123', organizationId: orgA.id, departmentId: dept2Id }
    });
    await assertReject(
      axios.delete(`${API_URL}/admin/departments/${dept2Id}`, { headers: headersAdminA }),
      409,
      'Dept 2: Department có User -> 409 Conflict'
    );
    const checkDept2 = await prisma.department.findUnique({ where: { id_organizationId: { id: dept2Id, organizationId: orgA.id } } });
    assert(checkDept2 !== null, 'Dept 2: Department vẫn tồn tại trong DB sau khi bị từ chối xóa');
    const checkUserInDept = await prisma.user.findUnique({ where: { id: userInDept.id } });
    assert(checkUserInDept !== null && checkUserInDept.departmentId === dept2Id, 'Dept 2: User vẫn tồn tại và gắn với Department');

    // 3. Department có Team -> 409
    const dept3Res = await axios.post(`${API_URL}/admin/departments`, { name: 'Dept With Team' }, { headers: headersAdminA });
    const dept3Id = dept3Res.data.id;
    const teamInDept = await axios.post(`${API_URL}/admin/teams`, { name: 'Team For Dept 3', departmentId: dept3Id }, { headers: headersAdminA });
    const teamInDeptId = teamInDept.data.id;
    await assertReject(
      axios.delete(`${API_URL}/admin/departments/${dept3Id}`, { headers: headersAdminA }),
      409,
      'Dept 3: Department có Team -> 409 Conflict'
    );
    const checkDept3 = await prisma.department.findUnique({ where: { id_organizationId: { id: dept3Id, organizationId: orgA.id } } });
    assert(checkDept3 !== null, 'Dept 3: Department vẫn tồn tại trong DB sau khi bị từ chối xóa');
    const checkTeamInDept = await prisma.team.findUnique({ where: { id_organizationId: { id: teamInDeptId, organizationId: orgA.id } } });
    assert(checkTeamInDept !== null && checkTeamInDept.departmentId === dept3Id, 'Dept 3: Team vẫn tồn tại và thuộc Department');

    // 4. Department có ManagerAssignment -> 409
    const dept4Res = await axios.post(`${API_URL}/admin/departments`, { name: 'Dept With Manager' }, { headers: headersAdminA });
    const dept4Id = dept4Res.data.id;
    const assignmentDept4 = await prisma.managerAssignment.create({
      data: { userId: managerA.id, organizationId: orgA.id, departmentId: dept4Id }
    });
    // Check manager authorization scope BEFORE delete
    const managerScopeDept4Before = await authService.resolveScope(managerAuthUser, 'users.view', 'User');
    
    await assertReject(
      axios.delete(`${API_URL}/admin/departments/${dept4Id}`, { headers: headersAdminA }),
      409,
      'Dept 4: Department có ManagerAssignment -> 409 Conflict'
    );
    // Verify Department, ManagerAssignment, and Manager authorization scope AFTER 409
    const checkDept4 = await prisma.department.findUnique({ where: { id_organizationId: { id: dept4Id, organizationId: orgA.id } } });
    assert(checkDept4 !== null, 'Dept 4: Department vẫn tồn tại trong DB sau khi bị từ chối xóa');
    const checkAssignment4 = await prisma.managerAssignment.findUnique({ where: { id: assignmentDept4.id } });
    assert(checkAssignment4 !== null && checkAssignment4.departmentId === dept4Id, 'Dept 4: ManagerAssignment vẫn tồn tại trong DB');
    
    const managerScopeDept4After = await authService.resolveScope(managerAuthUser, 'users.view', 'User');
    assert(
      JSON.stringify(managerScopeDept4Before) === JSON.stringify(managerScopeDept4After),
      'Dept 4: Manager authorization scope vẫn nguyên vẹn sau khi delete bị reject'
    );

    // 5. Department có cả nhiều dependency (User + Team + ManagerAssignment) -> 409
    const dept5Res = await axios.post(`${API_URL}/admin/departments`, { name: 'Dept With Multiple Dependencies' }, { headers: headersAdminA });
    const dept5Id = dept5Res.data.id;
    const teamInDept5 = await axios.post(`${API_URL}/admin/teams`, { name: 'Team For Dept 5', departmentId: dept5Id }, { headers: headersAdminA });
    const teamInDept5Id = teamInDept5.data.id;
    const userInDept5 = await prisma.user.create({
      data: { username: `user_dept5_${postfix}`, password: '123', organizationId: orgA.id, departmentId: dept5Id }
    });
    const assignmentDept5 = await prisma.managerAssignment.create({
      data: { userId: managerA.id, organizationId: orgA.id, departmentId: dept5Id }
    });
    const managerScopeDept5Before = await authService.resolveScope(managerAuthUser, 'users.view', 'User');

    await assertReject(
      axios.delete(`${API_URL}/admin/departments/${dept5Id}`, { headers: headersAdminA }),
      409,
      'Dept 5: Department có nhiều dependency (User + Team + ManagerAssignment) -> 409 Conflict'
    );
    const checkDept5 = await prisma.department.findUnique({ where: { id_organizationId: { id: dept5Id, organizationId: orgA.id } } });
    assert(checkDept5 !== null, 'Dept 5: Department vẫn tồn tại trong DB');
    const checkTeamDept5 = await prisma.team.findUnique({ where: { id_organizationId: { id: teamInDept5Id, organizationId: orgA.id } } });
    assert(checkTeamDept5 !== null, 'Dept 5: Team vẫn tồn tại trong DB');
    const checkUserDept5 = await prisma.user.findUnique({ where: { id: userInDept5.id } });
    assert(checkUserDept5 !== null, 'Dept 5: User vẫn tồn tại trong DB');
    const checkAssignmentDept5 = await prisma.managerAssignment.findUnique({ where: { id: assignmentDept5.id } });
    assert(checkAssignmentDept5 !== null, 'Dept 5: ManagerAssignment vẫn tồn tại trong DB');

    const managerScopeDept5After = await authService.resolveScope(managerAuthUser, 'users.view', 'User');
    assert(
      JSON.stringify(managerScopeDept5Before) === JSON.stringify(managerScopeDept5After),
      'Dept 5: Manager authorization scope vẫn nguyên vẹn sau khi delete bị reject'
    );

    // 6. Cross-org department -> DENY/404
    await assertReject(
      axios.delete(`${API_URL}/admin/departments/${dept4Id}`, { headers: headersAdminB }),
      404,
      'Dept 6: Cross-org department delete -> DENY / 404 Not Found'
    );
    const checkDeptCrossOrg = await prisma.department.findUnique({ where: { id_organizationId: { id: dept4Id, organizationId: orgA.id } } });
    assert(checkDeptCrossOrg !== null, 'Dept 6: Org A department không bị ảnh hưởng bởi Admin B');

    console.log("\n==================================================");
    console.log("--- 2. TEAM DELETE SAFETY REGRESSION ---");
    console.log("==================================================");

    // 1. Team không có dependency -> DELETE ALLOW
    const deptForTeamRes = await axios.post(`${API_URL}/admin/departments`, { name: 'Dept For Teams' }, { headers: headersAdminA });
    const deptForTeamsId = deptForTeamRes.data.id;
    const teamCleanRes = await axios.post(`${API_URL}/admin/teams`, { name: 'Team Clean No Dep', departmentId: deptForTeamsId }, { headers: headersAdminA });
    const teamCleanId = teamCleanRes.data.id;
    const delTeamCleanRes = await axios.delete(`${API_URL}/admin/teams/${teamCleanId}`, { headers: headersAdminA });
    assert(delTeamCleanRes.status === 200, 'Team 1: Team không có dependency -> DELETE ALLOW');
    const checkTeamClean = await prisma.team.findUnique({ where: { id_organizationId: { id: teamCleanId, organizationId: orgA.id } } });
    assert(checkTeamClean === null, 'Team 1: Team đã thực sự được xóa khỏi DB');

    // 2. Team có ManagerAssignment -> 409
    const teamWithMgrRes = await axios.post(`${API_URL}/admin/teams`, { name: 'Team With Manager', departmentId: deptForTeamsId }, { headers: headersAdminA });
    const teamWithMgrId = teamWithMgrRes.data.id;
    const assignmentTeam = await prisma.managerAssignment.create({
      data: { userId: managerA.id, organizationId: orgA.id, teamId: teamWithMgrId }
    });
    const managerScopeTeamBefore = await authService.resolveScope(managerAuthUser, 'users.view', 'User');

    await assertReject(
      axios.delete(`${API_URL}/admin/teams/${teamWithMgrId}`, { headers: headersAdminA }),
      409,
      'Team 2: Team có ManagerAssignment -> 409 Conflict'
    );
    const checkTeamWithMgr = await prisma.team.findUnique({ where: { id_organizationId: { id: teamWithMgrId, organizationId: orgA.id } } });
    assert(checkTeamWithMgr !== null, 'Team 2: Team vẫn tồn tại trong DB sau khi bị từ chối xóa');
    const checkAssignmentTeam = await prisma.managerAssignment.findUnique({ where: { id: assignmentTeam.id } });
    assert(checkAssignmentTeam !== null && checkAssignmentTeam.teamId === teamWithMgrId, 'Team 2: ManagerAssignment vẫn tồn tại trong DB');

    const managerScopeTeamAfter = await authService.resolveScope(managerAuthUser, 'users.view', 'User');
    assert(
      JSON.stringify(managerScopeTeamBefore) === JSON.stringify(managerScopeTeamAfter),
      'Team 2: Manager authorization scope vẫn nguyên vẹn sau khi delete bị reject'
    );

    // 3. Team có User nếu schema relation yêu cầu -> 409
    const teamWithUserRes = await axios.post(`${API_URL}/admin/teams`, { name: 'Team With User', departmentId: deptForTeamsId }, { headers: headersAdminA });
    const teamWithUserId = teamWithUserRes.data.id;
    const userInTeam = await prisma.user.create({
      data: {
        username: `user_team_${postfix}`,
        password: '123',
        organizationId: orgA.id,
        departmentId: deptForTeamsId,
        teamId: teamWithUserId
      }
    });

    await assertReject(
      axios.delete(`${API_URL}/admin/teams/${teamWithUserId}`, { headers: headersAdminA }),
      409,
      'Team 3: Team có User -> 409 Conflict'
    );
    const checkTeamWithUser = await prisma.team.findUnique({ where: { id_organizationId: { id: teamWithUserId, organizationId: orgA.id } } });
    assert(checkTeamWithUser !== null, 'Team 3: Team vẫn tồn tại trong DB sau khi bị từ chối xóa');
    const checkUserInTeam = await prisma.user.findUnique({ where: { id: userInTeam.id } });
    assert(checkUserInTeam !== null && checkUserInTeam.teamId === teamWithUserId, 'Team 3: User vẫn tồn tại và thuộc Team');

    // 4. Cross-org team -> DENY/404
    await assertReject(
      axios.delete(`${API_URL}/admin/teams/${teamWithMgrId}`, { headers: headersAdminB }),
      404,
      'Team 4: Cross-org team delete -> DENY / 404 Not Found'
    );
    const checkTeamCrossOrg = await prisma.team.findUnique({ where: { id_organizationId: { id: teamWithMgrId, organizationId: orgA.id } } });
    assert(checkTeamCrossOrg !== null, 'Team 4: Org A team không bị ảnh hưởng bởi Admin B');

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
      console.error(`\n❌ gap004-delete-safety.test.ts: ${testsFailed} tests failed.`);
      process.exit(1);
    } else {
      console.log(`\n✅ gap004-delete-safety.test.ts: All tests passed.`);
      process.exit(0);
    }
  }
}

runDeleteSafetyTests();
