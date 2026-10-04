import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const atts = await prisma.attendance.findMany({ include: { user: { select: { username: true } } }, orderBy: { startTime: 'desc' }, take: 10 });
  atts.forEach((a: any) => console.log('[ATT]', a.id, 'user=' + a.user?.username, 'end=' + (a.endTime?.toISOString() ?? 'ACTIVE'), 'hb=' + (a.lastHeartbeatAt?.toISOString() ?? 'null')));
  const since = new Date(Date.now() - 600000);
  const locs = await prisma.location.count({ where: { deviceTime: { gte: since } } });
  console.log('[LOC] last 10min:', locs);
  await prisma.();
}
main().catch(console.error);
