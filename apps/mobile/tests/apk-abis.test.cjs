// B275 (02/01/2027): APK_ABIS narrows the ABIs a build packs; unset, nothing changes. Run: node tests/apk-abis.test.cjs
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const mobile = path.join(__dirname, '..');

// 1. The plugin is a no-op without APK_ABIS (the 1.0.8 build keeps its four ABIs)
const saved = process.env.APK_ABIS;
delete process.env.APK_ABIS;
const plugin = require('../plugins/withApkAbis.js');
const config = { name: 'x' };
assert.strictEqual(plugin(config), config, 'unset: the config object comes back untouched');
console.log('✓ 1. APK_ABIS unset: no change');

// 2. Parsing: trims, drops blanks and repeats, refuses a name Gradle would not know
assert.strictEqual(plugin.parseAbis(''), null);
assert.strictEqual(plugin.parseAbis(undefined), null);
assert.strictEqual(plugin.parseAbis(' arm64-v8a , armeabi-v7a ,, arm64-v8a'), 'arm64-v8a,armeabi-v7a');
assert.throws(() => plugin.parseAbis('arm64-v8a,arm64'), /unknown ABI: arm64/);
console.log('✓ 2. parseAbis');

// 3. It replaces prebuild's row, or adds one, and touches no other property
const rows = [
  { type: 'comment', value: 'x' },
  { type: 'property', key: 'org.gradle.jvmargs', value: '-Xmx2048m' },
  { type: 'property', key: 'reactNativeArchitectures', value: 'armeabi-v7a,arm64-v8a,x86,x86_64' },
];
plugin.setArchitectures(rows, 'arm64-v8a');
assert.deepStrictEqual(rows.map((r) => r.value), ['x', '-Xmx2048m', 'arm64-v8a']);
const bare = plugin.setArchitectures([], 'arm64-v8a');
assert.deepStrictEqual(bare, [{ type: 'property', key: 'reactNativeArchitectures', value: 'arm64-v8a' }]);
console.log('✓ 3. setArchitectures');

// 4. Wired in: the plugin is in app.config.js, and only the production profile (demo extends it) sets APK_ABIS
const app = require('../app.config.js')({ config: {} });
assert.ok(app.plugins.includes('./plugins/withApkAbis'));
const eas = JSON.parse(fs.readFileSync(path.join(mobile, 'eas.json'), 'utf8')).build;
assert.strictEqual(eas.production.env.APK_ABIS, 'arm64-v8a,armeabi-v7a');
assert.ok(!eas.preview.env.APK_ABIS && !eas.development.env.APK_ABIS, 'preview and development keep every ABI (emulators)');
assert.strictEqual(eas.demo.extends, 'production');
console.log('✓ 4. wired in eas.json and app.config.js');

// 5. Skia and Lottie were removed because no source imported them (librnskia.so is 11 MB per ABI); they must not return unused
const pkg = JSON.parse(fs.readFileSync(path.join(mobile, 'package.json'), 'utf8')).dependencies;
const sources = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (/\.(tsx?|js)$/.test(e.name)) sources.push(fs.readFileSync(p, 'utf8'));
  }
})(path.join(mobile, 'src'));
sources.push(fs.readFileSync(path.join(mobile, 'App.tsx'), 'utf8'));
for (const dep of ['@shopify/react-native-skia', 'lottie-react-native']) {
  if (pkg[dep]) assert.ok(sources.some((s) => s.includes(dep)), `${dep} is in package.json but no source imports it`);
}
console.log('✓ 5. no unused native dependency');

if (saved === undefined) delete process.env.APK_ABIS; else process.env.APK_ABIS = saved;
