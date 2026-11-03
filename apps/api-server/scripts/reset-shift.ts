require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.findFirst({ where: { username: 'user1' } });
  if (!user) {
    console.log('User1 not found');
    return;
  }
  
  // Delete ALL attendances (ca đang chạy và đã kết thúc) để reset
  const deletedAtt = await prisma.attendance.deleteMany({
    where: { userId: user.id }
  });
  
  console.log(`Đã xóa ${deletedAtt.count} ca làm việc đang mở (chưa end) của user1.`);
  
  // Clean locations from today to reset the tracking line on the map
  const today = new Date();
  today.setHours(0,0,0,0);
  const deletedLocs = await prisma.location.deleteMany({
    where: { userId: user.id, serverTime: { gte: today } }
  });
  console.log(`Đã dọn dẹp ${deletedLocs.count} bản ghi GPS trong ngày hôm nay của user1 để reset bản đồ.`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
