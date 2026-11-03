require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const perms = await prisma.permission.findMany();
  const adminRole = '5abeb6b1-7862-4d1f-a2ca-88a91fe2b7a7';
  let added = 0;
  for (const p of perms) {
    if (p.action.includes('_17')) continue;
    try {
      const existing = await prisma.rolePermission.findUnique({
        where: { roleId_permissionId: { roleId: adminRole, permissionId: p.id } }
      });
      if (!existing) {
        await prisma.rolePermission.create({
          data: { roleId: adminRole, permissionId: p.id }
        });
        added++;
        console.log(`Added permission: ${p.action}`);
      }
    } catch (e) {
      console.error(e);
    }
  }
  console.log(`Done. Added ${added} new permissions.`);
}
main().catch(console.error).finally(() => prisma.$disconnect());
