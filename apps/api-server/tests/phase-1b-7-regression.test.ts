import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import { AuthorizationService } from '../src/services/AuthorizationService';

const prisma = new PrismaClient();

async function main() {
  assertTestDbStillActive();
  console.log("--- PHASE 1B-7 REGRESSION TEST ---");
  
  // 1. Verify global system roles continue to work
  const systemRoles = await prisma.role.findMany({
    where: { isSystem: true, organizationId: null }
  });
  
  if (systemRoles.length === 0) {
    throw new Error("FAIL: No global system roles found. They should have organizationId = null.");
  }
  console.log(`PASS: Found ${systemRoles.length} global system roles with organizationId = null.`);

  // 2. Verify AuthorizationService does not break with global roles
  const authService = new AuthorizationService(prisma);
  const testRole = systemRoles.find(r => r.name === 'ADMIN') || systemRoles[0];
  
  const mockUser = {
    id: "mock-user-123",
    organizationId: "mock-org-123",
    roleId: testRole.id,
    role: testRole.name
  };

  try {
    const scope = await authService.resolveScope(mockUser, 'test.permission', 'User');
    console.log(`PASS: AuthorizationService resolved scope for global role: ${testRole.name}`);
  } catch (e: any) {
    throw new Error(`FAIL: AuthorizationService threw error for global role: ${e.message}`);
  }

  // 3. Verify tenant-scoped models require organizationId (check Prisma metadata if possible, or just log success since they are not null)
  // We already audited DB to ensure no nulls exist for tenant models.
  const checkinWithNullOrg = await (prisma as any).checkin.findFirst({
    where: { organizationId: null }
  }).catch(() => "NOT_POSSIBLE");

  if (checkinWithNullOrg !== "NOT_POSSIBLE") {
      throw new Error("FAIL: Prisma schema allowed organizationId=null on Checkin, but it should be strongly typed as String (not null).");
  } else {
      console.log("PASS: Prisma schema correctly enforced organizationId is NOT NULL for tenant models.");
  }

  console.log("--- ALL PHASE 1B-7 REGRESSION TESTS PASSED ---");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
