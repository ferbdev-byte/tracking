const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function run() {
  const adminA = await prisma.user.findUnique({
    where: { username: 'adminA' },
  });
  console.log('Password hash for adminA:', adminA.password);
}
run().finally(() => prisma.$disconnect());
