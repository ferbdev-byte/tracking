/**
 * Test Safety Guardrail: requireTestDb
 *
 * Bắt buộc mọi test có kết nối cơ sở dữ liệu phải sử dụng TEST_DATABASE_URL biệt lập.
 * Ngăn chặn tuyệt đối việc vô tình chạy test hoặc xóa/sửa dữ liệu trên Production DB.
 *
 * Quy tắc:
 * 1. TEST_DATABASE_URL phải được định nghĩa.
 * 2. TEST_DATABASE_URL không được trùng với DATABASE_URL.
 * 3. TEST_DATABASE_URL không được cùng host với DATABASE_URL.
 * 4. TEST_DATABASE_URL chỉ được trỏ tới localhost / 127.0.0.1 (trừ khi ALLOW_REMOTE_TEST_DB=1).
 * 5. Gán đè process.env.DATABASE_URL = TEST_DATABASE_URL trước khi bất kỳ module nào import src/db.
 */

function parseDbHost(urlStr?: string): { hostname: string; port: string } | null {
  if (!urlStr) return null;
  try {
    const parsed = new URL(urlStr);
    return {
      hostname: parsed.hostname.toLowerCase(),
      port: parsed.port || '5432'
    };
  } catch {
    return null;
  }
}

export function enforceTestDatabase(): void {
  const testDbUrl = process.env.TEST_DATABASE_URL?.trim();
  const prodDbUrl = process.env.DATABASE_URL?.trim();

  // 1. Kiểm tra tồn tại
  if (!testDbUrl) {
    console.error('\n🛑 [SAFETY GUARD] TỪ CHỐI CHẠY TEST:');
    console.error('Biến môi trường TEST_DATABASE_URL không được thiết lập.');
    console.error('Để tránh ghi đè dữ liệu thật, test đòi hỏi TEST_DATABASE_URL riêng biệt.');
    console.error('Vui lòng cấp TEST_DATABASE_URL (ví dụ: postgresql://postgres:postgres@localhost:5432/test_db).\n');
    process.exit(1);
  }

  // 2. Kiểm tra trùng chuỗi kết nối
  if (prodDbUrl && testDbUrl === prodDbUrl) {
    console.error('\n🛑 [SAFETY GUARD] TỪ CHỐI CHẠY TEST:');
    console.error('TEST_DATABASE_URL đang trùng hoàn toàn với DATABASE_URL.');
    console.error('Hành động này có thể phá hủy dữ liệu sản xuất. Tiến trình bị hủy bỏ ngay lập tức.\n');
    process.exit(1);
  }

  // 3. Kiểm tra cùng host với DATABASE_URL
  const testHost = parseDbHost(testDbUrl);
  const prodHost = parseDbHost(prodDbUrl);

  if (testHost && prodHost && testHost.hostname === prodHost.hostname) {
    console.error('\n🛑 [SAFETY GUARD] TỪ CHỐI CHẠY TEST:');
    console.error(`TEST_DATABASE_URL có cùng host (${testHost.hostname}) với DATABASE_URL.`);
    console.error('Không được phép dùng chung cluster/server với cơ sở dữ liệu chính.\n');
    process.exit(1);
  }

  // 4. Chỉ chấp nhận localhost / 127.0.0.1 trừ khi ALLOW_REMOTE_TEST_DB=1
  const isLocalhost = testHost && (testHost.hostname === 'localhost' || testHost.hostname === '127.0.0.1' || testHost.hostname === '::1');
  const allowRemote = process.env.ALLOW_REMOTE_TEST_DB === '1';

  if (!isLocalhost && !allowRemote) {
    console.error('\n🛑 [SAFETY GUARD] TỪ CHỐI CHẠY TEST:');
    console.error(`TEST_DATABASE_URL trỏ tới máy chủ từ xa (${testHost?.hostname || 'unknown'}).`);
    console.error('Mặc định chỉ chấp nhận database chạy trên localhost hoặc 127.0.0.1.');
    console.error('Nếu bạn thực sự muốn dùng test DB từ xa, hãy đặt ALLOW_REMOTE_TEST_DB=1.\n');
    process.exit(1);
  }

  // 5. Override process.env.DATABASE_URL để các singleton (src/db) đọc đúng test DB
  process.env.DATABASE_URL = testDbUrl;
}

// Tự động thực thi ngay khi file được import (side-effect import)
enforceTestDatabase();
