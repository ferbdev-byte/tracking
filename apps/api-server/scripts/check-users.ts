import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
prisma.user.findMany({ select: { username: true, role: true } })
  .then(users => console.log(users))
  .catch(console.error)
  .finally(() => prisma.$disconnect());
