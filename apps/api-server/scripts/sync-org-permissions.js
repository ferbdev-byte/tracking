require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('Syncing permissions from System roles to Org roles...');
  
  // 1. Get all system roles and their permissions
  const systemRoles = await prisma.role.findMany({
    where: { isSystem: true },
    include: { permissions: true }
  });

  const systemRoleMap = new Map();
  for (const sr of systemRoles) {
    systemRoleMap.set(sr.name, sr.permissions.map(p => p.permissionId));
  }

  // 2. Get all non-system roles
  const orgRoles = await prisma.role.findMany({
    where: { isSystem: false },
    include: { permissions: true }
  });

  let addedCount = 0;

  for (const role of orgRoles) {
    let targetSysRole = null;
    if (role.name.startsWith('ADMIN')) targetSysRole = 'ADMIN';
    else if (role.name.startsWith('MANAGER') || role.name.startsWith('MGR')) targetSysRole = 'MANAGER';
    else if (role.name.startsWith('EMPLOYEE') || role.name.startsWith('EMP')) targetSysRole = 'EMPLOYEE';
    else targetSysRole = role.name;

    const sysPermIds = systemRoleMap.get(targetSysRole);
    if (!sysPermIds) continue;

    const currentPermIds = role.permissions.map(p => p.permissionId);
    
    // Find missing
    const missingPerms = sysPermIds.filter(id => !currentPermIds.includes(id));
    
    if (missingPerms.length > 0) {
      await prisma.rolePermission.createMany({
        data: missingPerms.map(permId => ({
          roleId: role.id,
          permissionId: permId
        })),
        skipDuplicates: true
      });
      addedCount += missingPerms.length;
      console.log(`Added ${missingPerms.length} permissions to role ${role.name} (${role.id})`);
    }
  }

  console.log(`Done! Added a total of ${addedCount} permission mappings.`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
