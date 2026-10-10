import { Request, Response } from 'express';
import { PrismaClient, LeaveStatus } from '@prisma/client';
import { AuthorizedRequest } from '../middleware/authorization';
import { AuthorizationService } from '../services/AuthorizationService';
import { z } from 'zod';
import { format, toZonedTime } from 'date-fns-tz';

const prisma = new PrismaClient();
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

    // Check overlaps for PENDING or APPROVED
    const overlaps = await prisma.leaveRequest.findFirst({
      where: {
        userId: authUser.id,
        status: { in: ['PENDING', 'APPROVED'] },
        AND: [
          { startDate: { lte: end } },
          { endDate: { gte: start } }
        ]
      }
    });

    if (overlaps) {
      return res.status(409).json({ error: 'Leave request overlaps with an existing pending or approved request' });
    }

    const leave = await prisma.leaveRequest.create({
      data: {
        userId: authUser.id,
        organizationId: authUser.organizationId,
        type,
        startDate: start,
        endDate: end,
        reason,
        status: 'PENDING'
      }
    });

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

    res.json({ data: leaves });
  } catch (err: any) {
    console.error('Error getting leaves:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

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

    if (leave.status !== 'PENDING') {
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
