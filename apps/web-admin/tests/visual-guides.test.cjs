/**
 * Hướng dẫn bằng hình ảnh cho MỌI phần web quản trị: nội dung đủ, ảnh thật đúng kích thước, mỗi trang có nút mở
 * đúng hướng dẫn của trang đó, mỗi tab Kế toán có chương riêng, và bản tải về chứa sẵn đúng số ảnh.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const areas = JSON.parse(read('src/components/guide/visualGuideAreas.json'));

// 1. Mỗi phần: nội dung tiếng Việt từng bước, ảnh PNG có thật với đúng kích thước, bản tải về chứa đúng số ảnh.
const expectedAreas = ['dashboard', 'gallery', 'accounting', 'payroll', 'leaves', 'reports', 'organization', 'accounts', 'audit'];
assert.deepEqual(areas.map((a) => a.area).sort(), [...expectedAreas].sort(), 'every section of web-admin has a visual guide');
let total = 0;
for (const area of areas) {
  const guides = JSON.parse(read(area.content));
  assert.ok(guides.length > 0, `${area.area}: has guides`);
  const ids = new Set();
  for (const g of guides) {
    assert.ok(!ids.has(g.id), `${area.area}: unique guide id ${g.id}`); ids.add(g.id);
    assert.ok(g.steps.length > 0, `${area.area}/${g.id}: has steps`);
    for (const s of g.steps) {
      total++;
      assert.ok(s.title && s.alt && s.check, `${area.area}/${g.id}: title, alt and result to check`);
      assert.ok(s.actions.length >= 3, `${area.area}/${g.id}/${s.title}: at least 3 actions (what to do, where to click, what you see)`);
      const png = fs.readFileSync(path.join(root, 'public', s.image));
      assert.equal(png.subarray(1, 4).toString(), 'PNG', `${s.image} is a PNG`);
      assert.equal(png.readUInt32BE(16), s.width, `${s.image} width`);
      assert.equal(png.readUInt32BE(20), s.height, `${s.image} height`);
      assert.ok(/^\/guides\//.test(s.image), `${s.image}: Calm screenshots live under /guides/`);
      const marks = (s.actions.join(' ').match(/khung \d+/g) || []).map((m) => Number(m.slice(6)));
      if (marks.length) assert.ok(Math.max(...marks) <= 9, `${s.image}: plausible mark numbers`);
    }
  }
  const html = fs.readFileSync(path.join(root, 'public', area.downloadHref), 'utf8');
  const steps = guides.reduce((n, g) => n + g.steps.length, 0);
  assert.equal((html.match(/data:image\/png;base64/g) || []).length, steps, `${area.downloadHref} embeds every step image`);
  assert.ok(html.includes('lang="vi"'), `${area.downloadHref} is Vietnamese`);
  const head = html.slice(0, html.indexOf('<article'));
  assert.ok(head.includes('<title>Bảo Long Scrap Hub · ') && head.includes('BLS HUB · HƯỚNG DẪN BẰNG HÌNH ẢNH') && !/fieldpulse/i.test(head), `${area.downloadHref} carries the hub's name, not the old product name`);
}
assert.ok(total >= 80, `detailed coverage (${total} steps)`);

// 2. Kế toán: một chương cho từng tab, kể cả Kết nối ngân hàng tự động; Sổ quỹ ACB nói rõ số dư ACB.
const accounting = JSON.parse(read('src/components/guide/visual/accounting.json'));
// Kế toán, giao diện mới (07/11/2026): the tabs live in accountingTabs.ts and every page names its own picture guide (or none).
// The five daily job screens on /accounting explain themselves on the page ("Cách làm"); "Chứng từ & dữ liệu", "Hợp đồng",
// "Biến động ACB" and "Tiền công ty" explain themselves too (guide={false}); every other page opens its own picture chapter.
const shell = read('src/components/accounting/AccountingShell.tsx');
assert.ok(shell.includes('{guide !== false && guideAllowed && <div className="acct-guide-row"><VisualGuide area="accounting" section={guide ?? section} /></div>}'));
const accountingPages = fs.readdirSync(path.join(root, 'src/app/accounting'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const pictureTabs = new Set();
for (const p of accountingPages) {
  const tag = read(`src/app/accounting/${p}/page.tsx`).match(/<AccountingShell ([^>]*)>/)[1];
  if (/guide=\{false\}/.test(tag)) continue;
  const named = tag.match(/guide="([a-z-]+)"/) || tag.match(/guide=\{owner \? "([a-z-]+)" : false\}/);
  pictureTabs.add(named ? named[1] : tag.match(/section="([a-z]+)"/)[1]);
}
assert.deepEqual([...pictureTabs].sort(), ['bank', 'cashbook', 'cashflow', 'reports', 'settings', 'worklist']);
for (const p of ['contracts', 'data', 'dot-nap', 'feed', 'money', 'noi-acb', 'transparency']) assert.ok(read(`src/app/accounting/${p}/page.tsx`).includes('guide={false}'), `the ${p} page has no picture chapter`);
assert.ok(read('src/components/accounting/DataImport.tsx').includes('className="acct-howto"'), 'the import page shows its written steps');
assert.ok(read('src/components/accounting/AccountingWorkspace.tsx').includes('<ModuleGuide module={module}'), 'job screens show their written steps');
for (const id of [...pictureTabs, 'worklist', 'cashbook', 'bank-connections']) assert.ok(accounting.some((g) => g.id === id), `accounting guide for ${id}`);
const cashbook = JSON.stringify(accounting.find((g) => g.id === 'cashbook'));
assert.ok(cashbook.includes('Số dư ACB sau giao dịch') && cashbook.includes('Đọc từ ảnh'), 'cashbook explains entering the ACB balance by message or from a screenshot');
assert.ok(JSON.stringify(accounting).includes('không chuyển tiền'), 'never implies the system moves money');

// 3. Mỗi trang có nút mở đúng hướng dẫn của trang đó.
const buttons = {
  'src/components/dashboard/NetworkTerrainHero.tsx': '<VisualGuide area="dashboard" />',
  'src/app/gallery/page.tsx': '<VisualGuide area="gallery" />',
  'src/components/accounting/AccountingShell.tsx': '<VisualGuide area="accounting" section={guide ?? section} />',
  'src/components/accounting/BankConnectionsPanel.tsx': '<VisualGuide area="accounting" section="bank-connections" />',
  'src/components/payroll/WorkPayWorkspace.tsx': '<PayrollGuide key={tab} section={tab} />',
  'src/app/leaves/page.tsx': '<VisualGuide area="leaves" />',
  'src/app/reports/page.tsx': '<ReportGuide section={activeTab} />',
  'src/app/organization/page.tsx': '<OrganizationGuide section={activeTab} />',
  'src/components/calm/org/AccountsPageView.tsx': '<VisualGuide area="accounts" section={activeTab.toLowerCase()} />',
  'src/app/audit-log/page.tsx': '<VisualGuide area="audit" />',
};
for (const [file, tag] of Object.entries(buttons)) assert.ok(read(file).includes(tag), `${file} renders ${tag}`);
const accountsGuides = JSON.parse(read('src/components/guide/visual/accounts.json')).map((g) => g.id);
const tabs = read('src/components/calm/org/accountsLogic.ts').match(/AccountsTab = ([^;]+);/)[1].match(/'([A-Z]+)'/g).map((t) => t.slice(1, -1).toLowerCase());
assert.deepEqual(accountsGuides.sort(), tabs.sort(), 'one accounts guide per tab');

// 4. VisualGuide: mở đúng guide theo section, lọc theo vai trò, không tự mở (dùng lại GuideViewer).
const src = read('src/components/guide/VisualGuide.tsx');
const reg = read('src/components/guide/visualGuides.ts');
const mod = { exports: {} };
const regMod = { exports: {} };
const regRequire = (id) => {
  if (id === './visualGuideAreas.json') return { __esModule: true, default: areas };
  if (id.startsWith('./visual/')) return { __esModule: true, default: JSON.parse(read('src/components/guide/' + id.slice(2))) };
  if (id.startsWith('../')) return { __esModule: true, default: JSON.parse(read('src/components/' + id.slice(3))) };
  throw new Error(id);
};
vm.runInNewContext(ts.transpileModule(reg, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, { module: regMod, exports: regMod.exports, require: regRequire });
let role = 'ACCOUNTANT';
const mocks = {
  react: { useSyncExternalStore: () => true },
  '@/lib/auth': { getUserInfo: () => ({ role }) },
  '../payroll/PayrollGuide': { GuideViewer: () => null },
  './visualGuides': regMod.exports,
  'react/jsx-runtime': { jsx: (type, props, key) => ({ type, props, key }), jsxs: (type, props, key) => ({ type, props, key }) },
};
vm.runInNewContext(ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, { module: mod, exports: mod.exports, require: (id) => mocks[id] || require(id) });
const VisualGuide = mod.exports.default;
for (const id of ['overview', 'worklist', 'cashbook', 'cashflow', 'entries', 'bank', 'reports', 'settings', 'bank-connections']) {
  const el = VisualGuide({ area: 'accounting', section: id });
  assert.equal(el.props.initialGuide.id, id, `accounting tab ${id} opens its own guide`);
  assert.equal(el.key, `accounting:${id}`, 'changing tab resets the viewer');
}
const cb = VisualGuide({ area: 'accounting', section: 'cashbook' }).props.initialGuide;
assert.ok(!cb.steps.some((s) => s.title.includes('chủ công ty')), 'owner-only step hidden from the accountant');
role = 'SUPER_ADMIN';
assert.ok(VisualGuide({ area: 'accounting', section: 'cashbook' }).props.initialGuide.steps.some((s) => s.title.includes('chủ công ty')));
assert.equal(VisualGuide({ area: 'accounts', section: 'permissions' }).props.initialGuide.id, 'permissions');
assert.equal(VisualGuide({ area: 'dashboard' }).props.initialGuide.id, 'dashboard');
assert.ok(!src.includes('useEffect') && !/autoOpen/.test(src), 'visual guides open only when the user clicks');
const viewer = read('src/components/payroll/PayrollGuide.tsx');
assert.ok(viewer.includes('>BLS HUB · HƯỚNG DẪN TỪNG BƯỚC<') && !/fieldpulse/i.test(viewer), "the guide box carries the hub's name, not the old product name");
console.log(`PASS: ${areas.length} sections, ${total} illustrated steps, one button per page opening its own guide, accounting tabs incl. bank connections, offline copies`);
