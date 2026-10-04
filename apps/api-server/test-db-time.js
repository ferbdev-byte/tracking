const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function run() {
  const user = await prisma.user.findUnique({ where: { username: 'empA1' } });
  if (!user) return console.log('empA1 not found');
  const checkin = await prisma.checkin.findFirst({
    where: { userId: user.id },
    orderBy: { deviceTime: 'desc' }
  });
  if (!checkin) return console.log('No checkin found');
  console.log('--- DATABASE CHECKIN ---');
  console.log('ID:', checkin.id);
  console.log('deviceTime (JS Date object):', checkin.deviceTime);
  console.log('deviceTime (toISOString):', checkin.deviceTime.toISOString());
  console.log('createdAt:', checkin.createdAt);
  
  const raw = await prisma.$queryRawUnsafe(`SELECT "deviceTime", "createdAt" FROM "Checkin" WHERE id = '${checkin.id}'`);
  console.log('--- RAW DB RECORD ---');
  console.log(raw[0]);
}
run().finally(() => prisma.$disconnect());
