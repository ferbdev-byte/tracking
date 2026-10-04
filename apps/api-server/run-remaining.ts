const { execSync } = require('child_process');

const tests = [
  'tests/phase-post-1b-gap-007-regression.test.ts',
  'tests/gap001-offline-queue-ownership.test.ts',
  'tests/gap002a-storage-upload.test.ts',
  'tests/gap002b-idempotency.test.ts',
  'tests/gap002c.test.ts',
  'tests/gap002c-verification.test.ts'
];

for (const t of tests) {
  console.log(`Running ${t}...`);
  try {
    const res = execSync(`npx tsx ${t}`, { stdio: 'pipe' });
    console.log(`✅ ${t} passed`);
  } catch (e: any) {
    if (e.stderr && e.stderr.toString().includes('ENOENT') || e.message.includes('ENOENT') || e.message.includes('not found')) {
      console.log(`⚠️ ${t} not found, skipping`);
    } else {
      console.log(`❌ ${t} FAILED`);
      console.log(e.stdout ? e.stdout.toString() : '');
      console.log(e.stderr ? e.stderr.toString() : '');
    }
  }
}
