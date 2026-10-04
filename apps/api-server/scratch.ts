import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function check() {
  const perms = await prisma.permission.findMany();
  console.log("PERMISSIONS:", perms);
  
  const sysManage = perms.find(p => p.action === 'system.manage');
  if (sysManage) {
    const roles = await prisma.rolePermission.findMany({
      where: { permissionId: sysManage.id },
      include: { role: true }
    });
    console.log("ROLES WITH SYSTEM.MANAGE:", roles.map(r => r.role.name));
  } else {
    console.log("system.manage NOT FOUND IN DB");
  }
}

check().finally(() => prisma.$disconnect());
