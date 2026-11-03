require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const fs = require('fs');

async function run() {
  console.log("=== ORGANIZATIONS ===");
  const orgs = await prisma.organization.findMany();
  const orgMap = {};
  for (const org of orgs) {
    orgMap[org.id] = org.name;
    const isTest = org.name.includes('_1790') || org.name.toLowerCase().includes('test');
    console.log(`- Org: ${org.name} (${org.id}) [${isTest ? 'TEST/DELETE' : 'RUNTIME/KEEP'}]`);
  }

  console.log("\n=== USERS ===");
  const users = await prisma.user.findMany({
    include: {
      rbacRole: true,
      _count: {
        select: {
          locations: true,
          checkins: true,
          attendances: true,
          activities: true,
          auditLogs: true
        }
      }
    }
  });

  const report = [];

  for (const u of users) {
    const roleName = u.rbacRole ? u.rbacRole.name : 'N/A';
    const isSystem = u.rbacRole ? u.rbacRole.isSystem : 'N/A';
    const orgName = orgMap[u.organizationId] || 'Unknown';
    
    // Logic to determine TEST vs RUNTIME
    let isTest = false;
    const timestampRegex = /1790\d{9}/; // matches 13 digit timestamp starting with 1790
    
    if (timestampRegex.test(u.username) || timestampRegex.test(roleName) || timestampRegex.test(orgName)) {
      isTest = true;
    }

    if (u.username.includes('_B_') || u.username.includes('_A_')) {
      // test names like ADMIN_A_1790...
      isTest = true;
    }

    // specific test names used in seed-and-backfill or tests that are not runtime
    if (orgName.includes('Test') || orgName.includes('Mock')) {
      isTest = true;
    }

    const type = isTest ? 'TEST' : 'RUNTIME';
    const action = isTest ? 'DELETE' : 'KEEP';
    
    const deps = [];
    if (u._count.locations > 0) deps.push(`Locations:${u._count.locations}`);
    if (u._count.checkins > 0) deps.push(`Checkins:${u._count.checkins}`);
    if (u._count.attendances > 0) deps.push(`Attendances:${u._count.attendances}`);
    if (u._count.activities > 0) deps.push(`Activities:${u._count.activities}`);
    if (u._count.auditLogs > 0) deps.push(`AuditLogs:${u._count.auditLogs}`);

    report.push({
      username: u.username,
      role: roleName,
      isSystem: isSystem,
      orgName: orgName,
      type: type,
      action: action,
      deps: deps.join(', ') || 'None'
    });
  }

  console.log("\n=== SUMMARY TABLE ===");
  console.log("| Username | Role | Org | Runtime/Test | KEEP/DELETE | Dependencies |");
  console.log("| -------- | ---- | --- | ------------ | ----------- | ------------ |");
  
  // Sort: KEEP first, then DELETE
  report.sort((a, b) => {
    if (a.action === b.action) return a.username.localeCompare(b.username);
    return a.action === 'KEEP' ? -1 : 1;
  });

  let keepCount = 0;
  let deleteCount = 0;

  for (const r of report) {
    if (r.action === 'KEEP') keepCount++;
    else deleteCount++;
    // Only print keep to terminal + maybe first 10 delete to avoid spam, write full to file
    if (r.action === 'KEEP' || deleteCount <= 10) {
      console.log(`| ${r.username} | ${r.role} | ${r.orgName} | ${r.type} | ${r.action} | ${r.deps} |`);
    }
  }

  if (deleteCount > 10) {
    console.log(`| ... and ${deleteCount - 10} more TEST accounts ... | ... | ... | ... | DELETE | ... |`);
  }

  console.log(`\nTOTAL KEEP: ${keepCount}`);
  console.log(`TOTAL DELETE: ${deleteCount}`);

}

run().finally(() => prisma.$disconnect());
