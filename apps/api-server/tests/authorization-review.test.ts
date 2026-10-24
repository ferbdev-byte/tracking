import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import { AuthorizationService, AuthUser } from '../src/services/AuthorizationService';

const prisma = new PrismaClient();

async function runReviewTests() {
  const postfix = Date.now().toString();
  let orgAId: string | undefined;
  let orgBId: string | undefined;

  let testsFailed = 0;
  const assert = (condition: boolean, message: string) => {
    if (condition) {
      console.log(`✅ PASS: ${message}`);
    } else {
      console.error(`❌ FAIL: ${message}`);
      testsFailed++;
    }
  };

  try {
    const authService = new AuthorizationService(prisma);
    
    // Setup Org A
    assertTestDbStillActive();
    const orgA = await prisma.organization.create({ data: { name: `Org A ${postfix}` } });
    orgAId = orgA.id;
    const deptA = await prisma.department.create({ data: { name: 'Dept A', organizationId: orgA.id } });
    const deptB = await prisma.department.create({ data: { name: 'Dept B', organizationId: orgA.id } });
    const deptD = await prisma.department.create({ data: { name: 'Dept D', organizationId: orgA.id } });
    
    const teamC = await prisma.team.create({ data: { name: 'Team C', organizationId: orgA.id, departmentId: deptB.id } });
    const teamD = await prisma.team.create({ data: { name: 'Team D', organizationId: orgA.id, departmentId: deptD.id } });
    const teamT = await prisma.team.create({ data: { name: 'Team T', organizationId: orgA.id, departmentId: deptA.id } });
    
    // Setup Org B
    const orgB = await prisma.organization.create({ data: { name: `Org B ${postfix}` } });
    orgBId = orgB.id;
    const deptOrgB = await prisma.department.create({ data: { name: 'Dept Org B', organizationId: orgB.id } });

    // Setup Roles & Permissions
    const p1Action = `tracking.view_${postfix}`;
    const p2Action = `tracking.live_${postfix}`;
    const p1 = await prisma.permission.create({ data: { action: p1Action } });
    const p2 = await prisma.permission.create({ data: { action: p2Action } });
    
    const roleAdmin = await prisma.role.create({ data: { name: `ADMIN_${postfix}`, isSystem: true, organizationId: orgA.id } });
    const roleManager = await prisma.role.create({ data: { name: `MANAGER_${postfix}`, isSystem: true, organizationId: orgA.id } });
    const roleEmployee = await prisma.role.create({ data: { name: `EMPLOYEE_${postfix}`, isSystem: true, organizationId: orgA.id } });
    
    // Org B Roles
    const roleAdminB = await prisma.role.create({ data: { name: `ADMIN_B_${postfix}`, isSystem: true, organizationId: orgB.id } });
    const roleManagerB = await prisma.role.create({ data: { name: `MANAGER_B_${postfix}`, isSystem: true, organizationId: orgB.id } });
    const roleEmployeeB = await prisma.role.create({ data: { name: `EMPLOYEE_B_${postfix}`, isSystem: true, organizationId: orgB.id } });

    await prisma.rolePermission.create({ data: { roleId: roleAdmin.id, permissionId: p1.id } });
    await prisma.rolePermission.create({ data: { roleId: roleAdmin.id, permissionId: p2.id } });
    await prisma.rolePermission.create({ data: { roleId: roleManager.id, permissionId: p1.id } });
    await prisma.rolePermission.create({ data: { roleId: roleEmployee.id, permissionId: p1.id } });

    await prisma.rolePermission.create({ data: { roleId: roleAdminB.id, permissionId: p1.id } });
    await prisma.rolePermission.create({ data: { roleId: roleManagerB.id, permissionId: p1.id } });
    await prisma.rolePermission.create({ data: { roleId: roleEmployeeB.id, permissionId: p1.id } });

    // Users Org A
    const adminA = await prisma.user.create({ data: { username: `adminA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleAdmin.id } });
    
    // Manager M (Multiple assignments)
    const managerM = await prisma.user.create({ data: { username: `managerM_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleManager.id } });
    await prisma.managerAssignment.create({ data: { userId: managerM.id, organizationId: orgA.id, departmentId: deptA.id } });
    await prisma.managerAssignment.create({ data: { userId: managerM.id, organizationId: orgA.id, departmentId: deptB.id } });
    await prisma.managerAssignment.create({ data: { userId: managerM.id, organizationId: orgA.id, teamId: teamC.id } });

    // Manager T (Team assignment only)
    const managerT = await prisma.user.create({ data: { username: `managerT_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleManager.id } });
    await prisma.managerAssignment.create({ data: { userId: managerT.id, organizationId: orgA.id, teamId: teamT.id } });
    
    // Manager D (Dept assignment only)
    const managerD = await prisma.user.create({ data: { username: `managerD_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleManager.id } });
    await prisma.managerAssignment.create({ data: { userId: managerD.id, organizationId: orgA.id, departmentId: deptD.id } });


    const empA = await prisma.user.create({ data: { username: `empA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleEmployee.id, departmentId: deptA.id } });
    const empB = await prisma.user.create({ data: { username: `empB_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleEmployee.id, departmentId: deptB.id } });
    const empTeamC = await prisma.user.create({ data: { username: `empTeamC_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleEmployee.id, departmentId: deptB.id, teamId: teamC.id } });
    const empTeamD = await prisma.user.create({ data: { username: `empTeamD_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleEmployee.id, departmentId: deptD.id, teamId: teamD.id } });
    const empDeptD = await prisma.user.create({ data: { username: `empDeptD_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleEmployee.id, departmentId: deptD.id } });
    
    const empTeamT = await prisma.user.create({ data: { username: `empTeamT_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleEmployee.id, departmentId: deptA.id, teamId: teamT.id } });
    const empDeptA = await prisma.user.create({ data: { username: `empDeptA_${postfix}`, password: '123', organizationId: orgA.id, roleId: roleEmployee.id, departmentId: deptA.id } });

    // Users Org B
    const adminB = await prisma.user.create({ data: { username: `adminB_${postfix}`, password: '123', organizationId: orgB.id, roleId: roleAdminB.id } });
    const managerB = await prisma.user.create({ data: { username: `managerB_${postfix}`, password: '123', organizationId: orgB.id, roleId: roleManagerB.id } });
    const empOrgB = await prisma.user.create({ data: { username: `empOrgB_${postfix}`, password: '123', organizationId: orgB.id, roleId: roleEmployeeB.id, departmentId: deptOrgB.id } });

    // AuthUsers
    const authManagerM: AuthUser = { id: managerM.id, organizationId: orgA.id, roleId: roleManager.id, role: 'MANAGER' };
    const authManagerT: AuthUser = { id: managerT.id, organizationId: orgA.id, roleId: roleManager.id, role: 'MANAGER' };
    const authManagerD: AuthUser = { id: managerD.id, organizationId: orgA.id, roleId: roleManager.id, role: 'MANAGER' };
    
    const authAdminA: AuthUser = { id: adminA.id, organizationId: orgA.id, roleId: roleAdmin.id, role: 'ADMIN' };
    const authEmployeeA: AuthUser = { id: empA.id, organizationId: orgA.id, roleId: roleEmployee.id, role: 'EMPLOYEE' };

    const authAdminB: AuthUser = { id: adminB.id, organizationId: orgB.id, roleId: roleAdminB.id, role: 'ADMIN' };
    const authManagerB: AuthUser = { id: managerB.id, organizationId: orgB.id, roleId: roleManagerB.id, role: 'MANAGER' };
    const authEmployeeB: AuthUser = { id: empOrgB.id, organizationId: orgB.id, roleId: roleEmployeeB.id, role: 'EMPLOYEE' };

    // MULTIPLE MANAGER ASSIGNMENTS TESTS
    console.log("--- 3. MULTIPLE MANAGER ASSIGNMENTS ---");
    assert(await authService.canAccessResource(authManagerM, p1Action, 'User', empA.id), "A => ALLOW");
    assert(await authService.canAccessResource(authManagerM, p1Action, 'User', empB.id), "B => ALLOW");
    assert(await authService.canAccessResource(authManagerM, p1Action, 'User', empTeamC.id), "Team C => ALLOW");
    assert(!(await authService.canAccessResource(authManagerM, p1Action, 'User', empDeptD.id)), "Department D => DENY");
    assert(!(await authService.canAccessResource(authManagerM, p1Action, 'User', empTeamD.id)), "Team D => DENY");
    assert(!(await authService.canAccessResource(authManagerM, p1Action, 'User', empOrgB.id)), "Org B => DENY");

    // DEPARTMENT VS TEAM TESTS
    console.log("\n--- 4. DEPARTMENT VS TEAM ---");
    console.log("Manager assigned Department D:");
    assert(await authService.canAccessResource(authManagerD, p1Action, 'User', empDeptD.id), "user thuộc D => ALLOW");
    assert(await authService.canAccessResource(authManagerD, p1Action, 'User', empTeamD.id), "user thuộc Team trong D => ALLOW");
    assert(!(await authService.canAccessResource(authManagerD, p1Action, 'User', empA.id)), "user ngoài D => DENY");
    
    console.log("Manager assigned Team T:");
    assert(await authService.canAccessResource(authManagerT, p1Action, 'User', empTeamT.id), "user thuộc T => ALLOW");
    assert(!(await authService.canAccessResource(authManagerT, p1Action, 'User', empDeptA.id)), "user cùng Department nhưng khác Team => DENY");
    assert(!(await authService.canAccessResource(authManagerT, p1Action, 'User', empB.id)), "user ngoài Department => DENY");

    // PERMISSION + SCOPE TESTS
    console.log("\n--- 5. PERMISSION + SCOPE ---");
    const checkinEmpA = await prisma.checkin.create({ data: { userId: empA.id, organizationId: orgA.id, latitude: 0, longitude: 0, deviceTime: new Date() } });
    const checkinEmpTeamD = await prisma.checkin.create({ data: { userId: empTeamD.id, organizationId: orgA.id, latitude: 0, longitude: 0, deviceTime: new Date() } });

    assert(!(await authService.canAccessResource(authManagerM, p2Action, 'Checkin', checkinEmpA.id)), "permission thiếu + resource đúng scope => DENY");
    assert(!(await authService.canAccessResource(authManagerM, p1Action, 'Checkin', checkinEmpTeamD.id)), "permission có + resource ngoài scope => DENY");
    assert(await authService.canAccessResource(authManagerM, p1Action, 'Checkin', checkinEmpA.id), "permission có + resource đúng scope => ALLOW");

    // CROSS-ORG TESTS
    console.log("\n--- 6. CROSS-ORG ---");
    const checkinOrgB = await prisma.checkin.create({ data: { userId: empOrgB.id, organizationId: orgB.id, latitude: 0, longitude: 0, deviceTime: new Date() } });

    assert(!(await authService.canAccessResource(authAdminA, p1Action, 'Checkin', checkinOrgB.id)), "Admin A truy cập Checkin Org B => DENY");
    assert(!(await authService.canAccessResource(authManagerM, p1Action, 'Checkin', checkinOrgB.id)), "Manager A truy cập Checkin Org B => DENY");
    assert(!(await authService.canAccessResource(authEmployeeA, p1Action, 'Checkin', checkinOrgB.id)), "Employee A truy cập Checkin Org B => DENY");
    
    assert(!(await authService.canAccessResource(authAdminB, p1Action, 'Checkin', checkinEmpA.id)), "Admin B truy cập Checkin Org A => DENY");
    assert(!(await authService.canAccessResource(authManagerB, p1Action, 'Checkin', checkinEmpA.id)), "Manager B truy cập Checkin Org A => DENY");
    assert(!(await authService.canAccessResource(authEmployeeB, p1Action, 'Checkin', checkinEmpA.id)), "Employee B truy cập Checkin Org A => DENY");

    // IDOR TESTS
    console.log("\n--- 7. IDOR ---");
    const locEmpB = await prisma.location.create({ data: { userId: empB.id, organizationId: orgA.id, latitude: 0, longitude: 0, deviceTime: new Date() } });
    const attEmpB = await prisma.attendance.create({ data: { userId: empB.id, organizationId: orgA.id, startTime: new Date(), startLatitude: 0, startLongitude: 0 } });
    const taskEmpB = await prisma.task.create({ data: { name: 't', assignedTo: empB.id, organizationId: orgA.id } });

    assert(!(await authService.canAccessResource(authEmployeeA, p1Action, 'Checkin', checkinOrgB.id)), "Employee A -> Employee B Checkin => DENY");
    assert(!(await authService.canAccessResource(authEmployeeA, p1Action, 'Location', locEmpB.id)), "Employee A -> Employee B Location => DENY");
    assert(!(await authService.canAccessResource(authEmployeeA, p1Action, 'Attendance', attEmpB.id)), "Employee A -> Employee B Attendance => DENY");
    assert(!(await authService.canAccessResource(authEmployeeA, p1Action, 'Task', taskEmpB.id)), "Employee A -> Employee B Task => DENY");

    assert(!(await authService.canAccessResource(authManagerD, p1Action, 'User', empA.id)), "Manager A -> User ngoài assigned scope => DENY");
    assert(!(await authService.canAccessResource(authManagerD, p1Action, 'Checkin', checkinEmpA.id)), "Manager A -> Checkin ngoài assigned scope => DENY");
    assert(!(await authService.canAccessResource(authManagerD, p1Action, 'Location', locEmpB.id)), "Manager A -> Location ngoài assigned scope => DENY");

  } catch (error: any) {
    console.error("\nTest execution failed due to unexpected error:", error);
    testsFailed++;
  } finally {
    // Cleanup
    if (orgAId) await prisma.organization.deleteMany({ where: { id: orgAId } }).catch(() => {});
    if (orgBId) await prisma.organization.deleteMany({ where: { id: orgBId } }).catch(() => {});
    await prisma.permission.deleteMany({ where: { action: { endsWith: postfix } } }).catch(() => {});
    
    await prisma.$disconnect();
    
    if (testsFailed > 0) {
      process.exit(1);
    }
  }
}

runReviewTests();
