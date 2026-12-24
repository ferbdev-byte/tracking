import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import DemoPagesGate, { demoPagesEnabled } from '../src/lib/demoPages';

// B239: simulated data (replay button, simulated banner, the 10 made-up routes) must never show on admin.baolongscrap.vn.
const src = join(__dirname, '..', 'src');
const demoFolders = ['app/employees/demo-vi-tri', 'app/employees/demo-10-nguoi'];

// 1. The flag is off unless set to exactly "1".
assert.equal(demoPagesEnabled({}), false, 'off by default');
for (const value of ['0', 'true', 'yes', '', ' 1']) assert.equal(demoPagesEnabled({ NEXT_PUBLIC_DEMO_PAGES: value }), false, `"${value}" does not turn it on`);
assert.equal(demoPagesEnabled({ NEXT_PUBLIC_DEMO_PAGES: '1' }), true);
console.log('PASS 1: flag off by default, only "1" turns it on');

// 2. Flag off: the gate answers 404 (Next's notFound), so the page and its data never render. Flag on: the page shows.
const saved = process.env.NEXT_PUBLIC_DEMO_PAGES;
try {
  delete process.env.NEXT_PUBLIC_DEMO_PAGES;
  assert.throws(() => DemoPagesGate({ children: 'demo' }), (error: any) => String(error?.digest).endsWith(';404'), 'flag off: 404');
  process.env.NEXT_PUBLIC_DEMO_PAGES = '1';
  assert.equal(DemoPagesGate({ children: 'demo' }), 'demo', 'flag on: the page is shown');
} finally {
  if (saved === undefined) delete process.env.NEXT_PUBLIC_DEMO_PAGES; else process.env.NEXT_PUBLIC_DEMO_PAGES = saved;
}
console.log('PASS 2: flag off -> 404, flag on -> page');

// 3. Both demo routes sit behind the gate.
for (const folder of demoFolders) assert.match(readFileSync(join(src, folder, 'layout.tsx'), 'utf8'), /export \{ default \} from '@\/lib\/demoPages'/, `${folder} has the gate`);
console.log('PASS 3: both demo routes use the gate');

// 4. Only the demo pages import the simulated data, and nothing imports the demo pages, so no real page bundle can contain it.
const files: string[] = [];
const walk = (dir: string) => { for (const name of readdirSync(dir)) { const full = join(dir, name); if (statSync(full).isDirectory()) walk(full); else if (/\.(tsx?|jsx?)$/.test(name)) files.push(full); } };
walk(src);
const demoOwn = (file: string) => { const rel = relative(src, file).split(sep).join('/'); return demoFolders.some(folder => rel.startsWith(`${folder}/`)) || rel.startsWith('lib/demo10/') || rel === 'lib/liveDemoRoute.ts'; };
const simulated = /from\s+['"][^'"]*(demo10|liveDemoRoute|teamRoutes|demo-vi-tri|demo-10-nguoi)[^'"]*['"]|import\(\s*['"][^'"]*(demo10|liveDemoRoute|teamRoutes|demo-vi-tri|demo-10-nguoi)/;
const leaks = files.filter(file => !demoOwn(file) && simulated.test(readFileSync(file, 'utf8'))).map(file => relative(src, file));
assert.deepEqual(leaks, [], 'real pages and components do not import simulated data');
assert.ok(files.length > 100, `walked ${files.length} files`);
console.log(`PASS 4: ${files.length} source files checked, none outside the demo pages imports simulated data`);
console.log('PASS: demo-pages-gate');
