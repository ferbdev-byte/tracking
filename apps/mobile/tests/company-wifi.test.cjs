// B254: chấm công bằng Wi-Fi công ty trên điện thoại. App đọc Wi-Fi bằng netinfo có sẵn (không thêm gói native, chỉ cần OTA),
// gửi kèm lúc Vào ca, và quản trị lưu Wi-Fi từ Tôi > Cài đặt & tài khoản. Dữ liệu mẫu, không mạng, địa chỉ giả.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const src = (file) => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
const compile = (file) => ts.transpileModule(src(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function fixture({ state, fetchFails = false, post } = {}) {
  const posts = [];
  const mocks = {
    '@react-native-community/netinfo': { default: { fetch: async () => { if (fetchFails) throw new Error('no'); return state; } } },
    axios: { default: { post: async (url, body, opts) => { posts.push({ url, body, opts }); if (post) return post(); return { data: { ok: true } }; } } },
    './TokenStorage': { getAuthToken: async () => 'token-mau' },
  };
  const mod = { exports: {} };
  vm.runInNewContext(compile('services/CompanyWifi.ts'), { module: mod, exports: mod.exports, Promise, process: { env: { EXPO_PUBLIC_API_URL: 'https://api.example.test' } }, setTimeout, require: (id) => { if (id in mocks) return mocks[id]; throw Error('unexpected ' + id); } });
  return { api: mod.exports, posts };
}
const wifi = (details, extra = {}) => ({ type: 'wifi', isConnected: true, details, ...extra });
const AP = 'AA:BB:CC:00:00:01';
const plain = (o) => JSON.parse(JSON.stringify(o));

(async () => {
  const { api } = fixture();

  // reading
  assert.deepEqual(plain(api.wifiFrom(wifi({ ssid: 'Wi-Fi mẫu', bssid: AP }))), { onWifi: true, ssid: 'Wi-Fi mẫu', bssid: 'aa:bb:cc:00:00:01' }, 'address is lower-cased');
  assert.equal(api.wifiFrom(wifi({ ssid: 'Wi-Fi mẫu', bssid: 'AA-BB-CC-00-00-01' })).bssid, 'aa:bb:cc:00:00:01');
  for (const state of [null, undefined, { type: 'cellular', isConnected: true, details: {} }, wifi({ ssid: 'x', bssid: AP }, { isConnected: false })]) assert.deepEqual(plain(api.wifiFrom(state)), { onWifi: false, ssid: null, bssid: null });
  for (const bssid of ['02:00:00:00:00:00', '00:00:00:00:00:00', '', null, undefined]) assert.equal(api.wifiFrom(wifi({ ssid: 'x', bssid })).bssid, null, 'hidden address is unreadable: ' + bssid);
  assert.equal(api.wifiFrom(wifi({ ssid: '<unknown ssid>', bssid: AP })).ssid, null);

  // what goes into the Vào ca request, and the one-line hint
  assert.deepEqual(plain(api.wifiBody(api.wifiFrom(wifi({ ssid: 'Wi-Fi mẫu', bssid: AP })))), { wifi: { bssid: 'aa:bb:cc:00:00:01', ssid: 'Wi-Fi mẫu' } });
  assert.deepEqual(plain(api.wifiBody(api.wifiFrom(wifi({ ssid: 'x', bssid: '02:00:00:00:00:00' })))), {}, 'nothing readable: the request stays as before');
  assert.deepEqual(plain(api.wifiBody(api.wifiFrom({ type: 'cellular', isConnected: true }))), {}, 'no Wi-Fi: the request stays as before');
  assert.equal(api.wifiHint(api.wifiFrom(wifi({ ssid: null, bssid: '02:00:00:00:00:00' }))), 'Bật vị trí để nhận Wi-Fi công ty.');
  assert.equal(api.wifiHint(api.wifiFrom(wifi({ ssid: 'x', bssid: AP }))), null, 'readable: no hint');
  assert.equal(api.wifiHint(api.wifiFrom({ type: 'cellular', isConnected: true })), null, 'not on Wi-Fi: no hint');

  // reading never throws
  assert.equal((await fixture({ fetchFails: true }).api.readWifi()).onWifi, false);
  assert.equal((await fixture({ state: wifi({ ssid: 's', bssid: AP }) }).api.readWifi()).bssid, 'aa:bb:cc:00:00:01');
  assert.equal((await api.readWifi(wifi({ ssid: 's', bssid: AP }))).bssid, 'aa:bb:cc:00:00:01', 'a state already fetched is reused');

  // admin saves this Wi-Fi
  let f = fixture({ state: { type: 'cellular', isConnected: true } });
  let r = await f.api.saveThisWifi();
  assert.equal(r.ok, false); assert.match(r.message, /chưa nối Wi-Fi/); assert.equal(f.posts.length, 0, 'nothing is sent when not on Wi-Fi');
  f = fixture({ state: wifi({ ssid: null, bssid: '02:00:00:00:00:00' }) });
  r = await f.api.saveThisWifi();
  assert.deepEqual([r.ok, r.message], [false, 'Bật vị trí để nhận Wi-Fi công ty.']); assert.equal(f.posts.length, 0);
  f = fixture({ state: wifi({ ssid: 'Wi-Fi mẫu', bssid: AP }) });
  r = await f.api.saveThisWifi('OFFICE');
  assert.equal(r.ok, true); assert.equal(r.message, 'Đã lưu Wi-Fi "Wi-Fi mẫu" là Wi-Fi công ty.');
  assert.equal(f.posts[0].url, 'https://api.example.test/api/v1/admin/company-wifi');
  assert.deepEqual(plain(f.posts[0].body), { ssid: 'Wi-Fi mẫu', bssid: 'aa:bb:cc:00:00:01', name: 'Wi-Fi mẫu', forRole: 'OFFICE' });
  assert.equal(f.posts[0].opts.headers.Authorization, 'Bearer token-mau');
  f = fixture({ state: wifi({ ssid: 'Wi-Fi mẫu', bssid: AP }), post: () => { const e = new Error('403'); e.response = { data: { error: 'Chỉ quản trị mới lưu được Wi-Fi công ty.' } }; throw e; } });
  r = await f.api.saveThisWifi();
  assert.deepEqual([r.ok, r.message], [false, 'Chỉ quản trị mới lưu được Wi-Fi công ty.'], 'the server reason is shown');
  f = fixture({ state: wifi({ ssid: 'Wi-Fi mẫu', bssid: AP }), post: () => { throw new Error('offline'); } });
  assert.equal((await f.api.saveThisWifi()).message, 'Chưa lưu được. Thử lại sau.');

  // wiring: Vào ca sends the Wi-Fi, and it opens the request even when the GPS fix is weak; the old GPS flow is untouched
  const tracking = src('screens/TrackingScreen.tsx');
  const start = tracking.slice(tracking.indexOf('const handleStartShift'), tracking.indexOf('Lưu dữ liệu ca làm'));
  assert.ok(start.includes('const wifiNow = await readWifi(netState);'));
  assert.ok(start.includes('(locIsValid || wifiNow.bssid) && netState.isConnected && API_URL && token'), 'weak GPS but company Wi-Fi: still calls the server');
  assert.ok(/accuracy: locAcc,\s*\.\.\.wifiBody\(wifiNow\),/.test(start), 'GPS fields are still sent, the Wi-Fi rides in the same request');
  assert.ok(start.includes('const wifiNote = locIsValid ? null : wifiHint(wifiNow);'), 'the hint shows only when the GPS did not help');

  // wiring: only SUPER_ADMIN, IT and ADMIN see the save row
  const profile = src('screens/ProfileScreen.tsx');
  assert.ok(profile.includes("['SUPER_ADMIN', 'IT', 'ADMIN'].includes(role) ? <Row icon={Wifi} title=\"Lưu Wi-Fi này là Wi-Fi công ty\""));
  console.log('company-wifi: ok');
})().catch((e) => { console.error(e); process.exitCode = 1; });
