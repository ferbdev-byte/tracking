import path from 'path';
import { PrismaClient, PayrollStatus, PayrollItemGroup } from '@prisma/client';
import { prisma } from '../db';
import { deliverPushNotification } from './notification';
import {
  uploadSalarySlipBuffer,
  getSalarySlipSignedUrl,
  deleteSalarySlipObject
} from '../utils/storage';

export function calculateEffectiveWorkDays(
  actualWorkDays: number | null | undefined,
  standardWorkDays: number | null | undefined,
  year?: number,
  month?: number
) {
  const std = (standardWorkDays != null && !isNaN(Number(standardWorkDays)))
    ? Number(standardWorkDays)
    : (year && month ? new Date(year, month, 0).getDate() - 2 : 26);

  const act = (actualWorkDays != null && !isNaN(Number(actualWorkDays)))
    ? Number(actualWorkDays)
    : null;

  if (act == null) {
    return {
      standardWorkDays: std,
      actualWorkDays: null,
      effectiveWorkDays: null,
      isOverStandard: false,
      overDays: 0
    };
  }

  const effective = Math.min(act, std);
  const isOver = act > std;
  const overDays = isOver ? Number((act - std).toFixed(2)) : 0;

  return {
    standardWorkDays: std,
    actualWorkDays: act,
    effectiveWorkDays: effective,
    isOverStandard: isOver,
    overDays
  };
}

export interface CreatePeriodDTO {
  month: number;
  year: number;
  name: string;
  note?: string;
}

export interface UpdatePeriodDTO {
  name?: string;
  note?: string;
}

export interface PayrollItemInput {
  group: 'INCOME' | 'OTHER' | 'DEDUCTION';
  name: string;
  amount: number | bigint;
  order?: number;
  note?: string;
}

export interface UpsertSlipDTO {
  userId: string;
  standardWorkDays?: number | null;
  actualWorkDays?: number | null;
  overtimeHours?: number | null;
  remainingAdvance?: number | bigint | null;
  note?: string | null;
  items: PayrollItemInput[];
}

export interface ImportTimesheetRowInput {
  employeeCode: string;
  fullName?: string;
  standardWorkDays?: number | null;
  actualWorkDays?: number | null;
  overtimeHours?: number | null;
  leaveDays?: number | null;
  leaveHours?: number | null;
}

export interface ImportTimesheetDTO {
  month: number;
  year: number;
  rows: ImportTimesheetRowInput[];
}

export interface SalaryItemInput {
  group: 'INCOME' | 'OTHER' | 'DEDUCTION';
  name: string;
  amount: number;
  order?: number;
  note?: string;
}

export interface SaveSalarySlipDTO {
  employeeCode: string;
  items?: SalaryItemInput[];
  totalIncome?: number;
  totalOther?: number;
  totalDeduction?: number;
  netSalary?: number;
  remainingAdvance?: number;
  standardWorkDays?: number | null;
  actualWorkDays?: number | null;
  leaveDays?: number | null;
  leaveHours?: number | null;
  overtimeHours?: number | null;
  note?: string | null;
}

export interface BatchSaveSalarySlipsDTO {
  slips: SaveSalarySlipDTO[];
}

export interface ImportTimesheetResult {
  periodId: string;
  periodName: string;
  month: number;
  year: number;
  isNewPeriod: boolean;
  totalRows: number;
  matchedCount: number;
  unmatchedCount: number;
  autoCalculatedCount: number;
  missingProfileCount: number;
  unmatchedRows: Array<{
    employeeCode: string;
    fullName?: string;
    reason: string;
  }>;
  missingProfileRows: Array<{
    employeeCode: string;
    fullName?: string;
  }>;
}

export interface SalaryProfileRowInput {
  userId?: string;
  employeeCode?: string;
  baseSalary: number;
  positionBonus?: number;
  responsibilityBonus?: number;
  note?: string | null;
}

export interface UpsertSalaryProfilesDTO {
  rows: SalaryProfileRowInput[];
}

export interface PreviewSalaryProfileRowInput {
  employeeCode: string;
  baseSalary?: any;
  positionBonus?: any;
  responsibilityBonus?: any;
  note?: string | null;
}

export interface PreviewSalaryProfilesResult {
  totalRows: number;
  validCount: number;
  errorCount: number;
  rows: Array<{
    rowNumber: number;
    employeeCode: string;
    fullName?: string;
    userId?: string;
    department?: string | null;
    position?: string | null;
    oldValues: {
      baseSalary: number;
      positionBonus: number;
      responsibilityBonus: number;
      note?: string | null;
    } | null;
    newValues: {
      baseSalary: number;
      positionBonus: number;
      responsibilityBonus: number;
      note?: string | null;
    };
    status: 'VALID' | 'EMPLOYEE_NOT_FOUND' | 'INVALID_NUMBER' | 'DUPLICATE_ROW';
    reason?: string | null;
  }>;
}

export interface ManualOverrideItemDTO {
  itemId: string;
  amount: number;
  overrideNote?: string;
}

export class PayrollService {
  private db: PrismaClient;

  constructor(dbClient?: PrismaClient) {
    this.db = dbClient || prisma;
  }

  /**
   * Tính các khoản lương tự động từ hồ sơ lương + ngày công.
   * TIỀN LƯƠNG = (lương cơ bản + thưởng công việc + lương trách nhiệm) × min(công thực tế, công chuẩn) / công chuẩn
   * Làm tròn VND cho từng khoản, tổng nhóm khớp chính xác 100% với tổng làm tròn.
   */
  public static calculateAutoSalaryItems(
    profile: {
      baseSalary: bigint | number;
      positionBonus: bigint | number;
      responsibilityBonus: bigint | number;
    },
    standardWorkDays: number,
    actualWorkDays: number
  ): Array<{ group: 'INCOME'; name: string; amount: bigint; order: number }> {
    if (!standardWorkDays || standardWorkDays <= 0) return [];
    const effectiveDays = Math.min(actualWorkDays, standardWorkDays);
    const baseSalary = Number(profile.baseSalary);
    const jobBonus = Number(profile.positionBonus);
    const respSalary = Number(profile.responsibilityBonus);

    const totalNominal = baseSalary + jobBonus + respSalary;
    const targetTotalIncome = Math.round((totalNominal / standardWorkDays) * effectiveDays);

    const rawItems: Array<{ name: string; nominal: number; order: number }> = [];
    if (baseSalary > 0 || (jobBonus === 0 && respSalary === 0)) {
      rawItems.push({ name: 'Lương cơ bản', nominal: baseSalary, order: 0 });
    }
    if (jobBonus > 0) {
      rawItems.push({ name: 'Thưởng công việc', nominal: jobBonus, order: 1 });
    }
    if (respSalary > 0) {
      rawItems.push({ name: 'Lương trách nhiệm', nominal: respSalary, order: 2 });
    }

    const autoItems: Array<{ group: 'INCOME'; name: string; amount: bigint; order: number }> = [];
    let allocatedSum = 0;
    for (let idx = 0; idx < rawItems.length; idx++) {
      const it = rawItems[idx];
      const isLast = idx === rawItems.length - 1;
      let amount: number;
      if (isLast) {
        amount = Math.max(0, targetTotalIncome - allocatedSum);
      } else {
        amount = Math.round((it.nominal / standardWorkDays) * effectiveDays);
        allocatedSum += amount;
      }
      autoItems.push({
        group: 'INCOME',
        name: it.name,
        amount: BigInt(amount),
        order: it.order
      });
    }

    return autoItems;
  }

  /**
   * Chuyển đổi dữ liệu phiếu lương chứa BigInt sang Number an toàn để trả JSON API
   */
  public serializeSlip(slip: any): any {
    if (!slip) return null;
    const year = slip.period?.year;
    const month = slip.period?.month;
    const workMetrics = calculateEffectiveWorkDays(slip.actualWorkDays, slip.standardWorkDays, year, month);

    return {
      id: slip.id,
      organizationId: slip.organizationId,
      periodId: slip.periodId,
      userId: slip.userId,
      status: slip.status,
      standardWorkDays: workMetrics.standardWorkDays,
      actualWorkDays: workMetrics.actualWorkDays,
      effectiveWorkDays: workMetrics.effectiveWorkDays,
      overDays: workMetrics.overDays,
      isOverStandard: workMetrics.isOverStandard,
      leaveDays: slip.leaveDays != null ? Number(slip.leaveDays) : 0,
      leaveHours: slip.leaveHours != null ? Number(slip.leaveHours) : 0,
      overtimeHours: slip.overtimeHours != null ? Number(slip.overtimeHours) : null,
      remainingAdvance: slip.remainingAdvance != null ? Number(slip.remainingAdvance) : 0,
      totalIncome: slip.totalIncome != null ? Number(slip.totalIncome) : 0,
      totalOther: slip.totalOther != null ? Number(slip.totalOther) : 0,
      totalDeduction: slip.totalDeduction != null ? Number(slip.totalDeduction) : 0,
      netSalary: slip.netSalary != null ? Number(slip.netSalary) : 0,
      note: slip.note || null,
      publishedAt: slip.publishedAt || null,
      publishedById: slip.publishedById || null,
      salaryStatus: slip.salaryStatus || 'DRAFT',
      salaryPublishedAt: slip.salaryPublishedAt || null,
      salaryPublishedById: slip.salaryPublishedById || null,
      salaryFileUrl: slip.salaryFileUrl || null,
      salaryFileType: slip.salaryFileType || null,
      hasSalaryFile: Boolean(slip.salaryFileUrl),
      revokedAt: slip.revokedAt || null,
      revokedById: slip.revokedById || null,
      createdAt: slip.createdAt,
      updatedAt: slip.updatedAt,
      user: slip.user
        ? {
            id: slip.user.id,
            fullName: slip.user.fullName,
            employeeCode: slip.user.employeeCode,
            department: slip.user.department,
            position: slip.user.position,
            avatarUrl: slip.user.avatarUrl
          }
        : undefined,
      period: slip.period
        ? {
            id: slip.period.id,
            name: slip.period.name,
            month: slip.period.month,
            year: slip.period.year,
            status: slip.period.status
          }
        : undefined,
      items: Array.isArray(slip.items)
        ? slip.items.map((item: any) => ({
            id: item.id,
            slipId: item.slipId,
            group: item.group,
            name: item.name,
            amount: item.amount != null ? Number(item.amount) : 0,
            order: item.order != null ? Number(item.order) : 0,
            note: item.note || null,
            isManualOverride: item.isManualOverride ?? false,
            overrideNote: item.overrideNote || null,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt
          }))
        : [],
      hasSalaryProfile: slip.hasSalaryProfile ?? false,
      autoCalculatedAt: slip.autoCalculatedAt || null
    };
  }

  /**
   * Chuyển đổi dữ liệu kỳ lương sang format chuẩn
   */
  public serializePeriod(period: any): any {
    if (!period) return null;
    return {
      id: period.id,
      organizationId: period.organizationId,
      name: period.name,
      month: period.month,
      year: period.year,
      status: period.status,
      salaryStatus: period.salaryStatus || 'DRAFT',
      salaryPublishedAt: period.salaryPublishedAt || null,
      salaryPublishedById: period.salaryPublishedById || null,
      note: period.note || null,
      createdById: period.createdById,
      publishedAt: period.publishedAt || null,
      publishedById: period.publishedById || null,
      revokedAt: period.revokedAt || null,
      revokedById: period.revokedById || null,
      createdAt: period.createdAt,
      updatedAt: period.updatedAt,
      creator: period.creator
        ? {
            id: period.creator.id,
            fullName: period.creator.fullName,
            username: period.creator.username
          }
        : undefined,
      publisher: period.publisher
        ? {
            id: period.publisher.id,
            fullName: period.publisher.fullName,
            username: period.publisher.username
          }
        : undefined,
      revoker: period.revoker
        ? {
            id: period.revoker.id,
            fullName: period.revoker.fullName,
            username: period.revoker.username
          }
        : undefined,
      slipCount: period._count?.slips ?? (period.slips ? period.slips.length : 0),
      slips: Array.isArray(period.slips) ? period.slips.map((s: any) => this.serializeSlip(s)) : undefined,
      statusHistories: Array.isArray(period.statusHistories)
        ? period.statusHistories.map((h: any) => ({
            id: h.id,
            fromStatus: h.fromStatus,
            toStatus: h.toStatus,
            actorId: h.actorId,
            reason: h.reason,
            createdAt: h.createdAt,
            actor: h.actor
              ? {
                  id: h.actor.id,
                  fullName: h.actor.fullName,
                  username: h.actor.username
                }
              : undefined
          }))
        : undefined
    };
  }

