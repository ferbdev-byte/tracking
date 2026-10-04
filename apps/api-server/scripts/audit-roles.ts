import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const roles = await prisma.role.findMany({ where: { organizationId: null } });
  console.log(roles);
}
main().finally(() => prisma.$disconnect());
