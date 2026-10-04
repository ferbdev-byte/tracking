const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const user = await prisma.user.findFirst({ where: { username: 'empA1' } });
  if (!user) return console.log('User not found');
  
  const attendances = await prisma.attendance.findMany({
    where: { userId: user.id },
    orderBy: { endTime: 'desc' },
    take: 10
  });
  
  console.log(`Found ${attendances.length} recent attendances for empA1:`);
  for (const a of attendances) {
    console.log(`- ID: ${a.id}, startTime: ${a.startTime}, endTime: ${a.endTime}, lastHeartbeatAt: ${a.lastHeartbeatAt}`);
  }
}
main().finally(() => prisma.$disconnect());
