require('../scripts/lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
import { PrismaClient } from '@prisma/client';

import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Start seeding...');
  
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash('password123', salt);

  // 1. Create a regular User
  const user = await prisma.user.upsert({
    where: { username: 'user1' },
    update: {
      password: hashedPassword,
    },
    create: {
      id: 'user-1',
      username: 'user1',
      password: hashedPassword,
      role: 'USER',
    },
  });

  // 2. Create an Admin user
  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {
      password: hashedPassword,
    },
    create: {
      id: 'admin-1',
      username: 'admin',
      password: hashedPassword,
      role: 'ADMIN',
    },
  });

  // 2. Create a Task
  const task = await prisma.task.upsert({
    where: { id: 'task-1' },
    update: {},
    create: {
      id: 'task-1',
      name: 'Bảo trì trạm phát sóng Q1',
      description: 'Kiểm tra tín hiệu và bảo trì định kỳ',
      status: 'IN_PROGRESS',
      assignedTo: 'user-1',
    },
  });

  // 3. Create a TaskPoint
  const taskPoint = await prisma.taskPoint.upsert({
    where: { id: 'dummy-task-point-id' },
    update: {},
    create: {
      id: 'dummy-task-point-id',
      taskId: 'task-1',
      name: 'Bảo Long Scrap (Công ty)',
      latitude: 9.9786998,
      longitude: 105.1032723,
      order: 1,
      status: 'PENDING',
    },
  });

  console.log('Seeding finished.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
