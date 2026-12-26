import { auditDevRead } from './dev';
import { getLastLocationRetentionRun } from '../jobs/cron';
import { Response } from 'express';
import os from 'os';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { authUserCache, permissionCache } from '../utils/authCache';
import { getReportSummaryCacheStats } from './admin/timesheet-reports.controller';
import { socketService } from '../services/SocketService';
import { getRequestMetrics } from '../middleware/metrics';
import { getLastAutoCheckoutRun } from '../jobs/cron';
import { lagByUser } from '../utils/uploadNetwork';

// B250: per-person GPS lag for the Dev page. A failed name lookup leaves the name empty; it never fails the overview.
async function lagByUserNamed(organizationId: string, rows: Array<{ userId: string; deviceTime: Date; serverTime: Date }>) {
  const lags = lagByUser(rows);
  let names = new Map<string, string | null>();
  try {
    const users = await prisma.user.findMany({ where: { organizationId, id: { in: lags.map(l => l.userId) } }, select: { id: true, fullName: true } });
    names = new Map(users.map(u => [u.id, u.fullName]));
  } catch { /* names stay empty */ }
  return lags.map(l => ({ ...l, name: names.get(l.userId) ?? null }));
}

interface TableCountsCacheEntry {
  data: {
    location: number | null;
    auditLog: number | null;
    checkin: number | null;
  };
  expiresAt: number;
}

let tableCountsCache: TableCountsCacheEntry | null = null;
const TABLE_COUNTS_TTL_MS = 5 * 60 * 1000; // 5 minutes cache

/**
 * Estimate row count from PostgreSQL pg_class.reltuples.
 * Returns null if negative or query fails.
 */
async function getEstimatedTableCounts(): Promise<{
  location: number | null;
  auditLog: number | null;
  checkin: number | null;
}> {
  const now = Date.now();
  if (tableCountsCache && tableCountsCache.expiresAt > now) {
    return tableCountsCache.data;
  }

  const counts = {
    location: null as number | null,
    auditLog: null as number | null,
    checkin: null as number | null
  };

  try {
    const rows: any = await prisma.$queryRaw`
      SELECT relname, reltuples::bigint AS count
      FROM pg_class
      WHERE relname IN ('Location', 'AuditLog', 'Checkin')
    `;

    if (Array.isArray(rows)) {
      for (const row of rows) {
        const val = Number(row.count);
        const cleanVal = val >= 0 ? val : null;
        if (row.relname === 'Location') counts.location = cleanVal;
        else if (row.relname === 'AuditLog') counts.auditLog = cleanVal;
        else if (row.relname === 'Checkin') counts.checkin = cleanVal;
      }
    }

    tableCountsCache = {
      data: counts,
      expiresAt: now + TABLE_COUNTS_TTL_MS
    };
  } catch (err) {
    // If pg_class query fails, cache nulls to prevent repeated failing queries
    tableCountsCache = {
      data: counts,
      expiresAt: now + TABLE_COUNTS_TTL_MS
    };
  }

  return counts;
}

/**
 * GET /api/v1/admin/system/overview
 * Restricted exclusively to IT role. Other roles get 403 Forbidden.
 */
