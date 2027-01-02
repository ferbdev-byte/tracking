// B275 (02/01/2027): Android 9 and older draws opaque glass and a ground without blobs; everything else keeps the frosted glass.
// Run: node tests/weak-device.test.cjs
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ts = require('typescript');
const root = path.join(__dirname, '..');

// 1. The switch: Android below API 29 only; a phone where react-native cannot be read, and Node itself, keep the glass
const src = ts.transpileModule(fs.readFileSync(path.join(root, 'src/theme/weakDevice.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const flag = (requireRn) => { const m = { exports: {} }; vm.runInNewContext(src, { module: m, exports: m.exports, require: requireRn }); return m.exports.WEAK_DEVICE; };
const rn = (OS, Version) => () => ({ Platform: { OS, Version } });
assert.strictEqual(flag(rn('android', 28)), true, 'Android 9');
assert.strictEqual(flag(rn('android', 24)), true, 'Android 7');
assert.strictEqual(flag(rn('android', 29)), false, 'Android 10 keeps the glass');
assert.strictEqual(flag(rn('android', 34)), false);
assert.strictEqual(flag(rn('ios', '17.1')), false);
assert.strictEqual(flag(rn('android', undefined)), false, 'unknown version keeps the glass');
assert.strictEqual(flag(() => { throw new Error('no react-native'); }), false, 'Node test');
console.log('✓ 1. WEAK_DEVICE: Android below 29 only');

// 2. The opaque white is the glass over the ground: rgba over the middle stop of the sky, within one step per channel
const bloom = fs.readFileSync(path.join(root, 'src/theme/bloom.ts'), 'utf8');
const { worst } = require('./glass-ground.cjs');
const over = (top, a, under) => top.map((v, i) => v * a + under[i] * (1 - a));
const rgb = (h) => h.slice(1).match(/../g).map((v) => parseInt(v, 16));
const mid = { day: '#F4F2FB', night: '#0E0B16' };
for (const [name, solid, a, mixed] of [['day', '#FCFBFE', 0.68, rgb('#FFFFFF')], ['night', '#211F29', 0.08, rgb('#FFFFFF')]]) {
  const want = over(mixed, a, rgb(mid[name]));
  rgb(solid).forEach((v, i) => assert.ok(Math.abs(v - want[i]) <= 1.5, `${name} channel ${i}: ${v} vs ${want[i].toFixed(1)}`));
  assert.ok(bloom.includes(`WEAK_DEVICE ? '${solid}'`), `${name} solid glass is wired into bloom.ts`);
}
// the words on the solid glass read at least as well as on the frosted one (ink on white is 17:1 and up)
assert.ok(worst('#1B1530', '#FCFBFE', { top: '#E4DCFF', mid: '#F4F2FB', bottom: '#DAE6FF', blobs: [], blobAlpha: 0 }) >= 7, 'ink on solid glass');
console.log('✓ 2. solid glass = the glass over the ground; ink reads 7:1 and up');

// 3. Only the blobs go: the ground band (three stops) is still drawn
const bg = fs.readFileSync(path.join(root, 'src/components/ui/AppBackground.tsx'), 'utf8');
assert.ok(/WEAK_DEVICE \? null : \(<>[\s\S]*skyBlob0[\s\S]*skyBlob2[\s\S]*<\/>\)/.test(bg), 'three blobs sit behind the switch');
assert.ok(bg.indexOf('url(#skyFall)') < bg.indexOf('WEAK_DEVICE ? null'), 'the ground band is drawn before and outside it');
console.log('✓ 3. AppBackground: blobs only, the band stays');
