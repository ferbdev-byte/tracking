import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const models = [
    'user', 'task', 'location', 'checkin', 'attendance', 
    'activity', 'notification', 'auditLog', 'role', 
    'department', 'team', 'managerAssignment'
  ];
  
  let totalOrphans = 0;

  for (const model of models) {
    try {
      const records = await (prisma as any)[model].findMany({
        select: { id: true, organizationId: true }
      });
      
      let orphans = 0;
      for (const record of records) {
        if (record.organizationId) {
          const org = await prisma.organization.findUnique({ where: { id: record.organizationId } });
          if (!org) orphans++;
        }
      }
      
      console.log(`${model}: Orphans=${orphans}`);
      totalOrphans += orphans;
    } catch (e) {
      console.log(`Failed to query ${model}: ${e.message}`);
    }
  }

  console.log(`Total Orphan References: ${totalOrphans}`);
}

main().finally(() => prisma.$disconnect());
