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
    }
  };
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
