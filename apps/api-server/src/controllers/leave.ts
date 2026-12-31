import { Request, Response } from 'express';
import { LeaveStatus } from '@prisma/client';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { AuthorizationService } from '../services/AuthorizationService';
import { logAuditEvent } from '../utils/auditLogger';
import { z } from 'zod';
import { format, toZonedTime } from 'date-fns-tz';

const authService = new AuthorizationService(prisma);

const TIMEZONE = 'Asia/Ho_Chi_Minh';

const createLeaveSchema = z.object({
  type: z.enum(['SICK', 'ANNUAL', 'UNPAID', 'OTHER']),
  startDate: z.string().refine(val => !isNaN(Date.parse(val)), 'Invalid start date format (YYYY-MM-DD)'),
  endDate: z.string().refine(val => !isNaN(Date.parse(val)), 'Invalid end date format (YYYY-MM-DD)'),
  reason: z.string().min(1, 'Reason is required')
});

export const createLeave = async (req: AuthorizedRequest, res: Response) => {
  try {
    const { authUser } = req;
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });

    const parsed = createLeaveSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { type, startDate, endDate, reason } = parsed.data;

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (end < start) {
      return res.status(400).json({ error: 'endDate must be greater than or equal to startDate' });
    }

    // B259 (C5): one person's sends are taken one at a time (lock per person, released at commit), so a send arriving at the same
    // moment sees the leave the first one wrote. No unique index: the real database may already hold old duplicates.
    const leave = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`leave:${authUser.organizationId}:${authUser.id}`}))`;
      // Check overlaps for PENDING or APPROVED
      const overlaps = await tx.leaveRequest.findFirst({
        where: {
          userId: authUser.id,
          status: { in: ['PENDING', 'APPROVED'] },
          AND: [
            { startDate: { lte: end } },
            { endDate: { gte: start } }
          ]
        }
      });
      if (overlaps) return null;

      // B247: a new request is recorded as approved at once; nobody has to press approve. Managers can still reject it.
      return tx.leaveRequest.create({
        data: {
          userId: authUser.id,
          organizationId: authUser.organizationId,
          // B247b: the company has no annual leave. Old apps still send ANNUAL; store it as OTHER (neutral: UNPAID would claim a pay effect nobody decided, ANNUAL would add rows for a leave that does not exist). The enum stays for old rows.
          type: type === 'ANNUAL' ? 'OTHER' : type,
          startDate: start,
          endDate: end,
          reason,
          status: 'APPROVED'
        }
      });
    });

    if (!leave) {
      return res.status(409).json({ error: 'Leave request overlaps with an existing pending or approved request' });
    }

    logAuditEvent({
      req,
      action: 'LEAVE_AUTO_APPROVE',
      resourceType: 'LeaveRequest',
      resourceId: leave.id,
      metadata: { rule: 'B247', leaveType: type }
    });
    notifyLeaveRecorded(leave, authUser);

    res.status(201).json({ data: leave });
  } catch (err: any) {
    console.error(`Error creating leave: ${err.message}, code: ${err.code}`, err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getLeaves = async (req: AuthorizedRequest, res: Response) => {
  try {
    const { authUser } = req;
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });

    // Enforce Scope using AuthorizationService
    // Only EMPLOYEE sees their own, MANAGER sees their assigned, ADMIN/SUPER_ADMIN sees all in org
    const scope = await authService.resolveScope(authUser, 'leave.view', 'LeaveRequest');

    const leaves = await prisma.leaveRequest.findMany({
      where: scope,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: { id: true, fullName: true, employeeCode: true, avatarUrl: true }
        }
      }
    });

    const sanitizedLeaves = leaves.map(l => ({
      ...l,
      user: l.user ? {
        ...l.user,
        employeeCode: l.user.employeeCode ? l.user.employeeCode.toUpperCase() : null
      } : null
    }));

    res.json({ data: sanitizedLeaves });
  } catch (err: any) {
    console.error('Error getting leaves:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Loaded on first use (like services/accounting/notify.ts): expo-server-sdk is ESM and must not load with this module.
const sendPushNotification = (...args: Parameters<typeof import('../services/notification').sendPushNotification>) =>
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require('../services/notification').sendPushNotification(...args) as Promise<void>;
const leaveDay = (d: Date) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' }).formatToParts(new Date(d)).map(x => [x.type, x.value])); return `${p.day}/${p.month}`; };
const leaveSpan = (l: { startDate: Date; endDate: Date }) => { const a = leaveDay(l.startDate), b = leaveDay(l.endDate); return a === b ? `ngày ${a}` : `${a}–${b}`; };
/** Tell the requester the decision (in-app + push). Never blocks the response. */
function notifyLeaveDecision(l: { id: string; userId: string; startDate: Date; endDate: Date }, status: string, reason?: string | null) {
  try {
    const ok = status === 'APPROVED';
    const span = l.startDate && l.endDate ? ` ${leaveSpan(l)}` : '';
    void sendPushNotification(l.userId, ok ? `Đơn nghỉ${span} đã được duyệt` : `Đơn nghỉ${span} bị từ chối`,
      ok ? 'Bấm để xem đơn nghỉ' : `Lý do: ${reason || 'không ghi'}`, { type: 'LEAVE_DECISION', leaveId: l.id }).catch(() => {});
  } catch { /* a notice must never fail the decision */ }
}

/** B247: tell the requester it is recorded and the managers in scope (ADMIN, SUPER_ADMIN, MANAGER of the person's department/team). Never blocks or fails the request. */
async function notifyLeaveRecorded(
  l: { id: string; userId: string; startDate: Date; endDate: Date; reason: string },
  who: { id: string; organizationId: string; departmentId?: string | null; teamId?: string | null }
) {
  try {
    const span = leaveSpan(l);
    void sendPushNotification(l.userId, `Đã ghi nghỉ ${span}`, 'Đã báo quản lý', { type: 'LEAVE_DECISION', leaveId: l.id }).catch(() => {});
    const scopeOr = [
      ...(who.departmentId ? [{ departmentId: who.departmentId }] : []),
      ...(who.teamId ? [{ teamId: who.teamId }] : [])
    ];
    const assigned = scopeOr.length
      ? await prisma.managerAssignment.findMany({ where: { organizationId: who.organizationId, OR: scopeOr }, select: { userId: true } })
      : [];
    const managers = await prisma.user.findMany({
      where: {
        organizationId: who.organizationId, isActive: true, id: { not: who.id },
        OR: [{ role: { in: ['ADMIN', 'SUPER_ADMIN'] } }, { role: 'MANAGER', id: { in: assigned.map(a => a.userId) } }]
      },
      select: { id: true }
    });
    const me = await prisma.user.findUnique({ where: { id: who.id }, select: { fullName: true } });
    const reason = l.reason.length > 60 ? `${l.reason.slice(0, 57)}...` : l.reason;
    const body = `${me?.fullName || 'Nhân viên'} nghỉ ${span} (${reason}) - đã tự ghi`;
    for (const m of managers) void sendPushNotification(m.id, 'Có người nghỉ', body, { type: 'LEAVE_RECORDED', leaveId: l.id }).catch(() => {});
  } catch { /* a notice must never fail the request */ }
}

export const updateLeaveStatus = async (req: AuthorizedRequest, res: Response) => {
  try {
    const { authUser } = req;
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });

    const { id } = req.params;
    const { status, rejectReason } = req.body;

    const leave = await prisma.leaveRequest.findUnique({ where: { id } });
    if (!leave) {
      return res.status(404).json({ error: 'Leave request not found' });
    }

    // Ensure it's in the user's scope
    const hasScope = await authService.canAccessResource(authUser, 'leave.approve', 'LeaveRequest', id);
    if (!hasScope) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    if (leave.userId === authUser.id) {
      return res.status(400).json({ error: 'Cannot approve or reject your own leave request' });
    }

    // B247: requests are recorded as APPROVED on creation, so a manager may still reject one (the exception path).
    if (leave.status !== 'PENDING' && !(leave.status === 'APPROVED' && status === 'REJECTED')) {
      return res.status(400).json({ error: 'Can only update PENDING requests' });
    }

    if (status === 'REJECTED' && !rejectReason) {
      return res.status(400).json({ error: 'rejectReason is required when rejecting' });
    }

    if (!['APPROVED', 'REJECTED'].includes(status)) {
       return res.status(400).json({ error: 'Invalid status' });
    }

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status,
        rejectReason: status === 'REJECTED' ? rejectReason : null
      }
    });

    logAuditEvent({
      req,
      action: status === 'APPROVED' ? 'LEAVE_APPROVE' : 'LEAVE_REJECT',
      resourceType: 'LeaveRequest',
      resourceId: id,
      metadata: {
        status,
        targetUserId: leave.userId,
        leaveType: leave.type,
        rejectReason: status === 'REJECTED' ? rejectReason : undefined
      }
    });

    notifyLeaveDecision(leave, status, status === 'REJECTED' ? rejectReason : null);
    res.json({ data: updated });
  } catch (err: any) {
    console.error('Error updating leave status:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const cancelLeave = async (req: AuthorizedRequest, res: Response) => {
  try {
    const { authUser } = req;
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });

    const { id } = req.params;

    const leave = await prisma.leaveRequest.findUnique({ where: { id } });
    if (!leave) {
      return res.status(404).json({ error: 'Leave request not found' });
    }

    if (leave.userId !== authUser.id) {
      return res.status(403).json({ error: 'You can only cancel your own requests' });
    }

    if (leave.status !== 'PENDING') {
      return res.status(400).json({ error: 'Can only cancel PENDING requests' });
    }

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: { status: 'CANCELLED' }
    });

    res.json({ data: updated });
  } catch (err: any) {
    console.error('Error cancelling leave:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const bulkUpdateLeaveStatus = async (req: AuthorizedRequest, res: Response) => {
  try {
    const { authUser } = req;
    if (!authUser) return res.status(401).json({ error: 'Unauthorized' });

    const hasPerm = await authService.hasPermission(authUser, 'leave.approve');
    if (!hasPerm) return res.status(403).json({ error: 'Forbidden' });

    const { ids, status, rejectReason } = req.body;

    // Validate inputs
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids must be a non-empty array' });
    }

    const cleanIds = ids.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
    if (cleanIds.length === 0) {
      return res.status(400).json({ error: 'ids must contain at least one valid string id' });
    }

    const uniqueIds = Array.from(new Set(cleanIds));
    if (uniqueIds.length > 50) {
      return res.status(400).json({ error: 'Maximum 50 leave requests can be processed at once' });
    }

    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Must be APPROVED or REJECTED' });
    }

    if (status === 'REJECTED' && (!rejectReason || typeof rejectReason !== 'string' || !rejectReason.trim())) {
      return res.status(400).json({ error: 'rejectReason is required when rejecting' });
    }

    // Reuse permission scope resolution (same scope logic as single leave approval)
    const scope = await authService.resolveScope(authUser, 'leave.approve', 'LeaveRequest');

    // 1 DB READ: Fetch matching leave requests within user's organization and manager scope
    const leavesInScope = await prisma.leaveRequest.findMany({
      where: {
        AND: [
          { id: { in: uniqueIds } },
          scope
        ]
      },
      select: {
        id: true,
        userId: true,
        status: true
      }
    });

    const leavesMap = new Map(leavesInScope.map(l => [l.id, l]));
    const errors: Array<{ id: string; reason: string }> = [];
    const candidateIds: string[] = [];

    // Evaluate each requested id against authorization & business constraints
    for (const id of uniqueIds) {
      const leave = leavesMap.get(id);
      if (!leave) {
        errors.push({ id, reason: 'Không tìm thấy hoặc không có quyền truy cập đơn này' });
        continue;
      }

      if (leave.userId === authUser.id) {
        errors.push({ id, reason: 'Không thể duyệt hoặc từ chối đơn xin phép của chính mình' });
        continue;
      }

      if (leave.status !== 'PENDING') {
        errors.push({ id, reason: 'Đơn không ở trạng thái chờ duyệt hoặc đã được xử lý trước đó' });
        continue;
      }

      candidateIds.push(id);
    }

    let successIds: string[] = [];

    if (candidateIds.length > 0) {
      // 1 DB WRITE: Atomic batch update enforcing PENDING status
      await prisma.leaveRequest.updateMany({
        where: {
          id: { in: candidateIds },
          status: 'PENDING'
        },
        data: {
          status: status as LeaveStatus,
          rejectReason: status === 'REJECTED' ? rejectReason.trim() : null
        }
      });

      // 1 DB RE-READ: Verify which records were actually updated to this status
      const actuallyUpdated = await prisma.leaveRequest.findMany({
        where: {
          id: { in: candidateIds },
          status: status as LeaveStatus
        },
        select: { id: true }
      });

      successIds = actuallyUpdated.map(l => l.id);
      try {
        const decided = await prisma.leaveRequest.findMany({ where: { id: { in: successIds } }, select: { id: true, userId: true, startDate: true, endDate: true } });
        for (const l of decided) notifyLeaveDecision(l, status, status === 'REJECTED' ? rejectReason.trim() : null);
      } catch { /* notices never fail the decision */ }
      const successSet = new Set(successIds);

      // Any candidate id not actually updated was handled concurrently by another admin
      for (const id of candidateIds) {
        if (!successSet.has(id)) {
          errors.push({ id, reason: 'Đơn đã được xử lý trước đó bởi quản trị viên khác' });
        }
      }

      // Record aggregated AuditLog if available
      try {
        await prisma.auditLog.create({
          data: {
            organizationId: authUser.organizationId,
            actorUserId: authUser.id,
            action: `LEAVE_BULK_${status}`,
            resourceType: 'LeaveRequest',
            metadata: JSON.stringify({ count: successIds.length, ids: successIds })
          }
        });
      } catch (auditErr) {
        console.warn('[audit] Failed to write AuditLog record:', auditErr);
      }
    }

    // Structured single-line log without sensitive personal details
    console.log(`[audit] bulk-leave-decision: actor=${authUser.id} org=${authUser.organizationId} action=${status} totalRequested=${uniqueIds.length} success=${successIds.length} failed=${errors.length}`);

    res.json({
      data: {
        successCount: successIds.length,
        failedCount: errors.length,
        successIds,
        errors
      }
    });
  } catch (err: any) {
    console.error('Error updating bulk leave status:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
