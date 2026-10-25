import fs from 'fs';
import path from 'path';

/**
 * Test Safety Guardrail: requireTestDb
 *
 * Bắt buộc mọi test có kết nối cơ sở dữ liệu phải sử dụng TEST_DATABASE_URL biệt lập.
 * Ngăn chặn tuyệt đối việc vô tình chạy test hoặc xóa/sửa dữ liệu trên Production DB.
 *
 * Quy tắc chuẩn hóa và kiểm tra:
 * 1. TEST_DATABASE_URL phải được định nghĩa.
 * 2. TEST_DATABASE_URL chỉ được trỏ tới localhost / 127.0.0.1 (chuẩn hóa về localhost), trừ khi ALLOW_REMOTE_TEST_DB=1.
 * 3. Chuẩn hóa endpoint gồm 3 yếu tố: host (127.0.0.1/localhost), port (mặc định 5432), database (mặc định postgres).
 *    Chỉ từ chối khi CẢ BA yếu tố đều trùng với DATABASE_URL.
 *    Nếu khác port (vd 5433 vs 5432) hoặc khác database (vd fieldpulse_test vs dev) thì HOÀN TOÀN HỢP LỆ.
 * 4. Đọc DATABASE_URL từ file .env nếu process.env.DATABASE_URL chưa có (KHÔNG in giá trị) để đảm bảo so sánh trùng hoạt động.
 * 5. Gán process.env.DATABASE_URL = TEST_DATABASE_URL.
 * 6. Cung cấp assertTestDbStillActive() để kiểm tra DATABASE_URL === TEST_DATABASE_URL trước mỗi thao tác ghi.
 */

export interface NormalizedDbEndpoint {
  host: string;
  port: string;
  database: string;
}

