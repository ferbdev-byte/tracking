import cron from 'node-cron';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export interface AutoCheckoutRunInfo {
  timestamp: string;
  updatedCount: number;
  status: 'success' | 'error';
  error?: string;
}

let lastAutoCheckoutRun: AutoCheckoutRunInfo | null = null;

export const getLastAutoCheckoutRun = (): AutoCheckoutRunInfo | null => lastAutoCheckoutRun;

// Hàm xử lý tự động checkout
export const autoCheckoutJob = async () => {
  const startTime = new Date().toISOString();
  try {
    console.log('[CRON] Running auto-checkout job at 17:30...');
    
    // Tìm các ca làm việc đang mở (chưa có endTime)
    const openAttendances = await prisma.attendance.findMany({
      where: {
        endTime: null
      }
    });

    if (openAttendances.length === 0) {
      console.log('[CRON] No open shifts found. Everything is clean.');
      lastAutoCheckoutRun = {
        timestamp: startTime,
        updatedCount: 0,
        status: 'success'
      };
      return;
    }

    const now = new Date();

    // Cập nhật endTime cho toàn bộ ca làm việc đang mở
    const result = await prisma.attendance.updateMany({
      where: {
        endTime: null
      },
      data: {
        endTime: now,
        endLatitude: 0, // Giá trị mặc định (System Force Checkout)
        endLongitude: 0,
        endAccuracy: 0,
      }
    });

    console.log(`[CRON] Successfully auto-checked out ${result.count} users.`);
    lastAutoCheckoutRun = {
      timestamp: startTime,
      updatedCount: result.count,
      status: 'success'
    };
  } catch (error: any) {
    console.error('[CRON] Failed to run auto-checkout job:', error);
    lastAutoCheckoutRun = {
      timestamp: startTime,
      updatedCount: 0,
      status: 'error',
      error: error?.message || 'Unknown error'
    };
  }
};

// Cài đặt Cron Job chạy vào lúc 17:30 mỗi ngày
export const setupCronJobs = () => {
  // Cú pháp cron: Phút Giờ Ngày Tháng Ngày_trong_tuần
  // '30 17 * * *' -> 17:30 mỗi ngày
  cron.schedule('30 17 * * *', autoCheckoutJob, {
    timezone: "Asia/Ho_Chi_Minh" // Đảm bảo đúng múi giờ VN
  });

  console.log('[CRON] Auto-checkout job scheduled for 17:30 daily (Asia/Ho_Chi_Minh).');
};

