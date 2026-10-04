const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function run() {
  const users = await prisma.user.findMany({ include: { rbacRole: true } });
  
  const roles = await prisma.role.findMany({
    include: { permissions: { include: { permission: true } } }
  });

  const missingUsers = [];
  for (const u of users) {
    if (!u.roleId) continue;
    const role = roles.find(r => r.id === u.roleId);
    if (!role) continue;
    const hasCheckin = role.permissions.some(rp => rp.permission.action === 'checkin.create');
    if (!hasCheckin) {
      missingUsers.push({ id: u.id, username: u.username, rbacName: role.name, roleId: role.id });
    }
  }

  console.log(`There are ${missingUsers.length} users whose rbacRole does NOT have 'checkin.create':`);
  console.log(JSON.stringify(missingUsers.slice(0, 10), null, 2));
}
run().catch(console.error).finally(() => prisma.$disconnect());
