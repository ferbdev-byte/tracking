import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function run() {
  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
  if (!admin) return console.log("No admin");
  
  // Create dept
  const dept = await prisma.department.create({
    data: { name: 'Delete Test Dept', organizationId: admin.organizationId }
  });
  
  // Create manager
  const manager = await prisma.user.create({
    data: {
      username: 'manager_del_test_' + Date.now(),
      password: 'xxx',
      role: 'MANAGER',
      organizationId: admin.organizationId,
    }
  });
  
  // Create assignment
  const assignment = await prisma.managerAssignment.create({
    data: {
      userId: manager.id,
      organizationId: admin.organizationId,
      departmentId: dept.id
    }
  });
  
  console.log("Created assignment", assignment);

  // Try delete using prisma
  try {
     await prisma.department.delete({ where: { id_organizationId: { id: dept.id, organizationId: admin.organizationId } } });
     console.log("DELETE SUCCESSFUL");
  } catch (e: any) {
     console.log("DELETE FAILED", e.message);
  }
  
  // Check DB
  const stillExists = await prisma.managerAssignment.findFirst({
    where: { departmentId: dept.id }
  });
  console.log("Assignment exists?", !!stillExists);
}

run().finally(() => prisma.$disconnect());
