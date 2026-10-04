const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    where: {
      username: { not: 'user1' },
      id: { not: 'user-1' } // in case username is different
    }
  });

  const userIds = users.map(u => u.id);
  console.log('Deleting users:', userIds);

  if (userIds.length > 0) {
    await prisma.location.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.checkin.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.attendance.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.taskPoint.deleteMany({ where: { task: { assignedTo: { in: userIds } } } });
    await prisma.task.deleteMany({ where: { assignedTo: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  console.log('Done.');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
