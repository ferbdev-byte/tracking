import { createLeave, updateLeaveStatus, cancelLeave, getLeaves } from '../src/controllers/leave';
import { createDailyReport } from '../src/controllers/report';
import { PrismaClient } from '@prisma/client';

jest.mock('@prisma/client', () => {
  const mPrisma = {
    leaveRequest: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    dailyReport: {
      upsert: jest.fn(),
    },
    user: { findMany: jest.fn(), findUnique: jest.fn() },
    managerAssignment: { findMany: jest.fn() },
    auditLog: { create: jest.fn() },
    $use: jest.fn(), // B255: db.ts registers its Server-Timing query count on the client
    $executeRaw: jest.fn().mockResolvedValue(1), // B259: the per-person lock createLeave takes before its overlap check
  };
  (mPrisma as any).$transaction = jest.fn((fn: any) => fn(mPrisma)); // B259: the overlap check and the create share one transaction
  return {
    PrismaClient: jest.fn(() => mPrisma),
  };
});

jest.mock('../src/services/AuthorizationService', () => {
  const mResolveScope = jest.fn();
  const mCanAccessResource = jest.fn();
  return {
    AuthorizationService: jest.fn().mockImplementation(() => ({
      resolveScope: mResolveScope,
      canAccessResource: mCanAccessResource
    })),
    // Export them so tests can access them
    __mockResolveScope: mResolveScope,
    __mockCanAccessResource: mCanAccessResource
  };
});

jest.mock('../src/services/notification', () => ({ sendPushNotification: jest.fn().mockResolvedValue(undefined) }));

