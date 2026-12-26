// B252a (Claude chat 26/12 14:05, "khong duoc lui chuc nang"): until the machine reads papers (/papers, B252b), both
// Chụp giấy tờ buttons open Gửi giấy tờ, which drops the photo into the old paper inbox (POST /accounting/files; app-role-tabs
// and accounting-mobile check that call). Văn phòng still sees no cash book or bank; the accountant files papers on the web.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const root = path.join(__dirname, '../src');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));

// 1. văn phòng's Chụp giấy tờ on Hôm nay and the accountant's on Ghi open Gửi giấy tờ; nothing opens the /papers screen yet
assert.match(read('components/home/HomeGon.tsx'), /g\.includes\('office'\) \? \(\s*<Button title="Chụp giấy tờ"[^\n]*onPress=\{\(\) => p\.onNavigate\('SendDocument'\)\}/, "văn phòng's Chụp giấy tờ opens Gửi giấy tờ");
assert.match(read('screens/WriteScreen.tsx'), /<Button title="Chụp giấy tờ"[^\n]*onPress=\{\(\) => go\('SendDocument'\)\}/, "the accountant's Chụp giấy tờ opens Gửi giấy tờ");
const opens = files(root).filter((f) => /(?:navigate|onNavigate|go)\(\s*['"]ScanPaper['"]/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(root, f));
assert.deepEqual(opens, [], 'nothing opens the /papers scanner screen before B252b');
console.log('✓ 1. both Chụp giấy tờ buttons open Gửi giấy tờ; nothing opens the /papers screen');

// 2. Gửi giấy tờ is the old screen: one photo through saveToInbox, "Đã gửi" only after the server stored it
const send = read('screens/SendDocumentScreen.tsx');
assert.match(send, /const r = await saveToInbox\(uri\);/);
assert.match(send, /setNotice\(r\.already \? 'Ảnh này đã gửi rồi\. Kế toán đã có\.' : 'Đã gửi cho kế toán\.'\);/);
assert.match(read('api/accountingEntry.ts'), /axios\.post\(`\$\{BASE\}\/files`, form/, 'POST /api/v1/accounting/files, the inbox upload');
console.log('✓ 2. Gửi giấy tờ sends through saveToInbox (POST /accounting/files) and says "Đã gửi" only after the server answered');

// 3. văn phòng sees no cash book or bank: 3 tabs, not in the accounting group, and the server opens only POST /files to it
const { gonTabs, roleGroups } = require(path.join(root, 'navigation/roleGroups.ts'));
assert.deepEqual(gonTabs('OFFICE'), ['home', 'tasks', 'me']);
assert.ok(!roleGroups('OFFICE').includes('accounting'), 'no Kế toán, Dòng tiền or Ghi');
assert.match(fs.readFileSync(path.join(__dirname, '../../api-server/src/routes/accounting.ts'), 'utf8'),
  /if \(req\.authUser\?\.role === "OFFICE" && req\.method === "POST" && req\.path === "\/files"\) return next\(\);/, 'the one accounting route open to Văn phòng');
console.log('✓ 3. văn phòng: tabs Hôm nay, Việc, Tôi; no cash book or bank; the server lets it only drop a file into the inbox');

// 4. the words say what the buttons do now: no "máy đọc" until B252b
const guides = read('utils/screenGuides.ts');
assert.match(guides, /'Giấy tờ: bấm “Chụp giấy tờ” trên Hôm nay, chụp rồi gửi cho kế toán\.'/);
assert.match(guides, /'Có giấy tờ thì bấm “Chụp giấy tờ”, chụp rồi gửi vào hộp giấy tờ\.'/);
assert.doesNotMatch(read('components/home/HomeGon.tsx') + read('screens/WriteScreen.tsx'), /[Mm]áy đọc/, 'no button promises the machine reads the paper');
console.log('✓ 4. the tour and the Ghi note say "chụp rồi gửi", not "máy đọc"');

console.log('\nPASS paper-old-inbox: Chụp giấy tờ sends to the old paper inbox until /papers (B252b)');
