import path from 'path';
import dotenv from 'dotenv';

// Tải biến môi trường từ apps/api-server/.env hoặc file .env gốc
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export const PROD_PROJECT_REF = 'xeetniywuqndwmuprvck';

export function extractDatabaseUrlRef(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    // Username dạng postgres.<ref>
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

function checkDatabaseRefs() {
  const dbUrl = process.env.DATABASE_URL;
  const directUrl = process.env.DIRECT_URL;
  const devExpectedRef = process.env.PAYROLL_DEV_PROJECT_REF;

  const dbRef = dbUrl ? extractDatabaseUrlRef(dbUrl) : null;
  const directRef = directUrl ? extractDirectUrlRef(directUrl) : null;

  console.log('\n===============================================================');
  console.log('🔍 KIỂM TRA ĐỐI CHIẾU PROJECT REF CỦA DATABASE (CHỈ ĐỌC - KHÔNG KẾT NỐI DB)');
  console.log('===============================================================');
  console.log(`   - Production Ref (CẤM MIGRATE):   ${PROD_PROJECT_REF}`);
  console.log(`   - DATABASE_URL Project Ref:       ${dbRef || '(Chưa cấu hình hoặc không bóc tách được)'}`);
  console.log(`   - DIRECT_URL Project Ref:         ${directRef || '(Chưa cấu hình hoặc không bóc tách được)'}`);
  console.log(`   - PAYROLL_DEV_PROJECT_REF:        ${devExpectedRef || '(Chưa đặt biến)'}`);
  console.log('---------------------------------------------------------------');

  // Đánh giá tình trạng an toàn
  const isProd = dbRef === PROD_PROJECT_REF || directRef === PROD_PROJECT_REF;
  const isMissing = !dbUrl || !directUrl || !dbRef || !directRef;
  const isMismatch = dbRef !== directRef;

  if (isProd) {
    console.error('🚨 KẾT QUẢ: [BÁO ĐỘNG ĐỎ] DATABASE ĐANG TRỎ VÀO PRODUCTION!');
    console.error(`   Project Ref trùng với Production: ${PROD_PROJECT_REF}`);
    console.error('   ⛔ TUYỆT ĐỐI KHÔNG CHẠY `prisma migrate deploy` HOẶC TEST/SEED LÊN DB NÀY!');
    console.error('   Vui lòng trỏ DATABASE_URL và DIRECT_URL sang Database Dev mới tạo.\n');
    process.exit(1);
  }

  if (isMissing) {
    console.warn('⚠️  KẾT QUẢ: [THIẾU CẤU HÌNH]');
    if (!dbUrl) console.warn('   - Thiếu DATABASE_URL');
    if (!directUrl) console.warn('   - Thiếu DIRECT_URL');
    if (dbUrl && !dbRef) console.warn('   - Không bóc tách được ref từ DATABASE_URL (yêu cầu username dạng postgres.<ref>)');
    if (directUrl && !directRef) console.warn('   - Không bóc tách được ref từ DIRECT_URL (yêu cầu host dạng db.<ref>.supabase.co hoặc session pooler *.pooler.supabase.com:5432; cấm dùng cổng 6543)');
    console.warn('   Vui lòng kiểm tra lại cấu hình chuỗi kết nối trong môi trường.\n');
    process.exit(1);
  }

  if (isMismatch) {
    console.warn('⚠️  KẾT QUẢ: [LỆCH PROJECT REF]');
    console.warn(`   DATABASE_URL ref: ${dbRef}`);
    console.warn(`   DIRECT_URL ref:   ${directRef}`);
    console.warn('   DATABASE_URL và DIRECT_URL phải trỏ về cùng một Project Supabase.\n');
    process.exit(1);
  }

  console.log('✅ KẾT QUẢ: [AN TOÀN]');
  console.log(`   Cả DATABASE_URL và DIRECT_URL đều trỏ về Project Dev: ${dbRef}`);
  console.log('   Khác biệt hoàn toàn với Production.');
  if (devExpectedRef) {
    if (devExpectedRef.trim() === dbRef) {
      console.log(`   Khớp chính xác với PAYROLL_DEV_PROJECT_REF: ${devExpectedRef.trim()}`);
    } else {
      console.warn(`   ⚠️ Chú ý: PAYROLL_DEV_PROJECT_REF (${devExpectedRef}) chưa khớp với ref DB (${dbRef})`);
    }
  }
  console.log('   Sẵn sàng để chạy migrate deploy khi bạn xác nhận.\n');
}

checkDatabaseRefs();
