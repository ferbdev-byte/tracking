const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({ log: ['info', 'query', 'warn', 'error'] });

async function main() {
  try {
    console.log('Connecting to database...');
    const result = await prisma.$queryRaw`SELECT 1 as result`;
    console.log('SUCCESS:', result);
  } catch (e) {
    console.error('ERROR:', e.message);
  } finally {
    await prisma.$disconnect();
  }
}

main();
