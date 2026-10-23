import path from 'path';
import dotenv from 'dotenv';
import { spawnSync } from 'child_process';

// Ghi nhận các biến bắt buộc đã có sẵn từ môi trường PowerShell trước khi gọi dotenv
const hasInitialDbUrl = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
const hasInitialDirectUrl = Boolean(process.env.DIRECT_URL && process.env.DIRECT_URL.trim().length > 0);
const hasInitialDevRef = Boolean(process.env.PAYROLL_DEV_PROJECT_REF && process.env.PAYROLL_DEV_PROJECT_REF.trim().length > 0);

if (!hasInitialDbUrl || !hasInitialDirectUrl || !hasInitialDevRef) {
  console.error('\n🚨 ===============================================================');
  console.error('🚨 [TỪ CHỐI CHẠY] Biến môi trường chưa được cấp trực tiếp từ PowerShell!');
  console.error('   Script BẮT BUỘC nhận biến trực tiếp từ terminal PowerShell để tránh đọc nhầm .env production:');
  if (!hasInitialDbUrl) console.error('   - Thiếu $env:DATABASE_URL trong PowerShell');
  if (!hasInitialDirectUrl) console.error('   - Thiếu $env:DIRECT_URL trong PowerShell');
  if (!hasInitialDevRef) console.error('   - Thiếu $env:PAYROLL_DEV_PROJECT_REF trong PowerShell');
  console.error('===============================================================\n');
  process.exit(1);
}

// Tải biến môi trường bổ sung nếu cần (dotenv sẽ không bao giờ ghi đè các biến đã có ở trên)
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

// =========================================================================
// CHỐT CHẶN BẢO VỆ ALLOWLIST: CHỐNG CHẠY DB PUSH LÊN PRODUCTION DATABASE
// =========================================================================
export const PROD_PROJECT_REF = 'xeetniywuqndwmuprvck';

