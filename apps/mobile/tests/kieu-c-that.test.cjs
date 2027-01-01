// B240d (owner 26/12/2026 07:35): kiểu C, Bảng hiệu ngoài trời, is the real app's only look. Checks that every build opens in
// C with no switch at run time; that nothing of the web demo (scratch/web, outside git: the Kiểu box, its stored pick, the
// DEMO bar, the in-page API) can reach the app; and that the C fonts are whole TrueType files with every Vietnamese letter and
// ₫, the very families the app's text asks for, loaded by expo-font before the first screen. The DEMO icon of the demo APK
// (APP_VARIANT=demo) is checked in tests/app-variant.test.cjs.
// B270 (demo branch demo/app-redesign-0101, not approved yet): the look this branch ships is kiểu D · Vòng Ngọc, so the same
// checks now hold for D and its Google Sans Flex cuts. The file keeps its name.
// Run: node tests/kieu-c-that.test.cjs
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// 1. Every build opens in kiểu D: uiKieu.ts is one constant that reads nothing from the run (env, storage, URL, imports).
const code = read('src/theme/uiKieu.ts').replace(/\/\/.*$/gm, '');
assert.match(code, /export const UI_KIEU = 'd' as UiKieu;/, 'the app ships kiểu D');
assert.doesNotMatch(code, /\b(process|window|globalThis|localStorage|location|require|import)\b/, 'uiKieu.ts reads nothing at run time');

for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const load = Module._load;
Module._load = function (id, parent, main) {
  if (/\.ttf$/.test(id)) return path.resolve(path.dirname(parent.filename), id); // the file a require of the asset names
  return load.call(this, id, parent, main);
};
const { UI_KIEU } = require('../src/theme/uiKieu');
const { FONT, fontFiles } = require('../src/theme/fonts');
const files = fontFiles();
Module._load = load;
assert.equal(UI_KIEU, 'd');
assert.deepEqual({ ...FONT }, { regular: 'GoogleSansFlex-Regular', medium: 'GoogleSansFlex-Medium', semibold: 'GoogleSansFlex-SemiBold', bold: 'GoogleSansFlex-Bold', heavy: 'GoogleSansFlex-RoundedExtraBold' },
  'one family, Google Sans Flex: four text weights, the rounded ExtraBold for titles and figures');
assert.deepEqual(Object.keys(files).sort(), [...new Set(Object.values(FONT))].sort(), 'expo-font loads exactly the families the text asks for');
assert.match(read('src/services/AppFonts.ts'), /Font\.loadAsync\(fontFiles\(\)\)/, 'AppFonts hands fontFiles() to expo-font');
assert.match(read('App.tsx'), /loadAppFonts\(\)/, 'App.tsx loads the fonts before the first screen');

// 2. The D fonts load: a TrueType file with the tables a renderer needs, its family name, a glyph for every letter shown.
const LETTERS = 'ĂÂĐÊÔƠƯăâđêôơưÀÁẢÃẠẰẮẲẴẶẦẤẨẪẬÈÉẺẼẸỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌỒỐỔỖỘỜỚỞỠỢÙÚỦŨỤỪỨỬỮỰỲÝỶỸỴ'
  + 'àáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ₫0123456789:,.%-/·ABCXYZabcxyz';
const FAMILY = Object.fromEntries(Object.keys(files).map((family) => [family, 'Google Sans Flex']));
assert.equal(Object.keys(FAMILY).length, 5, 'five cuts');

