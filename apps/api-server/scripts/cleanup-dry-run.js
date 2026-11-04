require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  console.log("=== DRY RUN CLEANUP ===");

  const allowlist = ['adminA', 'adminB', 'empA1', 'empA2', 'managerA'];
  
  // 1. Identify Runtime vs Test Organizations
  // We identify runtime orgs by looking at the orgs of the allowlisted users.
  const runtimeUsers = await prisma.user.findMany({
    where: { username: { in: allowlist } }
  });

  if (runtimeUsers.length !== allowlist.length) {
    const found = runtimeUsers.map(u => u.username);
    const missing = allowlist.filter(u => !found.includes(u));
    console.error(`ABORT: Missing allowlist users in DB: ${missing.join(', ')}`);
    process.exit(1);
  }

  const keepOrgIds = [...new Set(runtimeUsers.map(u => u.organizationId))];
  const keepRoleIds = [...new Set(runtimeUsers.map(u => u.roleId).filter(Boolean))];
  
  // Add system roles to keepRoleIds just in case
  const sysRoles = await prisma.role.findMany({ where: { isSystem: true } });
  sysRoles.forEach(r => keepRoleIds.push(r.id));

  // 2. Identify Test Organizations to Delete
  const orgs = await prisma.organization.findMany();
  const deleteOrgIds = orgs
    .filter(o => !keepOrgIds.includes(o.id))
    .map(o => o.id);

  // 3. Identify Test Users to Delete
  const users = await prisma.user.findMany();
  const deleteUserIds = users
    .filter(u => !allowlist.includes(u.username))
    .map(u => u.id);

  // Safety check: Ensure no allowlist user is in delete list
  const intersection = runtimeUsers.filter(u => deleteUserIds.includes(u.id));
  if (intersection.length > 0) {
    console.error(`ABORT: Safety check failed! Allowlist users in delete list: ${intersection.map(u => u.username).join(', ')}`);
    process.exit(1);
  }

  // 4. Calculate Dependent Records Count
  const stats = {
    organizations: deleteOrgIds.length,
    users: deleteUserIds.length,
    roles: 0,
    rolePermissions: 0,
    locations: 0,
    checkins: 0,
    attendances: 0,
    activities: 0,
    notifications: 0,
    auditLogs: 0,
    tasks: 0,
    managerAssignments: 0,
    teams: 0,
    departments: 0,
  };

  // Roles to delete (belonging to test orgs)
  const deleteRoles = await prisma.role.findMany({
    where: { 
      AND: [
        { id: { notIn: keepRoleIds } },
        { OR: [
            { organizationId: { in: deleteOrgIds } },
            { name: { contains: '_1790' } }
          ]
        }
      ]
    }
  });
  const deleteRoleIds = deleteRoles.map(r => r.id);
  stats.roles = deleteRoleIds.length;

  stats.rolePermissions = await prisma.rolePermission.count({
    where: { roleId: { in: deleteRoleIds } }
  });

  stats.locations = await prisma.location.count({
    where: { userId: { in: deleteUserIds } }
  });
  stats.checkins = await prisma.checkin.count({
    where: { userId: { in: deleteUserIds } }
  });
  stats.attendances = await prisma.attendance.count({
    where: { userId: { in: deleteUserIds } }
  });
  stats.activities = await prisma.activity.count({
    where: { userId: { in: deleteUserIds } }
  });
  stats.notifications = await prisma.notification.count({
    where: { userId: { in: deleteUserIds } }
  });
  stats.auditLogs = await prisma.auditLog.count({
    where: { actorUserId: { in: deleteUserIds } }
  });
  stats.tasks = await prisma.task.count({
    where: { assignedTo: { in: deleteUserIds } }
  });
  stats.managerAssignments = await prisma.managerAssignment.count({
    where: { userId: { in: deleteUserIds } }
  });
  stats.teams = await prisma.team.count({
    where: { organizationId: { in: deleteOrgIds } }
  });
  stats.departments = await prisma.department.count({
    where: { organizationId: { in: deleteOrgIds } }
  });

  // Verify empA1 runtime data intact
  const empA1 = await prisma.user.findUnique({
    where: { username: 'empA1' },
    include: {
      rbacRole: { include: { permissions: { include: { permission: true } } } },
      _count: {
        select: { locations: true, checkins: true, attendances: true }
      }
    }
  });

  console.log("\n=== DEPENDENCY TREE (TO DELETE) ===");
  console.log(`- Locations: ${stats.locations}`);
  console.log(`- Checkins: ${stats.checkins}`);
  console.log(`- Attendances: ${stats.attendances}`);
  console.log(`- Activities: ${stats.activities}`);
  console.log(`- Notifications: ${stats.notifications}`);
  console.log(`- AuditLogs: ${stats.auditLogs}`);
  console.log(`- Tasks: ${stats.tasks}`);
  console.log(`- ManagerAssignments: ${stats.managerAssignments}`);
  console.log(`- Users: ${stats.users}`);
  console.log(`- RolePermissions: ${stats.rolePermissions}`);
  console.log(`- Roles: ${stats.roles}`);
  console.log(`- Teams: ${stats.teams}`);
  console.log(`- Departments: ${stats.departments}`);
  console.log(`- Organizations: ${stats.organizations}`);

  console.log("\n=== ALLOWLIST USERS PROTECTED ===");
  allowlist.forEach(u => console.log(`- ${u}`));

  console.log("\n=== EMP A1 RUNTIME CHECK ===");
  console.log(`- Username: ${empA1.username}`);
  console.log(`- Role: ${empA1.rbacRole.name}`);
  const hasCheckin = empA1.rbacRole.permissions.some(p => p.permission.action === 'checkin.create');
  console.log(`- checkin.create: ${hasCheckin}`);
  console.log(`- Locations: ${empA1._count.locations} (Expected: 3)`);
  console.log(`- Checkins: ${empA1._count.checkins} (Expected: 1)`);
  console.log(`- Attendances: ${empA1._count.attendances} (Expected: 2)`);
  
  if (empA1._count.locations !== 3 || empA1._count.checkins !== 1 || empA1._count.attendances !== 2) {
    console.error("WARNING: empA1 data does not match expectations!");
  } else {
    console.log("-> empA1 data is SAFE.");
  }
}

run().catch(console.error).finally(() => prisma.$disconnect());
