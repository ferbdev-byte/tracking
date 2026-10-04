import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting seed-test...');
  
  // Clean up existing data in correct order (only safe in TEST DB)
  await prisma.location.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.checkin.deleteMany();
  await prisma.user.deleteMany();
  await prisma.team.deleteMany();
  await prisma.department.deleteMany();
  await prisma.rolePermission.deleteMany();
  await prisma.role.deleteMany();
  await prisma.permission.deleteMany();
  await prisma.organization.deleteMany();

  const dummyPasswordHash = await bcrypt.hash('password123', 10);

  // Organizations
  const orgA = await prisma.organization.create({ data: { id: 'test-org-a', name: 'TEST_ORG_A' } });
  const orgB = await prisma.organization.create({ data: { id: 'test-org-b', name: 'TEST_ORG_B' } });

  // Permissions
  const permReports = await prisma.permission.create({ data: { id: 'perm-reports', action: 'reports.view' }});
  const permUsersView = await prisma.permission.create({ data: { id: 'perm-users-view', action: 'users.view' }});
  const permUsersManage = await prisma.permission.create({ data: { id: 'perm-users-manage', action: 'users.manage' }});
  const permCheckinCreate = await prisma.permission.create({ data: { id: 'perm-checkin-create', action: 'checkin.create' }});
  const permSystemManage = await prisma.permission.create({ data: { id: 'perm-system-manage', action: 'system.manage' }});
  // Departments & Roles
  const deptA = await prisma.department.create({ data: { id: 'dept-a', name: 'HQ', organizationId: orgA.id } });
  const roleAdmin = await prisma.role.create({ data: { id: 'role-admin', name: 'ADMIN', isSystem: true, organizationId: orgA.id } });
  const roleEmp = await prisma.role.create({ data: { id: 'role-emp', name: 'EMPLOYEE', isSystem: true, organizationId: orgA.id } });

  await prisma.rolePermission.createMany({
    data: [
      { roleId: roleAdmin.id, permissionId: permReports.id },
      { roleId: roleAdmin.id, permissionId: permUsersView.id },
      { roleId: roleAdmin.id, permissionId: permUsersManage.id },
      { roleId: roleAdmin.id, permissionId: permCheckinCreate.id },
      { roleId: roleAdmin.id, permissionId: permSystemManage.id },
      { roleId: roleEmp.id, permissionId: permCheckinCreate.id }
    ]
  });

  // Users for Org A
  const adminA = await prisma.user.create({
    data: {
      id: 'test-admin-a',
      username: 'adminA',
      password: dummyPasswordHash,
      fullName: 'Test Admin A',
      roleId: roleAdmin.id,
      organizationId: orgA.id,
      departmentId: deptA.id
    }
  });

  const managerA = await prisma.user.create({
    data: {
      id: 'test-manager-a',
      username: 'managerA',
      password: dummyPasswordHash,
      fullName: 'Test Manager A',
      roleId: roleAdmin.id,
      organizationId: orgA.id,
      departmentId: deptA.id
    }
  });

  const empA1 = await prisma.user.create({
    data: {
      id: 'test-emp-a1',
      username: 'empA1',
      password: dummyPasswordHash,
      fullName: 'Test Employee A1',
      roleId: roleEmp.id,
      organizationId: orgA.id,
      departmentId: deptA.id
    }
  });

  const empA2 = await prisma.user.create({
    data: {
      id: 'test-emp-a2',
      username: 'empA2',
      password: dummyPasswordHash,
      fullName: 'Test Employee A2',
      roleId: roleEmp.id,
      organizationId: orgA.id,
      departmentId: deptA.id
    }
  });

  // Users for Org B
  const roleAdminB = await prisma.role.create({ data: { id: 'role-admin-b', name: 'ADMIN', isSystem: true, organizationId: orgB.id } });
  const roleEmpB = await prisma.role.create({ data: { id: 'role-emp-b', name: 'EMPLOYEE', isSystem: true, organizationId: orgB.id } });
  const deptB = await prisma.department.create({ data: { id: 'dept-b', name: 'HQ', organizationId: orgB.id } });

  await prisma.rolePermission.createMany({
    data: [
      { roleId: roleAdminB.id, permissionId: permReports.id },
      { roleId: roleAdminB.id, permissionId: permUsersView.id },
      { roleId: roleAdminB.id, permissionId: permUsersManage.id },
      { roleId: roleAdminB.id, permissionId: permCheckinCreate.id },
      { roleId: roleAdminB.id, permissionId: permSystemManage.id },
      { roleId: roleEmpB.id, permissionId: permCheckinCreate.id }
    ]
  });

  const adminB = await prisma.user.create({
    data: {
      id: 'test-admin-b',
      username: 'adminB',
      password: dummyPasswordHash,
      fullName: 'Test Admin B',
      roleId: roleAdminB.id,
      organizationId: orgB.id,
      departmentId: deptB.id
    }
  });

  const empB1 = await prisma.user.create({
    data: {
      id: 'test-emp-b1',
      username: 'empB1',
      password: dummyPasswordHash,
      fullName: 'Test Employee B1',
      roleId: roleEmpB.id,
      organizationId: orgB.id,
      departmentId: deptB.id
    }
  });

  // Attendances
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const twoHoursAgo = new Date(now.getTime() - 120 * 60 * 1000);

  // Active Attendance for empA1
  const attActive = await prisma.attendance.create({
    data: {
      id: 'att-active',
      userId: empA1.id,
      organizationId: orgA.id,
      startTime: oneHourAgo,
      startLatitude: 0,
      startLongitude: 0,
      lastHeartbeatAt: new Date()
    }
  });

  // Ended Attendance for empA2
  const attEnded = await prisma.attendance.create({
    data: {
      id: 'att-ended',
      userId: empA2.id,
      organizationId: orgA.id,
      startTime: twoHoursAgo,
      startLatitude: 0,
      startLongitude: 0,
      endTime: oneHourAgo,
      endLatitude: 0,
      endLongitude: 0,
      lastHeartbeatAt: oneHourAgo
    }
  });

  console.log('Seed completed successfully for TEST environment.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
