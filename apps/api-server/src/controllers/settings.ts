import { auditDevRead } from './dev';
import { Response } from 'express';
import os from 'os';
import { prisma } from '../db';
import { getIo, getIO } from '../services/SocketService'; 
import { AuthorizedRequest } from '../middleware/authorization';
import { logAuditEvent } from '../utils/auditLogger';
import { getLastAutoCheckoutRun } from '../jobs/cron';
import { SETTING_KEYS } from '../utils/orgSettings';

export const getSystemHealth = async (req: AuthorizedRequest, res: Response) => {
  try {
    const startTime = Date.now();
    let dbStatus = 'healthy';
    let dbLatencyMs = 0;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbLatencyMs = Date.now() - startTime;
    } catch (dbErr) {
      dbStatus = 'unhealthy';
      dbLatencyMs = -1;
    }

    const memoryUsage = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const cpus = os.cpus();
    const loadAvg = os.loadavg();

    // CPU estimation: on Linux loadavg[0] normalized by core count, capped at 100%
    const cpuPercent = cpus.length > 0 && loadAvg[0] > 0
      ? Math.min(100, Math.round((loadAvg[0] / cpus.length) * 100))
      : 0;

    const healthData = {
      status: dbStatus === 'healthy' ? 'healthy' : 'degraded',
      serverTime: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      nodeVersion: process.version,
      platform: `${process.platform} (${os.arch()})`,
      cpu: {
        cores: cpus.length,
        model: cpus[0]?.model || 'Unknown',
        loadAvg: loadAvg.map(l => Math.round(l * 100) / 100),
        usagePercent: cpuPercent
      },
      memory: {
        heapUsedMB: Math.round((memoryUsage.heapUsed / 1024 / 1024) * 10) / 10,
        heapTotalMB: Math.round((memoryUsage.heapTotal / 1024 / 1024) * 10) / 10,
        rssMB: Math.round((memoryUsage.rss / 1024 / 1024) * 10) / 10,
        systemTotalMB: Math.round(totalMem / 1024 / 1024),
        systemFreeMB: Math.round(freeMem / 1024 / 1024),
        systemUsagePercent: Math.round((usedMem / totalMem) * 100)
      },
      database: {
        status: dbStatus,
        latencyMs: dbLatencyMs
      },
      version: {
        commit: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'development',
        serviceId: process.env.RENDER_SERVICE_ID || null,
        instanceId: process.env.RENDER_INSTANCE_ID || null
      },
      cron: {
        lastAutoCheckout: getLastAutoCheckoutRun(),
        scheduledTime: '17:30 (Asia/Ho_Chi_Minh)'
      },
      rateLimit: {
        windowMinutes: 15,
        maxRequests: parseInt(process.env.RATE_LIMIT_API || '300', 10)
      },
      cache: {
        provider: 'in-memory (lru-cache)',
        redisConnected: false
      }
    };

    await auditDevRead(req, 'DevHealth');
    res.json(healthData);
  } catch (error) {
    console.error('Error fetching system health:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/** The form's settings as the server uses them (SETTING_KEYS): the organization's real name and the geofence switch. */
async function readSettings(organizationId: string) {
  const [org, rows] = await Promise.all([
    prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true } }),
    prisma.systemSetting.findMany({ where: { organizationId, key: { in: [...SETTING_KEYS] } } }),
  ]);
  const map: Record<string, unknown> = { 'maps.geofenceAlerts': true };
  for (const row of rows) map[row.key] = row.value;
  if (org) map['company.name'] = org.name;
  return map;
}

export const getSettings = async (req: AuthorizedRequest, res: Response) => {
  try {
    const organizationId = req.authUser?.organizationId;
    if (!organizationId) {
      return res.status(403).json({ error: 'Not associated with an organization' });
    }

    res.json(await readSettings(organizationId));
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateSettings = async (req: AuthorizedRequest, res: Response) => {
  try {
    const organizationId = req.authUser?.organizationId;
    if (!organizationId) {
      return res.status(403).json({ error: 'Not associated with an organization' });
    }

    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    // Accounting settings (the spending limit) belong to the owner's accounting screens, never to this generic form.
    if (Object.keys(body).some((key) => key.startsWith('accounting.'))) {
      return res.status(403).json({ error: 'Cài đặt kế toán chỉ đổi ở mục Kế toán, Thiết lập.' });
    }
    // Only keys the server reads are kept. Older forms also send display-only ones (system.timezone, maps.provider): dropped.
    const updatedKeys = SETTING_KEYS.filter((key) => key in body);
    if (updatedKeys.length === 0) {
      return res.status(400).json({ error: 'Không có cài đặt nào để lưu.' });
    }
    const name = body['company.name'];
    if ('company.name' in body && (typeof name !== 'string' || !name.trim() || name.trim().length > 100)) {
      return res.status(400).json({ error: 'Tên công ty cần từ 1 đến 100 ký tự.' });
    }
    const alerts = body['maps.geofenceAlerts'];
    if ('maps.geofenceAlerts' in body && typeof alerts !== 'boolean') {
      return res.status(400).json({ error: 'Cảnh báo ra khỏi vùng chỉ bật hoặc tắt.' });
    }

    await prisma.$transaction([
      ...('company.name' in body ? [prisma.organization.update({ where: { id: organizationId }, data: { name: name.trim() } })] : []),
      ...('maps.geofenceAlerts' in body ? [prisma.systemSetting.upsert({
        where: { organizationId_key: { organizationId, key: 'maps.geofenceAlerts' } },
        update: { value: alerts },
        create: { organizationId, key: 'maps.geofenceAlerts', value: alerts },
      })] : []),
    ]);

    // Key names only: a value could be anything, the history keeps who changed which setting and when.
    logAuditEvent({ req, action: 'SETTINGS_UPDATE', resourceType: 'SystemSetting', metadata: { keys: updatedKeys } });

    const settings = await readSettings(organizationId);
    const io = getIo();
    if (io) {
      io.to(`org_${organizationId}`).emit('settings:updated', settings);
    }

    res.json(settings);
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

