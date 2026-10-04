const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function run() {
  const roles = await prisma.role.findMany({
    include: { permissions: { include: { permission: true } } }
  });

  for (const role of roles) {
    if (role.name === 'EMPLOYEE') {
       console.log(`Role EMPLOYEE (id: ${role.id}): has checkin.create = ${role.permissions.some(rp => rp.permission.action === 'checkin.create')}`);
    }
  }
}
run().catch(console.error).finally(() => prisma.$disconnect());
