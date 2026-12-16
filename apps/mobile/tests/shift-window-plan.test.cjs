// B116 GĐ2 bổ sung: app theo ca được gán. Vào ca từ 45 phút trước tới 45 phút sau giờ vào ca, GPS và nghỉ theo ca,
// ca tự kết thúc lúc giờ ra + 30 phút. Không có ca được gán: mọi mốc như cũ (07:30-08:15, 17:30). Dữ liệu mẫu, không mạng.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
let now = Date.parse('2026-12-16T08:00:00+07:00');
class Clock extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
const store = new Map();
const storage = { default: { getItem: async k => store.get(k) ?? null, setItem: async (k, v) => { store.set(k, v); }, removeItem: async k => { store.delete(k); } } };
function load(file, mocks) {
  const output = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: output, exports: output.exports, Date: Clock, require: id => { if (!(id in mocks)) throw Error(id); return mocks[id]; } });
  return output.exports;
}
const fresh = () => {
  const policy = load('utils/trackingPolicy.ts', {});
  const privacy = load('services/ShiftPrivacy.ts', { './DeveloperGpsPrivacyState': { gpsLocallyPaused: async () => false }, '@react-native-async-storage/async-storage': storage, '../utils/trackingPolicy': policy, 'expo-notifications': { getAllScheduledNotificationsAsync: async () => [] } });
  return { policy, privacy };
};
const at = t => Date.parse(`2026-12-16T${t}+07:00`);
const time = t => { now = at(t); };
// Ca chiều mẫu: 13:00-21:00, nghỉ 17:00-17:30, trễ sau 10 phút (dạng máy chủ trả về, có thêm chữ giờ).
const AFTERNOON = { startMinute: 780, endMinute: 1260, breakStartMinute: 1020, breakEndMinute: 1050, lateGraceMinutes: 10, start: '13:00', startFrom: '12:15' };
const NO_BREAK = { startMinute: 360, endMinute: 840, breakStartMinute: null, breakEndMinute: null, lateGraceMinutes: 15 };
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log('PASS: ' + name); } catch (e) { failed++; console.log('FAIL: ' + name + '\n  ' + String(e.stack || e.message).split('\n').slice(0, 4).join('\n  ')); } };

