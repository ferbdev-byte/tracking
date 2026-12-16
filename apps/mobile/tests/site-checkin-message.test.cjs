// B116 GĐ2: the app tells the person when a shift started outside their work site, and still starts the shift.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const root = path.join(__dirname, '..');

const mod = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'src/utils/siteMessage.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: mod, exports: mod.exports, Math });
const { outsideSiteMessage } = mod.exports;

assert.equal(outsideSiteMessage({ name: 'Bãi A', distanceMeters: 350 }), 'Đã vào ca. Bạn đang cách Bãi A khoảng 350 m. Quản lý sẽ xem lại, bạn cứ làm việc bình thường.');
assert.equal(outsideSiteMessage({ name: 'Bãi A', distanceMeters: 2460 }), 'Đã vào ca. Bạn đang cách Bãi A khoảng 2,5 km. Quản lý sẽ xem lại, bạn cứ làm việc bình thường.');
assert.equal(outsideSiteMessage({ name: null, distanceMeters: null }), 'Đã vào ca. Bạn đang ở ngoài công trình được giao. Quản lý sẽ xem lại, bạn cứ làm việc bình thường.');
console.log('PASS: plain message with the distance');

const screen = fs.readFileSync(path.join(root, 'src/screens/TrackingScreen.tsx'), 'utf8');
const post = screen.indexOf('/api/v1/attendance/start');
const alert = screen.indexOf("if (site?.status === 'OUTSIDE') Alert.alert('Ngoài công trình', outsideSiteMessage(site));");
const fallback = screen.indexOf('Start shift API failed, falling back to offline queue');
assert.ok(post > 0 && alert > post && alert < fallback, 'the message follows a successful online start');
const between = screen.slice(post, fallback);
assert.ok(between.indexOf('isSynced = 1') < alert, 'the shift is already marked synced when the message shows');
assert.ok(!/OUTSIDE[^\n]*return/.test(between), 'outside never returns early: the shift is saved and GPS starts as before');
console.log('PASS: TrackingScreen shows it only for OUTSIDE and keeps the start flow');
