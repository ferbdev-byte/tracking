const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function setup(status = 200, fail = false) {
  const entries = new Map([['admin_jwt_token', 'fixture-token']]);
  const session = new Map([['admin_jwt_token', 'fixture-token']]);
  const calls = [], events = [];
  const storage = map => ({ getItem: key => map.get(key) || null, removeItem: key => map.delete(key) });
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'src/lib/auth.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
    module, exports: module.exports, process: { env: { NEXT_PUBLIC_API_URL: 'https://fixture.invalid' } },
    window: { dispatchEvent: event => events.push(event.type) }, localStorage: storage(entries), sessionStorage: storage(session),
    Event, AbortSignal, fetch: async (url, options) => { calls.push({ url, options }); if (fail) throw Error('offline'); return { ok: status === 200, status }; },
  });
  return { api: module.exports, entries, session, calls, events };
}
(async () => {
  for (const [status, fail, expected] of [[200, false, true], [401, false, true], [503, false, false], [0, true, false]]) {
    const fixture = setup(status, fail);
    const result = fixture.api.logoutCurrentSession();
    assert.equal(fixture.entries.size, 0); assert.equal(fixture.session.size, 0);
    assert.equal(await result, expected);
    assert.equal(fixture.calls[0].options.headers.Authorization, 'Bearer fixture-token');
    assert.equal(fixture.calls[0].url, 'https://fixture.invalid/api/v1/auth/logout');
    assert.deepEqual(fixture.events, ['auth-logout']);
  }
  const dialog = fs.readFileSync(path.join(root, 'src/components/MySessionsDialog.tsx'), 'utf8');
  assert.ok(dialog.includes('/api/v1/auth/me/sessions'));
  assert.ok(dialog.includes('token === getToken()'));
  assert.ok(dialog.includes('controller.abort()'));
  assert.ok(dialog.includes('Xác nhận đăng xuất phiên này'));
  for (const file of ['Header.tsx', 'Sidebar.tsx', 'calm/CalmHeader.tsx']) {
    assert.ok(fs.readFileSync(path.join(root, 'src/components', file), 'utf8').includes('logoutCurrentSession'));
  }
  console.log('PASS: logout clears both actual token stores, revokes captured token, handles offline/401, and self-session dialog guards stale reads');
})().catch(error => { console.error(error); process.exitCode = 1; });
