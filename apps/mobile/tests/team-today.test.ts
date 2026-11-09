// Đội ideas 1–5 (owner 04/11/2026): status groups, Cần để ý, filters, grouping, card line, detail helpers.
const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id === '@react-native-async-storage/async-storage') return { getItem: async () => null };
  return originalRequire.apply(this, arguments as any);
};
const assert = require('assert');
const t = require('../src/utils/teamToday');
const at = (hm: string, date = '2026-11-04') => Date.parse(`${date}T${hm}:00+07:00`); // Wednesday
const iso = (hm: string, date?: string) => new Date(at(hm, date)).toISOString();
const open = (hm: string) => ({ status: 'ACTIVE', startTime: iso(hm), endTime: null });
const E = (id: string, extra: any) => ({ id, fullName: id, department: 'Kinh doanh', team: 'Rạch Giá', trackingStatus: 'NOT_STARTED', checkinCountToday: 0, shift: { status: 'NOT_STARTED', startTime: null, endTime: null }, ...extra });

const team = [
  E('An', { trackingStatus: 'LIVE', shift: open('07:40'), checkinCountToday: 3, secondsSinceLastGps: 40 }),
  E('Bình', { trackingStatus: 'OFFLINE', trackingStatusLabel: 'Mất tín hiệu', shift: open('07:45'), checkinCountToday: 1, secondsSinceLastGps: 2520, phone: '+84 912 345 678' }),
  E('Chi', { trackingStatus: 'STALE', shift: open('07:50'), checkinCountToday: 2, secondsSinceLastGps: 1200 }),
  E('Dũng', { trackingStatus: 'PRIVACY_PAUSED', shift: open('07:35'), checkinCountToday: 0 }),
  E('Em', { trackingStatus: 'NOT_STARTED' }),
  E('Giang', { trackingStatus: 'NOT_STARTED', attendanceMode: 'EXEMPT', team: null, department: 'Kho' }),
  E('Hà', { trackingStatus: 'OFFLINE', trackingStatusLabel: 'Đã kết thúc ca', shift: { status: 'ENDED', startTime: iso('07:31'), endTime: iso('11:00') }, checkinCountToday: 1 }),
  E('Huy', { trackingStatus: 'LIVE', shift: open('07:42'), checkinCountToday: 0, secondsSinceLastGps: 30 }),
  E('Lan', { trackingStatus: 'NOT_STARTED' }),
];

// 1. Groups and the summary bar.
assert.deepStrictEqual(team.map(e => t.teamGroup(e)), ['live', 'lost', 'stale', 'hidden', 'none', 'none', 'ended', 'live', 'none']);
// After 17:30 GPS is paused for everyone: out of a shift that is "ended"/"none", not "hidden".
assert.strictEqual(t.teamGroup(E('Tối', { trackingStatus: 'PRIVACY_PAUSED' })), 'none');
assert.strictEqual(t.teamGroup(E('Về', { trackingStatus: 'PRIVACY_PAUSED', shift: { status: 'ENDED', startTime: iso('07:30'), endTime: iso('17:00') } })), 'ended');
const sum = t.teamSummary(team);
assert.deepStrictEqual([sum.total, sum.working, sum.checkins], [9, 5, 7]);
assert.deepStrictEqual(sum.counts, { live: 2, stale: 1, lost: 1, hidden: 1, ended: 1, none: 3 });
assert.strictEqual(t.teamGroup(E('x', { trackingStatus: 'LIVE', allowTrackingWithoutShift: true, shift: { status: 'WORKING', startTime: null } })), 'live', 'tracked without a shift counts as working');

