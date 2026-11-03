require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log("Starting Phase 1B-2: RBAC Seed + Data Backfill...");

  // 1. Create Default Organization
  let defaultOrg = await prisma.organization.findFirst({
    where: { name: "Default Organization" }
  });

  if (!defaultOrg) {
    defaultOrg = await prisma.organization.create({
      data: { name: "Default Organization" }
    });
    console.log(`Created Default Organization: ${defaultOrg.id}`);
  } else {
    console.log(`Found Default Organization: ${defaultOrg.id}`);
  }

  // 2. Seed Permissions
  const permissionsList = [
    'users.view', 'users.manage',
    'tracking.view', 'tracking.live', 'tracking.history',
    'checkin.view', 'checkin.create',
    'attendance.view',
    'reports.view'
  ];

  for (const p of permissionsList) {
    await prisma.permission.upsert({
      where: { action: p },
      update: {},
      create: { action: p, description: `Permission for ${p}` }
    });
  }
  console.log("Seeded Permissions.");

  // 3. Seed System Roles
  const rolesData = [
    { name: 'ADMIN', isSystem: true },
    { name: 'MANAGER', isSystem: true },
    { name: 'EMPLOYEE', isSystem: true }
  ];

  const roleMap = {};
  for (const r of rolesData) {
    // We check if it exists (by name and isSystem)
    let role = await prisma.role.findFirst({
      where: { name: r.name, isSystem: true }
    });
    
    if (!role) {
      role = await prisma.role.create({
        data: {
          name: r.name,
          isSystem: r.isSystem,
          description: `System ${r.name} role`
        }
      });
    }
    roleMap[r.name] = role.id;
  }
  console.log("Seeded Roles:", roleMap);

  // Map Permissions to Roles (Basic setup)
  const adminPerms = permissionsList;
  const managerPerms = ['users.view', 'tracking.view', 'tracking.live', 'tracking.history', 'checkin.view', 'attendance.view', 'reports.view'];
  const employeePerms = ['checkin.create', 'tracking.view', 'checkin.view', 'attendance.view'];

  const linkRolePermissions = async (roleName, perms) => {
    const roleId = roleMap[roleName];
    for (const p of perms) {
      const permission = await prisma.permission.findUnique({ where: { action: p } });
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId,
            permissionId: permission.id
          }
        },
        update: {},
        create: {
          roleId,
          permissionId: permission.id
        }
      });
    }
  };

  await linkRolePermissions('ADMIN', adminPerms);
  await linkRolePermissions('MANAGER', managerPerms);
  await linkRolePermissions('EMPLOYEE', employeePerms);
  console.log("Linked Permissions to Roles.");

  // 4. Backfill organizationId
  const orgId = defaultOrg.id;
  
  const updateOrg = async (modelName) => {
    const res = await prisma[modelName].updateMany({
      where: { organizationId: null },
      data: { organizationId: orgId }
    });
    console.log(`Backfilled organizationId for ${res.count} ${modelName} records.`);
  };

  await updateOrg('user');
  await updateOrg('location');
  await updateOrg('checkin');
  await updateOrg('attendance');
  await updateOrg('task');
  // Activity, Notification, AuditLog are empty, so safe.

  // 5. Backfill roleId for Users
  // Users with legacy 'ADMIN' get ADMIN role.
  // Users with legacy 'USER' get EMPLOYEE role.
  
  const backfillRole = async (legacyRole, targetRoleName) => {
    const targetRoleId = roleMap[targetRoleName];
    const res = await prisma.user.updateMany({
      where: { role: legacyRole, roleId: null },
      data: { roleId: targetRoleId }
    });
    console.log(`Backfilled roleId for ${res.count} ${legacyRole} users to ${targetRoleName}.`);
  };

  await backfillRole('ADMIN', 'ADMIN');
  await backfillRole('USER', 'EMPLOYEE');

  console.log("Phase 1B-2 Backfill complete.");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