  /**
   * Tính toán tổng các nhóm và thực lãnh từ danh sách items
   */
  public calculateTotals(items: PayrollItemInput[]): {
    totalIncome: bigint;
    totalOther: bigint;
    totalDeduction: bigint;
    netSalary: bigint;
  } {
    let totalIncome = BigInt(0);
    let totalOther = BigInt(0);
    let totalDeduction = BigInt(0);

    for (const item of items) {
      const amt = BigInt(Math.floor(Number(item.amount)));
      if (amt < BigInt(0)) {
        throw new Error(`Số tiền của khoản '${item.name}' không được âm`);
      }

      if (item.group === 'INCOME') {
        totalIncome += amt;
      } else if (item.group === 'OTHER') {
        totalOther += amt;
      } else if (item.group === 'DEDUCTION') {
        totalDeduction += amt;
      } else {
        throw new Error(`Nhóm khoản mục '${item.group}' không hợp lệ`);
      }
    }

    const netSalary = totalIncome + totalOther - totalDeduction;

    return {
      totalIncome,
      totalOther,
      totalDeduction,
      netSalary
    };
  }

  // ==========================================
  // CÁC PHƯƠNG THỨC CHO ADMIN (SUPER_ADMIN)
  // ==========================================

  public async getPeriods(organizationId: string, filter?: { year?: number; status?: PayrollStatus }) {
    const where: any = { organizationId };
    if (filter?.year) where.year = filter.year;
    if (filter?.status) where.status = filter.status;

    const periods = await this.db.payrollPeriod.findMany({
      where,
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      include: {
        creator: { select: { id: true, fullName: true, username: true } },
        publisher: { select: { id: true, fullName: true, username: true } },
        revoker: { select: { id: true, fullName: true, username: true } },
        _count: { select: { slips: true } }
      }
    });

    return periods.map((p) => this.serializePeriod(p));
  }

