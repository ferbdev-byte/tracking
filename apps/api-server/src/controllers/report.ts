import { Request, Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { logAuditEvent } from '../utils/auditLogger';
import { AuthorizationService } from '../services/AuthorizationService';
import { z } from 'zod';
import { format, toZonedTime } from 'date-fns-tz';

const authService = new AuthorizationService(prisma);

const TIMEZONE = 'Asia/Ho_Chi_Minh';

const createReportSchema = z.object({
  content: z.string().min(1, 'Content is required'),
});

export const createDailyReport = async (req: AuthorizedRequest, res: Response) => {
  try {
    const { authUser } = req;
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });

    const parsed = createReportSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { content } = parsed.data;

    // Determine current date in Asia/Ho_Chi_Minh
    const now = new Date();
    const zonedTime = toZonedTime(now, TIMEZONE);
    // Truncate to YYYY-MM-DD
    const dateStr = format(zonedTime, 'yyyy-MM-dd', { timeZone: TIMEZONE });
    const reportDate = new Date(`${dateStr}T00:00:00Z`);

    // Use upsert to allow one report per day, updating it if it already exists
    const report = await prisma.dailyReport.upsert({
      where: {
        userId_date: {
          userId: authUser.id,
          date: reportDate
        }
      },
      update: {
        content
      },
      create: {
        userId: authUser.id,
        organizationId: authUser.organizationId,
        date: reportDate,
        content
      }
    });

    // Nội dung báo cáo không vào nhật ký: chỉ ngày và độ dài
    logAuditEvent({ req, action: 'DAILY_REPORT_SAVE', resourceType: 'DailyReport', resourceId: report.id, metadata: { date: dateStr, length: content.length } });
    res.status(201).json({ data: report });
  } catch (err: any) {
    console.error('Error creating daily report:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getDailyReports = async (req: AuthorizedRequest, res: Response) => {
  try {
    const { authUser } = req;
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });

    // Optional ?date=YYYY-MM-DD (Vietnam calendar day, stored as that date at 00:00Z like createDailyReport).
    // Without it the list stays as before: newest first, every day in scope.
    const rawDate = req.query.date;
    let reportDate: Date | null = null;
    if (rawDate !== undefined) {
      const candidate = typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? new Date(`${rawDate}T00:00:00Z`) : null;
      if (!candidate || isNaN(candidate.getTime()) || candidate.toISOString().slice(0, 10) !== rawDate) {
        return res.status(400).json({ error: 'Tham số date không hợp lệ (YYYY-MM-DD)' });
      }
      reportDate = candidate;
    }

    // Scope check (always includes the caller's organizationId)
    const scope = await authService.resolveScope(authUser, 'report.view', 'DailyReport');

    const limit = Math.max(1, Math.min(parseInt(req.query.limit as string) || 100, 500));
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const skip = (page - 1) * limit;

    const reports = await prisma.dailyReport.findMany({
      where: reportDate ? { AND: [scope, { date: reportDate }] } : scope,
      orderBy: { date: 'desc' },
      take: limit,
      skip,
      include: {
        user: {
          select: { id: true, fullName: true, employeeCode: true, avatarUrl: true }
        }
      }
    });

    const sanitizedReports = reports.map(r => ({
      ...r,
      user: r.user ? {
        ...r.user,
        employeeCode: r.user.employeeCode ? r.user.employeeCode.toUpperCase() : null
      } : null
    }));

    res.json({ data: sanitizedReports });
  } catch (err: any) {
    console.error('Error getting daily reports:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
