const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const users = await prisma.user.findMany({ take: 5 });
  console.log(users.map(u => ({ username: u.username, role: u.role, password: u.passwordHash })));
}
main().finally(() => prisma.$disconnect());