export function parseAndNormalizeDbUrl(urlStr?: string): NormalizedDbEndpoint | null {
  if (!urlStr) return null;
  try {
    const parsed = new URL(urlStr);
    let hostname = parsed.hostname.toLowerCase();
    // Chuẩn hóa 127.0.0.1 và ::1 về localhost
    if (hostname === '127.0.0.1' || hostname === '::1' || hostname === 'localhost') {
      hostname = 'localhost';
    }
    const port = parsed.port || '5432';
    // Lấy tên database từ pathname (bỏ / ở đầu và query params)
    const database = (parsed.pathname.replace(/^\//, '').split('?')[0] || '').trim().toLowerCase() || 'postgres';
    return { host: hostname, port, database };
  } catch {
    return null;
  }
}

/**
 * Đọc DATABASE_URL từ file .env nếu process.env chưa có.
 * TUYỆT ĐỐI KHÔNG IN GIÁ TRỊ RA LOG để tuân thủ quy tắc bảo mật.
 */
export function readProdDbUrlFromEnvFile(customEnvPath?: string): string | undefined {
  const candidatePaths = [
    customEnvPath,
    process.env.TEST_PROD_ENV_FILE_PATH,
    process.env.ENV_FILE_PATH,
    path.resolve(process.cwd(), '.env'),
    path.resolve(__dirname, '../../.env'),
    path.resolve(__dirname, '../../../../.env'),
  ].filter(Boolean) as string[];

  for (const envPath of candidatePaths) {
    try {
      if (fs.existsSync(envPath)) {
        const content = fs.readFileSync(envPath, 'utf8');
        const match = content.match(/^DATABASE_URL\s*=\s*["']?(.*?)["']?\s*$/m);
        if (match && match[1]) {
          return match[1].trim();
        }
      }
    } catch {
      // Bỏ qua lỗi đọc file, không throw
    }
  }
  return undefined;
}

export function assertTestDbStillActive(): void {
  const currentDbUrl = process.env.DATABASE_URL?.trim();
  const testDbUrl = process.env.TEST_DATABASE_URL?.trim();
  if (!testDbUrl || currentDbUrl !== testDbUrl) {
    console.error('\n🛑 [SAFETY GUARD] VI PHẠM AN TOÀN DATABASE:');
    console.error('DATABASE_URL hiện tại không khớp với TEST_DATABASE_URL.');
    console.error('Có thể DATABASE_URL đã bị ghi đè sau khi guard khởi chạy.');
    console.error('Tiến trình bị hủy bỏ ngay lập tức để bảo vệ dữ liệu.\n');
    process.exit(1);
  }
}

export function enforceTestDatabase(customEnvPath?: string): void {
  const testDbUrl = process.env.TEST_DATABASE_URL?.trim();
  let prodDbUrl = process.env.DATABASE_URL?.trim();

  // Đọc từ file .env nếu chưa có trong process.env
  if (!prodDbUrl) {
    prodDbUrl = readProdDbUrlFromEnvFile(customEnvPath);
  }

  // 1. Kiểm tra tồn tại
  if (!testDbUrl) {
    if (process.env.ALLOW_SKIP_NO_TEST_DB === '1' || process.argv.some(arg => arg.includes('smoke-shift-lifecycle'))) {
      console.log('SKIPPED: no test DB');
      process.exit(0);
    }
    console.error('\n🛑 [SAFETY GUARD] TỪ CHỐI CHẠY TEST:');
    console.error('Biến môi trường TEST_DATABASE_URL không được thiết lập.');
    console.error('Để tránh ghi đè dữ liệu thật, test đòi hỏi TEST_DATABASE_URL riêng biệt.');
    console.error('Vui lòng cấp TEST_DATABASE_URL (ví dụ: postgresql://postgres:postgres@localhost:5433/fieldpulse_test).\n');
    process.exit(1);
  }

  const testEndpoint = parseAndNormalizeDbUrl(testDbUrl);
  const prodEndpoint = parseAndNormalizeDbUrl(prodDbUrl);

  // 2. Chỉ chấp nhận localhost / 127.0.0.1 trừ khi ALLOW_REMOTE_TEST_DB=1
  const isLocalhost = testEndpoint && testEndpoint.host === 'localhost';
  const allowRemote = process.env.ALLOW_REMOTE_TEST_DB === '1';

  if (!isLocalhost && !allowRemote) {
    console.error('\n🛑 [SAFETY GUARD] TỪ CHỐI CHẠY TEST:');
    console.error(`TEST_DATABASE_URL trỏ tới máy chủ từ xa (${testEndpoint?.host || 'unknown'}).`);
    console.error('Mặc định chỉ chấp nhận database chạy trên localhost hoặc 127.0.0.1.');
    console.error('Nếu bạn thực sự muốn dùng test DB từ xa, hãy đặt ALLOW_REMOTE_TEST_DB=1.\n');
    process.exit(1);
  }

  // 3. Kiểm tra trùng lặp endpoint (chỉ từ chối khi CẢ BA: host, port, database đều trùng)
  if (prodEndpoint && testEndpoint) {
    const isExactMatch = testDbUrl === prodDbUrl;
    const isSameEndpoint = 
      testEndpoint.host === prodEndpoint.host &&
      testEndpoint.port === prodEndpoint.port &&
      testEndpoint.database === prodEndpoint.database;

    if (isExactMatch || isSameEndpoint) {
      console.error('\n🛑 [SAFETY GUARD] TỪ CHỐI CHẠY TEST:');
      console.error(`TEST_DATABASE_URL đang trùng cơ sở dữ liệu chính (${testEndpoint.host}:${testEndpoint.port}/${testEndpoint.database}).`);
      console.error('Hành động này có thể phá hủy dữ liệu sản xuất. Tiến trình bị hủy bỏ ngay lập tức.\n');
      process.exit(1);
    }
  }

  // 4. Override process.env.DATABASE_URL để các singleton (src/db) đọc đúng test DB
  process.env.DATABASE_URL = testDbUrl;
  assertTestDbStillActive();
}

// Tự động thực thi ngay khi file được import (side-effect import)
if (!process.argv.some(arg => arg.includes('smoke-safety.test') || arg.includes('requireTestDb.test'))) {
  enforceTestDatabase();
}
