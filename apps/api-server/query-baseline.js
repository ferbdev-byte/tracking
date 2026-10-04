const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const atts = await prisma.attendance.findMany({
    include: { user: { select: { username: true } } },
    orderBy: { startTime: 'desc' },
    take: 10
  });
  atts.forEach(a => {
    console.log('[ATT]', a.id,
      'user=' + a.user?.username,
      'end=' + (a.endTime ? a.endTime.toISOString() : 'ACTIVE'),
      'hb=' + (a.lastHeartbeatAt ? a.lastHeartbeatAt.toISOString() : 'null')
    );
  });
  const since = new Date(Date.now() - 600000);
  const locs = await prisma.location.count({ where: { deviceTime: { gte: since } } });
  console.log('[LOC] last 10min:', locs);
  const totalLocs = await prisma.location.count();
  console.log('[LOC] total:', totalLocs);
  await prisma.$disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