describe('Leave and Report Validation Logic', () => {
  let mockReq: any;
  let mockRes: any;
  let prismaMock: any;

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock = new PrismaClient();
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    mockReq = {
      authUser: {
        id: 'user-1',
        organizationId: 'org-1'
      },
      body: {}
    };
  });

  describe('LeaveRequest', () => {
    it('should reject if endDate < startDate', async () => {
      mockReq.body = {
        type: 'ANNUAL',
        startDate: '2026-10-15',
        endDate: '2026-10-14',
        reason: 'Vacation'
      };

      await createLeave(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'endDate must be greater than or equal to startDate' });
      expect(prismaMock.leaveRequest.create).not.toHaveBeenCalled();
    });

    it('should reject if overlapping with PENDING/APPROVED request', async () => {
      mockReq.body = {
        type: 'ANNUAL',
        startDate: '2026-10-15',
        endDate: '2026-10-16',
        reason: 'Vacation'
      };

      prismaMock.leaveRequest.findFirst.mockResolvedValueOnce({ id: 'existing-id' });

      await createLeave(mockReq, mockRes);

      expect(prismaMock.leaveRequest.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({
          userId: 'user-1',
          status: { in: ['PENDING', 'APPROVED'] }
        })
      }));
      expect(mockRes.status).toHaveBeenCalledWith(409); // conflict since 18ef57d5 (leave errors made visible)
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Leave request overlaps with an existing pending or approved request' });
      expect(prismaMock.leaveRequest.create).not.toHaveBeenCalled();
    });

    it('should create if dates are valid and no overlap', async () => {
      mockReq.body = {
        type: 'ANNUAL',
        startDate: '2026-10-15',
        endDate: '2026-10-16',
        reason: 'Vacation'
      };

      prismaMock.leaveRequest.findFirst.mockResolvedValueOnce(null);
      prismaMock.leaveRequest.create.mockResolvedValueOnce({ id: 'new-leave-id' });

      await createLeave(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(prismaMock.leaveRequest.create).toHaveBeenCalled();
    });

    it('B247b: an old app still sending ANNUAL is stored as OTHER; the other types are kept', async () => {
      for (const [sent, stored] of [['ANNUAL', 'OTHER'], ['SICK', 'SICK'], ['UNPAID', 'UNPAID'], ['OTHER', 'OTHER']]) {
        prismaMock.leaveRequest.create.mockClear();
        mockReq.body = { type: sent, startDate: '2026-10-15', endDate: '2026-10-16', reason: 'x' };
        prismaMock.leaveRequest.findFirst.mockResolvedValueOnce(null);
        prismaMock.leaveRequest.create.mockResolvedValueOnce({ id: 'l', userId: 'user-1', startDate: new Date('2026-10-15'), endDate: new Date('2026-10-16'), reason: 'x' });
        await createLeave(mockReq, mockRes);
        expect(prismaMock.leaveRequest.create).toHaveBeenCalledWith({ data: expect.objectContaining({ type: stored }) });
      }
    });

    // B247: self-approval and the push to managers
    it('records a new request as APPROVED and tells the requester and the managers in scope', async () => {
      const { sendPushNotification } = require('../src/services/notification');
      mockReq.authUser = { id: 'user-1', organizationId: 'org-1', departmentId: 'dept-1', teamId: null };
      mockReq.body = { type: 'ANNUAL', startDate: '2026-10-15', endDate: '2026-10-15', reason: 'Việc gia đình' };
      prismaMock.leaveRequest.findFirst.mockResolvedValueOnce(null);
      prismaMock.leaveRequest.create.mockImplementationOnce(async ({ data }: any) => ({ id: 'new-leave-id', ...data }));
      prismaMock.managerAssignment.findMany.mockResolvedValueOnce([{ userId: 'mgr-1' }]);
      prismaMock.user.findMany.mockResolvedValueOnce([{ id: 'mgr-1' }, { id: 'admin-1' }]);
      prismaMock.user.findUnique.mockResolvedValueOnce({ fullName: 'Nhân viên A' });

      await createLeave(mockReq, mockRes);
      await new Promise(r => setImmediate(r));

      expect(prismaMock.leaveRequest.create).toHaveBeenCalledWith({ data: expect.objectContaining({ status: 'APPROVED' }) });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(prismaMock.managerAssignment.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-1', OR: [{ departmentId: 'dept-1' }] } }));
      expect(prismaMock.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ organizationId: 'org-1', id: { not: 'user-1' } }) }));
      expect(sendPushNotification).toHaveBeenCalledWith('user-1', 'Đã ghi nghỉ ngày 15/10', 'Đã báo quản lý', expect.objectContaining({ leaveId: 'new-leave-id' }));
      for (const id of ['mgr-1', 'admin-1']) {
        expect(sendPushNotification).toHaveBeenCalledWith(id, 'Có người nghỉ', 'Nhân viên A nghỉ ngày 15/10 (Việc gia đình) - đã tự ghi', expect.objectContaining({ type: 'LEAVE_RECORDED' }));
      }
    });

    it('still answers 201 when the manager notice fails', async () => {
      mockReq.body = { type: 'SICK', startDate: '2026-10-15', endDate: '2026-10-16', reason: 'Ốm' };
      prismaMock.leaveRequest.findFirst.mockResolvedValueOnce(null);
      prismaMock.leaveRequest.create.mockResolvedValueOnce({ id: 'x', userId: 'user-1', startDate: new Date('2026-10-15'), endDate: new Date('2026-10-16'), reason: 'Ốm' });
      prismaMock.user.findMany.mockRejectedValueOnce(new Error('db down'));

      await createLeave(mockReq, mockRes);
      await new Promise(r => setImmediate(r));

      expect(mockRes.status).toHaveBeenCalledWith(201);
    });
  });

  describe('DailyReport', () => {
    it('should upsert report with date in Asia/Ho_Chi_Minh', async () => {
      mockReq.body = {
        content: 'Did some work'
      };

      prismaMock.dailyReport.upsert.mockResolvedValueOnce({ id: 'new-report' });

      await createDailyReport(mockReq, mockRes);

      expect(prismaMock.dailyReport.upsert).toHaveBeenCalled();
      const callArgs = prismaMock.dailyReport.upsert.mock.calls[0][0];
      expect(callArgs.where.userId_date.userId).toBe('user-1');
      const dateUsed = callArgs.where.userId_date.date;
      expect(dateUsed.toISOString()).toMatch(/T00:00:00\.000Z$/);
      expect(mockRes.status).toHaveBeenCalledWith(201);
    });
  });

  describe('getLeaves (Scope Enforcement)', () => {
    it('should call resolveScope and use it in findMany for EMPLOYEE', async () => {
      mockReq.authUser = { id: 'user-1', role: 'EMPLOYEE', organizationId: 'org-1' };
      const expectedScope = { AND: [{ organizationId: 'org-1' }, { userId: 'user-1' }] };
      const { __mockResolveScope } = require('../src/services/AuthorizationService');
      __mockResolveScope.mockResolvedValueOnce(expectedScope);
      prismaMock.leaveRequest.findMany = jest.fn().mockResolvedValueOnce([]);

      await getLeaves(mockReq, mockRes);

      expect(__mockResolveScope).toHaveBeenCalledWith(mockReq.authUser, 'leave.view', 'LeaveRequest');
      expect(prismaMock.leaveRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expectedScope
      }));
      expect(mockRes.json).toHaveBeenCalledWith({ data: [] });
    });

    it('should call resolveScope and use it in findMany for MANAGER', async () => {
      mockReq.authUser = { id: 'manager-1', role: 'MANAGER', organizationId: 'org-1' };
      const expectedScope = { AND: [{ organizationId: 'org-1' }, { OR: [{ userId: 'manager-1' }, { user: { departmentId: { in: ['dept-1'] } } }] }] };
      const { __mockResolveScope } = require('../src/services/AuthorizationService');
      __mockResolveScope.mockResolvedValueOnce(expectedScope);
      prismaMock.leaveRequest.findMany = jest.fn().mockResolvedValueOnce([]);

      await getLeaves(mockReq, mockRes);

      expect(__mockResolveScope).toHaveBeenCalledWith(mockReq.authUser, 'leave.view', 'LeaveRequest');
      expect(prismaMock.leaveRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expectedScope
      }));
      expect(mockRes.json).toHaveBeenCalledWith({ data: [] });
    });

    it('should call resolveScope and use it in findMany for ADMIN', async () => {
      mockReq.authUser = { id: 'admin-1', role: 'ADMIN', organizationId: 'org-1' };
      const expectedScope = { organizationId: 'org-1' };
      const { __mockResolveScope } = require('../src/services/AuthorizationService');
      __mockResolveScope.mockResolvedValueOnce(expectedScope);
      prismaMock.leaveRequest.findMany = jest.fn().mockResolvedValueOnce([]);

      await getLeaves(mockReq, mockRes);

      expect(__mockResolveScope).toHaveBeenCalledWith(mockReq.authUser, 'leave.view', 'LeaveRequest');
      expect(prismaMock.leaveRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expectedScope
      }));
      expect(mockRes.json).toHaveBeenCalledWith({ data: [] });
    });
  });

  describe('updateLeaveStatus', () => {
    beforeEach(() => {
      const { __mockCanAccessResource } = require('../src/services/AuthorizationService');
      __mockCanAccessResource.mockResolvedValue(true);
      mockReq.params = { id: 'leave-1' };
    });

    it('should reject if user tries to approve their own leave', async () => {
      mockReq.authUser.id = 'user-1';
      prismaMock.leaveRequest.findUnique.mockResolvedValueOnce({ id: 'leave-1', userId: 'user-1', status: 'PENDING' });

      await updateLeaveStatus(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Cannot approve or reject your own leave request' });
    });

    it('should reject if leave is not PENDING', async () => {
      mockReq.authUser.id = 'manager-1';
      mockReq.body = { status: 'APPROVED' };
      prismaMock.leaveRequest.findUnique.mockResolvedValueOnce({ id: 'leave-1', userId: 'user-1', status: 'APPROVED' });

      await updateLeaveStatus(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Can only update PENDING requests' });
    });

    it('B247: a manager may still reject an APPROVED (self-recorded) request, but not approve it again', async () => {
      mockReq.authUser.id = 'manager-1';
      mockReq.body = { status: 'REJECTED', rejectReason: 'Thiếu người' };
      prismaMock.leaveRequest.findUnique.mockResolvedValueOnce({ id: 'leave-1', userId: 'user-1', status: 'APPROVED' });
      prismaMock.leaveRequest.update.mockResolvedValueOnce({ id: 'leave-1', status: 'REJECTED' });

      await updateLeaveStatus(mockReq, mockRes);

      expect(mockRes.status).not.toHaveBeenCalledWith(400);
      expect(prismaMock.leaveRequest.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'REJECTED' }) }));
    });

    it('should reject if REJECTED without rejectReason', async () => {
      mockReq.authUser.id = 'manager-1';
      mockReq.body = { status: 'REJECTED' };
      prismaMock.leaveRequest.findUnique.mockResolvedValueOnce({ id: 'leave-1', userId: 'user-1', status: 'PENDING' });

      await updateLeaveStatus(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'rejectReason is required when rejecting' });
    });

    it('should allow REJECTED with rejectReason', async () => {
      mockReq.authUser.id = 'manager-1';
      mockReq.body = { status: 'REJECTED', rejectReason: 'Not allowed' };
      prismaMock.leaveRequest.findUnique.mockResolvedValueOnce({ id: 'leave-1', userId: 'user-1', status: 'PENDING' });
      prismaMock.leaveRequest.update.mockResolvedValueOnce({ id: 'leave-1', status: 'REJECTED' });

      await updateLeaveStatus(mockReq, mockRes);

      expect(mockRes.status).not.toHaveBeenCalledWith(400);
      expect(prismaMock.leaveRequest.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'REJECTED', rejectReason: 'Not allowed' })
      }));
    });
  });

  describe('cancelLeave', () => {
    beforeEach(() => {
      mockReq.params = { id: 'leave-1' };
    });

    it('should reject if user is not the creator', async () => {
      prismaMock.leaveRequest.findUnique.mockResolvedValueOnce({ id: 'leave-1', userId: 'user-2' });

      await cancelLeave(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'You can only cancel your own requests' });
    });

    it('should reject if status is not PENDING', async () => {
      prismaMock.leaveRequest.findUnique.mockResolvedValueOnce({ id: 'leave-1', userId: 'user-1', status: 'APPROVED' });

      await cancelLeave(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Can only cancel PENDING requests' });
    });

    it('should cancel if user is creator and status is PENDING', async () => {
      prismaMock.leaveRequest.findUnique.mockResolvedValueOnce({ id: 'leave-1', userId: 'user-1', status: 'PENDING' });
      prismaMock.leaveRequest.update.mockResolvedValueOnce({ id: 'leave-1', status: 'CANCELLED' });

      await cancelLeave(mockReq, mockRes);

      expect(prismaMock.leaveRequest.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'leave-1' },
        data: { status: 'CANCELLED' }
      }));
      expect(mockRes.json).toHaveBeenCalled();
    });
  });
});