export const getSystemOverview = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    if (!authUser || authUser.role !== 'IT') {
      return res.status(403).json({ error: 'Chỉ tài khoản vai trò IT mới có quyền truy cập tổng quan hệ thống' });
    }

    const { probe } = req.query;
    const shouldProbeDb = probe === '1' || probe === 'true';

    // 1. Database Ping (Only executed when probe=1 requested on manual refresh)
    let databaseProbe: {
      probed: boolean;
      status: 'healthy' | 'degraded' | 'unhealthy';
      pingsMs: number[];
      avgLatencyMs: number;
      error?: string | null;
    } | null = null;

    if (shouldProbeDb) {
      const pings: number[] = [];
      let dbError: string | null = null;

      for (let i = 0; i < 3; i++) {
        const t0 = Date.now();
        try {
          await prisma.$queryRaw`SELECT 1`;
          pings.push(Date.now() - t0);
        } catch (err: any) {
          pings.push(-1);
          dbError = 'Không thể kết nối cơ sở dữ liệu';
        }
      }

      const validPings = pings.filter((p) => p >= 0);
      const avgLatencyMs =
        validPings.length > 0
          ? Math.round(validPings.reduce((a, b) => a + b, 0) / validPings.length)
          : -1;

      const status =
        validPings.length === 3
          ? 'healthy'
          : validPings.length > 0
          ? 'degraded'
          : 'unhealthy';

      databaseProbe = {
        probed: true,
        status,
        pingsMs: pings,
        avgLatencyMs,
        error: dbError
      };
    }

    // 2. Estimated row counts (1 light DB query, cached 5 minutes)
    const estimatedRows = await getEstimatedTableCounts();

    // 3. Process & OS Memory
    const memoryUsage = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;

    const memory = {
      heapUsedMB: Math.round((memoryUsage.heapUsed / 1024 / 1024) * 10) / 10,
      heapTotalMB: Math.round((memoryUsage.heapTotal / 1024 / 1024) * 10) / 10,
      rssMB: Math.round((memoryUsage.rss / 1024 / 1024) * 10) / 10,
      externalMB: Math.round((memoryUsage.external / 1024 / 1024) * 10) / 10,
      systemTotalMB: Math.round(totalMem / 1024 / 1024),
      systemFreeMB: Math.round(freeMem / 1024 / 1024),
      systemUsagePercent: Math.round((usedMem / totalMem) * 100)
    };

    // 4. Sockets & Realtime Presence
    const socketStats = socketService?.getStats() || {
      connectedSockets: 0,
      activeLocationStreamingUsers: 0
    };

    // 5. In-Memory Cache Stats
    const cacheStats = {
      authUserCache: authUserCache.getStats(),
      permissionCache: permissionCache.getStats(),
      reportSummaryCache: getReportSummaryCacheStats()
    };

    // 6. In-Memory Request Metrics & Errors
    const metricsReport = getRequestMetrics();

    const latencyRows = await prisma.location.findMany({
      where: { organizationId: authUser.organizationId, deviceTime: { gte: new Date(Date.now() - 86400000) } },
      orderBy: { deviceTime: 'desc' }, take: 1000, select: { userId: true, deviceTime: true, serverTime: true }
    });
    const delays = latencyRows.map(row => row.serverTime.getTime() - row.deviceTime.getTime()).filter(ms => ms >= 0).sort((a, b) => a - b);
    const locationLatency = { sampleCount: delays.length, clockSkewCount: latencyRows.length - delays.length,
      p50Ms: delays.length ? delays[Math.ceil(delays.length * 0.5) - 1] : null,
      p95Ms: delays.length ? delays[Math.ceil(delays.length * 0.95) - 1] : null, windowHours: 24, sampleLimit: 1000,
      byUser: await lagByUserNamed(authUser.organizationId, latencyRows) };

    // 7. Assemble Complete Overview Payload (Strictly whitelist fields, never leak secrets)
    const overviewData = {
      serverTime: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      nodeVersion: process.version,
      platform: process.platform,
      nodeEnv: process.env.NODE_ENV || 'development',
      commitHash: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'development',
      memory,
      locationLatency,
      database: databaseProbe,
      tableEstimates: estimatedRows,
      socket: socketStats,
      caches: cacheStats,
      metrics: {
        totalRequests: metricsReport.totalRequests,
        total5xxErrors: metricsReport.total5xxErrors,
        routes: metricsReport.routes
      },
      recent5xxErrors: metricsReport.recentErrors,
      cron: {
        lastAutoCheckout: getLastAutoCheckoutRun(),
        lastLocationRetention: getLastLocationRetentionRun(),
        scheduledTime: 'every minute (Asia/Ho_Chi_Minh)'
      }
    };

    await auditDevRead(req, 'DevOverview');
    res.json(overviewData);
  } catch (error) {
    console.error('[systemOverview] Error generating system overview:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
