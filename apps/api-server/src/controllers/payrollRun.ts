import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { money, prepareRunItems, STANDARD_WORK_DAYS, RunItem } from '../utils/payrollRun';
const amount = z.number().int().min(0).max(1000000000000);
export const payrollRunSchema = z.object({
    mode: z.enum(['preview', 'save']),
    adjustments: z.array(z.object({ slipId: z.string().uuid(), overtime: amount, attendanceBonus: amount, support: amount, deduction: amount }).strict()).max(500).default([]),
    selectedSlipIds: z.array(z.string().uuid()).min(1).max(500).optional(),
    revision: z.string().regex(/^[a-f0-9]{64}$/).optional(),
    confirm: z.literal(true).optional(),
}).strict();
class RunError extends Error {
    constructor(public status: number, message: string) { super(message); }
}
type Input = z.infer<typeof payrollRunSchema>;
async function prepare(tx: Prisma.TransactionClient, organizationId: string, id: string, input: Input) {
    const period = await tx.payrollPeriod.findFirst({ where: { id, organizationId }, include: { slips: { orderBy: { id: 'asc' }, include: { user: { select: { fullName: true, employeeCode: true, isActive: true, organizationId: true, position: true } }, items: { orderBy: { id: 'asc' } } } } } });
    if (!period)
        throw new RunError(404, 'Không tìm thấy kỳ công.');
    if (input.mode === 'save' && (period.status !== 'DRAFT' || period.salaryStatus !== 'DRAFT'))
        throw new RunError(409, 'Chỉ lập phiếu khi bảng công và phiếu lương còn là bản nháp. Phiếu đã phát hành không được tính lại.');
    if (!period.slips.length || period.slips.length > 500)
        throw new RunError(400, 'Cần nhập bảng công trước; mỗi lần tối đa 500 nhân viên.');

    const ids = new Set(period.slips.map(s => s.id));
    const edits = new Map(input.adjustments.map(a => [a.slipId, a]));
    if (edits.size !== input.adjustments.length || input.adjustments.some(a => !ids.has(a.slipId)))
        throw new RunError(400, 'Nhân viên bị trùng hoặc không thuộc kỳ công này.');
    const profiles = await tx.employeeSalaryProfile.findMany({ where: { organizationId, userId: { in: period.slips.map(s => s.userId) } }, orderBy: { id: 'asc' } });
    const rows = period.slips.filter(slip => slip.salaryStatus === 'DRAFT').map(slip => {
        const profile = profiles.find(p => p.userId === slip.userId);
        let monthlyRates: Record<string, number> | undefined;
        const identity = { salaryStatus: slip.salaryStatus, slipId: slip.id, employeeCode: slip.user.employeeCode, name: slip.user.fullName || slip.user.employeeCode || 'Nhân viên', position: slip.user.position, actualWorkDays: slip.actualWorkDays, overtimeHours: slip.overtimeHours || 0, remainingAdvance: money(slip.remainingAdvance ?? 0n), sourceStandardWorkDays: slip.standardWorkDays };
        try {
            monthlyRates = profile ? { 'Lương cơ bản': money(profile.baseSalary), 'Thưởng công việc': money(profile.positionBonus), 'Lương trách nhiệm': money(profile.responsibilityBonus) } : undefined;
            if (!slip.user.isActive || slip.user.organizationId !== organizationId)
                throw new Error('Tài khoản không còn hoạt động trong tổ chức.');
            if (!slip.user.employeeCode)
                throw new Error('Thiếu mã nhân viên.');
            if (slip.standardWorkDays !== STANDARD_WORK_DAYS)
                throw new Error('Công chuẩn của bản nháp này chưa là 28. Hãy nhập lại Excel và xác nhận quy tắc 28 công trước.');
            if (slip.actualWorkDays === null)
                throw new Error('Chưa có công thực tế; cần nhập bảng công.');
            if (!profile)
                throw new Error('Chưa có hồ sơ lương; hãy thiết lập mức lương trước.');
            if (money(profile.baseSalary) + money(profile.positionBonus) + money(profile.responsibilityBonus) <= 0 && slip.actualWorkDays > 0) throw new Error('Chưa thiết lập mức lương tháng. Bổ sung mức lương trước khi phát phiếu.');
            const existing: RunItem[] = slip.items.map(item => ({ id: item.id, name: item.name, group: item.group, amount: money(item.amount), order: item.order, isManualOverride: item.isManualOverride, overrideNote: item.overrideNote }));
            const result = prepareRunItems(profile, slip.actualWorkDays, existing, edits.get(slip.id));
            result.adjustments.slipId = slip.id;
            if (slip.salaryFileUrl)
                result.warnings.push('Có file phiếu lương cũ: cần đối chiếu nội dung file trước khi phát hành.');
            return { ...identity, ...result, paidWorkDays: Math.min(slip.actualWorkDays, STANDARD_WORK_DAYS), monthlyRates: { 'Lương cơ bản': money(profile.baseSalary), 'Thưởng công việc': money(profile.positionBonus), 'Lương trách nhiệm': money(profile.responsibilityBonus) }, error: null };
        }
        catch (error) {
            return { ...identity, monthlyRates, error: error instanceof Error ? error.message : 'Dữ liệu không hợp lệ.' };
        }
    });
    const normalized = rows.map(row => 'adjustments' in row ? row.adjustments : edits.get(row.slipId) || null);
    const revision = createHash('sha256').update(JSON.stringify({ period, profiles, adjustments: normalized }, (_, value) => typeof value === 'bigint' ? value.toString() : value)).digest('hex');
    const publishedRows = period.slips.filter(s => s.salaryStatus === 'PUBLISHED').map(s => ({ slipId: s.id, name: s.user.fullName || s.user.employeeCode || 'Nhân viên', employeeCode: s.user.employeeCode, position: s.user.position, salaryStatus: s.salaryStatus, actualWorkDays: s.actualWorkDays, overtimeHours: s.overtimeHours || 0, sourceStandardWorkDays: s.standardWorkDays, error: null, totalIncome: money(s.totalIncome), totalOther: money(s.totalOther), totalDeduction: money(s.totalDeduction), netSalary: money(s.netSalary), items: s.items.map(item => ({ name: item.name, group: item.group, amount: money(item.amount), isManualOverride: item.isManualOverride })), monthlyRates: undefined }));
    return { periodStatus: period.status, salaryStatus: period.salaryStatus, supportsSelection: true, canPrepare: period.status === 'DRAFT' && period.salaryStatus === 'DRAFT', publishedRows, revision, standardWorkDays: STANDARD_WORK_DAYS, periodName: period.name, month: period.month, year: period.year, rows, ready: rows.every(row => !row.error) };
}
export async function payrollRun(req: AuthorizedRequest, res: Response) {
    res.setHeader('Cache-Control', 'private, no-store');
    const user = req.authUser;
    if (!user)
        return res.status(401).json({ error: 'Unauthorized' });
    if (!['SUPER_ADMIN', 'ACCOUNTANT', 'IT'].includes(user.role))
        return res.status(403).json({ error: 'Không có quyền chuẩn bị phiếu lương.' });
    const input = payrollRunSchema.safeParse(req.body);
    if (!input.success)
        return res.status(400).json({ error: 'Dữ liệu khoản lương không hợp lệ. Số tiền phải là số nguyên VND không âm.' });
    if (input.data.mode === 'save' && (!input.data.revision || !input.data.confirm))
        return res.status(400).json({ error: 'Cần xem trước và xác nhận trước khi lưu.' });
    try {
        const result = await prisma.$transaction(async (tx) => {
            if (input.data.mode === 'save') {
                const found = await tx.$queryRaw<Array<{
                    id: string;
                }>> `SELECT "id" FROM "PayrollPeriod" WHERE "id" = ${req.params.id} AND "organizationId" = ${user.organizationId} FOR UPDATE`;
                if (!found.length)
                    throw new RunError(404, 'Không tìm thấy kỳ công.');
            }
            const preview = await prepare(tx, user.organizationId, req.params.id, input.data);
            if (input.data.mode === 'preview')
                return preview;
            if (preview.revision !== input.data.revision)
                throw new RunError(409, 'Dữ liệu vừa thay đổi. Hãy xem trước lại; chưa có phiếu nào được lưu.');
            const selected = input.data.selectedSlipIds;
            const targetRows = selected ? preview.rows.filter(row => selected.includes(row.slipId)) : preview.rows;
            if (selected && (new Set(selected).size !== selected.length || targetRows.length !== selected.length)) throw new RunError(400, 'Danh sách chọn không hợp lệ hoặc phiếu đã phát hành.');
            if (!targetRows.length || targetRows.some(row => row.error))
                throw new RunError(400, 'Cần xử lý các dòng lỗi trước khi lưu; chưa có phiếu nào được lưu.');
            for (const row of targetRows) {
                if (!('items' in row))
                    throw new RunError(400, 'Dòng dữ liệu chưa sẵn sàng.');
                for (const item of row.items) {
                    const data = { name: item.name, group: item.group, amount: BigInt(item.amount), order: item.order, isManualOverride: item.isManualOverride, overrideNote: item.overrideNote };
                    if (item.id)
                        await tx.payrollItem.update({ where: { id: item.id }, data });
                    else
                        await tx.payrollItem.create({ data: { slipId: row.slipId, ...data } });
                }
                await tx.payrollSlip.update({ where: { id: row.slipId }, data: { standardWorkDays: STANDARD_WORK_DAYS, totalIncome: BigInt(row.totalIncome), totalOther: BigInt(row.totalOther), totalDeduction: BigInt(row.totalDeduction), netSalary: BigInt(row.netSalary), hasSalaryProfile: true, autoCalculatedAt: new Date() } });
            }
            await tx.auditLog.create({ data: { organizationId: user.organizationId, actorUserId: user.id, resourceType: 'PayrollPeriod', resourceId: req.params.id, action: 'PAYROLL_RUN_PREPARED', metadata: JSON.stringify({ standardWorkDays: STANDARD_WORK_DAYS, count: targetRows.length, revision: preview.revision }) } });
            return { savedCount: targetRows.length };
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 20000 });
        return res.json({ data: result });
    }
    catch (error) {
        const retry = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
        return res.status(error instanceof RunError ? error.status : retry ? 409 : 500).json({ error: error instanceof RunError ? error.message : retry ? 'Dữ liệu đang được cập nhật. Hãy xem trước lại rồi thử lưu.' : 'Không thể chuẩn bị phiếu lương. Vui lòng thử lại.' });
    }
}
