// Hôm nay ideas 1–4 (owner 04/11/2026): ring, contextual action/reminder, timeline, mini route, week strip.
const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id === '@react-native-async-storage/async-storage') return { getItem: async () => null };
  return originalRequire.apply(this, arguments as any);
};
const assert = require('assert');
const h = require('../src/utils/homeToday');
const at = (hm: string, date = '2026-11-04') => Date.parse(`${date}T${hm}:00+07:00`); // Wednesday

// 1. Ring: 07:30 → 17:30, lunch 11:30–13:00 = 40%–55%.
let r = h.ringModel('ACTIVE', at('12:30'), false, at('07:30'));
assert.deepStrictEqual([r.from, r.to, r.lunchFrom, r.lunchTo], [0, 50, 40, 55]);
assert.strictEqual(r.caption, 'còn 5h 00m');
assert.strictEqual(h.ringModel('ACTIVE', at('17:10'), false, at('07:45')).caption, 'còn 20 phút');
assert.strictEqual(h.ringModel('ACTIVE', at('18:00'), false, at('07:45')).to, 100, 'capped at the end');
assert.strictEqual(h.ringModel('OVERTIME', at('19:00'), true, at('07:30')).endLabel, '22:00');
assert.strictEqual(h.ringModel('NO_SHIFT', at('07:00'), false).caption, 'Vào ca từ 07:30');
assert.strictEqual(h.ringModel('NO_SHIFT', at('08:00'), false).caption, 'Vào ca tới 08:15');
assert.strictEqual(h.ringModel('NO_SHIFT', at('09:00'), false).caption, 'Chưa vào ca');
assert.strictEqual(h.ringModel('ENDED', at('18:00'), false).caption, 'Ca đã kết thúc');

// 2. One main action and one reminder line.
assert.strictEqual(h.homeAction('ACTIVE', false), 'checkin');
assert.strictEqual(h.homeAction('OVERTIME', false), 'checkin');
assert.strictEqual(h.homeAction('ON_BREAK', false), 'resume');
assert.strictEqual(h.homeAction('ENDED', true), 'history');
assert.strictEqual(h.homeAction('NO_SHIFT', true), 'start');
assert.strictEqual(h.homeAction('NO_SHIFT', false), 'none');
assert.match(h.homeNudge('ACTIVE', at('11:20')).text, /11:30 nghỉ trưa · GPS tạm dừng tới 13:00/);
assert.match(h.homeNudge('ACTIVE', at('12:10')).text, /Đang nghỉ trưa/);
assert.strictEqual(h.homeNudge('ACTIVE', at('09:00')), null, 'no noise mid-morning');
assert.match(h.homeNudge('ACTIVE', at('16:40'), { reportDue: true }).text, /Nhớ gửi báo cáo ngày trước 17:30/);
assert.strictEqual(h.homeNudge('ACTIVE', at('16:40'), { reportDue: false }), null);
assert.match(h.homeNudge('ACTIVE', at('17:10')).text, /Đăng ký tăng ca trước 17:30 \(còn 20 phút\)/);
assert.match(h.homeNudge('OVERTIME', at('21:45')).text, /còn 15 phút/);
assert.match(h.homeNudge('NO_SHIFT', at('08:00'), { canStart: true }).text, /mở tới 08:15 · còn 15 phút/);
assert.strictEqual(h.homeNudge('NO_SHIFT', at('09:00'), { canStart: false }), null);
assert.match(h.homeNudge('ENDED', at('18:00'), { reportDue: true }).text, /Báo cáo ngày chưa gửi/);
// B179: someone exempt from attendance gets no reminder to start a shift and no admission deadline on the ring.
assert.strictEqual(h.homeNudge('NO_SHIFT', at('08:00'), { canStart: true, exempt: true }), null);
assert.strictEqual(h.homeNudge('NO_SHIFT', at('07:00'), { canStart: true, exempt: true }), null);
assert.strictEqual(h.ringModel('NO_SHIFT', at('07:00'), false, null, true).caption, 'Chưa vào ca');
assert.strictEqual(h.ringModel('NO_SHIFT', at('08:00'), false, null, true).caption, 'Chưa vào ca');
assert.match(h.homeNudge('ACTIVE', at('11:20'), { exempt: true }).text, /11:30 nghỉ trưa/, 'in a shift the usual lines stay');

// 3. Timeline: today only, ordered, with durations and sync state.
const items = h.buildTimeline({
  starts: [at('07:42'), at('07:40', '2026-11-03')],
  breaks: [{ startTime: new Date(at('10:00')).toISOString(), endTime: new Date(at('10:15')).toISOString() }, { startTime: new Date(at('14:00')).toISOString(), endTime: null }],
  checkins: [{ deviceTime: new Date(at('09:10')).toISOString(), synced: 1 }, { deviceTime: new Date(at('13:05')).toISOString(), synced: 0, locationUnavailable: 1 }],
  overtimeStart: null, ends: [],
}, at('14:30'));
assert.deepStrictEqual(items.map((i: any) => [h.vnTime(i.at), i.title, i.sub || '']), [
  ['07:42', 'Vào ca', ''], ['09:10', 'Check-in ảnh', 'kèm GPS · đã gửi'], ['10:00', 'Tạm rời ca', '15 phút'], ['10:15', 'Quay lại ca', ''],
  ['13:05', 'Check-in ảnh', 'không kèm GPS · chờ gửi'], ['14:00', 'Tạm rời ca', 'đang tạm rời · 30 phút'],
]);

// 4a. Route: 3 real moves of ~111 m; standing-still jitter, a 50 m+ accuracy fix and a teleport are ignored.
const p = (lat: number, lng: number, hm: string, accuracy = 8) => ({ latitude: lat, longitude: lng, accuracy, deviceTime: new Date(at(hm)).toISOString() });
const route = h.routeModel([
  p(10, 105, '08:00'), p(10.00003, 105, '08:01'), p(10.001, 105, '08:03'), p(10.002, 105, '08:05'),
  p(10.5, 105, '08:06'), p(10.003, 105, '08:08', 120), p(10.003, 105, '08:09'),
], 140, 64, [{ latitude: 10.002, longitude: 105 }]);
assert.strictEqual(route.count, 4); assert.strictEqual(route.km, 0.3);
assert.match(route.path, /^M[\d.]+ [\d.]+( L[\d.]+ [\d.]+){3}$/);
assert.strictEqual(route.marks.length, 1);
assert.ok(route.start.y > route.end.y, 'north is up');
assert.strictEqual(h.routeModel([p(10, 105, '08:00')], 140, 64).path, '', 'one point: no route');

// 4b. Week Mon–Sat, VN days.
let w = h.weekModel([at('07:40', '2026-11-02'), at('07:50', '2026-11-03')], at('09:00'), 'ACTIVE');
assert.deepStrictEqual(w.days.map((d: any) => d.state), ['worked', 'worked', 'live', 'future', 'future', 'future']);
assert.deepStrictEqual([w.worked, w.elapsed], [3, 3]);
w = h.weekModel([at('07:40', '2026-11-02')], at('09:00'), 'NO_SHIFT');
assert.deepStrictEqual(w.days.slice(0, 3).map((d: any) => d.state), ['worked', 'missed', 'today']);
w = h.weekModel([], at('10:00', '2026-11-08'), 'NO_SHIFT'); // Sunday
assert.strictEqual(w.elapsed, 6, 'Sunday: the whole Mon–Sat week has passed');
console.log('home-today: ring, action/reminder, timeline, route, week passed');
