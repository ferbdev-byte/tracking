const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const user = await prisma.user.findFirst({ where: { username: 'user1' }, include: { rbacRole: true } });
  console.log("USER1 ROLE ID:", user.roleId);
  const perms = await prisma.rolePermission.findMany({ where: { roleId: user.roleId }, include: { permission: true } });
  console.log("PERMISSIONS:", perms.map(p => p.permission.action));
}
main().catch(console.error).finally(() => prisma.$disconnect());
