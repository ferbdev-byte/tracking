const { execSync } = require('child_process');

const tests = [
  { cmd: 'npx tsc --noEmit', name: 'Type check' },
  { cmd: 'npx tsx tests/gap004-org-crud.test.ts', name: 'gap004-org-crud' },
  { cmd: 'npx tsx tests/gap004-manager-assignment.test.ts', name: 'gap004-manager-assignment' },
  { cmd: 'npx tsx tests/gap004-user-hierarchy.test.ts', name: 'gap004-user-hierarchy' },
  { cmd: 'npx tsx tests/gap004-delete-safety.test.ts', name: 'gap004-delete-safety' },
  { cmd: 'npx tsx tests/authorization-review.test.ts', name: 'authorization-review' },
  { cmd: 'npx tsx tests/api-idor-regression.test.ts', name: 'api-idor-regression' },
  { cmd: 'npx tsx tests/socket-authorization.test.ts', name: 'socket-authorization' },
  { cmd: 'npx tsx tests/tracking-status-location.test.ts', name: 'tracking-status-location' },
];

for (const t of tests) {
  console.log(`\n\n--- Running ${t.name} ---`);
  try {
    execSync(t.cmd, { stdio: 'inherit' });
    console.log(`✅ ${t.name} passed`);
  } catch (e: any) {
    console.log(`❌ ${t.name} FAILED`);
    process.exit(1);
  }
}

console.log("\n🎉 ALL TARGETED TESTS PASSED PERFECTLY!\n");
