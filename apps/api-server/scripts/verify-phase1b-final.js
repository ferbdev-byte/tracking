const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('--- STARTING PHASE 1B-4 FINAL VERIFICATION ---\n');

  try {
    // 3. ORGANIZATION INTEGRITY
    console.log('C. Organization Integrity:');
    
    const usersWithoutOrg = await prisma.$queryRaw`SELECT COUNT(*) as count FROM "User" WHERE "organizationId" IS NULL`;
    console.log(`Users without Organization: ${Number(usersWithoutOrg[0].count)}`);

    const deptsWithoutOrg = await prisma.$queryRaw`SELECT COUNT(*) as count FROM "Department" WHERE "organizationId" IS NULL`;
    console.log(`Departments without Organization: ${Number(deptsWithoutOrg[0].count)}`);

    const teamsWithoutOrg = await prisma.$queryRaw`SELECT COUNT(*) as count FROM "Team" WHERE "organizationId" IS NULL`;
    console.log(`Teams without Organization: ${Number(teamsWithoutOrg[0].count)}`);
    
    const locationsWithoutOrg = await prisma.$queryRaw`SELECT COUNT(*) as count FROM "Location" WHERE "organizationId" IS NULL`;
    console.log(`Locations without Organization: ${Number(locationsWithoutOrg[0].count)}`);
    
    const checkinsWithoutOrg = await prisma.$queryRaw`SELECT COUNT(*) as count FROM "Checkin" WHERE "organizationId" IS NULL`;
    console.log(`Checkins without Organization: ${Number(checkinsWithoutOrg[0].count)}`);
    
    const attendancesWithoutOrg = await prisma.$queryRaw`SELECT COUNT(*) as count FROM "Attendance" WHERE "organizationId" IS NULL`;
    console.log(`Attendances without Organization: ${Number(attendancesWithoutOrg[0].count)}`);

    const tasksWithoutOrg = await prisma.$queryRaw`SELECT COUNT(*) as count FROM "Task" WHERE "organizationId" IS NULL`;
    console.log(`Tasks without Organization: ${Number(tasksWithoutOrg[0].count)}`);

    const auditsWithoutOrg = await prisma.$queryRaw`SELECT COUNT(*) as count FROM "AuditLog" WHERE "organizationId" IS NULL`;
    console.log(`AuditLogs without Organization: ${Number(auditsWithoutOrg[0].count)}`);

    const notificationsWithoutOrg = await prisma.$queryRaw`SELECT COUNT(*) as count FROM "Notification" WHERE "organizationId" IS NULL`;
    console.log(`Notifications without Organization: ${Number(notificationsWithoutOrg[0].count)}`);

    // 4. HIERARCHY INTEGRITY
    console.log('\nD. Hierarchy Integrity:');
    
    const hierarchyIntegrityRaw = await prisma.$queryRaw`
      SELECT 
        (SELECT COUNT(*) FROM "User" u JOIN "Department" d ON u."departmentId" = d.id WHERE u."organizationId" != d."organizationId") as user_dept_mismatch,
        (SELECT COUNT(*) FROM "User" u JOIN "Team" t ON u."teamId" = t.id WHERE u."organizationId" != t."organizationId" OR u."departmentId" != t."departmentId") as user_team_mismatch,
        (SELECT COUNT(*) FROM "Team" t JOIN "Department" d ON t."departmentId" = d.id WHERE t."organizationId" != d."organizationId") as team_dept_mismatch,
        (SELECT COUNT(*) FROM "ManagerAssignment" m JOIN "User" u ON m."userId" = u.id WHERE m."organizationId" != u."organizationId") as manager_user_mismatch,
        (SELECT COUNT(*) FROM "ManagerAssignment" m JOIN "Department" d ON m."departmentId" = d.id WHERE m."organizationId" != d."organizationId") as manager_dept_mismatch,
        (SELECT COUNT(*) FROM "ManagerAssignment" m JOIN "Team" t ON m."teamId" = t.id WHERE m."organizationId" != t."organizationId") as manager_team_mismatch,
        (SELECT COUNT(*) FROM "ManagerAssignment" WHERE ("departmentId" IS NULL AND "teamId" IS NULL) OR ("departmentId" IS NOT NULL AND "teamId" IS NOT NULL)) as manager_xor_violation
    `;
    
    // queryRaw returns array of objects, might need conversion for display
    const res = hierarchyIntegrityRaw[0];
    console.log(`User -> Dept org mismatch: ${Number(res.user_dept_mismatch)}`);
    console.log(`User -> Team org/dept mismatch: ${Number(res.user_team_mismatch)}`);
    console.log(`Team -> Dept org mismatch: ${Number(res.team_dept_mismatch)}`);
    console.log(`Manager -> User org mismatch: ${Number(res.manager_user_mismatch)}`);
    console.log(`Manager -> Dept org mismatch: ${Number(res.manager_dept_mismatch)}`);
    console.log(`Manager -> Team org mismatch: ${Number(res.manager_team_mismatch)}`);
    console.log(`Manager XOR constraint violation: ${Number(res.manager_xor_violation)}`);

    // 5. RBAC DATA
    console.log('\nE. RBAC Integrity:');
    
    const roles = await prisma.role.findMany();
    console.log(`Roles found: ${roles.map(r => r.name).join(', ')}`);
    
    const permissions = await prisma.permission.count();
    console.log(`Total Permissions: ${permissions}`);

    const rolePermissions = await prisma.rolePermission.count();
    console.log(`Total RolePermissions: ${rolePermissions}`);
    
    const rolePermissionsOrphan = await prisma.$queryRaw`SELECT COUNT(*) as count FROM "RolePermission" WHERE "roleId" IS NULL OR "permissionId" IS NULL`;
    console.log(`Orphan RolePermissions: ${Number(rolePermissionsOrphan[0].count)}`);
    
    const usersWithoutRoleId = await prisma.$queryRaw`SELECT COUNT(*) as count FROM "User" WHERE "roleId" IS NULL`;
    console.log(`Users without roleId: ${Number(usersWithoutRoleId[0].count)}`);

    const legacyRoleCheck = await prisma.$queryRaw`SELECT COUNT(*) as count FROM "User" WHERE "role" IS NULL`;
    console.log(`Users missing legacy 'role': ${Number(legacyRoleCheck[0].count)}`);
    
    // 6. DATA COUNTS
    console.log('\nF. Counts vs baseline:');
    console.log(`Organizations: ${await prisma.organization.count()}`);
    console.log(`Users: ${await prisma.user.count()}`);
    console.log(`Locations: ${await prisma.location.count()}`);
    console.log(`Checkins: ${await prisma.checkin.count()}`);
    console.log(`Attendances: ${await prisma.attendance.count()}`);
    console.log(`Tasks: ${await prisma.task.count()}`);

    // 7. SECURITY INVARIANTS
    console.log('\nG. Security Invariants:');
    
    console.log(`User.roleId is populated for all users: ${Number(usersWithoutRoleId[0].count) === 0 ? 'YES' : 'NO'}`);
    
    console.log('\n--- FINAL VERIFICATION COMPLETE ---');
    
  } catch (error) {
    console.error('Error during verification:', error);
  } finally {
    await prisma.$disconnect();
  }
}

main();
