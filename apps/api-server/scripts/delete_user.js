require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const u = await prisma.user.findUnique({ where: { username: 'nv_nguyenvana' } });
  if (u) {
    console.log('Found user:', u.id);
    await prisma.location.deleteMany({ where: { userId: u.id } });
    await prisma.checkin.deleteMany({ where: { userId: u.id } });
    await prisma.attendance.deleteMany({ where: { userId: u.id } });
    await prisma.managerAssignment.deleteMany({ where: { userId: u.id } });
    await prisma.user.delete({ where: { id: u.id } });
    console.log('Deleted successfully.');
  } else {
    console.log('User not found.');
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
