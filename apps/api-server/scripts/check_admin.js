const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const admin = await prisma.user.findUnique({
    where: { username: 'admin-1' },
    select: { username: true, role: true, createdById: true }
  });
  console.log(admin);
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
