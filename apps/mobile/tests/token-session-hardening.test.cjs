const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const root = path.resolve(__dirname, '..');
const code = ts.transpileModule(fs.readFileSync(path.join(root, 'src/services/TokenStorage.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
function fixture(shared = { plain: new Map(), secure: new Map() }, faults = {}) {
  const mod = { exports: {} }; let resets = 0;
  const storage = {
    getItem: async k => { if (faults.plainRead) throw Error('read'); return shared.plain.get(k) ?? null; },
    setItem: async (k, v) => { if (faults.plainWrite) throw Error('write'); shared.plain.set(k, v); },
    removeItem: async k => { if (faults.plainDelete) throw Error('delete'); shared.plain.delete(k); },
  };
  const secure = {
    isAvailableAsync: async () => !faults.missing, AFTER_FIRST_UNLOCK: 'test',
    getItemAsync: async k => { if (faults.secureRead) throw Error('read'); return shared.secure.get(k) ?? null; },
    setItemAsync: async (k, v) => { if (faults.secureWrite) throw Error('write'); shared.secure.set(k, faults.mismatch ? 'wrong' : v); },
    deleteItemAsync: async k => { if (faults.secureDelete) throw Error('delete'); shared.secure.delete(k); },
  };
  vm.runInNewContext(code, { module: mod, exports: mod.exports, require: id => id === './DeveloperAccessState' ? { resetDeveloperAccess: () => resets++ } : id === 'expo-secure-store' ? secure : { default: storage } });
  return { api: mod.exports, shared, faults, resets: () => resets };
}
(async () => {
  let f = fixture(); assert.equal(await f.api.setAuthToken('dummy-A'), true); assert.equal(await f.api.getAuthToken(), 'dummy-A'); assert.equal(f.shared.plain.has('auth_token'), false);
  assert.equal(f.api.blockAuthSession(), 'dummy-A'); assert.equal(await f.api.getAuthToken(), null);
  assert.equal(await f.api.removeAuthToken(), true); assert.equal(await fixture(f.shared).api.getAuthToken(), null);
  assert.equal(await f.api.setAuthToken('dummy-B'), true); assert.equal(await f.api.getAuthToken(), 'dummy-B');
  f.faults.secureDelete = true; assert.equal(await f.api.removeAuthToken(), null); assert.equal(f.shared.secure.get('auth_token'), 'dummy-B'); assert.equal(await fixture(f.shared).api.getAuthToken(), null, 'failed deletion must not restore old token after restart');
  f = fixture(); f.shared.plain.set('auth_token', 'legacy-A'); assert.equal(await f.api.getAuthToken(), 'legacy-A'); assert.equal(f.shared.plain.has('auth_token'), false); assert.equal(f.shared.secure.get('auth_token'), 'legacy-A');
  for (const failure of ['missing', 'secureWrite', 'secureRead', 'mismatch', 'plainWrite', 'plainRead', 'plainDelete']) {
    f = fixture(undefined, { [failure]: true }); assert.equal(await f.api.setAuthToken('dummy-A'), null, failure); assert.equal(await f.api.getAuthToken(), null, failure); assert.equal(f.shared.plain.has('auth_token'), false, 'no plaintext fallback');
  }
  f = fixture(); f.shared.plain.set('auth_token', 'legacy'); f.faults.secureWrite = true; assert.equal(await f.api.getAuthToken(), null); assert.equal(f.shared.plain.get('auth_token'), 'legacy', 'failed migration preserves old record but never uses it');
  f = fixture(); const first = f.api.setAuthToken('dummy-A'); const second = f.api.setAuthToken('dummy-B'); assert.equal(await first, null); assert.equal(await second, true); assert.equal(await f.api.getAuthToken(), 'dummy-B');
  const pendingRead = f.api.getAuthToken(); const removal = f.api.removeAuthToken(); assert.equal(await pendingRead, null); assert.equal(await removal, true);
  for (const name of ['LocationQueue', 'CheckinQueue', 'SyncService']) {
    const source = fs.readFileSync(path.join(root, `src/services/${name}.ts`), 'utf8');
    assert.ok(!/console\.log\([^\n]*(?:lat=|lng=)/.test(source), name + ' must not log precise coordinates');
  }
  const login = fs.readFileSync(path.join(root, 'src/screens/LoginScreen.tsx'), 'utf8'); assert.ok(login.includes('await setAuthToken(token) !== true'));
  const sync = fs.readFileSync(path.join(root, 'src/services/SyncService.ts'), 'utf8'); assert.ok(sync.indexOf('blockAuthSession();') < sync.indexOf('const tokenRemoval = removeAuthToken();'));
  assert.ok(!/console\.error\('Failed to sync[^\n]*, error\);/.test(sync), 'raw HTTP errors can contain Authorization and GPS payloads');
  console.log('PASS: secure-only writes, verified migration, failed deletion/restart, storage failures, session races, login guard and redacted location logs');
})().catch(e => { console.error(e); process.exitCode = 1; });
