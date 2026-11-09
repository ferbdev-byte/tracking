/** Công chuẩn của kỳ lương = số ngày trong tháng − 4 (nghỉ 4 Chủ nhật): 28→24, 29→25, 30→26, 31→27. */
export function standardWorkDays(year: number, month: number): number {
    if (!Number.isInteger(year) || !Number.isInteger(month) || year < 1970 || year > 9999 || month < 1 || month > 12)
        throw new RangeError('Tháng/năm của kỳ lương không hợp lệ.');
    return new Date(Date.UTC(year, month, 0)).getUTCDate() - 4;
}
export const RUN_INCOME_NAMES = ['Lương cơ bản', 'Thưởng công việc', 'Lương trách nhiệm'] as const;
export const RUN_EXTRA_NAMES = { overtime: 'Tăng ca', attendanceBonus: 'Thưởng đủ ngày', support: 'Hỗ trợ khác', deduction: 'Khấu trừ kỳ này' } as const;
export type RunAdjustment = {
    slipId: string;
    overtime: number;
    attendanceBonus: number;
    support: number;
    deduction: number;
};
export type RunItem = {
    id?: string;
    group: 'INCOME' | 'OTHER' | 'DEDUCTION';
    name: string;
    amount: number;
    order: number;
    isManualOverride: boolean;
    overrideNote?: string | null;
};
export function money(value: bigint | number | string): number {
    const amount = Number(value);
    if (!Number.isSafeInteger(amount) || amount < 0)
        throw new Error('Số tiền phải là số nguyên VND không âm, trong giới hạn an toàn.');
    return amount;
}
export function prepareRunItems(profile: {
    baseSalary: bigint | number;
    positionBonus: bigint | number;
    responsibilityBonus: bigint | number;
}, actualDays: number, standardDays: number, existing: RunItem[], adjustment?: RunAdjustment) {
    if (!Number.isFinite(actualDays) || actualDays < 0 || !Number.isSafeInteger(Math.round(actualDays * 1e6)))
        throw new Error('Công thực tế không hợp lệ.');
    if (!Number.isInteger(standardDays) || standardDays < 1 || standardDays > 31)
        throw new Error('Công chuẩn không hợp lệ.');
    const units = BigInt(Math.round(Math.min(actualDays, standardDays) * 1e6));
    const denominator = BigInt(standardDays * 1e6);
    const nominal = [profile.baseSalary, profile.positionBonus, profile.responsibilityBonus].map(value => BigInt(money(value)));
    const target = ((nominal.reduce((a, b) => a + b, 0n) * units) + denominator / 2n) / denominator;
    const allocations = nominal.map(value => value * units / denominator);
    const remainders = nominal.map((value, index) => ({ index, value: value * units % denominator })).sort((a, b) => a.value === b.value ? a.index - b.index : a.value > b.value ? -1 : 1);
    const residual = Number(target - allocations.reduce((a, b) => a + b, 0n));
    for (let i = 0; i < residual; i++)
        allocations[remainders[i].index]++;
    const items = existing.map(item => ({ ...item, amount: money(item.amount) }));
    const warnings: string[] = [];
    function put(name: string, group: RunItem['group'], amount: number, manual: boolean, order: number) {
        const matches = items.filter(item => item.name === name && item.group === group);
        if (matches.length > 1)
            throw new Error(`Khoản "${name}" bị trùng; cần đối soát trước khi tạo phiếu.`);
        const old = matches[0];
        if (old && !manual && old.isManualOverride) {
            warnings.push(`Giữ chỉnh tay: ${name}`);
            return;
        }
        if (old)
            Object.assign(old, { amount, isManualOverride: manual, overrideNote: manual ? 'Kế toán duyệt trong bảng chuẩn bị lương' : old.overrideNote });
        else
            items.push({ name, group, amount, order, isManualOverride: manual, overrideNote: manual ? 'Kế toán duyệt trong bảng chuẩn bị lương' : null });
    }
    allocations.forEach((amount, index) => put(RUN_INCOME_NAMES[index], 'INCOME', money(amount), false, index));
    const adjustments = { slipId: adjustment?.slipId || '', overtime: 0, attendanceBonus: 0, support: 0, deduction: 0 };
    (Object.keys(RUN_EXTRA_NAMES) as Array<keyof typeof RUN_EXTRA_NAMES>).forEach((key, index) => {
        const group = key === 'deduction' ? 'DEDUCTION' : 'OTHER';
        const old = items.filter(item => item.name === RUN_EXTRA_NAMES[key] && item.group === group);
        if (old.length > 1)
            throw new Error(`Khoản "${RUN_EXTRA_NAMES[key]}" bị trùng.`);
        const amount = money(adjustment ? adjustment[key] : old[0]?.amount || 0);
        adjustments[key] = amount;
        put(RUN_EXTRA_NAMES[key], group, amount, true, 10 + index);
    });
    const totals = { totalIncome: 0, totalOther: 0, totalDeduction: 0, netSalary: 0 };
    for (const item of items) {
        const field = item.group === 'INCOME' ? 'totalIncome' : item.group === 'OTHER' ? 'totalOther' : 'totalDeduction';
        totals[field] = money(totals[field] + item.amount);
    }
    totals.netSalary = totals.totalIncome + totals.totalOther - totals.totalDeduction;
    if (!Number.isSafeInteger(totals.netSalary) || totals.netSalary < 0)
        throw new Error('Thực lãnh âm hoặc vượt giới hạn; cần kiểm tra khấu trừ.');
    return { items, adjustments, warnings, ...totals };
}
