import {
  getWeeklyAvailability,
  updateWeeklyAvailability,
  getWorkShifts,
  rescheduleWorkShift,
} from '../src/controllers/schedule';
import { requirePermission } from '../src/middleware/authorization';
import { PrismaClient } from '@prisma/client';

// Mock audit logger to avoid external DB writes during unit tests
jest.mock('../src/utils/auditLogger', () => ({
  logAuditEvent: jest.fn().mockResolvedValue(undefined),
}));

// Mock AuthorizationService for permission tests
const mockHasPermission = jest.fn();
jest.mock('../src/services/AuthorizationService', () => {
  return {
    AuthorizationService: jest.fn().mockImplementation(() => ({
      hasPermission: (...args: any[]) => mockHasPermission(...args),
    })),
  };
});

// Mock PrismaClient
jest.mock('@prisma/client', () => {
  const mPrisma = {
    user: {
      findFirst: jest.fn(),
    },
    weeklyAvailability: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    workShift: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
    $use: jest.fn(), // B255: db.ts registers its Server-Timing query count on the client
  };
  return {
    PrismaClient: jest.fn(() => mPrisma),
  };
});

describe('Schedule Management Controller & Permission Tests', () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: any;
  let prismaMock: any;

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock = new PrismaClient();
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    mockNext = jest.fn();
    mockReq = {
      authUser: {
        id: 'admin-user-1',
        organizationId: 'org-vietnam-1',
        role: 'ADMIN',
        roleId: 'role-admin-id',
      },
      params: {},
      query: {},
      body: {},
    };
  });

  describe('1. Permission Guard (requirePermission)', () => {
    it('should return 403 when auth context is missing', async () => {
      mockReq.authUser = undefined;
      const middleware = requirePermission('schedule.manage');
      await middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Forbidden: Missing full auth context' });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return 403 when user lacks schedule.manage permission', async () => {
      mockHasPermission.mockResolvedValueOnce(false);
      const middleware = requirePermission('schedule.manage');
      await middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Forbidden: Missing required permission' });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should call next() when user has schedule.manage permission', async () => {
      mockHasPermission.mockResolvedValueOnce(true);
      const middleware = requirePermission('schedule.manage');
      await middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });
  });

  describe('2. Cross-Organization Protection', () => {
    it('rescheduleWorkShift should return 404 when shift belongs to another organization', async () => {
      mockReq.params = { id: 'shift-from-other-org' };
      mockReq.body = {
        newStartTime: '2026-10-15T08:00:00.000Z',
        newEndTime: '2026-10-15T12:00:00.000Z',
      };

      // Shift is not found under authUser's organizationId
      prismaMock.workShift.findFirst.mockResolvedValueOnce(null);

      await rescheduleWorkShift(mockReq, mockRes);

      expect(prismaMock.workShift.findFirst).toHaveBeenCalledWith({
        where: {
          id: 'shift-from-other-org',
          organizationId: 'org-vietnam-1',
        },
        include: {
          user: { select: { id: true, username: true, fullName: true } },
        },
      });
      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Không tìm thấy ca làm việc trong tổ chức của bạn',
      });
    });

    it('getWeeklyAvailability should return 404 when target user belongs to another organization', async () => {
      mockReq.query = { userId: 'user-foreign-org' };
      prismaMock.user.findFirst.mockResolvedValueOnce(null);

      await getWeeklyAvailability(mockReq, mockRes);

      expect(prismaMock.user.findFirst).toHaveBeenCalledWith({
        where: {
          id: 'user-foreign-org',
          organizationId: 'org-vietnam-1',
        },
        select: { id: true, username: true, fullName: true },
      });
      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Không tìm thấy nhân viên trong tổ chức của bạn',
      });
    });
  });

  describe('3. Shift Conflict Detection (409 Conflict)', () => {
    it('rescheduleWorkShift should return 409 when the new time overlaps with an existing shift', async () => {
      mockReq.params = { id: 'shift-1' };
      mockReq.body = {
        newStartTime: '2026-10-15T09:00:00.000Z',
        newEndTime: '2026-10-15T11:00:00.000Z',
      };

      // Current shift exists
      prismaMock.workShift.findFirst.mockResolvedValueOnce({
        id: 'shift-1',
        userId: 'emp-1',
        organizationId: 'org-vietnam-1',
        title: 'Ca sáng',
        startTime: new Date('2026-10-15T07:00:00.000Z'),
        endTime: new Date('2026-10-15T09:00:00.000Z'),
        status: 'SCHEDULED',
      });

      // An overlapping shift is detected for the same employee via findMany
      prismaMock.workShift.findMany.mockResolvedValueOnce([
        {
          id: 'shift-2',
          userId: 'emp-1',
          organizationId: 'org-vietnam-1',
          title: 'Ca kiểm tra trạm BTS',
          startTime: new Date('2026-10-15T10:00:00.000Z'),
          endTime: new Date('2026-10-15T12:00:00.000Z'),
          status: 'SCHEDULED',
        },
      ]);

      await rescheduleWorkShift(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(409);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Khung giờ mới bị xung đột với ca làm việc khác của nhân sự này',
          conflicts: expect.any(Array),
        })
      );
      expect(prismaMock.workShift.update).not.toHaveBeenCalled();
    });
  });

  describe('4. Availability Verification (422 Unprocessable Entity)', () => {
    it('rescheduleWorkShift should return 422 when the new time falls outside employee weekly availability', async () => {
      mockReq.params = { id: 'shift-1' };
      // 2026-10-14 is Wednesday (Thứ 4 -> dayOfWeek = 3)
      // 03:00 UTC = 10:00 GMT+7 (minute 600) to 12:00 GMT+7 (minute 720)
      mockReq.body = {
        newStartTime: '2026-10-14T03:00:00.000Z',
        newEndTime: '2026-10-14T05:00:00.000Z',
      };

      prismaMock.workShift.findFirst.mockResolvedValueOnce({
        id: 'shift-1',
        userId: 'emp-1',
        organizationId: 'org-vietnam-1',
        title: 'Ca khảo sát mạng',
        startTime: new Date('2026-10-14T01:00:00.000Z'),
        endTime: new Date('2026-10-14T03:00:00.000Z'),
        status: 'SCHEDULED',
      });

      // No overlapping shifts
      prismaMock.workShift.findMany.mockResolvedValueOnce([]);

      // Employee registered availability on Wednesday from 07:00 to 09:00 (minute 420-540), but shift is 600-720
      prismaMock.weeklyAvailability.findMany.mockResolvedValueOnce([
        {
          id: 'avail-1',
          userId: 'emp-1',
          organizationId: 'org-vietnam-1',
          dayOfWeek: 3,
          startMinute: 420,
          endMinute: 540,
        },
      ]);

      await rescheduleWorkShift(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(422);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Ca mới nằm ngoài khung giờ sẵn sàng làm việc (Availability) của nhân sự',
        })
      );
      expect(prismaMock.workShift.update).not.toHaveBeenCalled();
    });

    it('rescheduleWorkShift should succeed when new shift fits inside employee registered availability', async () => {
      mockReq.params = { id: 'shift-1' };
      // 2026-10-14 02:00 UTC = 09:00 GMT+7 (minute 540) to 11:00 GMT+7 (minute 660), dayOfWeek = 3
      mockReq.body = {
        newStartTime: '2026-10-14T02:00:00.000Z',
        newEndTime: '2026-10-14T04:00:00.000Z',
        reason: 'Khách hàng yêu cầu dời lịch',
      };

      prismaMock.workShift.findFirst.mockResolvedValueOnce({
        id: 'shift-1',
        userId: 'emp-1',
        organizationId: 'org-vietnam-1',
        title: 'Ca khảo sát mạng',
        startTime: new Date('2026-10-14T00:00:00.000Z'),
        endTime: new Date('2026-10-14T02:00:00.000Z'),
        status: 'SCHEDULED',
      });

      // No overlapping shift
      prismaMock.workShift.findMany.mockResolvedValueOnce([]);

      // Employee is available on Wednesday (dayOfWeek = 3) from 08:00 to 12:00 (minute 480-720)
      // Slot 480 to 720 contains 540 to 660
      prismaMock.weeklyAvailability.findMany.mockResolvedValueOnce([
        {
          id: 'avail-1',
          userId: 'emp-1',
          organizationId: 'org-vietnam-1',
          dayOfWeek: 3,
          startMinute: 480,
          endMinute: 720,
        },
      ]);

      const updatedShift = {
        id: 'shift-1',
        userId: 'emp-1',
        organizationId: 'org-vietnam-1',
        startTime: new Date('2026-10-14T02:00:00.000Z'),
        endTime: new Date('2026-10-14T04:00:00.000Z'),
        status: 'SCHEDULED',
      };
      prismaMock.workShift.update.mockResolvedValueOnce(updatedShift);

      await rescheduleWorkShift(mockReq, mockRes);

      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Dời ca làm việc thành công',
          shift: updatedShift,
          availabilityChecked: true,
        })
      );
    });

    it('rescheduleWorkShift should succeed with availabilityChecked: false and warning if employee has not registered availability', async () => {
      mockReq.params = { id: 'shift-1' };
      mockReq.body = {
        newStartTime: '2026-10-14T02:00:00.000Z',
        newEndTime: '2026-10-14T04:00:00.000Z',
        reason: 'Dời ca khi nhân sự chưa đăng ký giờ rảnh',
      };

      prismaMock.workShift.findFirst.mockResolvedValueOnce({
        id: 'shift-1',
        userId: 'emp-unregistered',
        organizationId: 'org-vietnam-1',
        title: 'Ca kiểm tra',
        startTime: new Date('2026-10-14T00:00:00.000Z'),
        endTime: new Date('2026-10-14T02:00:00.000Z'),
        status: 'SCHEDULED',
      });

      prismaMock.workShift.findMany.mockResolvedValueOnce([]); // no overlap
      prismaMock.weeklyAvailability.findMany.mockResolvedValueOnce([]); // NO registered availability

      const updatedShift = {
        id: 'shift-1',
        userId: 'emp-unregistered',
        organizationId: 'org-vietnam-1',
        startTime: new Date('2026-10-14T02:00:00.000Z'),
        endTime: new Date('2026-10-14T04:00:00.000Z'),
        status: 'SCHEDULED',
      };
      prismaMock.workShift.update.mockResolvedValueOnce(updatedShift);

      await rescheduleWorkShift(mockReq, mockRes);

      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Dời ca làm việc thành công',
          shift: updatedShift,
          availabilityChecked: false,
          warning: 'Nhân viên chưa đăng ký giờ rảnh, hệ thống không kiểm tra được',
        })
      );
    });

    it('rescheduleWorkShift should succeed when shift matches exact availability boundaries (sát biên)', async () => {
      mockReq.params = { id: 'shift-1' };
      // 01:00 UTC = 08:00 GMT+7 (minute 480); 03:00 UTC = 10:00 GMT+7 (minute 600)
      mockReq.body = {
        newStartTime: '2026-10-14T01:00:00.000Z',
        newEndTime: '2026-10-14T03:00:00.000Z',
      };

      prismaMock.workShift.findFirst.mockResolvedValueOnce({
        id: 'shift-1',
        userId: 'emp-1',
        organizationId: 'org-vietnam-1',
        title: 'Ca kiểm tra biên',
        startTime: new Date('2026-10-14T00:00:00.000Z'),
        endTime: new Date('2026-10-14T01:00:00.000Z'),
        status: 'SCHEDULED',
      });

      prismaMock.workShift.findMany.mockResolvedValueOnce([]);
      prismaMock.weeklyAvailability.findMany.mockResolvedValueOnce([
        {
          id: 'avail-exact',
          userId: 'emp-1',
          organizationId: 'org-vietnam-1',
          dayOfWeek: 3, // Thứ 4
          startMinute: 480, // 08:00
          endMinute: 600, // 10:00
        },
      ]);

      const updatedShift = {
        id: 'shift-1',
        userId: 'emp-1',
        organizationId: 'org-vietnam-1',
        startTime: new Date('2026-10-14T01:00:00.000Z'),
        endTime: new Date('2026-10-14T03:00:00.000Z'),
        status: 'SCHEDULED',
      };
      prismaMock.workShift.update.mockResolvedValueOnce(updatedShift);

      await rescheduleWorkShift(mockReq, mockRes);

      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Dời ca làm việc thành công',
          shift: updatedShift,
          availabilityChecked: true,
        })
      );
    });

    it('rescheduleWorkShift across midnight should succeed when both days have matching availability', async () => {
      mockReq.params = { id: 'shift-midnight' };
      // 2026-10-13T16:00:00.000Z = 23:00 Thứ 3 GMT+7 (dayOfWeek 2, minute 1380..1440)
      // 2026-10-13T18:00:00.000Z = 01:00 Thứ 4 GMT+7 (dayOfWeek 3, minute 0..60)
      mockReq.body = {
        newStartTime: '2026-10-13T16:00:00.000Z',
        newEndTime: '2026-10-13T18:00:00.000Z',
      };

      prismaMock.workShift.findFirst.mockResolvedValueOnce({
        id: 'shift-midnight',
        userId: 'emp-night',
        organizationId: 'org-vietnam-1',
        title: 'Ca trực đêm',
        startTime: new Date('2026-10-13T14:00:00.000Z'),
        endTime: new Date('2026-10-13T16:00:00.000Z'),
        status: 'SCHEDULED',
      });

      prismaMock.workShift.findMany.mockResolvedValueOnce([]);
      prismaMock.weeklyAvailability.findMany.mockResolvedValueOnce([
        {
          id: 'avail-tue-night',
          userId: 'emp-night',
          organizationId: 'org-vietnam-1',
          dayOfWeek: 2, // Thứ 3
          startMinute: 1320, // 22:00
          endMinute: 1440, // 24:00
        },
        {
          id: 'avail-wed-morning',
          userId: 'emp-night',
          organizationId: 'org-vietnam-1',
          dayOfWeek: 3, // Thứ 4
          startMinute: 0, // 00:00
          endMinute: 120, // 02:00
        },
      ]);

      const updatedShift = {
        id: 'shift-midnight',
        userId: 'emp-night',
        organizationId: 'org-vietnam-1',
        startTime: new Date('2026-10-13T16:00:00.000Z'),
        endTime: new Date('2026-10-13T18:00:00.000Z'),
        status: 'SCHEDULED',
      };
      prismaMock.workShift.update.mockResolvedValueOnce(updatedShift);

      await rescheduleWorkShift(mockReq, mockRes);

      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Dời ca làm việc thành công',
          shift: updatedShift,
          availabilityChecked: true,
        })
      );
    });

    it('rescheduleWorkShift across midnight from Sunday to Monday should succeed when both days have matching coverage', async () => {
      mockReq.params = { id: 'shift-sun-mon' };
      // 2026-10-18T15:00:00.000Z = 22:00 Chủ nhật GMT+7 (dayOfWeek 7, minute 1320..1440)
      // 2026-10-18T19:00:00.000Z = 02:00 Thứ hai GMT+7 (dayOfWeek 1, minute 0..120)
      mockReq.body = {
        newStartTime: '2026-10-18T15:00:00.000Z',
        newEndTime: '2026-10-18T19:00:00.000Z',
      };

      prismaMock.workShift.findFirst.mockResolvedValueOnce({
        id: 'shift-sun-mon',
        userId: 'emp-weekend',
        organizationId: 'org-vietnam-1',
        title: 'Ca đêm cuối tuần',
        startTime: new Date('2026-10-18T10:00:00.000Z'),
        endTime: new Date('2026-10-18T14:00:00.000Z'),
        status: 'SCHEDULED',
      });

      prismaMock.workShift.findMany.mockResolvedValueOnce([]); // no conflict
      prismaMock.weeklyAvailability.findMany.mockResolvedValueOnce([
        {
          id: 'avail-sun-night',
          userId: 'emp-weekend',
          organizationId: 'org-vietnam-1',
          dayOfWeek: 7, // Chủ nhật
          startMinute: 1200, // 20:00
          endMinute: 1440, // 24:00
        },
        {
          id: 'avail-mon-morning',
          userId: 'emp-weekend',
          organizationId: 'org-vietnam-1',
          dayOfWeek: 1, // Thứ 2
          startMinute: 0, // 00:00
          endMinute: 180, // 03:00
        },
      ]);

      const updatedShift = {
        id: 'shift-sun-mon',
        userId: 'emp-weekend',
        organizationId: 'org-vietnam-1',
        startTime: new Date('2026-10-18T15:00:00.000Z'),
        endTime: new Date('2026-10-18T19:00:00.000Z'),
        status: 'SCHEDULED',
      };
      prismaMock.workShift.update.mockResolvedValueOnce(updatedShift);

      await rescheduleWorkShift(mockReq, mockRes);

      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Dời ca làm việc thành công',
          shift: updatedShift,
          availabilityChecked: true,
        })
      );
    });

    it('rescheduleWorkShift across midnight should return 422 if next day morning availability is missing', async () => {
      mockReq.params = { id: 'shift-midnight' };
      // 2026-10-13T16:00:00.000Z = 23:00 Thứ 3 GMT+7
      // 2026-10-13T18:00:00.000Z = 01:00 Thứ 4 GMT+7
      mockReq.body = {
        newStartTime: '2026-10-13T16:00:00.000Z',
        newEndTime: '2026-10-13T18:00:00.000Z',
      };

      prismaMock.workShift.findFirst.mockResolvedValueOnce({
        id: 'shift-midnight',
        userId: 'emp-night',
        organizationId: 'org-vietnam-1',
        title: 'Ca trực đêm',
        startTime: new Date('2026-10-13T14:00:00.000Z'),
        endTime: new Date('2026-10-13T16:00:00.000Z'),
        status: 'SCHEDULED',
      });

      prismaMock.workShift.findMany.mockResolvedValueOnce([]);
      // Chỉ có giờ rảnh tối thứ 3, KHÔNG có giờ rảnh sáng thứ 4
      prismaMock.weeklyAvailability.findMany.mockResolvedValueOnce([
        {
          id: 'avail-tue-night',
          userId: 'emp-night',
          organizationId: 'org-vietnam-1',
          dayOfWeek: 2, // Thứ 3
          startMinute: 1320,
          endMinute: 1440,
        },
      ]);

      await rescheduleWorkShift(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(422);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Ca mới qua nửa đêm nằm ngoài khung giờ sẵn sàng làm việc của nhân sự',
      });
    });

    it('rescheduleWorkShift ending exactly at 00:00 (midnight) should succeed even if next day has no availability', async () => {
      mockReq.params = { id: 'shift-exact-midnight' };
      // 2026-10-13T13:00:00.000Z = 20:00 Thứ 3 GMT+7 (minute 1200)
      // 2026-10-13T17:00:00.000Z = 00:00 Thứ 4 GMT+7 (minute 0)
      mockReq.body = {
        newStartTime: '2026-10-13T13:00:00.000Z',
        newEndTime: '2026-10-13T17:00:00.000Z',
      };

      prismaMock.workShift.findFirst.mockResolvedValueOnce({
        id: 'shift-exact-midnight',
        userId: 'emp-exact-midnight',
        organizationId: 'org-vietnam-1',
        title: 'Ca tối kết thúc đúng 00:00',
        startTime: new Date('2026-10-13T10:00:00.000Z'),
        endTime: new Date('2026-10-13T12:00:00.000Z'),
        status: 'SCHEDULED',
      });

      prismaMock.workShift.findMany.mockResolvedValueOnce([]);
      // Thứ 3 có khung giờ 1200..1440 (20:00..24:00). Thứ 4 KHÔNG có khung giờ rảnh nào
      prismaMock.weeklyAvailability.findMany.mockResolvedValueOnce([
        {
          id: 'avail-tue-evening',
          userId: 'emp-exact-midnight',
          organizationId: 'org-vietnam-1',
          dayOfWeek: 2, // Thứ 3
          startMinute: 1200,
          endMinute: 1440,
        },
      ]);

      const updatedShift = {
        id: 'shift-exact-midnight',
        userId: 'emp-exact-midnight',
        organizationId: 'org-vietnam-1',
        startTime: new Date('2026-10-13T13:00:00.000Z'),
        endTime: new Date('2026-10-13T17:00:00.000Z'),
        status: 'SCHEDULED',
      };
      prismaMock.workShift.update.mockResolvedValueOnce(updatedShift);

      await rescheduleWorkShift(mockReq, mockRes);

      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Dời ca làm việc thành công',
          shift: updatedShift,
          availabilityChecked: true,
        })
      );
    });
  });

  describe('5. Input Validation', () => {
    it('rescheduleWorkShift should reject invalid time when start >= end', async () => {
      mockReq.params = { id: 'shift-1' };
      mockReq.body = {
        newStartTime: '2026-10-14T10:00:00.000Z',
        newEndTime: '2026-10-14T09:00:00.000Z',
      };

      await rescheduleWorkShift(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Giờ bắt đầu mới phải trước giờ kết thúc mới',
      });
    });

    it('rescheduleWorkShift should reject shift longer than 24 hours', async () => {
      mockReq.params = { id: 'shift-1' };
      mockReq.body = {
        newStartTime: '2026-10-14T00:00:00.000Z',
        newEndTime: '2026-10-15T02:00:00.000Z', // 26 hours
      };

      await rescheduleWorkShift(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Thời lượng ca làm việc không được vượt quá 24 giờ',
      });
    });

    it('updateWeeklyAvailability should validate slot data format', async () => {
      mockReq.body = {
        userId: 'emp-1',
        slots: [
          { dayOfWeek: 8, startMinute: 100, endMinute: 200 }, // Invalid dayOfWeek
        ],
      };

      prismaMock.user.findFirst.mockResolvedValueOnce({
        id: 'emp-1',
        organizationId: 'org-vietnam-1',
      });

      await updateWeeklyAvailability(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'dayOfWeek phải là số nguyên từ 1 (Thứ 2) đến 7 (Chủ nhật)',
      });
    });
  });

  describe('6. Shift Conflict Detection in getWorkShifts', () => {
    it('getWorkShifts should flag conflicting shifts with hasConflict = true', async () => {
      mockReq.query = {
        from: '2026-10-14T00:00:00.000Z',
        to: '2026-10-14T23:59:59.000Z',
      };

      const s1 = {
        id: 'shift-1',
        userId: 'emp-1',
        organizationId: 'org-vietnam-1',
        startTime: new Date('2026-10-14T08:00:00.000Z'),
        endTime: new Date('2026-10-14T12:00:00.000Z'),
        status: 'SCHEDULED',
        user: { id: 'emp-1', username: 'van_a', fullName: 'Nguyen Van A' },
      };
      const s2 = {
        id: 'shift-2',
        userId: 'emp-1',
        organizationId: 'org-vietnam-1',
        startTime: new Date('2026-10-14T10:00:00.000Z'),
        endTime: new Date('2026-10-14T14:00:00.000Z'),
        status: 'SCHEDULED',
        user: { id: 'emp-1', username: 'van_a', fullName: 'Nguyen Van A' },
      };

      prismaMock.workShift.findMany.mockResolvedValueOnce([s1, s2]);

      await getWorkShifts(mockReq, mockRes);

      expect(mockRes.status).not.toHaveBeenCalled();
      const resData = mockRes.json.mock.calls[0][0];
      expect(resData.data).toHaveLength(2);
      expect(resData.data[0].hasConflict).toBe(true);
      expect(resData.data[1].hasConflict).toBe(true);
      expect(resData.conflictCount).toBe(2);
    });
  });
});
