// Render real presentation components without starting Expo, GPS, storage or APIs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../../..');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const RN = require('react-native-web');
const Module = require('node:module');
const original = Module._load;
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if(id==='react-native-svg') return { __esModule: true, default: ({width,height,viewBox,children}) => React.createElement('svg',{width,height,viewBox},children), Path: props => React.createElement('path',props) };
  if (id === 'expo-haptics') return {};
  if (id === 'expo-location') return { Accuracy: { Balanced: 3 }, getForegroundPermissionsAsync: async () => ({ granted: false }), getLastKnownPositionAsync: async () => null };
  if (id === 'expo-constants') return { __esModule: true, default: { expoConfig: {} } };
  if (id === 'expo-notifications') return new Proxy({}, { get: () => async () => undefined });
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {} };
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  return original.call(this, id, parent, main);
};
const Home = require('../src/components/home/HomeDashboard.tsx').default;
const Instrument = require('../src/components/tracking/TrackingInstrument.tsx').default;
const ShiftStart = require('../src/components/tracking/ShiftStartPanel.tsx').default;
const LoginHeader = require('../src/components/login/LoginHeader.tsx').default;
const h = React.createElement;
const base = { name: 'Nhân viên minh họa', status: 'NO_SHIFT', elapsed: '00h 00m', online: true, pending: 0,
  locationPermission: true, loading: false, stage: 'idle', salaryUnread: false, payrollUnread: false,
  showStaff: false, notices: [], onWork() {}, onNavigate() {} };
function render(props) { return renderToStaticMarkup(h(Home, { ...base, ...props })); }
assert.match(render(), /Vào ca làm/);
assert.match(render(), /Lối tắt của bạn/);
assert.doesNotMatch(render(), /PHIÊN LÀM VIỆC \/ 01|Bắt nhịp\./);
assert.doesNotMatch(render(), /DIAGNOSTIC|DiagnosticModal|Nhân sự/);
assert.match(render({ status: 'ACTIVE', elapsed: '02h 18m' }), /02h 18m/);
assert.match(render({ status: 'ON_BREAK' }), /Tạm nghỉ/);
assert.match(render({ online: false, pending: 4 }), /Ngoại tuyến/);
assert.match(render({ pending: 4 }), /4 mục đang chờ đồng bộ/);
assert.match(render({ stage: 'processing' }), /aria-disabled="true"/);
assert.match(render({ showStaff: true }), /Nhân sự/);
assert.match(render({ notices: [{ id: 'example', title: 'Thông báo minh họa', onPress() {} }] }), /Thông báo minh họa/);
const paused = renderToStaticMarkup(h(Instrument, { elapsed: '02:18:42', status: 'ON_BREAK', location: { latitude: 0, longitude: 0, accuracy: 12 }, policy: 'ALLOWED', online: false, motion: false, onSync() {} }));
assert.match(paused, /TẠM DỪNG GHI VỊ TRÍ/);
assert.doesNotMatch(paused, /CÓ TÍN HIỆU VỊ TRÍ/);
assert.match(paused, /NGOẠI TUYẾN/);
const waiting = renderToStaticMarkup(h(Instrument, { elapsed: '00:00:00', status: 'ACTIVE', location: null, policy: 'ALLOWED', online: true, motion: false, onSync() {} }));
assert.match(waiting, /ĐANG CHỜ TÍN HIỆU/);
assert.match(waiting, /Chưa ghi nhận/);
const login = renderToStaticMarkup(h(LoginHeader));
assert.match(login, /Chào ngày mới/);
assert.doesNotMatch(login, /data-testid="orbit-motion"/, 'login must not put a location illustration over its title');
const idle = renderToStaticMarkup(h(ShiftStart, { loading: false, loadingStep: '', allowTrackingWithoutShift: false, motion: false, bottomInset: 0, onStart() {} }));
assert.match(idle, /Bắt đầu ca làm/);
assert.match(idle, /Hệ thống định vị hiện đang tắt/);
const exempt = renderToStaticMarkup(h(ShiftStart, { loading: true, loadingStep: 'Đang chuẩn bị', allowTrackingWithoutShift: true, motion: false, bottomInset: 0, onStart() {} }));
assert.match(exempt, /aria-disabled="true"/);
assert.match(exempt, /Hệ thống tự động theo dõi vị trí/);
Module._load = original;
console.log('PASS: real mobile presentation states, notices, permissions and offline UI');
