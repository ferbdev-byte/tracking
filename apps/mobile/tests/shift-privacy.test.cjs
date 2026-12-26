const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
let now = Date.parse('2026-10-26T00:30:00Z');
class Clock extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
const store = new Map([['user', JSON.stringify({ id: 'dev', role: 'IT' })], ['attendance_shift_status', 'ACTIVE'], ['attendance_shift_start_time', String(now)]]);
function load(file, mocks) {
  const output = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: output, exports: output.exports, Date: Clock, require: id => { if (!(id in mocks)) throw Error(id); return mocks[id]; } });
  return output.exports;
}
const policy = load('utils/trackingPolicy.ts', {});
const localPause = load('services/DeveloperGpsPrivacyState.ts', { '@react-native-async-storage/async-storage': { default: { getItem: async k => store.get(k) ?? null, setItem: async (k,v) => store.set(k,v) } } });
const privacy = load('services/ShiftPrivacy.ts', { './DeveloperGpsPrivacyState': localPause, '@react-native-async-storage/async-storage': { default: { getItem: async k => store.get(k) ?? null, setItem: async (k,v) => store.set(k,v) } }, '../utils/trackingPolicy': policy, 'expo-notifications': { getAllScheduledNotificationsAsync: async () => [] } });
const time = t => { now = Date.parse(`2026-10-26T${t}+07:00`); };
(async () => {
  time('07:29:59'); assert.equal(await privacy.canCollectLocation(), false, 'even IT cannot collect before privacy window');
  time('07:30:00'); assert.equal(await privacy.canCollectLocation(now, 'dev'), true);
  assert.equal(await privacy.canCollectLocation(now, 'previous-account'), false);
  await localPause.saveGpsPause('dev', true, true); assert.equal(await privacy.canCollectLocation(), false);
  await privacy.enforceLocalPrivacy(); assert.equal(store.get('attendance_shift_status'), 'ACTIVE', 'dev pause cannot change attendance');
  now += 5000; const during = now; now += 5000; await localPause.saveGpsPause('dev', false, false);
  assert.equal(await privacy.canCollectLocation(during), false, 'late callback during pause remains blocked');
  assert.equal(await privacy.canCollectLocation(), true);
  time('11:30:00'); assert.equal(await privacy.canCollectLocation(), false);
  await privacy.enforceLocalPrivacy(); assert.equal(store.get('attendance_shift_status'), 'ON_BREAK');
  time('13:00:00'); assert.equal(await privacy.canCollectLocation(), false, '13:00 never auto-resumes GPS');
  store.set('attendance_shift_status', 'ACTIVE'); assert.equal(await privacy.canCollectLocation(), false, 'stale ACTIVE flag is insufficient');
  time('13:10:00'); await privacy.confirmAfternoonResume('dev'); assert.equal(await privacy.canCollectLocation(), true);
  assert.equal(await privacy.canCollectLocation(Date.parse('2026-10-26T13:05:00+07:00')), false, 'cannot fabricate tracking before consent');
  time('17:30:00'); assert.equal(await privacy.canCollectLocation(), false);
  await privacy.enforceLocalPrivacy(); assert.equal(store.get('attendance_shift_status'), 'ENDED');
  store.set('user', 'invalid-json'); assert.equal(await privacy.canCollectLocation(), false);
  // Hiển thị giờ lấy từ cùng mốc với quy tắc (không viết cứng 08:00 - 17:30).
  assert.equal(privacy.SHIFT_HOURS.gps, '07:30 - 11:30, 13:00 - 17:30'); assert.equal(privacy.SHIFT_HOURS.admission, '07:30–08:15');
  assert.equal(privacy.SHIFT_HOURS.overtime, '17:00–17:29'); assert.equal(privacy.SHIFT_HOURS.overtimeEnd, '22:00'); assert.equal(privacy.SHIFT_HOURS.end, '17:30');
  const at = t => Date.parse(`2026-10-26T${t}+07:00`);
  assert.deepEqual(['16:59:59', '17:00:00', '17:29:59', '17:30:00'].map(t => privacy.overtimeRegistrationOpen(at(t))), [false, true, true, false], 'overtime registration 17:00–17:29 (backend isWithinOvertimeWindow)');
  // §5.3 tăng ca: GPS tới 22:00 chỉ với ca đã đăng ký tăng ca; vẫn cần xác nhận chiều; tự kết thúc 22:00.
  store.set('user', JSON.stringify({ id: 'dev', role: 'IT' })); store.set('attendance_shift_start_time', String(at('07:40:00')));
  store.set('attendance_shift_status', 'ACTIVE'); time('19:40:00');
  assert.equal(await privacy.canCollectLocation(), false, 'regular shift: no GPS after 17:30');
  store.set('attendance_shift_status', 'OVERTIME'); store.set('attendance_shift_overtime_start', new Date(at('17:05:00')).toISOString());
  assert.equal(await privacy.canCollectLocation(), true, 'registered overtime keeps GPS after 17:30');
  assert.equal(await privacy.enforceLocalPrivacy(), false); assert.equal(store.get('attendance_shift_status'), 'OVERTIME', 'overtime is not ended at 17:30');
  assert.equal(await privacy.canCollectLocation(at('17:31:00'), 'dev'), true);
  store.delete('privacy_resume_dev_' + privacy.privacyDay(now)); assert.equal(await privacy.canCollectLocation(), false, 'overtime still needs the afternoon confirmation');
  store.set('privacy_resume_dev_' + privacy.privacyDay(now), String(at('13:10:00')));
  await localPause.saveGpsPause('dev', true, true); assert.equal(await privacy.canCollectLocation(), false, 'developer pause wins in overtime');
  await privacy.enforceLocalPrivacy(); assert.equal(store.get('attendance_shift_status'), 'OVERTIME', 'dev pause cannot change overtime attendance');
  await localPause.saveGpsPause('dev', false, false);
  store.set('attendance_shift_overtime_start', new Date(at('17:05:00') - 86400000).toISOString());
  assert.equal(await privacy.canCollectLocation(), true, 'OVERTIME without a same-day mark falls back to 17:00 registration');
  store.set('attendance_shift_status', 'ACTIVE'); assert.equal(await privacy.canCollectLocation(), false, 'yesterday overtime never extends today');
  store.set('attendance_shift_status', 'OVERTIME'); store.set('attendance_shift_overtime_start', new Date(at('17:05:00')).toISOString());
  time('21:59:59'); assert.equal(await privacy.canCollectLocation(), true);
  time('22:00:00'); assert.equal(await privacy.canCollectLocation(), false, '22:00 overtime cutoff');
  await privacy.enforceLocalPrivacy(); assert.equal(store.get('attendance_shift_status'), 'ENDED');
  // §5.4 không cần ca: chỉ user có cờ, chỉ trong 07:30–11:30 / 13:00–17:30, không khi có ca mở/tạm rời, tôn trọng tạm dừng của developer.
  store.delete('attendance_shift_start_time'); store.delete('attendance_shift_overtime_start');
  store.set('user', JSON.stringify({ id: 'exempt', allowTrackingWithoutShift: true }));
  time('09:00:00'); assert.equal(await privacy.canCollectLocation(), true, 'flagged user is tracked without a shift');
  assert.equal(await privacy.canCollectLocation(now, 'other-user'), false);
  store.set('attendance_shift_status', 'NO_SHIFT'); assert.equal(await privacy.canCollectLocation(), true);
  assert.equal(await privacy.enforceLocalPrivacy(), false, 'shiftless tracking never fabricates attendance');
  for (const t of ['07:29:59', '11:30:00', '12:59:59', '17:30:00', '19:40:00']) { time(t); assert.equal(await privacy.canCollectLocation(), false, `shiftless closed at ${t}`); }
  time('13:00:00'); assert.equal(await privacy.canCollectLocation(), true, 'shiftless afternoon needs no shift confirmation (backend canTrackLiveAt)');
  await localPause.saveGpsPause('exempt', true, true); assert.equal(await privacy.canCollectLocation(), false); await localPause.saveGpsPause('exempt', false, false);
  store.set('attendance_shift_status', 'ON_BREAK'); store.set('attendance_shift_start_time', String(at('07:40:00'))); assert.equal(await privacy.canCollectLocation(), false, 'break interval excluded');
  store.set('attendance_shift_status', 'NO_SHIFT'); store.set('user', JSON.stringify({ id: 'plain' })); assert.equal(await privacy.canCollectLocation(), false, 'no flag, no shift: no GPS');
  // B251 L2: the native deadline follows the assigned shift; a shift with no lunch break never pauses at 11:30–13:00.
  privacy.applyShiftPlan({ startMinute: 480, endMinute: 1050, breakStartMinute: null, breakEndMinute: null, lateGraceMinutes: 15 });
  time('12:50:00'); assert.equal(privacy.trackingWindowOpen(now), true, 'no-break shift: 12:50 is inside the window');
  assert.equal(privacy.trackingWindowEnd(now), Date.parse('2026-10-26T18:00:00+07:00'), 'no-break shift: native deadline is the shift end, not 11:30 or now');
  time('11:24:00'); assert.equal(privacy.trackingWindowEnd(now), Date.parse('2026-10-26T18:00:00+07:00'), 'no-break shift started in the morning is not cut at 11:30');
  privacy.applyShiftPlan({ startMinute: 480, endMinute: 1050, breakStartMinute: 690, breakEndMinute: 780, lateGraceMinutes: 15 });
  time('10:00:00'); assert.equal(privacy.trackingWindowEnd(now), Date.parse('2026-10-26T11:30:00+07:00'), 'shift with a break: morning ends at the break');
  time('12:50:00'); assert.equal(privacy.trackingWindowEnd(now), 0, 'shift with a break: closed during the break');
  privacy.applyShiftPlan(null);
  time('14:00:00'); assert.equal(privacy.trackingWindowEnd(now), Date.parse('2026-10-26T17:30:00+07:00'), 'fixed day: afternoon ends 17:30');
  time('17:10:00'); assert.equal(privacy.trackingWindowEnd(now, Date.parse('2026-10-26T17:05:00+07:00')), Date.parse('2026-10-26T22:00:00+07:00'), 'registered overtime runs to 22:00');
  time('06:00:00'); assert.equal(privacy.trackingWindowEnd(now), 0, 'before the window: no deadline');
  console.log('PASS: all-role privacy boundaries, explicit afternoon consent, account ownership, no backfill, 17:30 cutoff, overtime to 22:00, shiftless windows, shift-plan native deadline (B251)');
})().catch(error => { console.error(error); process.exitCode = 1; });
