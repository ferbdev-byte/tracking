'use client';
import { SalaryRunRow } from '@/lib/payrollRunApi';
import { formatVND } from '@/lib/payrollApi';
export default function PayrollReceipt({ row, month, year, standardWorkDays }: {
    row: SalaryRunRow;
    month: number;
    year: number;
    standardWorkDays: number;
}) {
    const groups = [{ key: 'INCOME', name: 'TIỀN LƯƠNG', total: row.totalIncome }, { key: 'OTHER', name: 'CÁC KHOẢN KHÁC', total: row.totalOther }, { key: 'DEDUCTION', name: 'CÁC KHOẢN GIẢM TRỪ', total: row.totalDeduction }];
    return <article className="rounded-xl overflow-hidden border border-slate-300 bg-white text-slate-900 text-xs" aria-label={`Phiếu lương ${row.name}`}>
    <h3 className="bg-red-700 text-white text-center font-bold px-3 py-4 text-base">PHIẾU LƯƠNG THÁNG {String(month).padStart(2, '0')}/{year}</h3>
    <dl className="p-3 grid grid-cols-[1fr_1fr] gap-2"><dt>MÃ NHÂN VIÊN</dt><dd className="font-semibold">{row.employeeCode}</dd><dt>NHÂN VIÊN</dt><dd className="font-semibold">{row.name}</dd><dt>CHỨC VỤ</dt><dd>{row.position || '—'}</dd><dt>CÔNG CHUẨN</dt><dd>{standardWorkDays} ngày</dd><dt>CÔNG QUY ĐỔI TỪ EXCEL</dt><dd>{row.actualWorkDays ?? '—'}</dd><dt>CÔNG TÍNH LƯƠNG</dt><dd>{row.paidWorkDays ?? '—'}</dd><dt>GIỜ TĂNG CA</dt><dd>{row.overtimeHours} giờ</dd></dl>
    {groups.map(group => <section key={group.key}><div className="bg-red-100 text-red-950 flex justify-between gap-2 px-3 py-2 font-bold"><span>{group.name}</span><span>{formatVND(group.total || 0)}</span></div>{row.items?.filter(item => item.group === group.key && item.amount > 0).map((item, index) => <div key={`${item.name}-${index}`} className="flex justify-between gap-3 border-b border-dashed border-slate-300 px-3 py-2"><span>{item.name}</span><strong className="whitespace-nowrap">{formatVND(item.group === 'INCOME' && !item.isManualOverride ? row.monthlyRates?.[item.name] ?? item.amount : item.amount)}</strong></div>)}</section>)}
    <div className="flex justify-between gap-3 border-t border-slate-300 px-3 py-2"><span>TẠM ỨNG CÒN (THEO DÕI)</span><strong>{formatVND(row.remainingAdvance || 0)}</strong></div>
    <div className="bg-red-700 flex justify-between gap-2 px-3 py-4 font-bold text-white text-sm"><span>LƯƠNG THỰC LÃNH</span><span className="text-yellow-200">{formatVND(row.netSalary || 0)}</span></div>
    <p className="p-3 text-[10px] text-slate-500">Các mức lương tháng được nhân công thực tế/{standardWorkDays}, tối đa {standardWorkDays} công (số ngày trong tháng − 4); khoản chỉnh tay giữ theo duyệt. Bản xem trước để duyệt. Phát hành phiếu và chuyển tiền là hai bước riêng biệt.</p>
  </article>;
}
