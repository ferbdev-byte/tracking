// @ts-ignore
import { Client } from 'pg';
import { parseAndNormalizeDbUrl } from './requireTestDb';

export interface DatabaseSafetyInfo {
  database: string;
  port: number | null;
  host: string;
}

/**
 * Chuẩn bị ProcessEnv an toàn tuyệt đối cho tiến trình con chạy Prisma CLI (prisma migrate deploy).
 * Gán toàn bộ các biến URL mà Prisma schema sử dụng (DATABASE_URL, DIRECT_URL, SHADOW_DATABASE_URL)
 * bằng đúng TEST_DATABASE_URL, ngăn chặn triệt để Prisma CLI đọc fallback từ file .env trỏ vào production.
 */
export function prepareMigrateChildEnv(testDbUrl: string, baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return {
    ...baseEnv,
    DATABASE_URL: testDbUrl,
    DIRECT_URL: testDbUrl,
    SHADOW_DATABASE_URL: testDbUrl,
    PRISMA_GENERATE_DATAPROXY: 'false',
  };
}

/**
 * Thẩm tra an toàn trực tiếp trên server PostgreSQL trước khi cho phép chạy migration.
 * Bắt buộc:
 * 1. Host phải là localhost hoặc 127.0.0.1.
 * 2. Tên database đang kết nối thực tế (current_database()) phải là 'fieldpulse_test'.
 */
export async function verifyTestDatabaseSafety(testDbUrl: string): Promise<DatabaseSafetyInfo> {
  const endpoint = parseAndNormalizeDbUrl(testDbUrl);
  if (!endpoint || endpoint.host !== 'localhost') {
    const errorMsg = `🛑 [MIGRATE SAFETY] Từ chối migrate: Host phải là localhost hoặc 127.0.0.1 (nhận được: ${endpoint?.host || 'unknown'}).`;
    console.error(errorMsg);
    throw new Error(errorMsg);
  }

  const client = new Client({ connectionString: testDbUrl });
  try {
    await client.connect();
    const result = await client.query('SELECT current_database(), inet_server_port();');
    const row = result.rows[0];
    const currentDb = row?.current_database;
    const serverPort = row?.inet_server_port ? Number(row.inet_server_port) : null;

    if (currentDb !== 'fieldpulse_test') {
      const errorMsg = `🛑 [MIGRATE SAFETY] Từ chối migrate: Cơ sở dữ liệu thực tế không phải 'fieldpulse_test' (nhận được: '${currentDb}').`;
      console.error(errorMsg);
      throw new Error(errorMsg);
    }

    return {
      database: currentDb,
      port: serverPort,
      host: endpoint.host,
    };
  } finally {
    try {
      await client.end();
    } catch {}
  }
}
