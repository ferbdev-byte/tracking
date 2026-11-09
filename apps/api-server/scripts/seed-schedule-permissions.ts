require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const PERMISSION = {
  action: 'schedule.manage',
  description: 'Quản lý lịch ca làm việc và giờ sẵn sàng theo tuần (109 & 110)',
};

async function seedSchedulePermissions() {
  console.log('--- SEEDING PERMISSION: schedule.manage ---');

  // 1. Upsert permission vào bảng Permission
  const perm = await prisma.permission.upsert({
    where: { action: PERMISSION.action },
    update: { description: PERMISSION.description },
    create: PERMISSION,
  });
  console.log(`- Upserted permission: ${perm.action} (${perm.id})`);

  // 2. Lấy các roles SUPER_ADMIN và ADMIN
  const roles = await prisma.role.findMany({
    where: { name: { in: ['SUPER_ADMIN', 'ADMIN'] } },
  });

  let granted = 0;
  for (const role of roles) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: role.id,
          permissionId: perm.id,
        },
      },
      update: {},
      create: {
        roleId: role.id,
        permissionId: perm.id,
      },
    });
    granted++;
    console.log(`- Granted schedule.manage to role: ${role.name}`);
  }

  console.log(`Done! Granted ${granted} role permissions.`);
}

seedSchedulePermissions()
  .catch((e) => {
    console.error('Error seeding schedule permissions:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
