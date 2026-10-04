const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const perms = await prisma.rolePermission.findMany({ include: { role: true, permission: true } });
  console.log(JSON.stringify(perms, null, 2));
}
main().catch(console.error).finally(() => prisma.$disconnect());