(async () => {
  const { policy, privacy } = fresh();
  const shift = (status, start) => { store.set('user', JSON.stringify({ id: 'nv', role: 'USER' })); store.set('attendance_shift_status', status); store.set('attendance_shift_start_time', String(start)); };

  await check('no plan: everything as before', async () => {
    assert.equal(privacy.SHIFT_HOURS.admission, '07:30–08:15'); assert.equal(privacy.SHIFT_HOURS.end, '17:30'); assert.equal(privacy.SHIFT_HOURS.late, '08:15');
    assert.deepEqual(['07:29:59', '07:30:00', '08:15:00', '08:15:01', '12:20:00'].map(t => policy.canStartAttendance(at(t), 'USER')), [false, true, true, false, false]);
    assert.deepEqual(['07:00:00', '12:00:00', '19:00:00'].map(t => policy.getTrackingPolicy(at(t))), ['BEFORE_WORK', 'LUNCH_BREAK', 'AFTER_WORK']);
    assert.equal(policy.isLateStart(at('08:15:00')), false); assert.equal(policy.isLateStart(at('08:15:01')), true);
  });

  await check('assigned 13:00 shift: Vào ca 12:15-13:45, texts follow the shift', async () => {
    await privacy.saveShiftPlan(AFTERNOON);
    assert.deepEqual(JSON.parse(store.get(privacy.SHIFT_PLAN_KEY)), { startMinute: 780, endMinute: 1260, breakStartMinute: 1020, breakEndMinute: 1050, lateGraceMinutes: 10 });
    assert.deepEqual(['08:00:00', '12:14:59', '12:15:00', '13:45:00', '13:45:01'].map(t => policy.canStartAttendance(at(t), 'USER')), [false, false, true, true, false]);
    assert.equal(policy.canStartAttendance(at('08:00:00'), 'IT'), true);
    assert.equal(privacy.SHIFT_HOURS.admission, '12:15–13:45'); assert.equal(privacy.SHIFT_HOURS.end, '21:30');
    assert.equal(privacy.SHIFT_HOURS.lunch, '17:00–17:30'); assert.equal(privacy.SHIFT_HOURS.overtime, '21:00–21:29'); assert.equal(privacy.SHIFT_HOURS.late, '13:10');
    assert.equal(privacy.SHIFT_HOURS.overtimeEnd, '22:00');
    assert.deepEqual(['12:00:00', '17:10:00', '19:00:00', '21:30:00'].map(t => policy.getTrackingPolicy(at(t))), ['BEFORE_WORK', 'LUNCH_BREAK', 'ALLOWED', 'AFTER_WORK']);
    assert.equal(policy.getFixedTrackingPolicy(at('19:00:00')), 'AFTER_WORK', 'tracking without a shift keeps the fixed day');
    assert.deepEqual(['20:59:59', '21:00:00', '21:29:59', '21:30:00'].map(t => privacy.overtimeRegistrationOpen(at(t))), [false, true, true, false]);
    assert.equal(policy.isLateStart(at('13:10:00')), false); assert.equal(policy.isLateStart(at('13:10:01')), true);
  });

  await check('assigned shift: GPS in the shift, pause at the plan break, ends itself at 21:30', async () => {
    shift('ACTIVE', at('12:20:00'));
    time('12:30:00'); assert.equal(await privacy.canCollectLocation(), true, 'inside the shift before 13:00');
    time('17:10:00'); assert.equal(await privacy.canCollectLocation(), false, 'plan break');
    await privacy.enforceLocalPrivacy(); assert.equal(store.get('attendance_shift_status'), 'ON_BREAK');
    store.set('attendance_shift_status', 'ACTIVE');
    time('17:40:00'); assert.equal(await privacy.canCollectLocation(), false, 'after the break the confirmation is still needed');
    await privacy.confirmAfternoonResume('nv'); assert.equal(await privacy.canCollectLocation(), true);
    time('19:00:00'); assert.equal(await privacy.canCollectLocation(), true, 'after 17:30, still in the shift');
    assert.equal(await privacy.enforceLocalPrivacy(), false); assert.equal(store.get('attendance_shift_status'), 'ACTIVE', 'not ended at 17:30');
    time('21:30:00'); assert.equal(await privacy.canCollectLocation(), false);
    await privacy.enforceLocalPrivacy(); assert.equal(store.get('attendance_shift_status'), 'ENDED', 'ended at plan end + 30');
  });

  await check('a fresh app process (background task) reads the saved shift before deciding', async () => {
    const other = fresh();
    assert.equal(other.privacy.SHIFT_HOURS.end, '17:30', 'nothing loaded yet');
    shift('ACTIVE', at('12:20:00'));
    time('19:00:00'); store.set('privacy_resume_nv_' + other.privacy.privacyDay(now), String(at('17:40:00')));
    assert.equal(await other.privacy.canCollectLocation(), true);
    assert.equal(other.privacy.SHIFT_HOURS.end, '21:30');
    assert.equal(await other.privacy.readOvertimeStart(), null);
  });

  await check('a shift with no break never pauses for lunch', async () => {
    await privacy.saveShiftPlan(NO_BREAK);
    shift('ACTIVE', at('05:50:00'));
    time('12:00:00'); assert.equal(await privacy.canCollectLocation(), true);
    assert.equal(await privacy.enforceLocalPrivacy(), false); assert.equal(store.get('attendance_shift_status'), 'ACTIVE');
    assert.equal(privacy.SHIFT_HOURS.gps, '05:15 - 14:30');
    time('14:30:00'); await privacy.enforceLocalPrivacy(); assert.equal(store.get('attendance_shift_status'), 'ENDED');
  });

  await check('tracking without a shift keeps 07:30-11:30 / 13:00-17:30 even with a shift assigned', async () => {
    await privacy.saveShiftPlan(AFTERNOON);
    store.set('user', JSON.stringify({ id: 'nv', allowTrackingWithoutShift: true })); store.set('attendance_shift_status', 'NO_SHIFT');
    time('09:00:00'); assert.equal(await privacy.canCollectLocation(), true);
    time('19:00:00'); assert.equal(await privacy.canCollectLocation(), false);
  });

  await check('taking the shift away (or a bad copy) restores the fixed day', async () => {
    await privacy.saveShiftPlan(null);
    assert.equal(store.has(privacy.SHIFT_PLAN_KEY), false);
    assert.equal(privacy.SHIFT_HOURS.gps, '07:30 - 11:30, 13:00 - 17:30'); assert.equal(privacy.SHIFT_HOURS.admission, '07:30–08:15');
    assert.equal(policy.canStartAttendance(at('08:00:00'), 'USER'), true);
    await privacy.saveShiftPlan({ startMinute: 900, endMinute: 800 });
    assert.equal(privacy.SHIFT_HOURS.end, '17:30');
    assert.equal(privacy.parseShiftPlan({ startMinute: 780, endMinute: 1260, breakStartMinute: 700, breakEndMinute: 720 }).breakStartMinute, null, 'a break outside the shift is ignored');
  });

  await check('wiring: the server copy is saved at start and at restore; the team nudge keeps the fixed day', async () => {
    const src = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
    const restore = src('services/ShiftRestore.ts'), screen = src('screens/TrackingScreen.tsx');
    assert.match(restore, /await saveShiftPlan\(shift\.shiftPlan \?\? null\)/);
    assert.match(restore, /\/api\/v1\/attendance\/my-shift-plan/);
    assert.match(restore, /if \(!shift\) await refreshMyShiftPlan\(token\)/);
    assert.match(screen, /await saveShiftPlan\(res\.data\.data\.shiftPlan \?\? null\)/);
    assert.match(screen, /ATTENDANCE_START_WINDOW'\) await saveShiftPlan\(body\.plan \?\? null\)/);
    assert.ok(!/07:30 đến 08:15/.test(screen), 'the start alert uses the shift hours');
    assert.match(src('utils/teamToday.ts'), /import \{ FIXED_DAY as T \} from '\.\/trackingPolicy'/);
    assert.ok(!/46800000/.test(src('components/ShiftPrivacyBridge.tsx')), 'afternoon reminder follows the shift');
  });

  if (failed) { console.log(failed + ' check(s) failed'); process.exitCode = 1; }
})().catch(e => { console.error(e); process.exitCode = 1; });
