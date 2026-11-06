import { deleteExpiredDevSnapshots } from '../controllers/dev';
import cron from 'node-cron';
import { prisma } from '../db';
import { closeExpiredShift } from '../utils/shiftExpiry';
import { pauseForLunch } from '../utils/shiftPrivacy';
import { processInbox, syncConnection, verifyAllPending } from '../services/bank/ingest';
import { pollSeconds, startBankPoller } from '../services/bank/poller';
import { runAccountingReminders } from '../services/accounting/reminders';

export interface AutoCheckoutRunInfo {
  timestamp: string;
  updatedCount: number;
  status: 'success' | 'error';
  error?: string;
}

let lastAutoCheckoutRun: AutoCheckoutRunInfo | null = null;

export const getLastAutoCheckoutRun = (): AutoCheckoutRunInfo | null => lastAutoCheckoutRun;

// Hàm xử lý tự động checkout các ca làm việc đã hết hạn 17:30
export const autoCheckoutJob = async () => {
  const startTime = new Date().toISOString();
  try {
    const now = new Date();
    // Tìm các ca làm việc đang mở (chưa có endTime)
    const openAttendances = await prisma.attendance.findMany({
      where: {
        endTime: null
      },
      include: {
        breaks: true,
        user: {
          select: {
            fullName: true,
            username: true,
            departmentId: true,
            teamId: true
          }
        }
      }
    });

    if (openAttendances.length === 0) {
      lastAutoCheckoutRun = {
        timestamp: startTime,
        updatedCount: 0,
        status: 'success'
      };
      return;
    }

    let closedCount = 0;
    for (const att of openAttendances) {
      await pauseForLunch(att, now);
      const res = await closeExpiredShift(att, now);
      if (res.closed) {
        closedCount++;
      }
    }

    if (closedCount > 0) {
      console.log(`[CRON] Successfully auto-closed ${closedCount} expired shift(s).`);
    }

    lastAutoCheckoutRun = {
      timestamp: startTime,
      updatedCount: closedCount,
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
  cron.schedule('15 * * * *', () => {
    deleteExpiredDevSnapshots().catch(() => console.error('[DEV] Snapshot retention failed'));
  }, { timezone: 'Asia/Ho_Chi_Minh' });
  // Chạy mỗi phút để kiểm tra và đóng các ca quá hạn 17:30 (Asia/Ho_Chi_Minh)
  cron.schedule('* * * * *', autoCheckoutJob, {
    timezone: "Asia/Ho_Chi_Minh"
  });
  console.log('[CRON] Auto-checkout job scheduled every minute (Asia/Ho_Chi_Minh).');

  // Quét bù ngay khi server khởi động (Startup sweep)
  autoCheckoutJob().catch(err => {
    console.error('[CRON] Startup auto-checkout sweep failed:', err);
  });

  // Bank provider intake. Inert unless an authenticated event exists, i.e. unless a SUPER_ADMIN activated a connection.
  if (process.env.BANK_WORKER_ENABLED !== 'false') {
    let warned = false;
    const quiet = (what: string) => (err: unknown) => {
      if (!warned) console.error(`[BANK] ${what} failed (the integration tables may not be migrated yet):`, (err as Error)?.message);
      warned = true;
    };
    cron.schedule('* * * * *', () => { void processInbox(prisma, { limit: 100 }).then(() => verifyAllPending(prisma)).catch(quiet('inbox worker')); });
    cron.schedule('7 * * * *', () => {
      void (async () => {
        // Polling connections catch up by themselves every 30-60 s (overlapping windows); the hourly pass is for the webhook fallback only.
        const rows = await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "BankConnection" WHERE "status"='ACTIVE' AND "ingestMode"='WEBHOOK' AND "apiTokenEnc" IS NOT NULL`;
        for (const r of rows) await syncConnection(prisma, r.id, { fetchImpl: fetch }).catch(quiet('history sync'));
      })().catch(quiet('history sync'));
    });
    console.log('[CRON] Bank inbox worker every minute; webhook-fallback catch-up hourly (only for connections that were granted by their owner).');
    // SePay API v2 polling: needs no webhook. Each ACTIVE polling connection is read every BANK_POLL_SECONDS (30-60, default 45).
    if (process.env.BANK_POLLING_ENABLED !== 'false') {
      startBankPoller(prisma, (msg, err) => quiet(msg)(err));
      console.log(`[CRON] Bank polling every ${pollSeconds()} s for ACTIVE polling connections (GET only, owner-granted API token, per-connection lease).`);
    }
  }

  // Accounting reminders (làm lại Kế toán, đợt 5): hourly in the working day. The database lets each accountant get each kind at
  // most once a day, so an instance that slept through 08:05 still reminds once when it is up later that day.
  cron.schedule('5 8-17 * * *', () => {
    void runAccountingReminders(prisma).catch((err) => console.error('[CRON] Accounting reminders failed:', (err as Error)?.message));
  }, { timezone: 'Asia/Ho_Chi_Minh' });
  console.log('[CRON] Accounting reminders hourly 08:05–17:05 (Asia/Ho_Chi_Minh), at most once a day per accountant and kind.');

  // Location retention: 03:00 daily (Asia/Ho_Chi_Minh)
  cron.schedule('0 3 * * *', runLocationRetentionJob, {
    timezone: "Asia/Ho_Chi_Minh"
  });
  const retentionEnabled = process.env.LOCATION_RETENTION_ENABLED === 'true';
  const retentionDays = process.env.LOCATION_RETENTION_DAYS || '90';
  console.log(`[CRON] Location retention job scheduled for 03:00 daily (Asia/Ho_Chi_Minh) [Enabled: ${retentionEnabled}, Retention: ${retentionDays} days].`);
};

