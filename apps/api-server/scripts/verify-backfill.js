const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log("--- VERIFICATION ---");

  const totalUsers = await prisma.user.count();
  console.log(`Total Users: ${totalUsers}`);

  const byLegacyRole = await prisma.user.groupBy({ by: ['role'], _count: { id: true } });
  console.log("Users by Legacy Role:", byLegacyRole);

  const byRoleId = await prisma.user.groupBy({ by: ['roleId'], _count: { id: true } });
  console.log("Users by RBAC Role ID:", byRoleId);

  const missingOrg = await prisma.user.count({ where: { organizationId: null } });
  console.log(`Users missing organizationId: ${missingOrg}`);

  const missingRole = await prisma.user.count({ where: { roleId: null } });
  console.log(`Users missing roleId: ${missingRole}`);

  const orphanRole = await prisma.user.count({
    where: {
      roleId: { not: null },
      rbacRole: { is: null }
    }
  });
  console.log(`Users with orphan roleId: ${orphanRole}`);

  const orphanOrg = await prisma.user.count({
    where: {
      organizationId: { not: null },
      organization: { is: null }
    }
  });
  console.log(`Users with orphan organizationId: ${orphanOrg}`);

  const rolesCount = await prisma.role.count();
  const permsCount = await prisma.permission.count();
  const rolePermsCount = await prisma.rolePermission.count();
  console.log(`Roles: ${rolesCount}, Permissions: ${permsCount}, RolePermissions: ${rolePermsCount}`);

  // verify legacy role intact
  const users = await prisma.user.findMany({ select: { role: true, roleId: true } });
  let intact = true;
  for (const u of users) {
    if (!u.role) intact = false;
  }
  console.log(`Legacy User.role intact: ${intact}`);

  console.log("--- END VERIFICATION ---");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
