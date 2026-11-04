require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  console.log("=== STARTING CLEANUP (TRANSACTIONAL) ===");

  const allowlist = ['adminA', 'adminB', 'empA1', 'empA2', 'managerA'];
  
  // 1. Identify what to KEEP
  const runtimeUsers = await prisma.user.findMany({
    where: { username: { in: allowlist } }
  });

  if (runtimeUsers.length !== allowlist.length) {
    throw new Error(`ABORT: Missing allowlist users in DB`);
  }

  const keepOrgIds = [...new Set(runtimeUsers.map(u => u.organizationId))];
  const keepRoleIds = [...new Set(runtimeUsers.map(u => u.roleId).filter(Boolean))];
  const sysRoles = await prisma.role.findMany({ where: { isSystem: true } });
  sysRoles.forEach(r => keepRoleIds.push(r.id));

  // 2. Identify what to DELETE
  const orgs = await prisma.organization.findMany();
  const deleteOrgIds = orgs.filter(o => !keepOrgIds.includes(o.id)).map(o => o.id);

  const users = await prisma.user.findMany();
  const deleteUserIds = users.filter(u => !allowlist.includes(u.username)).map(u => u.id);

  // Safety check
  const intersection = runtimeUsers.filter(u => deleteUserIds.includes(u.id));
  if (intersection.length > 0) throw new Error("Safety check failed");

  const deleteRoles = await prisma.role.findMany({
    where: { 
      AND: [
        { id: { notIn: keepRoleIds } },
        { OR: [ { organizationId: { in: deleteOrgIds } }, { name: { contains: '_1790' } } ] }
      ]
    }
  });
  const deleteRoleIds = deleteRoles.map(r => r.id);

  console.log("Executing Transaction...");
  
  // 3. EXECUTE TRANSACTION (Child -> Parent)
  const results = await prisma.$transaction([
    prisma.location.deleteMany({ where: { userId: { in: deleteUserIds } } }),
    prisma.checkin.deleteMany({ where: { userId: { in: deleteUserIds } } }),
    prisma.attendance.deleteMany({ where: { userId: { in: deleteUserIds } } }),
    prisma.activity.deleteMany({ where: { userId: { in: deleteUserIds } } }),
    prisma.notification.deleteMany({ where: { userId: { in: deleteUserIds } } }),
    prisma.auditLog.deleteMany({ where: { actorUserId: { in: deleteUserIds } } }),
    prisma.task.deleteMany({ where: { OR: [{ assignedTo: { in: deleteUserIds } }] } }),
    prisma.managerAssignment.deleteMany({ where: { userId: { in: deleteUserIds } } }),
    
    // Users
    prisma.user.deleteMany({ where: { id: { in: deleteUserIds } } }),
    
    // RBAC
    prisma.rolePermission.deleteMany({ where: { roleId: { in: deleteRoleIds } } }),
    prisma.role.deleteMany({ where: { id: { in: deleteRoleIds } } }),
    
    // Org structure
    prisma.team.deleteMany({ where: { organizationId: { in: deleteOrgIds } } }),
    prisma.department.deleteMany({ where: { organizationId: { in: deleteOrgIds } } }),
    prisma.organization.deleteMany({ where: { id: { in: deleteOrgIds } } })
  ]);

  console.log("\n=== DELETION RESULTS ===");
  console.log(`- Locations deleted: ${results[0].count}`);
  console.log(`- Checkins deleted: ${results[1].count}`);
  console.log(`- Attendances deleted: ${results[2].count}`);
  console.log(`- Activities deleted: ${results[3].count}`);
  console.log(`- Notifications deleted: ${results[4].count}`);
  console.log(`- AuditLogs deleted: ${results[5].count}`);
  console.log(`- Tasks deleted: ${results[6].count}`);
  console.log(`- ManagerAssignments deleted: ${results[7].count}`);
  console.log(`- Users deleted: ${results[8].count}`);
  console.log(`- RolePermissions deleted: ${results[9].count}`);
  console.log(`- Roles deleted: ${results[10].count}`);
  console.log(`- Teams deleted: ${results[11].count}`);
  console.log(`- Departments deleted: ${results[12].count}`);
  console.log(`- Organizations deleted: ${results[13].count}`);

  // 4. VERIFICATION
  console.log("\n=== POST-CLEANUP VERIFICATION ===");
  const remainingUsers = await prisma.user.findMany({
    include: { rbacRole: { include: { permissions: { include: { permission: true } } } },
      _count: { select: { locations: true, checkins: true, attendances: true } }
    }
  });

  console.log(`Total remaining users: ${remainingUsers.length} (Expected 5)`);
  
  for (const u of remainingUsers) {
    if (!allowlist.includes(u.username)) {
      console.error(`ERROR: Unexpected user found: ${u.username}`);
    }
    
    if (u.username === 'empA1') {
      console.log(`\nempA1 VERIFICATION:`);
      console.log(`- Role: ${u.rbacRole.name} (Expected EMPLOYEE)`);
      const hasCheckin = u.rbacRole.permissions.some(p => p.permission.action === 'checkin.create');
      console.log(`- checkin.create: ${hasCheckin} (Expected true)`);
      console.log(`- Locations: ${u._count.locations} (Expected >= 4)`);
      console.log(`- Checkins: ${u._count.checkins} (Expected 1)`);
      console.log(`- Attendances: ${u._count.attendances} (Expected 2)`);
    }
  }

  const remainingOrgs = await prisma.organization.count();
  console.log(`\nTotal remaining organizations: ${remainingOrgs} (Expected 2 or 3)`);
}

run().catch(e => {
  console.error("TRANSACTION FAILED & ROLLED BACK!", e);
}).finally(() => prisma.$disconnect());
