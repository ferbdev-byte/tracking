// Chụp giấy tờ, step a (B240e, 26/12/2026): the native document scanner ships in APK 1.0.8 (react-native-document-scanner-plugin,
// ML Kit in Google Play services) with one function that calls it. No screen uses it yet; the screen comes later by update.
// Run: node tests/document-scan.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const mobile = path.resolve(__dirname, '..');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, file);

// 1. The package: the exact version and tarball that were read before adding it (26/12/2026), MIT, no install script,
// nothing else pulled in; its Android part asks for no permission (the scanner runs in Google Play services' own screen).
const NAME = 'react-native-document-scanner-plugin';
assert.equal(require('../package.json').dependencies[NAME], '2.0.4', 'pinned, so an update is a decision');
const lock = JSON.parse(fs.readFileSync(path.join(mobile, '../../package-lock.json'), 'utf8'));
assert.equal(lock.packages['apps/mobile'].dependencies[NAME], '2.0.4');
const entry = lock.packages[`node_modules/${NAME}`];
assert.equal(entry.resolved, `https://registry.npmjs.org/${NAME}/-/${NAME}-2.0.4.tgz`);
assert.equal(entry.integrity, 'sha512-Y+tEP8qqgIseYw2T9NisT7+vaXJCM1QMj6KUqplNBQ3C+XivDwtyzp2vg03kH6Bjhg+ZxHzuEyu96ltBOax0iw==', 'the tarball that was read');
assert.ok(entry.license === 'MIT' && !entry.hasInstallScript && !entry.dependencies, 'no install script, no dependencies of its own');
const installed = path.dirname(require.resolve(`${NAME}/package.json`));
assert.doesNotMatch(fs.readFileSync(path.join(installed, 'android/src/main/AndroidManifest.xml'), 'utf8'), /uses-permission/);
assert.match(fs.readFileSync(path.join(installed, 'android/build.gradle'), 'utf8'), /com\.google\.android\.gms:play-services-mlkit-document-scanner:16\.0\.0/);
console.log('✓ 1. react-native-document-scanner-plugin 2.0.4: pinned, the read tarball, MIT, no install script, no permission');

// 2. scanDocuments(): the pages in order, null when closed, a plain reason when the build or the phone cannot scan.
let native = null; // the package's default export; null = a build without the scanner (its module throws as it loads)
const original = Module._load;
Module._load = function (id, parent, main) {
  if (id === NAME) {
    if (!native) throw new Error("TurboModuleRegistry.getEnforcing(...): 'DocumentScanner' could not be found");
    return { __esModule: true, default: native };
  }
  return original.call(this, id, parent, main);
};
const { scanDocuments } = require('../src/utils/documentScan.ts');
(async () => {
  assert.deepEqual(await scanDocuments(), { error: 'Bản app này chưa quét được giấy tờ. Cài bản app mới nhất rồi thử lại.' }, 'importing it never crashes a build without the scanner');
  const asked = [];
  native = { scanDocument: async (...a) => { asked.push(a); return { status: 'success', scannedImages: ['file:///p1.jpg', 'file:///p2.jpg'] }; } };
  assert.deepEqual(await scanDocuments(), { pages: ['file:///p1.jpg', 'file:///p2.jpg'] }, 'several pages, in order, as image files');
  assert.deepEqual(asked, [[]], 'the scanner\'s own defaults: full mode (edges, crop, straighten, clean), any number of pages, files');
  native = { scanDocument: async () => ({ status: 'cancel' }) };
  assert.equal(await scanDocuments(), null, 'closed without a page: nothing');
  native = { scanDocument: async () => ({ status: 'success', scannedImages: [] }) };
  assert.equal(await scanDocuments(), null);
  native = { scanDocument: async () => { throw new Error('Failed to get scanner module'); } };
  assert.deepEqual(await scanDocuments(), { error: 'Không mở được trình quét giấy tờ. Máy cần Google Play và có mạng ở lần quét đầu.' }, 'no Google Play services, or no network for the first download');
  console.log('✓ 2. scanDocuments: pages in order, null when closed, a reason when the build or the phone cannot scan');

  // 3. Only Chụp giấy tờ (B240f, services/paperScanner.ts) calls it, and the APK config needs no change for it (no plugin, no permission).
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(e.name)) files.push(p); } };
  walk(path.join(mobile, 'src'));
  const users = [...files, path.join(mobile, 'App.tsx')].filter((f) => !f.endsWith(path.join('utils', 'documentScan.ts')))
    .filter((f) => /documentScan|react-native-document-scanner-plugin/.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(users.map((f) => path.relative(mobile, f).split(path.sep).join('/')), ['src/services/paperScanner.ts'], 'only Chụp giấy tờ uses the scanner');
  assert.doesNotMatch(fs.readFileSync(path.join(mobile, 'app.config.js'), 'utf8'), /document-scanner/, 'no config plugin: it only sets the iOS camera text');
  console.log(`✓ 3. Only Chụp giấy tờ calls it (${files.length} app files read); app.config.js unchanged for it`);
  console.log('\nPASS document-scan: the native scanner for APK 1.0.8, one function, called by Chụp giấy tờ');
})().catch((e) => { console.error(e); process.exit(1); });
