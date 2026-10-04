const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const role = await prisma.rBACRole.findFirst({where: {id: '3512eb85-5f6e-4380-b736-d3aa9f0197fb'}});
  if (role) {
    await prisma.rBACRole.update({where: {id: role.id}, data: {name: 'ADMIN'}});
    console.log('Role updated to ADMIN');
  } else {
    console.log('Role not found');
  }
}
main();
