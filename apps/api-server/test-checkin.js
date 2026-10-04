const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function run() {
  const checkin = await prisma.checkin.findFirst({
    where: { imageUrl: { not: null } },
    orderBy: { createdAt: 'desc' }
  });
  console.log('Most recent checkin with photo:');
  console.log(checkin);
}
run().finally(() => prisma.$disconnect());
