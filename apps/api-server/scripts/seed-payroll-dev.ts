import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

// =========================================================================
// CHỐT CHẶN BẢO VỆ ALLOWLIST: CHỐNG CHẠY SEED LÊN PRODUCTION DATABASE
// =========================================================================
export const PROD_PROJECT_REF = 'xeetniywuqndwmuprvck';

// Ghi nhận các biến bắt buộc đã có sẵn từ môi trường PowerShell (bỏ lệ thuộc .env hoàn toàn)
const hasInitialDbUrl = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
const hasInitialDirectUrl = Boolean(process.env.DIRECT_URL && process.env.DIRECT_URL.trim().length > 0);
const hasInitialDevRef = Boolean(process.env.PAYROLL_DEV_PROJECT_REF && process.env.PAYROLL_DEV_PROJECT_REF.trim().length > 0);
const hasInitialPassword = Boolean(process.env.SEED_PASSWORD && process.env.SEED_PASSWORD.trim().length > 0);

if (!hasInitialDbUrl || !hasInitialDirectUrl || !hasInitialDevRef || !hasInitialPassword) {
  console.error('\n🚨 ===============================================================');
  console.error('🚨 [TỪ CHỐI CHẠY] Biến môi trường chưa được cấp trực tiếp từ PowerShell!');
  console.error('   Script seed BẮT BUỘC nhận biến trực tiếp từ terminal PowerShell để tránh đọc nhầm .env production:');
  if (!hasInitialDbUrl) console.error('   - Thiếu $env:DATABASE_URL trong PowerShell');
  if (!hasInitialDirectUrl) console.error('   - Thiếu $env:DIRECT_URL trong PowerShell');
  if (!hasInitialDevRef) console.error('   - Thiếu $env:PAYROLL_DEV_PROJECT_REF trong PowerShell');
  if (!hasInitialPassword) console.error('   - Thiếu $env:SEED_PASSWORD trong PowerShell');
  console.error('===============================================================\n');
  process.exit(1);
}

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
  console.log('⚠️  CẢNH BÁO QUAN TRỌNG: SCRIPT NÀY CHỈ DÙNG CHO CƠ SỞ DỮ LIỆU DEV TRỐNG!');
  console.log('===============================================================\n');

  const dbUrl = process.env.DATABASE_URL;
  const directUrl = process.env.DIRECT_URL;
  const expectedDevRef = process.env.PAYROLL_DEV_PROJECT_REF;

  const dbRef = dbUrl ? extractDatabaseUrlRef(dbUrl) : null;
  const directRef = directUrl ? extractDirectUrlRef(directUrl) : null;

  // In ra cả 2 ref (không in mật khẩu) trước khi làm gì
  console.log('🔍 KIỂM TRA ĐỐI CHIẾU REF DATABASE TRƯỚC KHI SEED:');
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
    console.error('   Vui lòng đặt $env:PAYROLL_DEV_PROJECT_REF="<ref-db-dev>" trước khi chạy seed.\n');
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
    console.error('   Script seed TỰ ĐỘNG TỪ CHỐI CHẠY ĐỂ BẢO VỆ CƠ SỞ DỮ LIỆU SẢN PHẨM!');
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

  // 7. Mật khẩu đọc từ biến môi trường SEED_PASSWORD (không hard-code)
  const seedPassword = process.env.SEED_PASSWORD;
  if (!seedPassword || seedPassword.trim().length === 0) {
    console.error('🚨 [CHỐT BẢO VỆ] Thiếu biến môi trường SEED_PASSWORD.');
    console.error('   Vui lòng cung cấp $env:SEED_PASSWORD="<mat_khau_cua_ban>" khi chạy lệnh.\n');
    process.exit(1);
  }

  console.log('✅ Xác thực ALLOWLIST thành công: Đang kết nối đúng DB Dev riêng biệt.\n');
}

// Chạy chốt chặn bảo vệ NGAY LẬP TỨC trước khi khởi tạo Prisma Client
verifyDatabaseSafety();

const prisma = new PrismaClient();

