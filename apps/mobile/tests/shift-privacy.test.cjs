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
  console.log('PASS: all-role privacy boundaries, explicit afternoon consent, account ownership, no backfill and cutoff');
})().catch(error => { console.error(error); process.exitCode = 1; });
