const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  const users = await prisma.user.findMany({
    where: {
      username: {
        in: ['empA_1790607322160', 'empA', 'empA1', 'user1']
      }
    },
    include: {
      rbacRole: {
        include: {
          permissions: {
            include: { permission: true }
          }
        }
      }
    }
  });

  for (const u of users) {
    const role = u.rbacRole;
    const perms = role ? role.permissions.map(p => p.permission.action) : [];
    const hasCheckin = perms.includes('checkin.create');

    console.log(`User: ${u.username}`);
    console.log(`- Role Name: ${role ? role.name : 'NULL'}`);
    console.log(`- isSystem: ${role ? role.isSystem : 'N/A'}`);
    console.log(`- organizationId: ${u.organizationId}`);
    console.log(`- checkin.create: ${hasCheckin}`);
    console.log('---');
  }
}
run().finally(() => prisma.$disconnect());