async function seedPayrollDev() {
  const seedPassword = process.env.SEED_PASSWORD!;

  // Kiểm tra an toàn: từ chối chạy nếu DB đã có user ngoài các username *_dev
  const nonDevUsers = await prisma.user.findMany({
    where: {
      NOT: {
        username: {
          endsWith: '_dev'
        }
      }
    },
    select: { id: true, username: true }
  });

  if (nonDevUsers.length > 0) {
    console.error('🚨 ===============================================================');
    console.error(`🚨 [BÁO ĐỘNG BẢO VỆ] Cơ sở dữ liệu đã có ${nonDevUsers.length} tài khoản người dùng thực tế:`);
    console.error(`   Các user phát hiện: ${nonDevUsers.slice(0, 5).map(u => u.username).join(', ')}${nonDevUsers.length > 5 ? '...' : ''}`);
    console.error('   Script TỰ ĐỘNG TỪ CHỐI CHẠY vì cơ sở dữ liệu này không phải DB Dev trống!');
    console.error('===============================================================\n');
    process.exit(1);
  }

  console.log('🌱 Đang khởi tạo dữ liệu mẫu cho tính năng Payroll trên DB dev...');

  // 1. Tạo Organization
  const org = await prisma.organization.upsert({
    where: { id: 'dev-org-01' },
    update: {},
    create: {
      id: 'dev-org-01',
      name: 'Công ty Cổ phần Thử nghiệm FieldPulse'
    }
  });
  console.log(`✅ Organization: ${org.name} (${org.id})`);

  const passwordHash = await bcrypt.hash(seedPassword.trim(), 10);

  // 2. Tạo SUPER_ADMIN
  const sa = await prisma.user.upsert({
    where: { username: 'superadmin_dev' },
    update: {
      organizationId: org.id,
      role: 'SUPER_ADMIN',
      password: passwordHash
    },
    create: {
      id: 'dev-user-sa',
      organizationId: org.id,
      username: 'superadmin_dev',
      password: passwordHash,
      role: 'SUPER_ADMIN',
      fullName: 'Quản trị viên Cấp cao',
      employeeCode: 'SA001',
      isActive: true
    }
  });
  console.log(`✅ SUPER_ADMIN: ${sa.fullName} (username: ${sa.username})`);

  // 3. Tạo Nhân viên 1
  const nv1 = await prisma.user.upsert({
    where: { username: 'nv01_dev' },
    update: {
      organizationId: org.id,
      role: 'USER',
      password: passwordHash
    },
    create: {
      id: 'dev-user-nv01',
      organizationId: org.id,
      username: 'nv01_dev',
      password: passwordHash,
      role: 'USER',
      fullName: 'Nguyễn Văn An',
      employeeCode: 'NV000001',
      department: 'Phòng Kỹ thuật',
      position: 'Kỹ sư Phần mềm',
      isActive: true
    }
  });
  console.log(`✅ Nhân viên 1: ${nv1.fullName} (${nv1.employeeCode}) (username: ${nv1.username})`);

  // 4. Tạo Nhân viên 2
  const nv2 = await prisma.user.upsert({
    where: { username: 'nv02_dev' },
    update: {
      organizationId: org.id,
      role: 'USER',
      password: passwordHash
    },
    create: {
      id: 'dev-user-nv02',
      organizationId: org.id,
      username: 'nv02_dev',
      password: passwordHash,
      role: 'USER',
      fullName: 'Trần Thị Bình',
      employeeCode: 'NV000002',
      department: 'Phòng Kinh doanh',
      position: 'Chuyên viên Kinh doanh',
      isActive: true
    }
  });
  console.log(`✅ Nhân viên 2: ${nv2.fullName} (${nv2.employeeCode}) (username: ${nv2.username})`);

  console.log('\n🎉 KHỞI TẠO DỮ LIỆU MẪU DEV THÀNH CÔNG!');
  console.log('   Mật khẩu của tất cả tài khoản trên đã được đặt theo biến SEED_PASSWORD.');
}

seedPayrollDev()
  .catch((e) => {
    console.error('❌ Lỗi khi seed dev:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
