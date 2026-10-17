import cron from 'node-cron';
import { prisma } from '../db';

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

export interface LocationRetentionRunInfo {
  timestamp: string;
  deletedCount: number;
  retentionDays: number;
  status: 'success' | 'skipped' | 'error';
  error?: string;
}

let lastLocationRetentionRun: LocationRetentionRunInfo | null = null;
export const getLastLocationRetentionRun = (): LocationRetentionRunInfo | null => lastLocationRetentionRun;

/**
 * Daily Location Retention Cleanup Job:
 * - Runs once daily at off-peak hours (03:00 GMT+7)
 * - Deletes Location records older than LOCATION_RETENTION_DAYS (default: 90 days)
 * - Deletes in batches of 5,000 rows with 500ms pause to prevent table locking
 * - Never deletes Checkin or Attendance records
 * - Feature-flagged by LOCATION_RETENTION_ENABLED (default: false, user enables when ready)
 */
export const runLocationRetentionJob = async (): Promise<{ deletedCount: number; status: string }> => {
  const isEnabled = process.env.LOCATION_RETENTION_ENABLED === 'true';
  const retentionDays = parseInt(process.env.LOCATION_RETENTION_DAYS || '90', 10);
  const startTime = new Date().toISOString();

  if (!isEnabled) {
    console.log(`[RETENTION] Location retention job skipped (LOCATION_RETENTION_ENABLED !== 'true').`);
    lastLocationRetentionRun = {
      timestamp: startTime,
      deletedCount: 0,
      retentionDays,
      status: 'skipped'
    };
    return { deletedCount: 0, status: 'skipped' };
  }

  const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const BATCH_SIZE = 5000;
  let totalDeleted = 0;

  console.log(`[RETENTION] Starting Location cleanup job: deleting records older than ${retentionDays} days (before ${cutoffDate.toISOString()}) in batches of ${BATCH_SIZE}...`);

  try {
    while (true) {
      // Delete up to 5,000 oldest locations per batch using serverTime
      const deletedBatch: number = await prisma.$executeRaw`
        DELETE FROM "Location"
        WHERE "id" IN (
          SELECT "id" FROM "Location"
          WHERE "serverTime" < ${cutoffDate}
          LIMIT ${BATCH_SIZE}
        )
      `;

      totalDeleted += Number(deletedBatch);
      console.log(`[RETENTION] Deleted batch of ${deletedBatch} Location records (total so far: ${totalDeleted})`);

      // If less than batch size was deleted, we have cleaned all eligible records
      if (deletedBatch < BATCH_SIZE) {
        break;
      }

      // 500ms pause between batches to allow connection release and prevent lock contention
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    console.log(`[RETENTION] Successfully completed Location retention job: ${totalDeleted} records deleted.`);
    lastLocationRetentionRun = {
      timestamp: startTime,
      deletedCount: totalDeleted,
      retentionDays,
      status: 'success'
    };
    return { deletedCount: totalDeleted, status: 'success' };
  } catch (error: any) {
    console.error('[RETENTION] Error running Location retention job:', error);
    lastLocationRetentionRun = {
      timestamp: startTime,
      deletedCount: totalDeleted,
      retentionDays,
      status: 'error',
      error: error?.message || 'Unknown error'
    };
    return { deletedCount: totalDeleted, status: 'error' };
  }
};

// Cài đặt Cron Job chạy định kỳ
export const setupCronJobs = () => {
  // Cú pháp cron: Phút Giờ Ngày Tháng Ngày_trong_tuần
  // '30 17 * * *' -> 17:30 mỗi ngày
  cron.schedule('30 17 * * *', autoCheckoutJob, {
    timezone: "Asia/Ho_Chi_Minh" // Đảm bảo đúng múi giờ VN
  });
  console.log('[CRON] Auto-checkout job scheduled for 17:30 daily (Asia/Ho_Chi_Minh).');

  // Location retention: 03:00 daily (Asia/Ho_Chi_Minh)
  cron.schedule('0 3 * * *', runLocationRetentionJob, {
    timezone: "Asia/Ho_Chi_Minh"
  });
  const retentionEnabled = process.env.LOCATION_RETENTION_ENABLED === 'true';
  const retentionDays = process.env.LOCATION_RETENTION_DAYS || '90';
  console.log(`[CRON] Location retention job scheduled for 03:00 daily (Asia/Ho_Chi_Minh) [Enabled: ${retentionEnabled}, Retention: ${retentionDays} days].`);
};

