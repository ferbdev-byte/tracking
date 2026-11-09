'use client';
import { approvedPeople, calendarDays, leavesOnDay, type CalendarLeave } from '@/lib/leaveCalendar';
import '@/components/calm/hr/calm-hr.css';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/**
 * LR-011…016 · HR-LV › chế độ Lịch nghỉ: panel "Lịch nghỉ trong tháng", chọn tháng (`type="month"`, 1900-01…2099-12),
 * lưới bắt đầu Thứ Hai (`calendarDays`), ô ngày `aria-pressed`, "{n} đã duyệt" (người distinct có đơn APPROVED phủ ngày),
 * "Có đơn chờ" khi có đơn PENDING phủ ngày. Logic thuần ở `lib/leaveCalendar.ts` (test workspace-ux).
 */
export default function LeaveCalendar({ leaves, month, onMonth, day, onDay }: { leaves: CalendarLeave[]; month: string; onMonth: (value: string) => void; day: string; onDay: (value: string) => void }) {
  return (
    <section className="hr-card hr-card--pad" aria-label="Lịch nghỉ phép">
      <div className="hr-row hr-row--between">
        <div>
          <h2 className="hr-h2">Lịch nghỉ trong tháng</h2>
          <p className="hr-note">Số người đã duyệt · đơn chờ duyệt chưa phải lịch nghỉ chính thức.</p>
        </div>
        <label className="hr-field">
          <span className="hr-note">Tháng</span>
          <input aria-label="Tháng lịch nghỉ" type="month" min="1900-01" max="2099-12" value={month} onChange={e => { if (e.target.value) onMonth(e.target.value); }} className="hr-input" />
        </label>
      </div>
      <div className="hr-cal" role="group" aria-label="Lưới ngày trong tháng, bắt đầu Thứ Hai">
        {WEEKDAYS.map(d => <span key={d} className="hr-wd" aria-hidden="true">{d}</span>)}
        {calendarDays(month).map((date, i) => {
          if (!date) return <span key={`blank-${i}`} className="hr-blank" aria-hidden="true" />;
          const approved = approvedPeople(leaves, date);
          const pending = leavesOnDay(leaves, date).some(l => l.status === 'PENDING');
          return (
            <button key={date} type="button" className="hr-day" aria-pressed={day === date} onClick={() => onDay(date)}>
              <span className="hr-day-n">{Number(date.slice(-2))}</span>
              <span className="hr-day-ap">{approved} đã duyệt</span>
              {pending && <span className="hr-day-pd">Có đơn chờ</span>}
            </button>
          );
        })}
      </div>
      <p className="hr-note">Bao phủ theo ngày lịch thuần (từ ≤ ngày ≤ đến), không có logic cuối tuần/lễ; lưới bắt đầu Thứ Hai. Bấm một ngày để lọc bảng bên dưới.</p>
    </section>
  );
}
