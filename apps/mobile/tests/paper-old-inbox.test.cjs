// B252b (order: "bo duong tam B252a khi /papers chay"): both Chụp giấy tờ buttons open the /papers screen, where the machine
// reads the paper; every page still lands in the old paper inbox (the server stores it there first, and an older server
// without /papers takes the pages through POST /accounting/files, see paper-queue). Gửi giấy tờ stays for the full screens.
// Văn phòng still sees no cash book or bank (B252a, Claude chat 26/12 14:05, "khong duoc lui chuc nang").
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

// 1. văn phòng's Chụp giấy tờ on Hôm nay and the accountant's on Ghi open the /papers screen, and only those two
assert.match(read('components/home/HomeGon.tsx'), /g\.includes\('office'\) \? \(\s*<Button title="Chụp giấy tờ"[^\n]*onPress=\{\(\) => p\.onNavigate\('ScanPaper'\)\}/, "văn phòng's Chụp giấy tờ opens the machine reader");
assert.match(read('screens/WriteScreen.tsx'), /<Button title="Chụp giấy tờ"[^\n]*onPress=\{\(\) => go\('ScanPaper'\)\}/, "the accountant's Chụp giấy tờ opens the machine reader");
const opens = files(root).filter((f) => /(?:navigate|onNavigate|go)\(\s*['"]ScanPaper['"]/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(root, f));
// the looks of the directions not chosen yet (components/look/*, theme/uiHuong.ts) draw Hôm nay's same button in place of HomeGon, for văn phòng only
const looks = opens.filter((f) => f.startsWith(path.join('components', 'look') + path.sep));
for (const f of looks) {
  const s = read(f), all = (s.match(/onNavigate\('ScanPaper'\)/g) || []).length;
  assert.equal((s.match(/includes\('office'\) \? [\s\S]{0,400}?onNavigate\('ScanPaper'\)/g) || []).length, all, `${f}: Chụp giấy tờ is văn phòng's only`);
}
assert.deepEqual(opens.filter((f) => !looks.includes(f)), [path.join('components', 'home', 'HomeGon.tsx'), path.join('screens', 'WriteScreen.tsx')], 'the two Chụp giấy tờ buttons are the way in');
assert.doesNotMatch(read('components/home/HomeGon.tsx') + read('screens/WriteScreen.tsx'), /'SendDocument'/, 'the B252a stopgap is gone from the slimmed screens');
assert.match(read('api/papers.ts'), /if \(e\?\.response\?\.status !== 404\) throw e;\s+for \(const uri of pages\) await saveToInbox\(uri\);\s+return null;/, 'an older server without /papers: the pages go into the old inbox');
console.log('✓ 1. both Chụp giấy tờ buttons open the /papers screen; an older server gets the pages through the old inbox');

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

// 4. the words say what the buttons do now: the machine reads the paper (B252b), no B252a "chụp rồi gửi" left on them
const guides = read('utils/screenGuides.ts');
assert.match(guides, /'Giấy tờ: bấm “Chụp giấy tờ” trên Hôm nay\. Máy đọc và xếp vào hồ sơ\.'/);
assert.match(guides, /'Có giấy tờ thì bấm “Chụp giấy tờ”\. Máy đọc và điền sẵn\.'/);
assert.doesNotMatch(guides, /“Chụp giấy tờ”, chụp rồi gửi/, 'no B252a stopgap words on the Chụp giấy tờ lines');
assert.match(read('components/home/HomeGon.tsx'), /accessibilityHint="Máy đọc giấy và tự xếp đúng loại"/);
assert.match(read('screens/WriteScreen.tsx'), /<Text style=\{s\.note\}>Hóa đơn, phiếu thu chi, ủy nhiệm chi: máy đọc và điền sẵn\.<\/Text>/);
console.log('✓ 4. the tour, the Ghi note and the button hint say the machine reads the paper');

console.log('\nPASS paper-old-inbox: Chụp giấy tờ opens the machine reader, every page still reaches the old paper inbox');