  public async getPeriodById(organizationId: string, periodId: string) {
    const period = await this.db.payrollPeriod.findFirst({
      where: { id: periodId, organizationId },
      include: {
        creator: { select: { id: true, fullName: true, username: true } },
        publisher: { select: { id: true, fullName: true, username: true } },
        revoker: { select: { id: true, fullName: true, username: true } },
        statusHistories: {
          orderBy: { createdAt: 'desc' },
          include: { actor: { select: { id: true, fullName: true, username: true } } }
        },
        slips: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                employeeCode: true,
                department: true,
                position: true,
                avatarUrl: true
              }
            },
            items: { orderBy: { order: 'asc' } }
          },
          orderBy: { createdAt: 'asc' }
        }
      }
    });

    if (!period) return null;
    return this.serializePeriod(period);
  }

  public async createPeriod(organizationId: string, createdById: string, data: CreatePeriodDTO) {
    if (!data.month || data.month < 1 || data.month > 12) {
      throw new Error('Tháng không hợp lệ (phải từ 1 đến 12)');
    }
    if (!data.year || data.year < 2000 || data.year > 2100) {
      throw new Error('Năm không hợp lệ');
    }
    if (!data.name || data.name.trim().length === 0) {
      throw new Error('Tên kỳ lương không được để trống');
    }

    const existing = await this.db.payrollPeriod.findUnique({
      where: {
        organizationId_month_year: {
          organizationId,
          month: data.month,
          year: data.year
        }
      }
    });

    if (existing) {
      throw new Error(`Kỳ lương tháng ${data.month}/${data.year} đã tồn tại trong tổ chức`);
    }

    const period = await this.db.payrollPeriod.create({
      data: {
        organizationId,
        createdById,
        month: data.month,
        year: data.year,
        name: data.name.trim(),
        note: data.note?.trim() || null,
        status: 'DRAFT'
      },
      include: {
        creator: { select: { id: true, fullName: true, username: true } }
      }
    });

    return this.serializePeriod(period);
  }

  public async updatePeriod(organizationId: string, periodId: string, data: UpdatePeriodDTO) {
    const period = await this.db.payrollPeriod.findFirst({
      where: { id: periodId, organizationId }
    });

    if (!period) {
      throw new Error('Không tìm thấy kỳ lương');
    }

    if (period.status !== 'DRAFT') {
      throw new Error('Chỉ có thể chỉnh sửa kỳ lương khi ở trạng thái bản nháp (DRAFT)');
    }

    const updated = await this.db.payrollPeriod.update({
      where: { id: periodId },
      data: {
        name: data.name ? data.name.trim() : undefined,
        note: data.note !== undefined ? (data.note ? data.note.trim() : null) : undefined
      }
    });

    return this.serializePeriod(updated);
  }

  public async deletePeriod(organizationId: string, periodId: string) {
    const period = await this.db.payrollPeriod.findFirst({
      where: { id: periodId, organizationId }
    });

    if (!period) {
      throw new Error('Không tìm thấy kỳ lương');
    }

    if (period.status !== 'DRAFT') {
      throw new Error('Chỉ có thể xóa kỳ lương khi ở trạng thái bản nháp (DRAFT)');
    }

    await this.db.payrollPeriod.delete({
      where: { id: periodId }
    });

    return { success: true, deletedPeriodId: periodId };
  }

  public async upsertSlip(organizationId: string, periodId: string, data: UpsertSlipDTO) {
    const period = await this.db.payrollPeriod.findFirst({
      where: { id: periodId, organizationId }
    });

    if (!period) {
      throw new Error('Không tìm thấy kỳ lương');
    }

    if (period.status !== 'DRAFT') {
      throw new Error('Chỉ có thể thêm hoặc sửa phiếu lương khi kỳ lương ở trạng thái bản nháp (DRAFT)');
    }

    // Kiểm tra nhân viên nhận phiếu
    const targetUser = await this.db.user.findFirst({
      where: {
        id: data.userId,
        organizationId,
        isActive: true
      }
    });

    if (!targetUser) {
      throw new Error('Nhân viên không tồn tại, không thuộc cùng tổ chức hoặc đã bị vô hiệu hóa');
    }

    // Validate danh sách items
    if (!Array.isArray(data.items)) {
      throw new Error('Danh sách khoản mục (items) không hợp lệ');
    }

    if (data.items.length > 50) {
      throw new Error('Số lượng khoản mục không được vượt quá 50 dòng/phiếu');
    }

    for (const it of data.items) {
      if (!it.name || it.name.trim().length === 0 || it.name.trim().length > 100) {
        throw new Error('Tên khoản mục phải từ 1 đến 100 ký tự');
      }
      const numAmount = Number(it.amount);
      if (isNaN(numAmount) || !Number.isInteger(numAmount) || numAmount < 0) {
        throw new Error(`Số tiền '${it.name}' phải là số nguyên không âm (>= 0)`);
      }
      if (!['INCOME', 'OTHER', 'DEDUCTION'].includes(it.group)) {
        throw new Error(`Nhóm khoản mục '${it.group}' không hợp lệ (chỉ chấp nhận INCOME, OTHER, DEDUCTION)`);
      }
    }

    // Server tính toán tổng các nhóm và thực lãnh
    const totals = this.calculateTotals(data.items);

    const remainingAdvanceBigInt =
      data.remainingAdvance != null ? BigInt(Math.max(0, Math.floor(Number(data.remainingAdvance)))) : BigInt(0);

    // Lưu vào database trong transaction để đảm bảo atomic
    const slip = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PayrollPeriod" WHERE id = ${periodId} AND "organizationId" = ${organizationId} FOR UPDATE`;
      // Tìm xem đã có phiếu của nhân viên trong kỳ chưa
      const existingSlip = await tx.payrollSlip.findUnique({
        where: {
          periodId_userId: {
            periodId,
            userId: data.userId
          }
        }
      });

      if (existingSlip?.salaryStatus === 'PUBLISHED') throw new Error('Phiếu đã phát hành; không được ghi đè số tiền.');
      let currentSlipId: string;

      if (existingSlip) {
        currentSlipId = existingSlip.id;
        // Xóa sạch items cũ rồi tạo lại
        await tx.payrollItem.deleteMany({
          where: { slipId: currentSlipId }
        });

        await tx.payrollSlip.update({
          where: { id: currentSlipId },
          data: {
            standardWorkDays: data.standardWorkDays != null ? Number(data.standardWorkDays) : null,
            actualWorkDays: data.actualWorkDays != null ? Number(data.actualWorkDays) : null,
            overtimeHours: data.overtimeHours != null ? Number(data.overtimeHours) : null,
            remainingAdvance: remainingAdvanceBigInt,
            totalIncome: totals.totalIncome,
            totalOther: totals.totalOther,
            totalDeduction: totals.totalDeduction,
            netSalary: totals.netSalary,
            note: data.note ? data.note.trim() : null
          }
        });
      } else {
        const created = await tx.payrollSlip.create({
          data: {
            organizationId,
            periodId,
            userId: data.userId,
            status: 'DRAFT',
            standardWorkDays: data.standardWorkDays != null ? Number(data.standardWorkDays) : null,
            actualWorkDays: data.actualWorkDays != null ? Number(data.actualWorkDays) : null,
            overtimeHours: data.overtimeHours != null ? Number(data.overtimeHours) : null,
            remainingAdvance: remainingAdvanceBigInt,
            totalIncome: totals.totalIncome,
            totalOther: totals.totalOther,
            totalDeduction: totals.totalDeduction,
            netSalary: totals.netSalary,
            note: data.note ? data.note.trim() : null
          }
        });
        currentSlipId = created.id;
      }

      // Tạo các items mới
      if (data.items.length > 0) {
        await tx.payrollItem.createMany({
          data: data.items.map((it, idx) => ({
            slipId: currentSlipId,
            group: it.group as PayrollItemGroup,
            name: it.name.trim(),
            amount: BigInt(Math.floor(Number(it.amount))),
            order: it.order != null ? it.order : idx,
            note: it.note ? it.note.trim() : null
          }))
        });
      }

      return tx.payrollSlip.findUnique({
        where: { id: currentSlipId },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              employeeCode: true,
              department: true,
              position: true,
              avatarUrl: true
            }
          },
          items: { orderBy: { order: 'asc' } }
        }
      });
    });

    return this.serializeSlip(slip);
  }

  public async getSlipById(organizationId: string, slipId: string) {
    const slip = await this.db.payrollSlip.findFirst({
      where: { id: slipId, organizationId },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            employeeCode: true,
            department: true,
            position: true,
            avatarUrl: true
          }
        },
        period: {
          select: {
            id: true,
            name: true,
            month: true,
            year: true,
            status: true
          }
        },
        items: { orderBy: { order: 'asc' } }
      }
    });

    if (!slip) return null;
    return this.serializeSlip(slip);
  }

  public async deleteSlip(organizationId: string, slipId: string) {
    const slip = await this.db.payrollSlip.findFirst({
      where: { id: slipId, organizationId },
      include: { period: true }
    });

    if (!slip) {
      throw new Error('Không tìm thấy phiếu lương');
    }

    if (slip.period.status !== 'DRAFT') {
      throw new Error('Chỉ có thể xóa phiếu lương khi kỳ lương ở trạng thái bản nháp (DRAFT)');
    }

    await this.db.payrollSlip.delete({
      where: { id: slipId }
    });

    return { success: true, deletedSlipId: slipId };
  }

  /**
   * Phát kỳ công: DRAFT -> PUBLISHED
   * Kiểm tra điều kiện:
   * 1. Không phát kỳ rỗng
   */
  public async publishPeriod(organizationId: string, periodId: string, publishedById: string) {
    const result = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PayrollPeriod" WHERE id = ${periodId} AND "organizationId" = ${organizationId} FOR UPDATE`;
      const period = await tx.payrollPeriod.findFirst({
        where: { id: periodId, organizationId },
        include: {
          slips: {
            include: {
              items: true,
              user: { select: { id: true, fullName: true, employeeCode: true } }
            }
          }
        }
      });

      if (!period) {
        throw new Error('Không tìm thấy kỳ công');
      }

      if (period.status === 'PUBLISHED') {
        throw new Error('Kỳ công này đã được phát hành trước đó');
      }

      if (period.status !== 'DRAFT') {
        throw new Error('Chỉ có thể phát hành kỳ công từ trạng thái bản nháp (DRAFT). Nếu đã thu hồi, hãy mở lại bản nháp trước.');
      }

      if (period.slips.length === 0) {
        throw new Error('Không thể phát hành kỳ công chưa có bảng công của nhân viên nào');
      }

      // Cập nhật trạng thái từng phiếu sang PUBLISHED
      for (const slip of period.slips) {
        await tx.payrollSlip.update({
          where: { id: slip.id },
          data: {
            status: 'PUBLISHED',
            publishedAt: new Date(),
            publishedById
          }
        });
      }

      // Cập nhật trạng thái kỳ công
      const now = new Date();
      await tx.payrollPeriod.update({
        where: { id: periodId },
        data: {
          status: 'PUBLISHED',
          publishedAt: now,
          publishedById,
          revokedAt: null,
          revokedById: null
        }
      });

      // Lưu lịch sử trạng thái
      await tx.payrollStatusHistory.create({
        data: {
          periodId,
          fromStatus: period.status,
          toStatus: 'PUBLISHED',
          actorId: publishedById,
          reason: 'Phát hành bảng công cho nhân viên'
        }
      });

      await tx.notification.createMany({ data: period.slips.filter(s => s.userId).map(s => ({
        userId: s.userId!, organizationId, type: 'PAYROLL', title: 'Bảng công đã có',
        body: `Bảng công tháng ${period.month}/${period.year} đã có`, isRead: false
      })) });

      return {
        success: true,
        periodId,
        status: 'PUBLISHED',
        periodMonth: period.month,
        periodYear: period.year,
        publishedSlipCount: period.slips.length,
        slips: period.slips.map((s) => ({ id: s.id, userId: s.userId }))
      };
    });

    // 2. Sau khi transaction phát hành thành công: Gửi thông báo cho từng nhân viên có phiếu
    // Thông báo trong app đã lưu cùng giao dịch; lỗi push không rollback phát hành.
    const notifyTitle = 'Bảng công đã có';
    const notifyBody = `Bảng công tháng ${result.periodMonth}/${result.periodYear} đã có`;

    (async () => {
      for (const slip of result.slips) {
        try {
          await deliverPushNotification(slip.userId, notifyTitle, notifyBody, {
            type: 'PAYROLL',
            periodId: result.periodId,
            slipId: slip.id,
            month: result.periodMonth,
            year: result.periodYear
          });
        } catch (pushErr) {
          console.error(`[payroll] Không thể gửi thông báo phát hành bảng công tới user ${slip.userId}:`, pushErr);
        }
      }
    })().catch((err) => {
      console.error('[payroll] Lỗi trong tiến trình gửi thông báo bảng công:', err);
    });

    return {
      success: true,
      periodId: result.periodId,
      status: 'PUBLISHED',
      publishedSlipCount: result.publishedSlipCount
    };
  }

  /**
   * Thu hồi kỳ lương: PUBLISHED -> REVOKED
   * Bắt buộc có lý do (reason)
   */
  public async revokePeriod(organizationId: string, periodId: string, revokedById: string, reason: string) {
    if (!reason || reason.trim().length < 3 || reason.trim().length > 500) {
      throw new Error('Lý do thu hồi là bắt buộc và phải có độ dài từ 3 đến 500 ký tự');
    }

    return this.db.$transaction(async (tx) => {
      const period = await tx.payrollPeriod.findFirst({
        where: { id: periodId, organizationId }
      });

      if (!period) {
        throw new Error('Không tìm thấy kỳ lương');
      }

      if (period.status !== 'PUBLISHED') {
        throw new Error('Chỉ có thể thu hồi kỳ lương đang ở trạng thái đã phát hành (PUBLISHED)');
      }

      const now = new Date();

      // Cập nhật kỳ lương
      await tx.payrollPeriod.update({
        where: { id: periodId },
        data: {
          status: 'REVOKED',
          revokedAt: now,
          revokedById
        }
      });

      // Cập nhật toàn bộ phiếu con sang REVOKED
      await tx.payrollSlip.updateMany({
        where: { periodId },
        data: {
          status: 'REVOKED',
          revokedAt: now,
          revokedById
        }
      });

      // Ghi lịch sử trạng thái kèm lý do
      await tx.payrollStatusHistory.create({
        data: {
          periodId,
          fromStatus: 'PUBLISHED',
          toStatus: 'REVOKED',
          actorId: revokedById,
          reason: reason.trim()
        }
      });

      return {
        success: true,
        periodId,
        status: 'REVOKED',
        reason: reason.trim()
      };
    });
  }

  /**
   * Mở lại kỳ lương thành bản nháp: REVOKED -> DRAFT
   */
  public async reopenPeriod(organizationId: string, periodId: string, actorId: string, reason?: string) {
    return this.db.$transaction(async (tx) => {
      const period = await tx.payrollPeriod.findFirst({
        where: { id: periodId, organizationId }
      });

      if (!period) {
        throw new Error('Không tìm thấy kỳ lương');
      }

      if (period.status !== 'REVOKED') {
        throw new Error('Chỉ có thể mở lại bản nháp đối với kỳ lương đang ở trạng thái đã thu hồi (REVOKED)');
      }

      await tx.payrollPeriod.update({
        where: { id: periodId },
        data: {
          status: 'DRAFT'
        }
      });

      await tx.payrollSlip.updateMany({
        where: { periodId },
        data: {
          status: 'DRAFT'
        }
      });

      await tx.payrollStatusHistory.create({
        data: {
          periodId,
          fromStatus: 'REVOKED',
          toStatus: 'DRAFT',
          actorId,
          reason: reason ? reason.trim() : 'Mở lại bản nháp để điều chỉnh số liệu'
        }
      });

      return {
        success: true,
        periodId,
        status: 'DRAFT'
      };
    });
  }

  // ==========================================
  // CÁC PHƯƠNG THỨC CHO NHÂN VIÊN (MOBILE)
  // ==========================================

  /**
   * Nhân viên lấy danh sách phiếu lương của CHÍNH MÌNH
   * CHỈ trả về khi slip.status = 'PUBLISHED' VÀ period.status = 'PUBLISHED'
   */
  public async getMySlips(organizationId: string, userId: string) {
    const slips = await this.db.payrollSlip.findMany({
      where: {
        organizationId,
        userId,
        status: 'PUBLISHED',
        period: {
          status: 'PUBLISHED'
        }
      },
      include: {
        period: {
          select: {
            id: true,
            name: true,
            month: true,
            year: true,
            status: true
          }
        }
      },
      orderBy: [{ period: { year: 'desc' } }, { period: { month: 'desc' } }]
    });

    return slips.map((s) => {
      const workMetrics = calculateEffectiveWorkDays(
        s.actualWorkDays,
        s.standardWorkDays,
        s.period.year,
        s.period.month
      );
      return {
        id: s.id,
        periodId: s.periodId,
        periodName: s.period.name,
        month: s.period.month,
        year: s.period.year,
        standardWorkDays: workMetrics.standardWorkDays,
        actualWorkDays: workMetrics.actualWorkDays,
        effectiveWorkDays: workMetrics.effectiveWorkDays,
        overDays: workMetrics.overDays,
        isOverStandard: workMetrics.isOverStandard,
        leaveDays: s.leaveDays != null ? Number(s.leaveDays) : 0,
        leaveHours: s.leaveHours != null ? Number(s.leaveHours) : 0,
        overtimeHours: s.overtimeHours != null ? Number(s.overtimeHours) : null,
        note: s.note || null,
        status: s.status,
        publishedAt: s.publishedAt
      };
    });
  }

  /**
   * Nhân viên xem chi tiết 1 bảng công của CHÍNH MÌNH
   * Không trả trường tiền, chỉ trả thông tin công, nghỉ, tăng ca, ghi chú
   * Nếu không tìm thấy hoặc chưa PUBLISHED: trả về null (Controller trả 404)
   */
  public async getMySlipDetail(organizationId: string, userId: string, slipId: string) {
    const slip = await this.db.payrollSlip.findFirst({
      where: {
        id: slipId,
        userId,
        organizationId,
        status: 'PUBLISHED',
        period: {
          status: 'PUBLISHED'
        }
      },
      include: {
        period: {
          select: {
            id: true,
            name: true,
            month: true,
            year: true,
            status: true
          }
        }
      }
    });

    if (!slip) return null;

    const workMetrics = calculateEffectiveWorkDays(
      slip.actualWorkDays,
      slip.standardWorkDays,
      slip.period.year,
      slip.period.month
    );

    return {
      id: slip.id,
      organizationId: slip.organizationId,
      periodId: slip.periodId,
      periodName: slip.period.name,
      month: slip.period.month,
      year: slip.period.year,
      status: slip.status,
      standardWorkDays: workMetrics.standardWorkDays,
      actualWorkDays: workMetrics.actualWorkDays,
      effectiveWorkDays: workMetrics.effectiveWorkDays,
      overDays: workMetrics.overDays,
      isOverStandard: workMetrics.isOverStandard,
      leaveDays: slip.leaveDays != null ? Number(slip.leaveDays) : 0,
      leaveHours: slip.leaveHours != null ? Number(slip.leaveHours) : 0,
      overtimeHours: slip.overtimeHours != null ? Number(slip.overtimeHours) : null,
      note: slip.note || null,
      publishedAt: slip.publishedAt || null,
      createdAt: slip.createdAt,
      updatedAt: slip.updatedAt,
      period: {
        id: slip.period.id,
        name: slip.period.name,
        month: slip.period.month,
        year: slip.period.year,
        status: slip.period.status
      }
    };
  }

  /**
   * Nhập bảng chấm công từ Excel cho kỳ lương
   * - Tự tạo kỳ DRAFT nếu chưa có
   * - Khớp nhân viên theo employeeCode trong cùng organizationId và isActive = true
   * - CHỈ cập nhật 3 trường: standardWorkDays, actualWorkDays, overtimeHours
   * - Không đụng đến các khoản tiền / items
   * - Từ chối nếu kỳ lương không ở trạng thái DRAFT
   */
  async importTimesheet(
    organizationId: string,
    authUserId: string,
    dto: ImportTimesheetDTO
  ): Promise<ImportTimesheetResult> {
    const { month, year, rows } = dto;

    if (!month || month < 1 || month > 12) {
      throw new Error('Tháng không hợp lệ (phải từ 1 đến 12)');
    }
    if (!year || year < 2000 || year > 2100) {
      throw new Error('Năm không hợp lệ (2000 - 2100)');
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error('Danh sách dòng chấm công không được để trống');
    }
    if (rows.length > 500) {
      throw new Error('Tối đa 500 dòng mỗi lần nhập');
    }

    return await this.db.$transaction(async (tx) => {
      // 1. Tìm hoặc tạo kỳ lương
      let period = await tx.payrollPeriod.findUnique({
        where: {
          organizationId_month_year: {
            organizationId,
            month,
            year
          }
        }
      });

      let isNewPeriod = false;
      if (!period) {
        period = await tx.payrollPeriod.create({
          data: {
            organizationId,
            month,
            year,
            name: `Bảng công Tháng ${month}/${year}`,
            status: 'DRAFT',
            createdById: authUserId
          }
        });
        isNewPeriod = true;
      } else {
        if (period.status !== 'DRAFT') {
          throw new Error(
            `Kỳ công Tháng ${month}/${year} hiện đang ở trạng thái '${period.status}', chỉ có thể nhập chấm công khi kỳ công ở trạng thái Bản nháp (DRAFT)`
          );
        }
      }

      await tx.$queryRaw`SELECT id FROM "PayrollPeriod" WHERE id = ${period.id} AND "organizationId" = ${organizationId} FOR UPDATE`;
      // 2. Lấy danh sách nhân viên active trong organization có employeeCode
      const activeUsers = await tx.user.findMany({
        where: {
          organizationId,
          isActive: true,
          employeeCode: { not: null }
        },
        select: {
          id: true,
          employeeCode: true,
          fullName: true
        }
      });

      const userMap = new Map<string, { id: string; fullName: string | null }>();
      for (const u of activeUsers) {
        if (u.employeeCode) {
          userMap.set(u.employeeCode.trim().toUpperCase(), {
            id: u.id,
            fullName: u.fullName
          });
        }
      }

      // 3. Xử lý từng dòng chấm công
      let matchedCount = 0;
      let autoCalculatedCount = 0;
      const unmatchedRows: Array<{ employeeCode: string; fullName?: string; reason: string }> = [];
      const missingProfileRows: Array<{ employeeCode: string; fullName?: string }> = [];

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row.employeeCode || typeof row.employeeCode !== 'string' || !row.employeeCode.trim()) {
          unmatchedRows.push({
            employeeCode: row.employeeCode || `Dòng ${i + 1}`,
            fullName: row.fullName,
            reason: 'Thiếu mã nhân viên (employeeCode)'
          });
          continue;
        }

        const cleanCode = row.employeeCode.trim().toUpperCase();
        const matchedUser = userMap.get(cleanCode);

        if (!matchedUser) {
          unmatchedRows.push({
            employeeCode: row.employeeCode,
            fullName: row.fullName,
            reason: 'Không tìm thấy tài khoản nhân viên đang hoạt động với mã này'
          });
          continue;
        }

        // Validate chi tiết CHỈ cho dòng khớp user trong DB
        if (row.standardWorkDays != null) {
          const sw = Number(row.standardWorkDays);
          if (isNaN(sw) || sw < 0 || sw > 31) {
            throw new Error(`Dòng ${i + 1} (${row.employeeCode}): Công chuẩn không hợp lệ (0 - 31)`);
          }
        }
        if (row.actualWorkDays != null) {
          const aw = Number(row.actualWorkDays);
          if (isNaN(aw) || aw < 0 || aw > 62) {
            throw new Error(`Dòng ${i + 1} (${row.employeeCode}): Công thực tế không hợp lệ (0 - 62)`);
          }
        }
        if (row.overtimeHours != null) {
          const ot = Number(row.overtimeHours);
          if (isNaN(ot) || ot < 0 || ot > 400) {
            throw new Error(`Dòng ${i + 1} (${row.employeeCode}): Giờ tăng ca không hợp lệ (0 - 400)`);
          }
        }
        if (row.leaveDays != null) {
          const ld = Number(row.leaveDays);
          if (isNaN(ld) || ld < 0 || ld > 31) {
            throw new Error(`Dòng ${i + 1} (${row.employeeCode}): Số ngày nghỉ không hợp lệ (0 - 31)`);
          }
        }
        if (row.leaveHours != null) {
          const lh = Number(row.leaveHours);
          if (isNaN(lh) || lh < 0 || lh > 400) {
            throw new Error(`Dòng ${i + 1} (${row.employeeCode}): Số giờ nghỉ không hợp lệ (0 - 400)`);
          }
        }

        const standardWorkDays = row.standardWorkDays != null ? Number(row.standardWorkDays) : null;
        const actualWorkDays = row.actualWorkDays != null ? Number(row.actualWorkDays) : null;
        const overtimeHours = row.overtimeHours != null ? Number(row.overtimeHours) : null;
        const leaveDays = row.leaveDays != null
          ? Number(row.leaveDays)
          : (standardWorkDays != null && actualWorkDays != null ? Math.max(0, standardWorkDays - actualWorkDays) : 0);
        const leaveHours = row.leaveHours != null
          ? Number(row.leaveHours)
          : (leaveDays * 8);

        const existingSlip = await tx.payrollSlip.findUnique({
          where: {
            periodId_userId: {
              periodId: period.id,
              userId: matchedUser.id
            }
          },
          include: { items: true }
        });

        if (existingSlip?.salaryStatus === 'PUBLISHED') { unmatchedRows.push({ employeeCode: row.employeeCode, fullName: row.fullName, reason: 'Phiếu đã phát hành, giữ nguyên dữ liệu cũ.' }); continue; }
        // Lấy hồ sơ lương để tự tính
        const salaryProfile = await tx.employeeSalaryProfile.findUnique({
          where: { organizationId_userId: { organizationId, userId: matchedUser.id } }
        });

        const hasProfile = salaryProfile != null;
        if (!hasProfile) {
          missingProfileRows.push({
            employeeCode: row.employeeCode,
            fullName: row.fullName || matchedUser.fullName || undefined
          });
        }

        // Tính items tự động từ hồ sơ lương + bảng công theo công thức chuẩn:
        // TIỀN LƯƠNG = (lương cơ bản + thưởng công việc + lương trách nhiệm) × min(công thực tế, công chuẩn) / công chuẩn
        let autoItems: Array<{ group: 'INCOME' | 'OTHER' | 'DEDUCTION'; name: string; amount: bigint; order: number }> = [];

        if (hasProfile && standardWorkDays != null && actualWorkDays != null && standardWorkDays > 0) {
          autoItems = PayrollService.calculateAutoSalaryItems(
            salaryProfile!,
            standardWorkDays,
            actualWorkDays
          );
        }

        // Tính tổng từ items
        const calcTotals = (items: Array<{ group: string; amount: bigint }>) => {
          let inc = BigInt(0), oth = BigInt(0), ded = BigInt(0);
          for (const it of items) {
            if (it.group === 'INCOME') inc += it.amount;
            else if (it.group === 'OTHER') oth += it.amount;
            else if (it.group === 'DEDUCTION') ded += it.amount;
          }
          return { totalIncome: inc, totalOther: oth, totalDeduction: ded, netSalary: inc + oth - ded };
        };

        if (existingSlip) {
          // Bảo vệ khoản đã chỉnh tay: chỉ xóa items KHÔNG phải manual override
          const manualItems = (existingSlip.items as any[]).filter((it) => it.isManualOverride);
          const autoItemIds = (existingSlip.items as any[]).filter((it) => !it.isManualOverride).map((it) => it.id);
          if (autoItemIds.length > 0) {
            await tx.payrollItem.deleteMany({ where: { id: { in: autoItemIds } } });
          }

          // Chuẩn hóa tên khoản mục để chống trùng lặp cả với tên cũ (ví dụ Phụ cấp chức vụ -> Thưởng công việc)
          const normalizeName = (nameStr: string) => {
            const lower = nameStr.trim().toLowerCase();
            if (lower === 'phụ cấp chức vụ') return 'thưởng công việc';
            if (lower === 'phụ cấp trách nhiệm') return 'lương trách nhiệm';
            return lower;
          };

          // Lọc bỏ các autoItems có tên đã bị chỉnh tay (để giữ nguyên giá trị đã chỉnh tay, không tạo đúp)
          const manualItemNames = new Set(manualItems.map((it: any) => normalizeName(it.name)));
          const itemsToCreate = autoItems.filter((it) => !manualItemNames.has(normalizeName(it.name)));

          // Merge manual + new auto để tính totals
          const allForCalc = [
            ...manualItems.map((it: any) => ({
              group: it.group,
              amount: typeof it.amount === 'bigint' ? it.amount : BigInt(Number(it.amount))
            })),
            ...itemsToCreate
          ];
          const totals = calcTotals(allForCalc);
          await tx.payrollSlip.update({
            where: { id: existingSlip.id },
            data: {
              standardWorkDays, actualWorkDays, overtimeHours, leaveDays, leaveHours,
              hasSalaryProfile: hasProfile,
              autoCalculatedAt: hasProfile ? new Date() : undefined,
              ...(hasProfile ? totals : {})
            }
          });
          if (itemsToCreate.length > 0) {
            await tx.payrollItem.createMany({
              data: itemsToCreate.map((it, idx) => ({
                slipId: existingSlip.id,
                group: it.group as PayrollItemGroup,
                name: it.name,
                amount: it.amount,
                order: it.order ?? (manualItems.length + idx),
                isManualOverride: false
              }))
            });
          }
        } else {
          // Tạo phiếu DRAFT mới
          const totals = calcTotals(autoItems);
          const newSlip = await tx.payrollSlip.create({
            data: {
              organizationId, periodId: period.id, userId: matchedUser.id, status: 'DRAFT',
              standardWorkDays, actualWorkDays, overtimeHours, leaveDays, leaveHours,
              remainingAdvance: BigInt(0),
              ...totals,
              hasSalaryProfile: hasProfile,
              autoCalculatedAt: hasProfile ? new Date() : null
            }
          });
          if (autoItems.length > 0) {
            await tx.payrollItem.createMany({
              data: autoItems.map((it, idx) => ({
                slipId: newSlip.id,
                group: it.group as PayrollItemGroup,
                name: it.name, amount: it.amount,
                order: it.order ?? idx,
                isManualOverride: false
              }))
            });
          }
        }

        if (hasProfile) autoCalculatedCount++;
        matchedCount++;
      }

      return {
        periodId: period.id,
        periodName: period.name,
        month: period.month,
        year: period.year,
        isNewPeriod,
        totalRows: rows.length,
        matchedCount,
        unmatchedCount: unmatchedRows.length,
        autoCalculatedCount,
        missingProfileCount: missingProfileRows.length,
        unmatchedRows,
        missingProfileRows
      };
    });
  }

  // ==========================================
  // HỒ SƠ LƯƠNG NHÂN VIÊN (ACCOUNTANT / SUPER_ADMIN)
  // ==========================================

  /**
   * Lấy danh sách hồ sơ lương của toàn bộ nhân viên trong tổ chức
   */
  /**
   * Lấy danh sách nhân viên kèm hồ sơ lương hiện tại trong tổ chức (ACCOUNTANT / SUPER_ADMIN)
   * Trả về toàn bộ nhân viên active, kèm trạng thái hasProfile (true/false)
   * Hỗ trợ tìm kiếm theo họ tên / mã NV và lọc chưa có hồ sơ
   */
  public async getSalaryProfiles(
    organizationId: string,
    options?: { search?: string; missingOnly?: boolean; department?: string }
  ) {
    const search = options?.search?.trim();
    const missingOnly = Boolean(options?.missingOnly);
    const department = options?.department?.trim();

    const whereCondition: any = {
      organizationId,
      isActive: true
    };

    if (search) {
      whereCondition.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { employeeCode: { contains: search, mode: 'insensitive' } }
      ];
    }

    if (department) {
      whereCondition.department = { contains: department, mode: 'insensitive' };
    }

    const users = await this.db.user.findMany({
      where: whereCondition,
      select: {
        id: true,
        fullName: true,
        employeeCode: true,
        department: true,
        position: true,
        avatarUrl: true,
        salaryProfiles: {
          where: { organizationId },
          take: 1
        }
      },
      orderBy: [
        { employeeCode: 'asc' },
        { fullName: 'asc' }
      ]
    });

    let result = users.map((u) => {
      const profile = u.salaryProfiles[0] || null;
      const hasProfile = Boolean(profile);
      const baseSalary = profile ? Number(profile.baseSalary) : 0;
      const positionBonus = profile ? Number(profile.positionBonus) : 0;
      const responsibilityBonus = profile ? Number(profile.responsibilityBonus) : 0;
      const totalSalary = baseSalary + positionBonus + responsibilityBonus;

      return {
        id: profile?.id || null,
        userId: u.id,
        employeeCode: u.employeeCode || '',
        fullName: u.fullName || '',
        department: u.department || null,
        position: u.position || null,
        avatarUrl: u.avatarUrl || null,
        baseSalary,
        positionBonus,
        responsibilityBonus,
        totalSalary,
        note: profile?.note || null,
        hasProfile,
        createdAt: profile?.createdAt || null,
        updatedAt: profile?.updatedAt || null
      };
    });

    if (missingOnly) {
      result = result.filter((r) => !r.hasProfile);
    }

    return result;
  }

  public serializeSalaryProfile(p: any) {
    return {
      id: p.id,
      organizationId: p.organizationId,
      userId: p.userId,
      baseSalary: Number(p.baseSalary),
      positionBonus: Number(p.positionBonus),
      responsibilityBonus: Number(p.responsibilityBonus),
      note: p.note || null,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      user: p.user ? {
        id: p.user.id,
        fullName: p.user.fullName,
        employeeCode: p.user.employeeCode,
        department: p.user.department,
        position: p.user.position,
        avatarUrl: p.user.avatarUrl
      } : undefined
    };
  }

  /**
   * Bulk upsert hồ sơ lương (từ bảng chỉnh trực tiếp hoặc import file Excel)
   * Nhận mảng { userId hoặc employeeCode, baseSalary, positionBonus, responsibilityBonus, note }
   * Chạy trong transaction an toàn, kiểm tra multi-tenant chặt chẽ
   */
  public async upsertSalaryProfiles(organizationId: string, dto: UpsertSalaryProfilesDTO) {
    if (!Array.isArray(dto.rows) || dto.rows.length === 0) {
      throw new Error('Danh sách hồ sơ lương không được để trống');
    }
    if (dto.rows.length > 500) {
      throw new Error('Tối đa 500 dòng mỗi lần lưu');
    }

    // Lấy tất cả active users trong organization để map nhanh
    const users = await this.db.user.findMany({
      where: { organizationId, isActive: true },
      select: { id: true, employeeCode: true, fullName: true }
    });

    const userById = new Map<string, { id: string; employeeCode: string | null; fullName: string | null }>();
    const userByCode = new Map<string, { id: string; employeeCode: string | null; fullName: string | null }>();

    for (const u of users) {
      userById.set(u.id, u);
      if (u.employeeCode) {
        userByCode.set(u.employeeCode.trim().toUpperCase(), u);
      }
    }

    // Lấy tất cả existing profiles trong organization để đếm created vs updated
    const existingProfiles = await this.db.employeeSalaryProfile.findMany({
      where: { organizationId },
      select: { userId: true }
    });
    const existingProfileUserIds = new Set(existingProfiles.map((p) => p.userId));

    const validOperations: Array<{
      userId: string;
      baseSalary: bigint;
      positionBonus: bigint;
      responsibilityBonus: bigint;
      note: string | null;
      isExisting: boolean;
    }> = [];

    const errors: Array<{ row: any; reason: string }> = [];

    for (let i = 0; i < dto.rows.length; i++) {
      const row = dto.rows[i];
      let targetUser: { id: string; employeeCode: string | null; fullName: string | null } | undefined;

      if (row.userId && userById.has(row.userId)) {
        targetUser = userById.get(row.userId);
      } else if (row.employeeCode && row.employeeCode.trim()) {
        targetUser = userByCode.get(row.employeeCode.trim().toUpperCase());
      }

      if (!targetUser) {
        errors.push({
          row,
          reason: `Không tìm thấy nhân viên đang hoạt động với mã: ${row.employeeCode || row.userId || '(trống)'}`
        });
        continue;
      }

      const baseSalaryNum = Number(row.baseSalary);
      const positionBonusNum = row.positionBonus != null ? Number(row.positionBonus) : 0;
      const respBonusNum = row.responsibilityBonus != null ? Number(row.responsibilityBonus) : 0;

      if (isNaN(baseSalaryNum) || baseSalaryNum < 0 || !Number.isFinite(baseSalaryNum)) {
        errors.push({ row, reason: `Lương cơ bản không hợp lệ: ${row.baseSalary}` });
        continue;
      }
      if (isNaN(positionBonusNum) || positionBonusNum < 0 || !Number.isFinite(positionBonusNum)) {
        errors.push({ row, reason: `Thưởng công việc không hợp lệ: ${row.positionBonus}` });
        continue;
      }
      if (isNaN(respBonusNum) || respBonusNum < 0 || !Number.isFinite(respBonusNum)) {
        errors.push({ row, reason: `Lương trách nhiệm không hợp lệ: ${row.responsibilityBonus}` });
        continue;
      }

      const baseSalary = BigInt(Math.floor(baseSalaryNum));
      const positionBonus = BigInt(Math.floor(positionBonusNum));
      const responsibilityBonus = BigInt(Math.floor(respBonusNum));
      const note = row.note?.trim() || null;

      validOperations.push({
        userId: targetUser.id,
        baseSalary,
        positionBonus,
        responsibilityBonus,
        note,
        isExisting: existingProfileUserIds.has(targetUser.id)
      });
    }

    let created = 0;
    let updated = 0;

    if (validOperations.length > 0) {
      await this.db.$transaction(async (tx) => {
        for (const op of validOperations) {
          await tx.employeeSalaryProfile.upsert({
            where: { organizationId_userId: { organizationId, userId: op.userId } },
            create: {
              organizationId,
              userId: op.userId,
              baseSalary: op.baseSalary,
              positionBonus: op.positionBonus,
              responsibilityBonus: op.responsibilityBonus,
              note: op.note
            },
            update: {
              baseSalary: op.baseSalary,
              positionBonus: op.positionBonus,
              responsibilityBonus: op.responsibilityBonus,
              note: op.note
            }
          });
          if (op.isExisting) {
            updated++;
          } else {
            created++;
          }
        }
      });
    }

    return {
      created,
      updated,
      skipped: errors.length,
      matchedCount: created + updated,
      unmatchedCount: errors.length,
      errors
    };
  }

  /**
   * Preview và validate danh sách dòng import trước khi ghi DB
   * Kiểm tra trùng lặp (DUPLICATE_ROW), không tìm thấy NV (EMPLOYEE_NOT_FOUND), số tiền không hợp lệ (INVALID_NUMBER)
   */
  public async previewSalaryProfiles(
    organizationId: string,
    rows: PreviewSalaryProfileRowInput[]
  ): Promise<PreviewSalaryProfilesResult> {
    if (!Array.isArray(rows) || rows.length === 0) {
      return { totalRows: 0, validCount: 0, errorCount: 0, rows: [] };
    }

    const activeUsers = await this.db.user.findMany({
      where: { organizationId, isActive: true },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        department: true,
        position: true,
        salaryProfiles: {
          where: { organizationId },
          take: 1
        }
      }
    });

    const userByCode = new Map<string, (typeof activeUsers)[0]>();
    for (const u of activeUsers) {
      if (u.employeeCode) {
        userByCode.set(u.employeeCode.trim().toUpperCase(), u);
      }
    }

    const codeCounts = new Map<string, number>();
    for (const r of rows) {
      const code = (r.employeeCode || '').trim().toUpperCase();
      if (code) {
        codeCounts.set(code, (codeCounts.get(code) || 0) + 1);
      }
    }

    const seenCodes = new Set<string>();
    const resultRows: PreviewSalaryProfilesResult['rows'] = [];
    let validCount = 0;
    let errorCount = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const rowNum = i + 1;
      const rawCode = (r.employeeCode || '').trim();
      const cleanCode = rawCode.toUpperCase();

      if (!rawCode) {
        errorCount++;
        resultRows.push({
          rowNumber: rowNum,
          employeeCode: '(Trống)',
          oldValues: null,
          newValues: { baseSalary: 0, positionBonus: 0, responsibilityBonus: 0, note: null },
          status: 'EMPLOYEE_NOT_FOUND',
          reason: 'Thiếu mã nhân viên'
        });
        continue;
      }

      // Kiểm tra trùng lặp trong file
      if (seenCodes.has(cleanCode) || (codeCounts.get(cleanCode) || 0) > 1) {
        if (seenCodes.has(cleanCode)) {
          errorCount++;
          const matchedUser = userByCode.get(cleanCode);
          resultRows.push({
            rowNumber: rowNum,
            employeeCode: rawCode,
            fullName: matchedUser?.fullName || undefined,
            userId: matchedUser?.id,
            department: matchedUser?.department,
            position: matchedUser?.position,
            oldValues: matchedUser?.salaryProfiles[0] ? {
              baseSalary: Number(matchedUser.salaryProfiles[0].baseSalary),
              positionBonus: Number(matchedUser.salaryProfiles[0].positionBonus),
              responsibilityBonus: Number(matchedUser.salaryProfiles[0].responsibilityBonus),
              note: matchedUser.salaryProfiles[0].note
            } : null,
            newValues: {
              baseSalary: Math.max(0, parseFloat(String(r.baseSalary).replace(/[^\d.]/g, '') || '0') || 0),
              positionBonus: Math.max(0, parseFloat(String(r.positionBonus).replace(/[^\d.]/g, '') || '0') || 0),
              responsibilityBonus: Math.max(0, parseFloat(String(r.responsibilityBonus).replace(/[^\d.]/g, '') || '0') || 0),
              note: r.note?.trim() || null
            },
            status: 'DUPLICATE_ROW',
            reason: `Mã nhân viên ${rawCode} bị trùng lặp nhiều dòng trong danh sách import`
          });
          continue;
        }
        seenCodes.add(cleanCode);
      }

      const matchedUser = userByCode.get(cleanCode);
      if (!matchedUser) {
        errorCount++;
        resultRows.push({
          rowNumber: rowNum,
          employeeCode: rawCode,
          oldValues: null,
          newValues: {
            baseSalary: Math.max(0, parseFloat(String(r.baseSalary).replace(/[^\d.]/g, '') || '0') || 0),
            positionBonus: Math.max(0, parseFloat(String(r.positionBonus).replace(/[^\d.]/g, '') || '0') || 0),
            responsibilityBonus: Math.max(0, parseFloat(String(r.responsibilityBonus).replace(/[^\d.]/g, '') || '0') || 0),
            note: r.note?.trim() || null
          },
          status: 'EMPLOYEE_NOT_FOUND',
          reason: `Không tìm thấy nhân viên "${rawCode}" trong tổ chức`
        });
        continue;
      }

      const parseNum = (val: any) => {
        if (val === undefined || val === null || val === '') return 0;
        const cleaned = String(val).replace(/,/g, '').replace(/\.(?=\d{3})/g, '').trim();
        return Number(cleaned);
      };

      const baseSalaryNum = parseNum(r.baseSalary);
      const posBonusNum = parseNum(r.positionBonus);
      const respBonusNum = parseNum(r.responsibilityBonus);

      if (isNaN(baseSalaryNum) || baseSalaryNum < 0 || isNaN(posBonusNum) || posBonusNum < 0 || isNaN(respBonusNum) || respBonusNum < 0) {
        errorCount++;
        resultRows.push({
          rowNumber: rowNum,
          employeeCode: rawCode,
          fullName: matchedUser.fullName || undefined,
          userId: matchedUser.id,
          department: matchedUser.department,
          position: matchedUser.position,
          oldValues: matchedUser.salaryProfiles[0] ? {
            baseSalary: Number(matchedUser.salaryProfiles[0].baseSalary),
            positionBonus: Number(matchedUser.salaryProfiles[0].positionBonus),
            responsibilityBonus: Number(matchedUser.salaryProfiles[0].responsibilityBonus),
            note: matchedUser.salaryProfiles[0].note
          } : null,
          newValues: {
            baseSalary: isNaN(baseSalaryNum) ? 0 : baseSalaryNum,
            positionBonus: isNaN(posBonusNum) ? 0 : posBonusNum,
            responsibilityBonus: isNaN(respBonusNum) ? 0 : respBonusNum,
            note: r.note?.trim() || null
          },
          status: 'INVALID_NUMBER',
          reason: 'Số tiền lương hoặc thưởng không hợp lệ (phải là số >= 0)'
        });
        continue;
      }

      const existingProfile = matchedUser.salaryProfiles[0] || null;
      validCount++;
      resultRows.push({
        rowNumber: rowNum,
        employeeCode: rawCode,
        fullName: matchedUser.fullName || undefined,
        userId: matchedUser.id,
        department: matchedUser.department,
        position: matchedUser.position,
        oldValues: existingProfile ? {
          baseSalary: Number(existingProfile.baseSalary),
          positionBonus: Number(existingProfile.positionBonus),
          responsibilityBonus: Number(existingProfile.responsibilityBonus),
          note: existingProfile.note
        } : null,
        newValues: {
          baseSalary: Math.floor(baseSalaryNum),
          positionBonus: Math.floor(posBonusNum),
          responsibilityBonus: Math.floor(respBonusNum),
          note: r.note?.trim() || null
        },
        status: 'VALID',
        reason: null
      });
    }

    return {
      totalRows: rows.length,
      validCount,
      errorCount,
      rows: resultRows
    };
  }

  /**
   * Xóa hồ sơ lương của một nhân viên
   */
  public async deleteSalaryProfile(organizationId: string, userId: string) {
    const profile = await this.db.employeeSalaryProfile.findUnique({
      where: { organizationId_userId: { organizationId, userId } }
    });
    if (!profile) throw new Error('Không tìm thấy hồ sơ lương của nhân viên này');
    await this.db.employeeSalaryProfile.delete({
      where: { organizationId_userId: { organizationId, userId } }
    });
    return { success: true };
  }

  /**
   * Kế toán chỉnh tay 1 khoản trong phiếu lương (đánh dấu isManualOverride)
   * - Phiếu phải ở trạng thái DRAFT
   * - Sau khi override: cập nhật lại tổng tiền
   */
  public async overridePayrollItem(
    organizationId: string,
    slipId: string,
    dto: ManualOverrideItemDTO
  ) {
    const slip = await this.db.payrollSlip.findFirst({
      where: { id: slipId, organizationId },
      include: { items: true, period: true }
    });
    if (!slip) throw new Error('Không tìm thấy phiếu lương');
    if (slip.status !== 'DRAFT') throw new Error('Chỉ có thể chỉnh sửa khoản mục khi phiếu ở trạng thái DRAFT');

    const item = (slip.items as any[]).find((it) => it.id === dto.itemId);
    if (!item) throw new Error('Không tìm thấy khoản mục trong phiếu lương này');

    const newAmount = Math.max(0, Math.floor(Number(dto.amount)));
    if (isNaN(newAmount)) throw new Error('Số tiền không hợp lệ');

    await this.db.payrollItem.update({
      where: { id: dto.itemId },
      data: {
        amount: BigInt(newAmount),
        isManualOverride: true,
        overrideNote: dto.overrideNote?.trim() || null
      }
    });

    // Tính lại totals
    const updatedItems = (slip.items as any[]).map((it) =>
      it.id === dto.itemId
        ? { ...it, amount: BigInt(newAmount) }
        : { ...it, amount: typeof it.amount === 'bigint' ? it.amount : BigInt(Number(it.amount)) }
    );
    let totalIncome = BigInt(0), totalOther = BigInt(0), totalDeduction = BigInt(0);
    for (const it of updatedItems) {
      if (it.group === 'INCOME') totalIncome += it.amount;
      else if (it.group === 'OTHER') totalOther += it.amount;
      else if (it.group === 'DEDUCTION') totalDeduction += it.amount;
    }
    const netSalary = totalIncome + totalOther - totalDeduction;

    const updated = await this.db.payrollSlip.update({
      where: { id: slipId },
      data: { totalIncome, totalOther, totalDeduction, netSalary },
      include: { items: { orderBy: { order: 'asc' } }, period: true, user: { select: { id: true, fullName: true, employeeCode: true, department: true, position: true, avatarUrl: true } } }
    });
    return this.serializeSlip(updated);
  }

  /**
   * Reset khoản đã chỉnh tay về giá trị auto (từ hồ sơ lương)
   * Xóa flag isManualOverride và tính lại
   */
  public async resetPayrollItemOverride(
    organizationId: string,
    slipId: string,
    itemId: string
  ) {
    const slip = await this.db.payrollSlip.findFirst({
      where: { id: slipId, organizationId },
      include: { items: true, period: true, user: { select: { id: true } } }
    });
    if (!slip) throw new Error('Không tìm thấy phiếu lương');
    if (slip.status !== 'DRAFT') throw new Error('Chỉ có thể reset khoản khi phiếu ở trạng thái DRAFT');

    const item = (slip.items as any[]).find((it) => it.id === itemId);
    if (!item || !item.isManualOverride) throw new Error('Khoản mục không phải manual override hoặc không tồn tại');

    // Lấy hồ sơ lương để tính lại giá trị gốc
    const profile = await this.db.employeeSalaryProfile.findUnique({
      where: { organizationId_userId: { organizationId, userId: (slip as any).userId } }
    });
    if (!profile) throw new Error('Không tìm thấy hồ sơ lương để reset về giá trị tự động');

    const period = slip.period as any;
    const stdDays = (slip as any).standardWorkDays;
    const actDays = (slip as any).actualWorkDays;
    let autoAmount = BigInt(0);

    if (stdDays && actDays && stdDays > 0) {
      const autoList = PayrollService.calculateAutoSalaryItems(profile, stdDays, actDays);
      const matched = autoList.find(
        (a) =>
          a.name.toLowerCase() === item.name.toLowerCase() ||
          (a.name === 'Thưởng công việc' && item.name === 'Phụ cấp chức vụ') ||
          (a.name === 'Lương trách nhiệm' && item.name === 'Phụ cấp trách nhiệm')
      );
      if (matched) {
        autoAmount = matched.amount;
      }
    }

    await this.db.payrollItem.update({
      where: { id: itemId },
      data: { amount: autoAmount, isManualOverride: false, overrideNote: null }
    });

    // Tính lại totals
    const updatedItems = (slip.items as any[]).map((it) =>
      it.id === itemId
        ? { ...it, amount: autoAmount }
        : { ...it, amount: typeof it.amount === 'bigint' ? it.amount : BigInt(Number(it.amount)) }
    );
    let totalIncome = BigInt(0), totalOther = BigInt(0), totalDeduction = BigInt(0);
    for (const it of updatedItems) {
      if (it.group === 'INCOME') totalIncome += it.amount;
      else if (it.group === 'OTHER') totalOther += it.amount;
      else if (it.group === 'DEDUCTION') totalDeduction += it.amount;
    }

    const updated = await this.db.payrollSlip.update({
      where: { id: slipId },
      data: { totalIncome, totalOther, totalDeduction, netSalary: totalIncome + totalOther - totalDeduction },
      include: { items: { orderBy: { order: 'asc' } }, period: true, user: { select: { id: true, fullName: true, employeeCode: true, department: true, position: true, avatarUrl: true } } }
    });
    return this.serializeSlip(updated);
  }

  // ==========================================
  // PHÁT HÀNH PHIẾU LƯƠNG ĐỘC LẬP (SUPER_ADMIN)
  // ==========================================

  /**
   * Phát hành phiếu lương độc lập với phát hành bảng công
   * Idempotent: nếu đã PUBLISHED thì không gửi lại push lặp
   * Push notification: "Lương đã về" / "Lương tháng M/YYYY đã về"
   * Lỗi gửi push không rollback transaction
   */
  public async publishSalaryPeriod(organizationId: string, periodId: string, publishedById: string, selectedSlipIds?: string[]) {
    const result = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PayrollPeriod" WHERE id = ${periodId} AND "organizationId" = ${organizationId} FOR UPDATE`;
      const period = await tx.payrollPeriod.findFirst({
        where: { id: periodId, organizationId },
        include: {
          slips: {
            select: {
              id: true,
              userId: true,
              salaryStatus: true,
              salaryFileUrl: true,
              hasSalaryProfile: true,
              actualWorkDays: true,
              _count: { select: { items: true } }
            }
          }
        }
      });

      if (!period) {
        throw new Error('Không tìm thấy kỳ công / kỳ lương');
      }

      if (selectedSlipIds && (!selectedSlipIds.length || new Set(selectedSlipIds).size !== selectedSlipIds.length || selectedSlipIds.some(id => !period.slips.some(s => s.id === id)))) throw new Error('Danh sách phiếu không thuộc kỳ công này.');
      if (selectedSlipIds && (period.status === 'REVOKED' || period.salaryStatus === 'REVOKED')) throw new Error('Kỳ đã thu hồi; cần kiểm tra và mở lại trước khi gửi.');
      const targetSlips = selectedSlipIds ? period.slips.filter(s => selectedSlipIds.includes(s.id)) : period.slips;
      if (selectedSlipIds) {
        const working = targetSlips.filter(s => s.salaryStatus !== 'PUBLISHED' && (s.actualWorkDays || 0) > 0);
        if (working.length) {
          const profiles = await tx.employeeSalaryProfile.findMany({where:{organizationId,userId:{in:working.map(s=>s.userId)}}});
          if (working.some(s => !profiles.some(p => p.userId === s.userId && p.baseSalary + p.positionBonus + p.responsibilityBonus > 0n))) throw new Error('Có người được chọn chưa thiết lập mức lương tháng; chưa phát hành.');
        }
      }
      // Phiếu sẵn sàng phát hành: có file đính kèm HOẶC có hồ sơ lương/khoản mục tính toán
      const readySlips = targetSlips.filter((s) => {
        const hasFile = s.salaryFileUrl != null && s.salaryFileUrl.trim() !== '';
        const hasCalculation = s.hasSalaryProfile || (s._count && s._count.items > 0);
        return hasFile || hasCalculation;
      });
      const missingSlips = targetSlips.filter((s) => {
        const hasFile = s.salaryFileUrl != null && s.salaryFileUrl.trim() !== '';
        const hasCalculation = s.hasSalaryProfile || (s._count && s._count.items > 0);
        return !hasFile && !hasCalculation;
      });

      if (selectedSlipIds && missingSlips.length) throw new Error('Có phiếu được chọn chưa đủ dữ liệu; chưa phát hành.');
      if (readySlips.length === 0) {
        throw new Error('Chưa có nhân viên nào có hồ sơ lương/khoản tính toán hoặc file đính kèm để phát hành.');
      }

      // Chỉ phát hành các phiếu sẵn sàng và CHƯA được phát hành trước đó (idempotent, chống spam push lặp)
      const slipsToPublish = readySlips.filter((s) => s.salaryStatus !== 'PUBLISHED');

      if (slipsToPublish.length === 0) return { period, readySlips, missingSlips, slipsToPublish };
      const now = new Date();

      // 1. Transaction cập nhật trạng thái phiếu lương
      if (slipsToPublish.length > 0) {
        await tx.payrollSlip.updateMany({
          where: {
            id: { in: slipsToPublish.map((s) => s.id) }
          },
          data: {
            salaryStatus: 'PUBLISHED',
            salaryPublishedAt: now,
            salaryPublishedById: publishedById
          }
        });
      }

      const allPublished = period.slips.every(s => s.salaryStatus === 'PUBLISHED' || slipsToPublish.some(p => p.id === s.id));
      await tx.payrollPeriod.update({
        where: { id: periodId },
        data: {
          salaryStatus: allPublished ? 'PUBLISHED' : 'DRAFT',
          salaryPublishedAt: allPublished ? now : null,
          salaryPublishedById: allPublished ? publishedById : null
        }
      });

      await tx.payrollStatusHistory.create({
        data: {
          periodId,
          fromStatus: period.salaryStatus,
          toStatus: allPublished ? 'PUBLISHED' : 'DRAFT',
          actorId: publishedById,
          reason: `Phát hành phiếu lương cho ${slipsToPublish.length} nhân viên (Tổng có file: ${readySlips.length}, Thiếu: ${missingSlips.length})`
        }
      });
      if (slipsToPublish.length > 0) {
        await tx.notification.createMany({ data: slipsToPublish.filter(s => s.userId).map(s => ({
          userId: s.userId!, organizationId, type: 'SALARY_SLIP', title: 'Phiếu lương mới',
          body: `Phiếu lương tháng ${period.month}/${period.year} đã được phát hành`, isRead: false
        })) });
      }
      return { period, readySlips, missingSlips, slipsToPublish };
    });
    const { period, readySlips, missingSlips, slipsToPublish } = result;

    // 2. Gửi thông báo push không đồng bộ sau khi commit thành công
    // Lỗi push tuyệt đối không ảnh hưởng đến kết quả phát hành
    const notifyTitle = 'Phiếu lương mới';
    const notifyBody = `Phiếu lương tháng ${period.month}/${period.year} đã được phát hành`;

    (async () => {
      for (const slip of slipsToPublish) {
        if (!slip.userId) continue;
        try {
          await deliverPushNotification(slip.userId, notifyTitle, notifyBody, {
            type: 'SALARY_SLIP',
            periodId,
            slipId: slip.id,
            month: period.month,
            year: period.year
          });
        } catch (pushErr) {
          console.error(`[payroll] Không thể gửi thông báo phiếu lương tới user ${slip.userId}:`, pushErr);
        }
      }
    })().catch((err) => {
      console.error('[payroll] Lỗi trong tiến trình gửi thông báo phiếu lương:', err);
    });

    return {
      success: true,
      periodId,
      salaryStatus: period.slips.every(s => s.salaryStatus === 'PUBLISHED' || slipsToPublish.some(p => p.id === s.id)) ? 'PUBLISHED' : 'DRAFT',
      publishedSlipCount: readySlips.length,
      newlyPublishedCount: slipsToPublish.length,
      missingFileSlipCount: missingSlips.length,
      alreadyPublished: slipsToPublish.length === 0
    };
  }

  // ==========================================
  // LƯU PHIẾU LƯƠNG TỪ KẾ TOÁN (ADMIN)
  // ==========================================

  /**
   * Lưu phiếu lương theo kỳ + mã nhân viên
   * Không tự tính lương; kiểm tra tổng nhóm và netSalary, lệch thì cảnh báo (warnings), không chặn.
   */
  public async saveSalarySlip(
    organizationId: string,
    periodId: string,
    authUserId: string,
    data: SaveSalarySlipDTO
  ) {
    if (!data.employeeCode || typeof data.employeeCode !== 'string' || !data.employeeCode.trim()) {
      throw new Error('Mã nhân viên (employeeCode) là bắt buộc');
    }

    const period = await this.db.payrollPeriod.findFirst({
      where: { id: periodId, organizationId }
    });

    if (!period) {
      throw new Error('Không tìm thấy kỳ công / kỳ lương');
    }

    const cleanCode = data.employeeCode.trim().toUpperCase();
    const targetUser = await this.db.user.findFirst({
      where: {
        organizationId,
        employeeCode: { equals: cleanCode, mode: 'insensitive' },
        isActive: true
      },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        department: true,
        position: true
      }
    });

    if (!targetUser) {
      throw new Error(`Không tìm thấy nhân viên đang hoạt động với mã '${data.employeeCode}'`);
    }

    // Validate danh sách items nếu có
    const items = Array.isArray(data.items) ? data.items : [];
    let sumIncome = 0;
    let sumOther = 0;
    let sumDeduction = 0;

    for (const it of items) {
      if (!it.name || typeof it.name !== 'string' || !it.name.trim()) {
        throw new Error('Tên khoản mục không được để trống');
      }
      const numAmount = Number(it.amount);
      if (isNaN(numAmount) || numAmount < 0) {
        throw new Error(`Số tiền của khoản '${it.name}' phải là số không âm (>= 0)`);
      }
      if (!['INCOME', 'OTHER', 'DEDUCTION'].includes(it.group)) {
        throw new Error(`Nhóm khoản mục '${it.group}' không hợp lệ (INCOME, OTHER, DEDUCTION)`);
      }

      const amt = Math.floor(numAmount);
      if (it.group === 'INCOME') sumIncome += amt;
      else if (it.group === 'OTHER') sumOther += amt;
      else if (it.group === 'DEDUCTION') sumDeduction += amt;
    }

    const computedNet = sumIncome + sumOther - sumDeduction;

    // So sánh và sinh cảnh báo nếu số kế toán gửi lệch so với tổng items (KHÔNG CHẶN)
    const warnings: string[] = [];
    if (data.totalIncome != null && Math.floor(Number(data.totalIncome)) !== sumIncome) {
      warnings.push(`Tổng TIỀN LƯƠNG (${data.totalIncome}) lệch so với tổng các khoản mục (${sumIncome})`);
    }
    if (data.totalOther != null && Math.floor(Number(data.totalOther)) !== sumOther) {
      warnings.push(`Tổng CÁC KHOẢN KHÁC (${data.totalOther}) lệch so với tổng các khoản mục (${sumOther})`);
    }
    if (data.totalDeduction != null && Math.floor(Number(data.totalDeduction)) !== sumDeduction) {
      warnings.push(`Tổng GIẢM TRỪ (${data.totalDeduction}) lệch so với tổng các khoản mục (${sumDeduction})`);
    }
    if (data.netSalary != null && Math.floor(Number(data.netSalary)) !== computedNet) {
      warnings.push(
        `LƯƠNG THỰC LÃNH (${data.netSalary}) lệch so với công thức tính (Tiền lương + Khoản khác - Giảm trừ = ${computedNet})`
      );
    }

    // Ưu tiên số kế toán gửi lên; nếu không gửi thì dùng số tính từ items
    const finalTotalIncome =
      data.totalIncome != null ? BigInt(Math.floor(Number(data.totalIncome))) : BigInt(sumIncome);
    const finalTotalOther =
      data.totalOther != null ? BigInt(Math.floor(Number(data.totalOther))) : BigInt(sumOther);
    const finalTotalDeduction =
      data.totalDeduction != null ? BigInt(Math.floor(Number(data.totalDeduction))) : BigInt(sumDeduction);
    const finalNetSalary =
      data.netSalary != null ? BigInt(Math.floor(Number(data.netSalary))) : BigInt(computedNet);
    const finalRemainingAdvance =
      data.remainingAdvance != null ? BigInt(Math.max(0, Math.floor(Number(data.remainingAdvance)))) : BigInt(0);

    const savedSlip = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PayrollPeriod" WHERE id = ${periodId} AND "organizationId" = ${organizationId} FOR UPDATE`;
      const existingSlip = await tx.payrollSlip.findUnique({
        where: {
          periodId_userId: {
            periodId,
            userId: targetUser.id
          }
        }
      });

      if (existingSlip?.salaryStatus === 'PUBLISHED') throw new Error('Phiếu đã phát hành; không được ghi đè số tiền.');
      let currentSlipId: string;

      if (existingSlip) {
        currentSlipId = existingSlip.id;
        // Xóa items cũ và cập nhật
        await tx.payrollItem.deleteMany({
          where: { slipId: currentSlipId }
        });

        await tx.payrollSlip.update({
          where: { id: currentSlipId },
          data: {
            totalIncome: finalTotalIncome,
            totalOther: finalTotalOther,
            totalDeduction: finalTotalDeduction,
            netSalary: finalNetSalary,
            remainingAdvance: finalRemainingAdvance,
            standardWorkDays:
              data.standardWorkDays !== undefined
                ? (data.standardWorkDays != null ? Number(data.standardWorkDays) : null)
                : undefined,
            actualWorkDays:
              data.actualWorkDays !== undefined
                ? (data.actualWorkDays != null ? Number(data.actualWorkDays) : null)
                : undefined,
            leaveDays:
              data.leaveDays !== undefined
                ? (data.leaveDays != null ? Number(data.leaveDays) : null)
                : undefined,
            leaveHours:
              data.leaveHours !== undefined
                ? (data.leaveHours != null ? Number(data.leaveHours) : null)
                : undefined,
            overtimeHours:
              data.overtimeHours !== undefined
                ? (data.overtimeHours != null ? Number(data.overtimeHours) : null)
                : undefined,
            note: data.note !== undefined ? (data.note ? data.note.trim() : null) : undefined
          }
        });
      } else {
        const created = await tx.payrollSlip.create({
          data: {
            organizationId,
            periodId,
            userId: targetUser.id,
            status: 'DRAFT',
            salaryStatus: 'DRAFT',
            totalIncome: finalTotalIncome,
            totalOther: finalTotalOther,
            totalDeduction: finalTotalDeduction,
            netSalary: finalNetSalary,
            remainingAdvance: finalRemainingAdvance,
            standardWorkDays: data.standardWorkDays != null ? Number(data.standardWorkDays) : null,
            actualWorkDays: data.actualWorkDays != null ? Number(data.actualWorkDays) : null,
            leaveDays: data.leaveDays != null ? Number(data.leaveDays) : null,
            leaveHours: data.leaveHours != null ? Number(data.leaveHours) : null,
            overtimeHours: data.overtimeHours != null ? Number(data.overtimeHours) : null,
            note: data.note ? data.note.trim() : null
          }
        });
        currentSlipId = created.id;
      }

      // Tạo items mới
      if (items.length > 0) {
        await tx.payrollItem.createMany({
          data: items.map((it, idx) => ({
            slipId: currentSlipId,
            group: it.group as PayrollItemGroup,
            name: it.name.trim(),
            amount: BigInt(Math.floor(Number(it.amount))),
            order: it.order != null ? it.order : idx,
            note: it.note ? it.note.trim() : null
          }))
        });
      }

      return tx.payrollSlip.findUnique({
        where: { id: currentSlipId },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              employeeCode: true,
              department: true,
              position: true,
              avatarUrl: true
            }
          },
          period: {
            select: {
              id: true,
              name: true,
              month: true,
              year: true,
              status: true,
              salaryStatus: true
            }
          },
          items: { orderBy: { order: 'asc' } }
        }
      });
    });

    return {
      slip: this.serializeSlip(savedSlip),
      warnings
    };
  }

  /**
   * Lưu hàng loạt phiếu lương theo mảng dữ liệu kế toán
   */
  public async saveSalarySlipsBatch(
    organizationId: string,
    periodId: string,
    authUserId: string,
    slips: SaveSalarySlipDTO[]
  ) {
    if (!Array.isArray(slips) || slips.length === 0) {
      throw new Error('Danh sách phiếu lương (slips) không được rỗng');
    }

    const results: Array<{
      employeeCode: string;
      success: boolean;
      slipId?: string;
      error?: string;
      warnings?: string[];
    }> = [];

    let successCount = 0;
    let failedCount = 0;

    for (const item of slips) {
      try {
        const res = await this.saveSalarySlip(organizationId, periodId, authUserId, item);
        results.push({
          employeeCode: item.employeeCode,
          success: true,
          slipId: res.slip.id,
          warnings: res.warnings
        });
        successCount++;
      } catch (err: any) {
        results.push({
          employeeCode: item.employeeCode,
          success: false,
          error: err.message || 'Lỗi không xác định khi lưu phiếu lương'
        });
        failedCount++;
      }
    }

    return {
      total: slips.length,
      successCount,
      failedCount,
      results
    };
  }

  // ==========================================
  // ĐÍNH KÈM FILE PHIẾU LƯƠNG TỪ KẾ TOÁN (ADMIN)
  // ==========================================

  /**
   * Upload nhiều file phiếu lương (JPG/PNG/PDF) từ kế toán và ghép theo mã nhân viên
   */
  public async uploadSalaryFiles(
    organizationId: string,
    periodId: string,
    authUserId: string,
    files: Express.Multer.File[]
  ) {
    if (!files || files.length === 0) {
      throw new Error('Vui lòng chọn ít nhất 1 file phiếu lương để tải lên');
    }

    const period = await this.db.payrollPeriod.findFirst({
      where: { id: periodId, organizationId }
    });
    if (!period) {
      throw new Error('Không tìm thấy kỳ công / kỳ lương');
    }

    // Lấy toàn bộ nhân viên đang hoạt động trong tổ chức có mã nhân viên
    const users = await this.db.user.findMany({
      where: { organizationId, isActive: true },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        department: true
      }
    });

    // Sắp xếp mã nhân viên dài trước để tránh conflict tiền tố (vd NV000025 trước NV02)
    const sortedUsers = [...users].filter(u => !!u.employeeCode).sort((a, b) => (b.employeeCode!.length - a.employeeCode!.length));

    const matchedResults: Array<{
      fileIndex: number;
      filename: string;
      employeeCode: string;
      userId: string;
      fullName: string | null;
      slipId: string;
      objectKey: string;
      mimeType: string;
    }> = [];

    const unmatchedFiles: Array<{
      fileIndex: number;
      fileKey: string;
      originalName: string;
      size: number;
      mimeType: string;
    }> = [];

    const ALLOWED_MIME_TYPES = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf'
    ];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const rawExt = path.extname(file.originalname).toLowerCase();
      const mimeType = file.mimetype || (rawExt === '.pdf' ? 'application/pdf' : 'image/jpeg');

      if (!ALLOWED_MIME_TYPES.includes(mimeType) && !['.jpg', '.jpeg', '.png', '.webp', '.pdf'].includes(rawExt)) {
        throw new Error(`File '${file.originalname}' có định dạng không được hỗ trợ. Chỉ chấp nhận JPG, PNG, WEBP hoặc PDF.`);
      }

      if (file.size > 5 * 1024 * 1024) {
        throw new Error(`File '${file.originalname}' vượt quá dung lượng tối đa 5MB.`);
      }

      // Tìm nhân viên khớp trong tên file
      const originalUpper = file.originalname.toUpperCase();
      const matchedUser = sortedUsers.find(u => {
        const codeUpper = u.employeeCode!.toUpperCase();
        return originalUpper.includes(codeUpper);
      });

      if (matchedUser) {
        // Tìm hoặc tạo slip cho nhân viên này trong kỳ
        let slip = await this.db.payrollSlip.findUnique({
          where: { periodId_userId: { periodId, userId: matchedUser.id } }
        });

        if (!slip) {
          slip = await this.db.payrollSlip.create({
            data: {
              organizationId,
              periodId,
              userId: matchedUser.id,
              status: 'DRAFT',
              salaryStatus: 'DRAFT'
            }
          });
        }

        const cleanExt = rawExt || (mimeType === 'application/pdf' ? '.pdf' : '.jpg');
        const objectKey = `${organizationId}/${periodId}/${matchedUser.employeeCode || matchedUser.id}_${Date.now()}${cleanExt}`;

        await uploadSalarySlipBuffer(file.buffer, objectKey, mimeType);

        await this.db.payrollSlip.update({
          where: { id: slip.id },
          data: {
            salaryFileUrl: objectKey,
            salaryFileType: mimeType
          }
        });

        matchedResults.push({
          fileIndex: i,
          filename: file.originalname,
          employeeCode: matchedUser.employeeCode!,
          userId: matchedUser.id,
          fullName: matchedUser.fullName,
          slipId: slip.id,
          objectKey,
          mimeType
        });
      } else {
        // File chưa ghép được -> upload vào thư mục unassigned để admin có thể gán tay
        const cleanExt = rawExt || (mimeType === 'application/pdf' ? '.pdf' : '.jpg');
        const objectKey = `${organizationId}/${periodId}/unassigned/${Date.now()}_${path.basename(file.originalname)}`;

        await uploadSalarySlipBuffer(file.buffer, objectKey, mimeType);

        unmatchedFiles.push({
          fileIndex: i,
          fileKey: objectKey,
          originalName: file.originalname,
          size: file.size,
          mimeType
        });
      }
    }

    return {
      totalFiles: files.length,
      matchedCount: matchedResults.length,
      unmatchedCount: unmatchedFiles.length,
      matchedResults,
      unmatchedFiles
    };
  }

  /**
   * Gán thủ công một file chưa ghép cho nhân viên
   */
  public async assignSalaryFile(
    organizationId: string,
    periodId: string,
    authUserId: string,
    data: { userId?: string; slipId?: string; fileKey: string; mimeType: string }
  ) {
    if (!data.fileKey) {
      throw new Error('Thiếu đường dẫn file (fileKey)');
    }

    let slipId = data.slipId;
    if (!slipId) {
      if (!data.userId) {
        throw new Error('Vui lòng chọn nhân viên hoặc phiếu lương cần gán file');
      }
      let slip = await this.db.payrollSlip.findUnique({
        where: { periodId_userId: { periodId, userId: data.userId } }
      });
      if (!slip) {
        slip = await this.db.payrollSlip.create({
          data: {
            organizationId,
            periodId,
            userId: data.userId,
            status: 'DRAFT',
            salaryStatus: 'DRAFT'
          }
        });
      }
      slipId = slip.id;
    }

    const updatedSlip = await this.db.payrollSlip.update({
      where: { id: slipId },
      data: {
        salaryFileUrl: data.fileKey,
        salaryFileType: data.mimeType || 'application/pdf'
      },
      include: {
        user: {
          select: { id: true, fullName: true, employeeCode: true }
        }
      }
    });

    return updatedSlip;
  }

  /**
   * Thay thế file phiếu lương cho 1 slip cụ thể
   */
  public async replaceSalarySlipFile(
    organizationId: string,
    slipId: string,
    authUserId: string,
    file: Express.Multer.File
  ) {
    const slip = await this.db.payrollSlip.findFirst({
      where: { id: slipId, organizationId },
      include: {
        user: { select: { id: true, employeeCode: true, fullName: true } }
      }
    });

    if (!slip) {
      throw new Error('Không tìm thấy phiếu lương');
    }

    const rawExt = path.extname(file.originalname).toLowerCase();
    const mimeType = file.mimetype || (rawExt === '.pdf' ? 'application/pdf' : 'image/jpeg');
    const cleanExt = rawExt || (mimeType === 'application/pdf' ? '.pdf' : '.jpg');
    const objectKey = `${organizationId}/${slip.periodId}/${slip.user?.employeeCode || slip.userId}_${Date.now()}${cleanExt}`;

    await uploadSalarySlipBuffer(file.buffer, objectKey, mimeType);

    const updated = await this.db.payrollSlip.update({
      where: { id: slipId },
      data: {
        salaryFileUrl: objectKey,
        salaryFileType: mimeType
      },
      include: {
        user: {
          select: { id: true, fullName: true, employeeCode: true }
        }
      }
    });

    return updated;
  }

  /**
   * Lấy URL xem trước (signed URL ~10 phút) cho admin
   */
  public async getSalaryFilePreviewUrl(organizationId: string, slipId: string) {
    const slip = await this.db.payrollSlip.findFirst({
      where: { id: slipId, organizationId },
      select: {
        id: true,
        salaryFileUrl: true,
        salaryFileType: true
      }
    });

    if (!slip || !slip.salaryFileUrl) {
      throw new Error('Phiếu lương này chưa có file đính kèm');
    }

    const signedUrl = await getSalarySlipSignedUrl(slip.salaryFileUrl, 600);
    return {
      url: signedUrl,
      mimeType: slip.salaryFileType,
      filename: path.basename(slip.salaryFileUrl)
    };
  }

  // ==========================================
  // CÁC PHƯƠNG THỨC CHO NHÂN VIÊN (PHIẾU LƯƠNG)
  // ==========================================

  /**
   * Nhân viên lấy danh sách phiếu lương của CHÍNH MÌNH
   * CHỈ trả phiếu đã PUBLISHED của chính người dùng, kỳ chưa bị thu hồi (hỗ trợ gửi từng người)
   * Trả signed URL thời hạn ~10 phút
   */
  public async getMySalarySlips(organizationId: string, userId: string) {
    const slips = await this.db.payrollSlip.findMany({
      where: {
        organizationId,
        userId,
        salaryStatus: 'PUBLISHED',
        period: {
          salaryStatus: { not: 'REVOKED' }
        }
      },
      include: {
        period: {
          select: {
            id: true,
            name: true,
            month: true,
            year: true,
            status: true,
            salaryStatus: true
          }
        }
      },
      orderBy: [{ period: { year: 'desc' } }, { period: { month: 'desc' } }]
    });

    const result = [];
    for (const s of slips) {
      let signedUrl: string | null = null;
      if (s.salaryFileUrl) {
        try {
          signedUrl = await getSalarySlipSignedUrl(s.salaryFileUrl, 600);
        } catch (e) {
          console.error(`[payroll] Failed to sign salaryFileUrl for slip ${s.id}:`, e);
        }
      }

      result.push({
        id: s.id,
        periodId: s.periodId,
        periodName: s.period.name,
        month: s.period.month,
        year: s.period.year,
        salaryStatus: s.salaryStatus,
        salaryPublishedAt: s.salaryPublishedAt,
        salaryFileUrl: signedUrl,
        salaryFileType: s.salaryFileType,
        hasSalaryFile: Boolean(s.salaryFileUrl),
        totalIncome: s.totalIncome != null ? Number(s.totalIncome) : 0,
        totalOther: s.totalOther != null ? Number(s.totalOther) : 0,
        totalDeduction: s.totalDeduction != null ? Number(s.totalDeduction) : 0,
        netSalary: s.netSalary != null ? Number(s.netSalary) : 0,
        remainingAdvance: s.remainingAdvance != null ? Number(s.remainingAdvance) : 0,
        standardWorkDays: s.standardWorkDays != null ? Number(s.standardWorkDays) : null,
        actualWorkDays: s.actualWorkDays != null ? Number(s.actualWorkDays) : null,
        leaveDays: s.leaveDays != null ? Number(s.leaveDays) : 0,
        leaveHours: s.leaveHours != null ? Number(s.leaveHours) : 0,
        overtimeHours: s.overtimeHours != null ? Number(s.overtimeHours) : null,
        note: s.note || null
      });
    }

    return result;
  }

  /**
   * Nhân viên xem chi tiết 1 phiếu lương của CHÍNH MÌNH
   * CHỈ trả phiếu đã PUBLISHED của chính người dùng, kỳ chưa bị thu hồi (hỗ trợ gửi từng người)
   * Nếu không tìm thấy hoặc chưa PUBLISHED: trả về null (Controller trả 404)
   * Trả signed URL thời hạn ~10 phút
   */
  public async getMySalarySlipDetail(organizationId: string, userId: string, slipId: string) {
    const slip = await this.db.payrollSlip.findFirst({
      where: {
        id: slipId,
        organizationId,
        userId,
        salaryStatus: 'PUBLISHED',
        period: {
          salaryStatus: { not: 'REVOKED' }
        }
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            employeeCode: true,
            department: true,
            position: true,
            avatarUrl: true
          }
        },
        period: {
          select: {
            id: true,
            name: true,
            month: true,
            year: true,
            status: true,
            salaryStatus: true
          }
        },
        items: {
          orderBy: { order: 'asc' }
        }
      }
    });

    if (!slip) return null;

    let signedUrl: string | null = null;
    if (slip.salaryFileUrl) {
      try {
        signedUrl = await getSalarySlipSignedUrl(slip.salaryFileUrl, 600);
      } catch (e) {
        console.error(`[payroll] Failed to sign salaryFileUrl for slip ${slip.id}:`, e);
      }
    }

    const items = (slip.items || []).map((it) => ({
      id: it.id,
      group: it.group,
      name: it.name,
      amount: it.amount != null ? Number(it.amount) : 0,
      order: it.order != null ? Number(it.order) : 0,
      note: it.note || null
    }));

    return {
      id: slip.id,
      periodId: slip.periodId,
      periodName: slip.period.name,
      month: slip.period.month,
      year: slip.period.year,
      salaryStatus: slip.salaryStatus,
      salaryPublishedAt: slip.salaryPublishedAt,
      salaryFileUrl: signedUrl,
      salaryFileType: slip.salaryFileType,
      hasSalaryFile: Boolean(slip.salaryFileUrl),
      totalIncome: slip.totalIncome != null ? Number(slip.totalIncome) : 0,
      totalOther: slip.totalOther != null ? Number(slip.totalOther) : 0,
      totalDeduction: slip.totalDeduction != null ? Number(slip.totalDeduction) : 0,
      netSalary: slip.netSalary != null ? Number(slip.netSalary) : 0,
      remainingAdvance: slip.remainingAdvance != null ? Number(slip.remainingAdvance) : 0,
      standardWorkDays: slip.standardWorkDays != null ? Number(slip.standardWorkDays) : null,
      actualWorkDays: slip.actualWorkDays != null ? Number(slip.actualWorkDays) : null,
      leaveDays: slip.leaveDays != null ? Number(slip.leaveDays) : 0,
      leaveHours: slip.leaveHours != null ? Number(slip.leaveHours) : 0,
      overtimeHours: slip.overtimeHours != null ? Number(slip.overtimeHours) : null,
      note: slip.note || null,
      user: slip.user,
      items
    };
  }
}
