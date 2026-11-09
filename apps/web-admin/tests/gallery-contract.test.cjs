const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const vm = require('node:vm'); const ts = require('typescript');
async function scenario(wrapped, role = 'IT') {
  const state = [], effectDeps = [], requests = [], replaced = []; const router = { replace: url => replaced.push(url) }; let stateIndex = 0, effectIndex = 0, pending = [];
  const user = { id: 'synthetic-it', name: 'Synthetic IT', role: 'IT' };
  const photo = { id: 'photo-1', deviceTime: '2026-10-25T07:13:24Z', latitude: 1, longitude: 2, imageUrl: 'private/photo.jpg' };
  const fetch = async url => { requests.push(url); return { ok: true, json: async () => url.endsWith('/employees') ? (wrapped ? { employees: [user] } : [user]) : url.includes('/history?') ? { checkins: [photo, { id: 'no-photo' }] } : { url: 'https://example.invalid/authorized-photo.jpg' } }; };
  const react = { useRef: initial => ({ current: initial }), useState(initial) { const i = stateIndex++; if (!(i in state)) state[i] = initial; return [state[i], value => state[i] = value]; }, useEffect(fn, deps) { const i = effectIndex++; if (!effectDeps[i] || deps.some((value, n) => value !== effectDeps[i][n])) { effectDeps[i] = deps; pending.push(fn); } } };
  const module = { exports: {} }; const noop = () => null;
  const context = { module, exports: module.exports, console, process: { env: { NEXT_PUBLIC_API_URL: 'https://example.invalid' } }, require(id) { if (id === 'react') return react; if (id === 'react/jsx-runtime') return require(id); if (id === '@/lib/auth') return { authFetch: fetch, getUserInfo: () => ({ username: 'synthetic', role }) }; if (id === 'next/navigation') return { useRouter: () => router }; if (id === '@/hooks/useSurfaceMotion') return { useSurfaceMotion: noop }; if (id === 'next/image') return { __esModule: true, default: noop }; if (id === 'lucide-react') return new Proxy({}, { get: () => noop }); if (id.includes('LucianFieldProofModal')) return { LucianFieldProofModal: noop }; if (id.includes('EmptyState3D')) return { EmptyState: noop }; if (id.includes('components/calm')) return new Proxy({}, { get: () => noop }); if (id === '@/components/guide/VisualGuide') return { __esModule: true, default: noop }; throw Error(id); } };
  const source = fs.readFileSync(path.join(__dirname, '../src/app/gallery/page.tsx'), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText, context);
  function render() { stateIndex = effectIndex = 0; pending = []; const tree = module.exports.default(); for (const effect of pending) effect(); return tree; }
  const nodes = tree => !tree ? [] : Array.isArray(tree) ? tree.flatMap(nodes) : typeof tree !== 'object' ? [] : [tree, ...nodes(tree.props?.children)];
  const text = tree => tree == null ? '' : Array.isArray(tree) ? tree.map(text).join('') : typeof tree === 'object' ? text(tree.props?.children) : String(tree);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  render(); await flush(); let tree = render();
  if (role === 'ACCOUNTANT') { assert.deepEqual(replaced, ['/accounting'], 'ACCOUNTANT không có Thư viện ảnh → router.replace(/accounting)'); return; }
  assert.deepEqual(replaced, [], `${role} ở lại Thư viện ảnh`);
  const select = nodes(tree).find(node => node.type === 'button' && text(node).includes('Synthetic IT'));
  assert.ok(select, 'gallery must show employees from the actual array API response');
  const search = nodes(tree).find(node => node.type === 'input' && node.props.type === 'search');
  assert.ok(search, 'album search must be accessible');
  search.props.onChange({target: {value: 'no matching employee'}});
  assert.ok(!nodes(render()).some(node => node.type === 'button' && text(node).includes('Synthetic IT')));
  search.props.onChange({target: {value: 'synthetic'}});
  render();
  select.props.onClick(); render(); await flush(); tree = render();
  assert.ok(text(tree).includes('1 ảnh'), 'a stored check-in photo must be listed; entries without photos are excluded');
  const card = nodes(tree).find(node => node.type === 'button' && node.props.onClick && node.props['aria-label']?.startsWith('Mở ảnh check-in'));
  assert.ok(card); await card.props.onClick(); tree = render();
  assert.ok(requests.some(url => url.endsWith('/files/checkins/photo-1/url')), 'photo access must use the authenticated URL endpoint');
  const proof = nodes(tree).find(node => node.props?.data?.photoUrl);
  assert.equal(proof.props.data.photoUrl, 'https://example.invalid/authorized-photo.jpg');
}
(async () => { await scenario(false); await scenario(true); await scenario(false, 'ACCOUNTANT'); console.log('PASS: array/wrapped roster, stored check-in photo visibility, authenticated image URL, ACCOUNTANT → /accounting'); })().catch(error => { console.error(error); process.exitCode = 1; });