export function extractDatabaseUrlRef(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    if (parsed.username && parsed.username.includes('.')) {
      const parts = parsed.username.split('.');
      if (parts[0] === 'postgres' && parts[1] && parts[1].trim().length > 0) {
        return parts[1].trim();
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function extractDirectUrlRef(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);

    // Cổng 6543 tuyệt đối không được dùng cho DIRECT_URL
    if (parsed.port === '6543') {
      return null;
    }

    // Dạng (a): Host direct db.<ref>.supabase.co
    if (parsed.hostname.startsWith('db.') && parsed.hostname.endsWith('.supabase.co')) {
      const parts = parsed.hostname.split('.');
      if (parts.length >= 3 && parts[0] === 'db' && parts[1] && parts[1].trim().length > 0) {
        return parts[1].trim();
      }
    }

    // Dạng (b): Session pooler: host *.pooler.supabase.com, cổng 5432, username postgres.<ref>
    if (parsed.hostname.endsWith('.pooler.supabase.com') || parsed.hostname === 'pooler.supabase.com') {
      if (parsed.port !== '5432' && parsed.port !== '') {
        return null;
      }
      if (parsed.username && parsed.username.includes('.')) {
        const parts = parsed.username.split('.');
        if (parts[0] === 'postgres' && parts[1] && parts[1].trim().length > 0) {
          return parts[1].trim();
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function verifyDatabaseSafety() {
  console.log('\n===============================================================');
  console.log('🛡️  CHỐT BẢO VỆ PRISMA DB PUSH (CHỈ DÙNG CHO CƠ SỞ DỮ LIỆU DEV)');
  console.log('===============================================================\n');

  const dbUrl = process.env.DATABASE_URL;
  const directUrl = process.env.DIRECT_URL;
  const expectedDevRef = process.env.PAYROLL_DEV_PROJECT_REF;

  const dbRef = dbUrl ? extractDatabaseUrlRef(dbUrl) : null;
  const directRef = directUrl ? extractDirectUrlRef(directUrl) : null;

  // In ra cả 2 ref (không in mật khẩu) trước khi làm gì
  console.log('🔍 KIỂM TRA ĐỐI CHIẾU REF DATABASE TRƯỚC KHI DB PUSH:');
  console.log(`   - Production Ref (CẤM CHẠY):      ${PROD_PROJECT_REF}`);
  console.log(`   - DATABASE_URL Project Ref:       ${dbRef || 'KHÔNG BÓC TÁCH ĐƯỢC'}`);
  console.log(`   - DIRECT_URL Project Ref:         ${directRef || 'KHÔNG BÓC TÁCH ĐƯỢC'}`);
  console.log(`   - PAYROLL_DEV_PROJECT_REF:        ${expectedDevRef || 'CHƯA ĐẶT'}\n`);

  // 1. Kiểm tra thiếu biến môi trường URL
  if (!dbUrl) {
    console.error('❌ [TỪ CHỐI] Thiếu biến môi trường DATABASE_URL.\n');
    process.exit(1);
  }

  if (!directUrl) {
    console.error('❌ [TỪ CHỐI] Thiếu biến môi trường DIRECT_URL (bắt buộc kết nối trực tiếp db.<ref>.supabase.co hoặc session pooler *.pooler.supabase.com:5432).\n');
    process.exit(1);
  }

  // 2. Kiểm tra thiếu biến môi trường PAYROLL_DEV_PROJECT_REF
  if (!expectedDevRef || expectedDevRef.trim().length === 0) {
    console.error('🚨 [CHỐT BẢO VỆ] Thiếu biến môi trường PAYROLL_DEV_PROJECT_REF.');
    console.error('   Vui lòng đặt $env:PAYROLL_DEV_PROJECT_REF="<ref-db-dev>" trước khi chạy db push.\n');
    process.exit(1);
  }

  // 3. Kiểm tra không bóc tách được ref
  if (!dbRef) {
    console.error('🚨 [CHỐT BẢO VỆ] Không bóc tách được Project Ref từ DATABASE_URL (yêu cầu username dạng postgres.<ref>).\n');
    process.exit(1);
  }
  if (!directRef) {
    console.error('🚨 [CHỐT BẢO VỆ] Không bóc tách được Project Ref từ DIRECT_URL (yêu cầu host dạng db.<ref>.supabase.co hoặc session pooler *.pooler.supabase.com:5432; cấm dùng cổng 6543).\n');
    process.exit(1);
  }

  // 4. Kiểm tra trùng với production
  if (dbRef === PROD_PROJECT_REF || directRef === PROD_PROJECT_REF || expectedDevRef.trim() === PROD_PROJECT_REF) {
    console.error('🚨 ===============================================================');
    console.error('🚨 [BÁO ĐỘNG ĐỎ] DATABASE_URL HOẶC DIRECT_URL TRÙNG VỚI PRODUCTION:');
    console.error(`   Production Ref: ${PROD_PROJECT_REF}`);
    console.error('   Script DB PUSH TỰ ĐỘNG TỪ CHỐI CHẠY ĐỂ BẢO VỆ CƠ SỞ DỮ LIỆU SẢN PHẨM!');
    console.error('===============================================================\n');
    process.exit(1);
  }

  // 5. Kiểm tra dbRef và directRef phải BẰNG NHAU
  if (dbRef !== directRef) {
    console.error('🚨 [CHỐT BẢO VỆ] DATABASE_URL và DIRECT_URL không cùng trỏ về một Project Ref:');
    console.error(`   DATABASE_URL ref: ${dbRef}`);
    console.error(`   DIRECT_URL ref:   ${directRef}`);
    console.error('   Dừng lại để bảo vệ an toàn dữ liệu!\n');
    process.exit(1);
  }

  // 6. Kiểm tra ref phải bằng PAYROLL_DEV_PROJECT_REF
  if (dbRef !== expectedDevRef.trim()) {
    console.error('🚨 [CHỐT BẢO VỆ] Project Ref của Database không khớp với PAYROLL_DEV_PROJECT_REF:');
    console.error(`   Ref trong URL: ${dbRef}`);
    console.error(`   Khai báo:      ${expectedDevRef.trim()}`);
    console.error('   Dừng lại để đảm bảo an toàn tuyệt đối!\n');
    process.exit(1);
  }

  console.log('✅ XÁC THỰC ALLOWLIST THÀNH CÔNG: Đang kết nối đúng DB Dev độc lập.\n');
}

function runDevDbPush() {
  verifyDatabaseSafety();

  console.log('🚀 Đang thực thi: prisma db push (An toàn: KHÔNG dùng --accept-data-loss, KHÔNG dùng --force-reset)...');
  const projectRoot = path.resolve(__dirname, '..');
  
  const result = spawnSync('npx', ['prisma', 'db', 'push'], {
    stdio: 'inherit',
    shell: true,
    cwd: projectRoot,
    env: process.env
  });

  if (result.status !== 0) {
    console.error('\n❌ `prisma db push` thất bại hoặc bị hủy.');
    process.exit(result.status || 1);
  }

  console.log('\n🎉 [HOÀN TẤT] DB dev đã được cập nhật đầy đủ schema (gồm Geofence, SystemSetting và các cột User)!');
}

runDevDbPush();
