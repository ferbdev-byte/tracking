import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import { AuthorizationService, AuthUser } from '../src/services/AuthorizationService';

const prisma = new PrismaClient();

async function runTests() {
  console.log("Starting Authorization tests...\n");
  let testsPassed = 0;
  let testsFailed = 0;

  function assert(condition: boolean, message: string) {
    if (condition) {
      console.log(`✅ PASS: ${message}`);
      testsPassed++;
    } else {
      console.error(`❌ FAIL: ${message}`);
      testsFailed++;
    }
  }

  const postfix = Date.now().toString();
  let orgAId: string | undefined;
  let orgBId: string | undefined;

  try {
    const authService = new AuthorizationService(prisma);
    
    // Setup Org A
    assertTestDbStillActive();
    const orgA = await prisma.organization.create({ data: { name: `Org A ${postfix}` } });
    orgAId = orgA.id;
    const deptA1 = await prisma.department.create({ data: { name: 'Dept A1', organizationId: orgA.id } });
    const deptA2 = await prisma.department.create({ data: { name: 'Dept A2', organizationId: orgA.id } });
    const teamA1 = await prisma.team.create({ data: { name: 'Team A1', organizationId: orgA.id, departmentId: deptA1.id } });
    
    // Setup Org B
    const orgB = await prisma.organization.create({ data: { name: `Org B ${postfix}` } });
    orgBId = orgB.id;
    const deptB1 = await prisma.department.create({ data: { name: 'Dept B1', organizationId: orgB.id } });

    // Setup Roles & Permissions
    const p1Action = `tracking.view_${postfix}`;
    const p2Action = `tracking.live_${postfix}`;
    const p1 = await prisma.permission.create({ data: { action: p1Action } });
    const p2 = await prisma.permission.create({ data: { action: p2Action } });
    
    const roleAdmin = await prisma.role.create({ data: { name: `ADMIN_${postfix}`, isSystem: true, organizationId: orgA.id } });
    const roleManager = await prisma.role.create({ data: { name: `MANAGER_${postfix}`, isSystem: true, organizationId: orgA.id } });
    const roleEmployee = await prisma.role.create({ data: { name: `EMPLOYEE_${postfix}`, isSystem: true, organizationId: orgA.id } });
    
    await prisma.rolePermission.create({ data: { roleId: roleAdmin.id, permissionId: p1.id } });
    await prisma.rolePermission.create({ data: { roleId: roleAdmin.id, permissionId: p2.id } });
    await prisma.rolePermission.create({ data: { roleId: roleManager.id, permissionId: p1.id } });
    await prisma.rolePermission.create({ data: { roleId: roleEmployee.id, permissionId: p1.id } });

    // Users Org A
    const adminA = await prisma.user.create({ data: { username: `adminA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleAdmin.id } });
    const managerA = await prisma.user.create({ data: { username: `managerA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleManager.id, departmentId: deptA1.id } });
    const managerA2 = await prisma.user.create({ data: { username: `managerA2_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleManager.id } });
    const employeeA1 = await prisma.user.create({ data: { username: `empA1_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleEmployee.id, departmentId: deptA1.id, teamId: teamA1.id } });
    const employeeA2 = await prisma.user.create({ data: { username: `empA2_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleEmployee.id, departmentId: deptA2.id } });

    // Manager assignments
    await prisma.managerAssignment.create({ data: { userId: managerA.id, organizationId: orgA.id, departmentId: deptA1.id } });

    // Users Org B
    const adminB = await prisma.user.create({ data: { username: `adminB_${postfix}`, password: '123', organizationId: orgB.id, roleId: roleAdmin.id } });
    const employeeB1 = await prisma.user.create({ data: { username: `empB1_${postfix}`, password: '123', organizationId: orgB.id, roleId: roleEmployee.id, departmentId: deptB1.id } });

    // AuthUser objects
    const authAdminA: AuthUser = { id: adminA.id, organizationId: orgA.id, roleId: roleAdmin.id, role: 'ADMIN' };
    const authManagerA: AuthUser = { id: managerA.id, organizationId: orgA.id, roleId: roleManager.id, role: 'MANAGER' };
    const authManagerA2: AuthUser = { id: managerA2.id, organizationId: orgA.id, roleId: roleManager.id, role: 'MANAGER' };
    const authEmployeeA1: AuthUser = { id: employeeA1.id, organizationId: orgA.id, roleId: roleEmployee.id, role: 'EMPLOYEE' };
    const authAdminB: AuthUser = { id: adminB.id, organizationId: orgB.id, roleId: roleAdmin.id, role: 'ADMIN' };

    // Add some checkins
    const checkinA1 = await prisma.checkin.create({ data: { userId: employeeA1.id, organizationId: orgA.id, latitude: 0, longitude: 0, deviceTime: new Date() } });
    const checkinA2 = await prisma.checkin.create({ data: { userId: employeeA2.id, organizationId: orgA.id, latitude: 0, longitude: 0, deviceTime: new Date() } });
    const checkinB1 = await prisma.checkin.create({ data: { userId: employeeB1.id, organizationId: orgB.id, latitude: 0, longitude: 0, deviceTime: new Date() } });

    console.log("--- ADMIN TESTS ---");
    assert(await authService.canAccessResource(authAdminA, p1Action, 'Checkin', checkinA1.id), "ADMIN can access same-org Checkin");
    assert(!(await authService.canAccessResource(authAdminA, p1Action, 'Checkin', checkinB1.id)), "ADMIN cannot access cross-org Checkin");

    console.log("\n--- MANAGER TESTS ---");
    assert(await authService.canAccessResource(authManagerA, p1Action, 'Checkin', checkinA1.id), "MANAGER can access assigned Department resource");
    assert(!(await authService.canAccessResource(authManagerA, p1Action, 'Checkin', checkinA2.id)), "MANAGER cannot access unassigned Department resource");
    assert(!(await authService.canAccessResource(authManagerA2, p1Action, 'Checkin', checkinA1.id)), "UNASSIGNED MANAGER cannot access other resources");
    assert(!(await authService.canAccessResource(authManagerA, p1Action, 'Checkin', checkinB1.id)), "MANAGER cannot access cross-org resource");

    console.log("\n--- EMPLOYEE TESTS ---");
    assert(await authService.canAccessResource(authEmployeeA1, p1Action, 'Checkin', checkinA1.id), "EMPLOYEE can access own resource");
    assert(!(await authService.canAccessResource(authEmployeeA1, p1Action, 'Checkin', checkinA2.id)), "EMPLOYEE cannot access another employee resource");
    assert(!(await authService.canAccessResource(authEmployeeA1, p1Action, 'Checkin', checkinB1.id)), "EMPLOYEE cannot access cross-org resource");

    console.log("\n--- PERMISSION TESTS ---");
    assert(!(await authService.canAccessResource(authEmployeeA1, p2Action, 'Checkin', checkinA1.id)), "Fails when permission is missing");
    assert(await authService.canAccessResource(authAdminA, p2Action, 'Checkin', checkinA1.id), "Passes when permission is valid");

    console.log("\n--- IDOR SPECIFIC TESTS ---");
    assert(!(await authService.canAccessResource(authEmployeeA1, p1Action, 'User', employeeB1.id)), "Employee A request Employee B resource -> DENY");
    assert(!(await authService.canAccessResource(authManagerA, p1Action, 'User', employeeB1.id)), "Manager Org A request resource Org B -> DENY");
    assert(!(await authService.canAccessResource(authManagerA, p1Action, 'User', employeeA2.id)), "Manager A request user outside assigned Team -> DENY");

  } catch (error: any) {
    console.error("\nTest execution failed due to unexpected error:", error);
    testsFailed++;
  } finally {
    console.log("\nCleaning up test data...");
    
    // Org FKs are RESTRICT, not cascade (Department since 20260927000000_init_rbac, User/Checkin since 20260927000002_org_not_null), so delete children first.
    const orgIds = [orgAId, orgBId].filter((id): id is string => !!id);
    await prisma.checkin.deleteMany({ where: { organizationId: { in: orgIds } } });
    await prisma.user.deleteMany({ where: { organizationId: { in: orgIds } } });
    await prisma.team.deleteMany({ where: { organizationId: { in: orgIds } } });
    await prisma.department.deleteMany({ where: { organizationId: { in: orgIds } } });
    await prisma.role.deleteMany({ where: { organizationId: { in: orgIds } } });
    if (orgAId) {
      await prisma.organization.deleteMany({ where: { id: orgAId } });
    }
    if (orgBId) {
      await prisma.organization.deleteMany({ where: { id: orgBId } });
    }
    
    // Cleanup permissions
    await prisma.permission.deleteMany({ where: { action: { endsWith: postfix } } });

    await prisma.$disconnect();
  }

  console.log(`\nTests Summary: ${testsPassed} passed, ${testsFailed} failed.`);
  if (testsFailed > 0) {
    process.exit(1);
  }
}

runTests();
