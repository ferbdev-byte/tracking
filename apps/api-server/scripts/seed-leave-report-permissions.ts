require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const NEW_PERMISSIONS = [
  { action: 'leave.create', description: 'Create leave requests' },
  { action: 'leave.view', description: 'View leave requests in scope' },
  { action: 'leave.approve', description: 'Approve or reject leave requests' },
  { action: 'report.create', description: 'Submit daily reports' },
  { action: 'report.view', description: 'View reports in scope' }
];

async function seedPermissions() {
  console.log('Seeding new permissions for Leave and Report...');
  for (const perm of NEW_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { action: perm.action },
      update: { description: perm.description },
      create: perm
    });
    console.log(`- Upserted permission: ${perm.action}`);
  }

  // Grant to SUPER_ADMIN, ADMIN, MANAGER
  const roles = await prisma.role.findMany({
    where: { name: { in: ['SUPER_ADMIN', 'ADMIN', 'MANAGER'] } }
  });

  const allPerms = await prisma.permission.findMany({
    where: { action: { in: NEW_PERMISSIONS.map(p => p.action) } }
  });

  let granted = 0;
  for (const role of roles) {
    for (const perm of allPerms) {
      // MANAGER doesn't get to approve by default unless organization configures it, but for MVP we grant it.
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
      granted++;
    }
  }

  // Grant basic to EMPLOYEE
  const employeeRoles = await prisma.role.findMany({
    where: { name: 'EMPLOYEE' }
  });
  
  const basicPerms = await prisma.permission.findMany({
    where: { action: { in: ['leave.create', 'leave.view', 'report.create', 'report.view'] } }
  });

  for (const role of employeeRoles) {
    for (const perm of basicPerms) {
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
      granted++;
    }
  }

  console.log(`Granted ${granted} permissions to roles.`);
  console.log('Done.');
  process.exit(0);
}

seedPermissions().catch(e => {
  console.error(e);
  process.exit(1);
});
