import assert from 'node:assert';
import { calculateDayWorkMetrics, DEFAULT_SHIFT, isShiftDay, ShiftRule } from '../src/utils/workMetrics';

// B116 GĐ2: hours, late, early leave and overtime follow the person's shift plan; with no plan, nothing changes.

// The calculation exactly as it was before shift plans (main at e25e7f32), kept here to compare against.
function legacy(startMin: number, endMin: number | null, nowMin: number, past: boolean, overtimeStatus: boolean) {
  const isOvertimeShift = startMin >= 1050;
  const isLate = !isOvertimeShift && startMin > 495;
  let work = 0, ot = 0, forgot = false;
  if (endMin != null) {
    if (isOvertimeShift) ot = Math.max(0, (endMin - startMin) / 60);
    else {
      work = (Math.max(0, Math.min(Math.min(endMin, 1050), 690) - Math.max(startMin, 480)) + Math.max(0, Math.min(endMin, 1050) - Math.max(startMin, 780))) / 60;
      if (endMin > 1050) ot = (endMin - Math.max(startMin, 1050)) / 60;
    }
  } else {
    const cutoff = overtimeStatus ? 1320 : 1050;
    forgot = past || nowMin > cutoff;
    const maxEst = Math.min(1050, Math.max(startMin, nowMin));
    work = (Math.max(0, Math.min(maxEst, 690) - Math.max(startMin, 480)) + Math.max(0, Math.min(maxEst, 1050) - Math.max(startMin, 780))) / 60;
    if (overtimeStatus && nowMin > 1050) ot = (Math.min(nowMin, 1320) - Math.max(startMin, 1050)) / 60;
  }
  return { isLate, isForgotEndShift: forgot, workHours: Math.round(work * 100) / 100, overtimeHours: Math.round(ot * 100) / 100 };
}

const at = (date: string, minute: number) => new Date(`${date}T${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:00+07:00`);
const day = '2026-12-14'; // a Monday

// 1. No plan and DEFAULT_SHIFT both give the old numbers, on a grid of start/end times (closed shifts and open ones).
{
  let compared = 0;
  for (let s = 300; s <= 1200; s += 25) {
    for (const e of [null, ...Array.from({ length: 40 }, (_, i) => s + 5 + i * 25).filter((x) => x < 1440)]) {
      for (const past of [true, false]) {
        const nowMin = 1000;
        const now = at(day, nowMin);
        const todayStr = past ? '2026-12-15' : day;
        const want = legacy(s, e, nowMin, past, false);
        for (const shift of [undefined, DEFAULT_SHIFT]) {
          const got = calculateDayWorkMetrics({ shiftStart: at(day, s), shiftEnd: e == null ? null : at(day, e), dateStr: day, todayStr, now, shift });
          assert.deepStrictEqual({ isLate: got.isLate, isForgotEndShift: got.isForgotEndShift, workHours: got.workHours, overtimeHours: got.overtimeHours }, want, `start ${s} end ${e} past ${past}`);
          compared++;
        }
      }
    }
  }
  console.log(`PASS: no plan = the old 08:00-17:30 numbers (${compared} cases)`);
}

// 2. A 07:00-16:00 plan with break 11:00-12:00 and 10 minutes grace.
const early: ShiftRule = { startMinute: 420, endMinute: 960, breakStartMinute: 660, breakEndMinute: 720, lateGraceMinutes: 10, days: [1, 2, 3, 4, 5] };
{
  const m = (s: number, e: number) => calculateDayWorkMetrics({ shiftStart: at(day, s), shiftEnd: at(day, e), dateStr: day, todayStr: day, shift: early });
  let r = m(425, 960);
  assert.deepStrictEqual([r.workHours, r.overtimeHours, r.isLate, r.isEarlyLeave], [7.92, 0, false, false]);
  r = m(431, 960);
  assert.strictEqual(r.isLate, true, '07:11 is after 07:00 + 10 minutes');
  r = m(420, 900);
  assert.deepStrictEqual([r.workHours, r.isEarlyLeave, r.earlyLeaveMinutes], [7, true, 60], 'left at 15:00, one hour early');
  r = m(420, 1020);
  assert.deepStrictEqual([r.workHours, r.overtimeHours, r.isEarlyLeave], [8, 1, false], 'overtime starts at the plan end, 16:00');
  r = m(960, 1080);
  assert.deepStrictEqual([r.workHours, r.overtimeHours, r.isLate], [0, 2, false], 'a shift started at the plan end is overtime, never late');
  console.log('PASS: plan hours drive work, late, early leave and overtime');
}

// 3. A plan with no break counts every minute between start and end; the forgot-end cutoff is the plan end.
{
  const straight: ShiftRule = { startMinute: 360, endMinute: 840, breakStartMinute: null, breakEndMinute: null, lateGraceMinutes: 0, days: [1, 2, 3, 4, 5, 6, 7] };
  const r = calculateDayWorkMetrics({ shiftStart: at(day, 360), shiftEnd: at(day, 840), dateStr: day, todayStr: day, shift: straight });
  assert.deepStrictEqual([r.workHours, r.isLate], [8, false]);
  assert.strictEqual(calculateDayWorkMetrics({ shiftStart: at(day, 361), shiftEnd: at(day, 840), dateStr: day, todayStr: day, shift: straight }).isLate, true, 'zero grace: one minute is late');
  const open = calculateDayWorkMetrics({ shiftStart: at(day, 360), shiftEnd: null, dateStr: day, todayStr: day, now: at(day, 850), shift: straight });
  assert.strictEqual(open.isForgotEndShift, true, 'still open ten minutes after 14:00');
  const defaultOpen = calculateDayWorkMetrics({ shiftStart: at(day, 480), shiftEnd: null, dateStr: day, todayStr: day, now: at(day, 850) });
  assert.strictEqual(defaultOpen.isForgotEndShift, false, 'the default plan still waits for 17:30');
  console.log('PASS: no-break plan and forgot-end cutoff');
}

// 4. Days the plan works: 1 = Monday ... 7 = Sunday.
{
  assert.strictEqual(isShiftDay(early, '2026-12-14'), true, 'Monday');
  assert.strictEqual(isShiftDay(early, '2026-12-19'), false, 'Saturday is off in a Monday-Friday plan');
  assert.strictEqual(isShiftDay(DEFAULT_SHIFT, '2026-12-19'), true, 'Saturday works by default');
  assert.strictEqual(isShiftDay(DEFAULT_SHIFT, '2026-12-20'), false, 'Sunday is off by default, as before');
  console.log('PASS: plan days');
}
