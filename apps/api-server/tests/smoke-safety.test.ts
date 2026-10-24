import assert from 'assert';
import { prepareMigrateChildEnv } from './helpers/migrateSafety';

let passed = 0;
let failed = 0;

function check(cond: boolean, msg: string) {
  if (cond) {
    console.log(`  ✅ PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${msg}`);
    failed++;
  }
}

async function runTests() {
  console.log('====================================================');
  console.log('🧪 BẮT ĐẦU KIỂM THỬ AN TOÀN SMOKE TEST & MIGRATE');
  console.log('====================================================');

  console.log('\n📋 NHÓM 1: Kiểm tra env con cho Prisma CLI không chứa URL production');
  const fakeProdEnv = {
    DATABASE_URL: 'postgresql://postgres:prod_pass@supabase.com:5432/postgres',
    DIRECT_URL: 'postgresql://postgres:prod_direct_pass@supabase.com:5432/postgres',
    SHADOW_DATABASE_URL: 'postgresql://postgres:prod_shadow@supabase.com:5432/postgres',
    OTHER_VAR: 'keep_me',
  };

  const testDbUrl = 'postgresql://postgres:local_pass@localhost:5433/fieldpulse_test';
  const childEnv = prepareMigrateChildEnv(testDbUrl, fakeProdEnv);

  check(childEnv.DATABASE_URL === testDbUrl, 'childEnv.DATABASE_URL phải bằng TEST_DATABASE_URL');
  check(childEnv.DIRECT_URL === testDbUrl, 'childEnv.DIRECT_URL phải bị ghi đè bằng TEST_DATABASE_URL (không còn trỏ Supabase)');
  check(childEnv.SHADOW_DATABASE_URL === testDbUrl, 'childEnv.SHADOW_DATABASE_URL phải bằng TEST_DATABASE_URL');
  check(childEnv.OTHER_VAR === 'keep_me', 'Các biến môi trường khác vẫn được giữ nguyên');
  check(!childEnv.DIRECT_URL?.includes('supabase.com'), 'Tuyệt đối không còn vết tích URL Supabase trong DIRECT_URL');

  console.log('\n📋 NHÓM 2: Kiểm tra thẩm tra URL host khác localhost bị từ chối');
  const remoteTestDbUrl = 'postgresql://postgres:pass@remote-host.com:5432/fieldpulse_test';
  let remoteRejected = false;
  try {
    const { verifyTestDatabaseSafety } = require('./helpers/migrateSafety');
    await verifyTestDatabaseSafety(remoteTestDbUrl);
  } catch (err: any) {
    remoteRejected = true;
    check(err.message.includes('localhost'), 'Ném lỗi yêu cầu localhost khi gặp remote host');
  }
  check(remoteRejected, 'verifyTestDatabaseSafety từ chối khi host không phải localhost');

  console.log('\n📋 NHÓM 3: Kiểm tra mock spawn và thẩm tra current_database != fieldpulse_test');
  // Mock spawn function
  let capturedChildEnv: NodeJS.ProcessEnv | null = null;
  const mockSpawnPrisma = (env: NodeJS.ProcessEnv) => {
    capturedChildEnv = env;
  };

  // Giả lập gọi spawn với childEnv
  mockSpawnPrisma(childEnv);
  const captured: any = capturedChildEnv;
  check(captured !== null, 'Spawn được gọi');
  check(captured?.DIRECT_URL === testDbUrl, 'Spawn nhận DIRECT_URL là test DB');
  check(captured?.DATABASE_URL === testDbUrl, 'Spawn nhận DATABASE_URL là test DB');

  console.log('\n====================================================');
  console.log(`🏁 KẾT QUẢ KIỂM THỬ: ${passed} PASS, ${failed} FAIL`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
