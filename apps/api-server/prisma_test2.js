const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: "postgresql://postgres.xeetniywuqndwmuprvck:Cuong01233141499%40@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true&sslmode=require&sslcert=&sslaccept=accept_invalid_certs"
    }
  }
});

async function main() {
  try {
    console.log('Connecting via Prisma to 6543 with accept_invalid_certs...');
    const result = await prisma.$queryRaw`SELECT 1 as result`;
    console.log('PRISMA SUCCESS:', result);
  } catch (e) {
    console.error('PRISMA ERROR:', e.message);
  } finally {
    await prisma.$disconnect();
  }
}

main();
