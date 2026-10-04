import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Applying checkin.create permission...');

  // 1. Create or get the permission
  const perm = await prisma.permission.upsert({
    where: { action: 'checkin.create' },
    update: {},
    create: {
      id: 'perm-checkin-create',
      action: 'checkin.create'
    }
  });

  // 2. Get all EMPLOYEE and ADMIN roles
  const roles = await prisma.role.findMany({
    where: {
      name: {
        in: ['EMPLOYEE', 'ADMIN']
      }
    }
  });

  // 3. Assign permission to these roles
  for (const role of roles) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: role.id,
          permissionId: perm.id
        }
      },
      update: {},
      create: {
        roleId: role.id,
        permissionId: perm.id
      }
    });
    console.log(`Assigned checkin.create to role: ${role.name} (Org: ${role.organizationId})`);
  }

  console.log('Done!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
