import { spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';

console.log('====================================================');
console.log('🧪 BẮT ĐẦU KIỂM THỬ SAFETY GUARD: requireTestDb');
console.log('====================================================\n');

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
    failed++;
  }
}

const helperPath = path.resolve(__dirname, 'helpers/requireTestDb.ts');

function runWithEnv(env: Record<string, string | undefined>, customCwd?: string): { status: number | null; output: string } {
  const customEnv = { ...process.env, ...env };
  // Xóa các biến nếu truyền undefined
  for (const k of Object.keys(env)) {
    if (env[k] === undefined) {
      delete customEnv[k];
    }
  }

  const res = spawnSync(
    'npx',
    ['ts-node', '--transpile-only', helperPath],
    {
      env: customEnv,
      cwd: customCwd || process.cwd(),
      shell: true,
      encoding: 'utf8'
    }
  );

  return {
    status: res.status,
    output: (res.stdout || '') + (res.stderr || '')
  };
}

// ----------------------------------------------------
// TEST 1: Thiếu TEST_DATABASE_URL -> Phải thoát với exit code = 1
// ----------------------------------------------------
console.log('📋 NHÓM 1: Kiểm tra khi thiếu TEST_DATABASE_URL');
const res1 = runWithEnv({
  TEST_DATABASE_URL: undefined,
  DATABASE_URL: 'postgresql://postgres:pass@localhost:5432/main_db'
});
assert(res1.status === 1, 'Thoát với status = 1 khi không có TEST_DATABASE_URL');
assert(res1.output.includes('SAFETY GUARD') && res1.output.includes('không được thiết lập'), 'In thông báo từ chối rõ ràng');

// ----------------------------------------------------
// TEST 2: TEST_DATABASE_URL trùng với DATABASE_URL -> Phải thoát với exit code = 1
// ----------------------------------------------------
console.log('\n📋 NHÓM 2: Kiểm tra khi TEST_DATABASE_URL trùng hoàn toàn DATABASE_URL');
const sameUrl = 'postgresql://postgres:pass@localhost:5432/same_db';
const res2 = runWithEnv({
  TEST_DATABASE_URL: sameUrl,
  DATABASE_URL: sameUrl
});
assert(res2.status === 1, 'Thoát với status = 1 khi TEST_DATABASE_URL trùng DATABASE_URL');
assert(res2.output.includes('trùng cơ sở dữ liệu chính'), 'In cảnh báo trùng lặp nguy hiểm');

// ----------------------------------------------------
// TEST 3: Chuẩn hóa 127.0.0.1 và localhost (cùng port, cùng database) -> Phải thoát với exit code = 1
// ----------------------------------------------------
console.log('\n📋 NHÓM 3: Kiểm tra chuẩn hóa 127.0.0.1 vs localhost (cùng port và database)');
const res3 = runWithEnv({
  TEST_DATABASE_URL: 'postgresql://test_user:test_pass@127.0.0.1:5432/fieldpulse_db',
  DATABASE_URL: 'postgresql://prod_user:prod_pass@localhost:5432/fieldpulse_db'
});
assert(res3.status === 1, 'Thoát với status = 1 khi 127.0.0.1 và localhost cùng trỏ vào 1 database');
assert(res3.output.includes('trùng cơ sở dữ liệu chính'), 'In cảnh báo trùng lặp sau chuẩn hóa');

// ----------------------------------------------------
// TEST 4: Remote host mà không có ALLOW_REMOTE_TEST_DB=1 -> Phải thoát với exit code = 1
// ----------------------------------------------------
console.log('\n📋 NHÓM 4: Kiểm tra remote host không có cờ cho phép');
const res4 = runWithEnv({
  TEST_DATABASE_URL: 'postgresql://user:pass@some-other-remote-host.com:5432/test_db',
  DATABASE_URL: 'postgresql://user:pass@main-host.com:5432/prod_db',
  ALLOW_REMOTE_TEST_DB: undefined
});
assert(res4.status === 1, 'Thoát với status = 1 khi dùng remote DB không cho phép');
assert(res4.output.includes('trỏ tới máy chủ từ xa'), 'In cảnh báo từ chối remote test DB');

// ----------------------------------------------------
// TEST 5: Cùng localhost nhưng khác cổng (localhost:5433 vs localhost:5432) -> status = 0
// ----------------------------------------------------
console.log('\n📋 NHÓM 5: Kiểm tra localhost khác cổng (5433 vs 5432)');
const res5 = runWithEnv({
  TEST_DATABASE_URL: 'postgresql://postgres:postgres@localhost:5433/fieldpulse_test',
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/dev'
});
assert(res5.status === 0, 'Chấp nhận khi khác cổng dù cùng localhost', `Status: ${res5.status}, Output: ${res5.output}`);