function tablesOf(b, tag) {
  assert.ok([0x00010000, 0x74727565].includes(b.readUInt32BE(0)), `${tag}: a TrueType file`);
  const t = {};
  for (let i = 0; i < b.readUInt16BE(4); i++) { const o = 12 + i * 16; t[b.toString('latin1', o, o + 4)] = b.readUInt32BE(o + 8); }
  for (const name of ['cmap', 'glyf', 'loca', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'post', 'OS/2']) assert.ok(name in t, `${tag}: has the ${name} table`);
  assert.equal(b.readUInt32BE(t.head + 12), 0x5F0F3CF5, `${tag}: head table intact`);
  return t;
}
function familyNames(b, at) { // name IDs 1 and 16; Windows/Unicode strings are UTF-16BE
  const out = [], strings = at + b.readUInt16BE(at + 4);
  for (let i = 0; i < b.readUInt16BE(at + 2); i++) {
    const r = at + 6 + i * 12, platform = b.readUInt16BE(r), id = b.readUInt16BE(r + 6), len = b.readUInt16BE(r + 8), o = strings + b.readUInt16BE(r + 10);
    if (id === 1 || id === 16) out.push(platform === 1 ? b.toString('latin1', o, o + len) : Buffer.from(b.subarray(o, o + len)).swap16().toString('utf16le'));
  }
  return out;
}
function glyphLookup(b, at) { // the Unicode cmap: format 12 if there is one, else format 4 (every letter above is in the BMP)
  let pick = null;
  for (let i = 0; i < b.readUInt16BE(at + 2); i++) {
    const platform = b.readUInt16BE(at + 4 + i * 8), off = at + b.readUInt32BE(at + 8 + i * 8), format = b.readUInt16BE(off);
    if (platform !== 0 && platform !== 3) continue;
    if (format === 12 || (format === 4 && !pick)) pick = { format, off };
  }
  assert.ok(pick, 'a Unicode cmap');
  const { format, off } = pick;
  if (format === 12) return (cp) => {
    for (let g = 0; g < b.readUInt32BE(off + 12); g++) { const o = off + 16 + g * 12; if (cp >= b.readUInt32BE(o) && cp <= b.readUInt32BE(o + 4)) return b.readUInt32BE(o + 8) + cp - b.readUInt32BE(o); }
    return 0;
  };
  const seg2 = b.readUInt16BE(off + 6), ends = off + 14, starts = ends + seg2 + 2, deltas = starts + seg2, ranges = deltas + seg2;
  return (cp) => {
    for (let i = 0; i < seg2; i += 2) {
      if (cp > b.readUInt16BE(ends + i)) continue;
      const start = b.readUInt16BE(starts + i), delta = b.readInt16BE(deltas + i), range = b.readUInt16BE(ranges + i);
      if (cp < start) return 0;
      if (!range) return (cp + delta) & 0xFFFF;
      const g = b.readUInt16BE(ranges + i + range + (cp - start) * 2);
      return g ? (g + delta) & 0xFFFF : 0;
    }
    return 0;
  };
}
for (const [family, file] of Object.entries(files)) {
  assert.ok(fs.existsSync(file), `${family}: ${path.relative(root, file)} is in the app`);
  const b = fs.readFileSync(file), t = tablesOf(b, family);
  assert.ok(familyNames(b, t.name).some((n) => n.includes(FAMILY[family])), `${family}: the file is ${FAMILY[family]}`);
  const glyph = glyphLookup(b, t.cmap);
  assert.deepEqual([...LETTERS].filter((ch) => !glyph(ch.codePointAt(0))), [], `${family}: a glyph for every Vietnamese letter, ₫ and digit`);
  assert.equal(glyph(0x0378), 0, `${family}: the lookup finds no glyph for an unassigned code point`); // the reader is not saying yes to everything
}

// 3. The web demo cannot reach the app: no app file reads its stored pick, the URL or the build variant, imports from
// scratch/, and the app's bundler swaps no module (the demo swaps theme/uiKieu.ts only with scratch/web/metro.config.js).
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.name.startsWith('.') ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const appFiles = [...walk(path.join(root, 'src')), path.join(root, 'App.tsx'), path.join(root, 'index.ts')].filter((f) => /\.(ts|tsx|js|jsx)$/.test(f));
const DEMO = /b240[bc]?_kieu|__demoBooted|uiKieu-demo|localStorage|URLSearchParams|location\.search|APP_VARIANT|(from\s+|require\(\s*)['"][^'"]*scratch/;
const hits = appFiles.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').flatMap((line, i) => !/^\s*(\/\/|\*)/.test(line) && DEMO.test(line) ? [`${path.relative(root, f)}:${i + 1}`] : []));
assert.ok(appFiles.length > 100, 'the scan saw the app source');
assert.deepEqual(hits, [], 'no app file reads the demo pick, the URL, the build variant or anything in scratch/');
for (const file of ['metro.config.js', 'babel.config.js']) assert.doesNotMatch(read(file), /resolveRequest|extraNodeModules|module-resolver|uiKieu|stubs|scratch/, `${file} swaps no module`);
const eas = JSON.parse(read('eas.json'));
assert.equal(eas.build.production.channel, 'production', 'OTA and the APK use the production channel');
assert.equal((eas.build.production.env || {}).APP_VARIANT, undefined, 'the production build sets no app variant');

console.log(`PASS kieu-c-that: every build ships kiểu D (${Object.keys(files).join(', ')} load, every Vietnamese letter and ₫), no web-demo hook in ${appFiles.length} app files`);
