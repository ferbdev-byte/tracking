import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const models = [
    'user', 'task', 'location', 'checkin', 'attendance', 
    'activity', 'notification', 'auditLog', 'role', 
    'department', 'team', 'managerAssignment'
  ];
  
  for (const model of models) {
    try {
      const total = await (prisma as any)[model].count();
      // Role is the only model where organizationId is still nullable in schema,
      // but let's see what happens if we query it anyway.
      let nullOrgs = 0;
      try {
        nullOrgs = await (prisma as any)[model].count({ where: { organizationId: null } });
      } catch (e) {
        // If organizationId is required, Prisma might throw type error, but at runtime any works.
      }
      console.log(`${model}: Total=${total}, NullOrgs=${nullOrgs}`);
    } catch (e) {
      console.log(`Failed to query ${model}: ${e.message}`);
    }
  }

  // Check cross-organization hierarchy inconsistencies
  const users = await prisma.user.findMany({ include: { orgDepartment: true, team: true }});
  let crossOrg = 0;
  for (const u of users) {
    if (u.orgDepartment && u.orgDepartment.organizationId !== u.organizationId) crossOrg++;
    if (u.team && u.team.organizationId !== u.organizationId) crossOrg++;
  }
  console.log(`User cross-org inconsistencies: ${crossOrg}`);

}

main().finally(() => prisma.$disconnect());
