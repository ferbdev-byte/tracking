const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
prisma.user.findMany().then(users => {
  console.log(users.map(u => ({ username: u.username, isActive: u.isActive, roleId: u.roleId })));
  prisma.$disconnect();
}).catch(e => {
  console.error(e);
  process.exit(1);
});
