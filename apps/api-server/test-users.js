const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function run() {
  const users = await prisma.user.findMany({
    select: { username: true }
  });
  console.log('All users:', users.map(u => u.username));
}
run().finally(() => prisma.\$disconnect());