// 2. Cần để ý at 10:00: lost, stale ≥ 15 min, late (not exempt, not on leave), 2 h without check-in. One line each.
const leave = t.onLeaveToday([{ userId: 'Lan', status: 'APPROVED', startDate: '2026-11-03T17:00:00.000Z', endDate: '2026-11-04T17:00:00.000Z' }, { userId: 'Em', status: 'PENDING', startDate: iso('00:00'), endDate: iso('00:00') }], at('10:00'));
assert.deepStrictEqual([...leave], ['Lan']);
const att = t.teamAttention(team, at('10:00'), leave);
assert.deepStrictEqual(att.map((a: any) => [a.name, a.kind, a.text]), [
  ['Bình', 'lost', 'Mất tín hiệu 42 phút'], ['Chi', 'stale', 'Tín hiệu cũ 20 phút'], ['Em', 'late', 'Quá 08:15 chưa vào ca'],
  ['Dũng', 'nocheckin', 'Vào ca 2h 25m, chưa check-in'], ['Huy', 'nocheckin', 'Vào ca 2h 18m, chưa check-in'],
]);
assert.ok(!t.teamAttention(team, at('08:00')).some((a: any) => a.kind === 'late'), 'nobody is late before 08:15');
assert.ok(!t.teamAttention(team, at('10:00', '2026-11-08')).some((a: any) => a.kind === 'late'), 'Sunday: nobody is late');

// 3. Filters and grouping.
assert.deepStrictEqual(t.filterTeam(team, 'working').map((e: any) => e.id), ['An', 'Bình', 'Chi', 'Dũng', 'Huy']);
assert.deepStrictEqual(t.filterTeam(team, 'attention', att).length, 5);
assert.deepStrictEqual(t.filterTeam(team, 'none').map((e: any) => e.id), ['Em', 'Giang', 'Lan']);
assert.deepStrictEqual(t.filterTeam(team, 'g:hidden').map((e: any) => e.id), ['Dũng']);
const units = t.groupByUnit(team, att);
assert.deepStrictEqual(units.map((u: any) => [u.label, u.working, u.total]), [['Kho', 0, 1], ['Kinh doanh • Rạch Giá', 5, 8]]);
assert.deepStrictEqual(units[1].people.slice(0, 5).map((e: any) => e.id), ['Bình', 'Chi', 'Dũng', 'Em', 'Huy'], 'flagged people first');

// 4. Card line, worked time, phone.
assert.strictEqual(t.cardLine(team[0]), 'Vào 07:40 · 3 check-in · GPS vừa xong');
assert.strictEqual(t.cardLine(team[1]), 'Vào 07:45 · 1 check-in · GPS 42 phút trước');
assert.strictEqual(t.cardLine(team[3]), 'Vào 07:35 · 0 check-in', 'privacy-hidden: no GPS age');
assert.strictEqual(t.cardLine(team[4]), 'Chưa vào ca · 0 check-in');
assert.strictEqual(t.cardLine(team[6]), 'Vào 07:31 · Kết thúc 11:00 · 1 check-in');
assert.strictEqual(t.workedText(team[0], at('09:40')), '2h 00m');
assert.strictEqual(t.workedText(team[6], at('15:00')), '3h 29m');
assert.strictEqual(t.dialable('+84 912 345 678'), '0912345678');
assert.strictEqual(t.dialable(''), null);

// 5. Week from timesheet-range.
assert.deepStrictEqual(t.weekRange(at('10:00')), { startDate: '2026-11-02', endDate: '2026-11-04' });
const starts = t.startsFromTimesheet([{ userId: 'An', date: '2026-11-02', checkinTime: '07:40' }, { userId: 'An', date: '2026-11-03', checkinTime: '-' }, { userId: 'Bình', date: '2026-11-03', checkinTime: '07:50' }], 'An');
assert.deepStrictEqual(starts, [at('07:40', '2026-11-02')]);
console.log('team-today: groups, attention, filters, units, card line, week passed');

// Hướng B: three groups. In a shift → Đang làm (weak signal first); ended → Đã về; else Chưa vào ca.
const sec = t.teamSections(team);
assert.deepStrictEqual(sec.working.map((e: any) => e.id), ['Bình', 'Chi', 'Dũng', 'An', 'Huy']);
assert.deepStrictEqual(sec.ended.map((e: any) => e.id), ['Hà']);
assert.deepStrictEqual(sec.none.map((e: any) => e.id), ['Em', 'Giang', 'Lan']);
console.log('team-today: sections passed');
