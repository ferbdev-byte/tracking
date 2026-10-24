import { spawnSync } from 'child_process';
import path from 'path';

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

function runWithEnv(env: Record<string, string | undefined>): { status: number | null; output: string } {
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
console.log('\n📋 NHÓM 2: Kiểm tra khi TEST_DATABASE_URL trùng DATABASE_URL');
const sameUrl = 'postgresql://postgres:pass@localhost:5432/same_db';
const res2 = runWithEnv({
  TEST_DATABASE_URL: sameUrl,
  DATABASE_URL: sameUrl
});
assert(res2.status === 1, 'Thoát với status = 1 khi TEST_DATABASE_URL trùng DATABASE_URL');
assert(res2.output.includes('trùng hoàn toàn với DATABASE_URL'), 'In cảnh báo trùng lặp nguy hiểm');

// ----------------------------------------------------
// TEST 3: Cùng host với DATABASE_URL -> Phải thoát với exit code = 1
// ----------------------------------------------------
console.log('\n📋 NHÓM 3: Kiểm tra khi cùng host với DATABASE_URL');
const res3 = runWithEnv({
  TEST_DATABASE_URL: 'postgresql://user1:pass1@db.remote.supabase.co:5432/test_db',
  DATABASE_URL: 'postgresql://user2:pass2@db.remote.supabase.co:5432/prod_db'
});
assert(res3.status === 1, 'Thoát với status = 1 khi cùng remote hostname');
assert(res3.output.includes('có cùng host'), 'In cảnh báo cùng host');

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
// TEST 5: Hợp lệ (localhost khác DATABASE_URL) -> Thoát với status = 0
// ----------------------------------------------------
console.log('\n📋 NHÓM 5: Kiểm tra kết nối hợp lệ (Localhost biệt lập)');
const validTestUrl = 'postgresql://postgres:postgres@localhost:5432/fieldpulse_test';
const res5 = runWithEnv({
  TEST_DATABASE_URL: validTestUrl,
  DATABASE_URL: 'postgresql://postgres:pass@db.prod.company.internal:5432/prod_db'
});
assert(res5.status === 0, 'Chấp nhận và thoát với status = 0 khi dùng localhost hợp lệ', `Status: ${res5.status}, Output: ${res5.output}`);

console.log('\n====================================================');
console.log(`🏁 KẾT QUẢ KIỂM THỬ: ${passed} PASS, ${failed} FAIL`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
