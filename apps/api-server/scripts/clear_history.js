require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  console.log("Bat dau xoa lich su va danh sach tai khoan...");

  // Delete all tracking data
  const deletedLocations = await prisma.location.deleteMany({});
  console.log(`Da xoa ${deletedLocations.count} Locations`);

  const deletedCheckins = await prisma.checkin.deleteMany({});
  console.log(`Da xoa ${deletedCheckins.count} Checkins`);

  const deletedAttendances = await prisma.attendance.deleteMany({});
  console.log(`Da xoa ${deletedAttendances.count} Attendances`);

  // Try to find users to delete. Keep the admin.
  // By default, assuming 'adminA' and 'adminB' are ADMINs, or we just keep everyone with role 'ADMIN'
  const users = await prisma.user.findMany();
  let deletedUserCount = 0;
  for (const user of users) {
    if (user.role !== 'ADMIN' && user.username !== 'admin') {
      await prisma.user.delete({ where: { id: user.id } });
      deletedUserCount++;
      console.log(`Da xoa user: ${user.username}`);
    } else {
      console.log(`Giu lai admin: ${user.username}`);
    }
  }

  console.log(`Da xoa ${deletedUserCount} users.`);
  console.log("Hoan tat!");
}

main().catch(console.error).finally(() => prisma.$disconnect());
