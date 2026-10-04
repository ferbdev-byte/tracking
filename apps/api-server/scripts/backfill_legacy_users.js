const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function backfill() {
  try {
    // Tìm tài khoản SUPER_ADMIN đầu tiên
    const superAdmin = await prisma.user.findFirst({
      where: { role: 'SUPER_ADMIN', isActive: true },
    });

    if (!superAdmin) {
      console.log('Không tìm thấy SUPER_ADMIN nào đang hoạt động. Không thể thực hiện.');
      return;
    }

    // Cập nhật tất cả tài khoản có createdById = null thành SUPER_ADMIN này
    const result = await prisma.user.updateMany({
      where: { createdById: null, id: { not: superAdmin.id } }, // Không cập nhật chính SUPER_ADMIN nếu nó null
      data: { createdById: superAdmin.id },
    });

    console.log(`Đã cập nhật ${result.count} tài khoản cũ để gán cho Admin: ${superAdmin.username} (${superAdmin.id})`);
  } catch (error) {
    console.error('Lỗi khi backfill:', error);
  } finally {
    await prisma.$disconnect();
  }
}

backfill();
