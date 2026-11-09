require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const username = 'user1'; // or any user you want to reset
  const password = await bcrypt.hash('123456', 10);
  
  const user = await prisma.user.findFirst({
    where: { username: 'user1' }
  });

  if (!user) {
    console.log('No user found');
    return;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { password }
  });

  console.log(`Reset password for ${user.username} to 123456`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