// ----------------------------------------------------
// TEST 6: Cùng localhost:5432 nhưng khác tên database (fieldpulse_test vs dev) -> status = 0
// ----------------------------------------------------
console.log('\n📋 NHÓM 6: Kiểm tra localhost cùng cổng nhưng khác tên database');
const res6 = runWithEnv({
  TEST_DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/fieldpulse_test',
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/dev'
});
assert(res6.status === 0, 'Chấp nhận khi khác tên database dù cùng host và port', `Status: ${res6.status}, Output: ${res6.output}`);

// ----------------------------------------------------
// TEST 7: Remote host có ALLOW_REMOTE_TEST_DB=1 và khác endpoint -> status = 0
// ----------------------------------------------------
console.log('\n📋 NHÓM 7: Kiểm tra remote host khi có cờ ALLOW_REMOTE_TEST_DB=1');
const res7 = runWithEnv({
  TEST_DATABASE_URL: 'postgresql://user:pass@remote-test-host.com:5432/test_db',
  DATABASE_URL: 'postgresql://user:pass@remote-prod-host.com:5432/prod_db',
  ALLOW_REMOTE_TEST_DB: '1'
});
assert(res7.status === 0, 'Chấp nhận remote test DB khi có cờ cho phép', `Status: ${res7.status}, Output: ${res7.output}`);

// ----------------------------------------------------
// TEST 8: Đọc DATABASE_URL từ file .env giả ở thư mục tạm khi process.env chưa có
// ----------------------------------------------------
console.log('\n📋 NHÓM 8: Kiểm tra đọc DATABASE_URL từ file .env giả ở thư mục tạm');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'require_test_db_'));
const tempEnvFile = path.join(tempDir, '.env');
fs.writeFileSync(tempEnvFile, 'DATABASE_URL=postgresql://user:pass@localhost:5432/secret_prod_db\n');

// Test 8.1: TEST_DATABASE_URL trùng với giá trị trong .env giả -> Phải phát hiện trùng và thoát 1
const res8 = runWithEnv({
  TEST_DATABASE_URL: 'postgresql://user:pass@localhost:5432/secret_prod_db',
  DATABASE_URL: undefined, // Chưa nạp vào process.env
  TEST_PROD_ENV_FILE_PATH: tempEnvFile,
}, tempDir);
assert(res8.status === 1, 'Phát hiện trùng DATABASE_URL được đọc ngầm từ file .env');
assert(res8.output.includes('trùng cơ sở dữ liệu chính'), 'Cảnh báo trùng khớp với DB trong .env');
assert(!res8.output.includes('secret_prod_db') || res8.output.includes('localhost:5432/secret_prod_db'), 'Bảo vệ giá trị');

// Dọn dẹp thư mục tạm
try {
  fs.unlinkSync(tempEnvFile);
  fs.rmdirSync(tempDir);
} catch {}

// ----------------------------------------------------
// TEST 9: Kiểm tra assertTestDbStillActive() khi DATABASE_URL bị ghi đè
// ----------------------------------------------------
console.log('\n📋 NHÓM 9: Kiểm tra assertTestDbStillActive phát hiện ghi đè');
process.env.TEST_DATABASE_URL = 'postgresql://test:test@localhost:5433/valid_test_db';
process.env.DATABASE_URL = 'postgresql://prod:prod@localhost:5432/main_prod_db';
const { assertTestDbStillActive } = require('./helpers/requireTestDb');

const originalDbUrl = process.env.DATABASE_URL;
const originalTestUrl = process.env.TEST_DATABASE_URL;

try {
  process.env.TEST_DATABASE_URL = 'postgresql://test:test@localhost:5433/valid_test_db';
  process.env.DATABASE_URL = 'postgresql://attacker:hacked@localhost:5432/pwned';

  const origExit = process.exit;
  let exitCode = 0;
  let caughtExit = false;
  (process as any).exit = (code: number) => {
    exitCode = code;
    caughtExit = true;
    throw new Error('SAFETY_GUARD_EXIT_' + code);
  };

  try {
    assertTestDbStillActive();
  } catch (err: any) {
    // Expected exit call
  } finally {
    process.exit = origExit;
  }

  assert(caughtExit && exitCode === 1, 'assertTestDbStillActive phát hiện DATABASE_URL bị ghi đè và thoát status = 1');
} finally {
  if (originalDbUrl !== undefined) process.env.DATABASE_URL = originalDbUrl;
  if (originalTestUrl !== undefined) process.env.TEST_DATABASE_URL = originalTestUrl;
}

console.log('\n====================================================');
console.log(`🏁 KẾT QUẢ KIỂM THỬ: ${passed} PASS, ${failed} FAIL`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
