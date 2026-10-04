const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log("=== DB COUNTS ===");

  const orgs = await prisma.organization.count();
  console.log(`Organization total: ${orgs}`);

  const roles = await prisma.role.groupBy({ by: ['name'], _count: { id: true } });
  console.log("Roles distribution:", roles);

  const totalUsers = await prisma.user.count();
  console.log(`Users total: ${totalUsers}`);

  const usersByLegacyRole = await prisma.user.groupBy({ by: ['role'], _count: { id: true } });
  console.log("Users legacy role distribution:", usersByLegacyRole);

  const usersByRoleId = await prisma.user.groupBy({ by: ['roleId'], _count: { id: true } });
  console.log("Users roleId distribution:", usersByRoleId);



  const getOrgDist = async (modelName) => {
    const dist = await prisma[modelName].groupBy({ by: ['organizationId'], _count: { id: true } });
    console.log(`${modelName} organization distribution:`, dist);
  };
  
  await getOrgDist('location');
  await getOrgDist('checkin');
  await getOrgDist('attendance');
  await getOrgDist('task');

  console.log("=== RBAC SANITY CHECK ===");
  const allRoles = await prisma.role.findMany({
    include: {
      permissions: {
        include: { permission: true }
      }
    }
  });

  for (const role of allRoles) {
    console.log(`Role ${role.name}: ${role.permissions.length} permissions`);
    const permNames = role.permissions.map(rp => rp.permission.action).sort();
    console.log(`  - ${permNames.join(', ')}`);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
