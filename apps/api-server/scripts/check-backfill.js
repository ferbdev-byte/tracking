const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.groupBy({
    by: ['role'],
    _count: {
      id: true,
    }
  });

  console.log("Legacy Roles found in DB:");
  console.log(users);

  const totalUsers = await prisma.user.count();
  const totalLocations = await prisma.location.count();
  const totalCheckins = await prisma.checkin.count();
  const totalAttendances = await prisma.attendance.count();
  const totalTasks = await prisma.task.count();

  console.log("Counts:", {
    totalUsers,
    totalLocations,
    totalCheckins,
    totalAttendances,
    totalTasks
  });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
