const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function load(file, mocks = {}) {
  const m = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, { module: m, exports: m.exports, require: id => id in mocks ? mocks[id] : require(id), ...mocks.globals });
  return m.exports;
}
const content = load('src/components/payroll/payrollGuideContent.ts');
const states = [], refs = [], effects = [];
let si = 0, ri = 0, ei = 0, pending = [], shows = 0, closes = 0;
const dialog = { open: false, showModal() { this.open = true; shows++; }, close() { this.open = false; closes++; } };
const listeners = {};
class Element { constructor(link) { this.link = link; } closest() { return this.link; } }
const react = {
  useState(value) { const n = si++; if (!(n in states)) states[n] = value; return [states[n], v => { states[n] = v; }]; },
  useRef() { const n = ri++; refs[n] ||= { current: n === 0 ? dialog : { scrollTo() {} } }; return refs[n]; },
  useEffect(fn, deps) { const n = ei++; if (!effects[n] || deps.some((v, i) => v !== effects[n].deps[i])) pending.push(() => { effects[n]?.cleanup?.(); effects[n] = { deps, cleanup: fn() }; }); }
};
const Guide = load('src/components/payroll/PayrollGuide.tsx', { react, 'next/image': { __esModule: true, default: 'img' }, './payrollGuideContent': content, globals: { Element, URL, document: { addEventListener: (n, fn) => { listeners[n] = fn; }, removeEventListener: n => { delete listeners[n]; } }, window: { location: { origin: 'https://example.test' } } } }).default;
function render() { si = ri = ei = 0; pending = []; const tree = Guide(); pending.forEach(fn => fn()); return tree; }
function find(node, predicate) { if (!node || typeof node !== 'object') return null; if (predicate(node)) return node; for (const child of [node.props?.children].flat(Infinity)) { const match = find(child, predicate); if (match) return match; } return null; }
function close(tree) { find(tree, n => n.props?.['aria-label'] === 'Đóng hướng dẫn bảng công').props.onClick(); return render(); }
let tree = render(); assert.equal(shows, 1, 'guide automatically opens on entry');
tree = close(tree); assert.equal(dialog.open, false); assert.equal(closes, 1);
const event = { button: 0, target: new Element({ href: 'https://example.test/payroll' }) };
listeners.click({ ...event, ctrlKey: true }); tree = render(); assert.equal(dialog.open, false, 'modified navigation does not interrupt this tab');
states[1] = 4; listeners.click(event); tree = render(); assert.equal(dialog.open, true, 'clicking Bảng công again reopens guide'); assert.equal(states[1], 0, 'new visit starts at first step');
tree = close(tree); find(tree, n => n.type === 'button' && n.props?.children?.some?.(c => typeof c === 'string' && c.includes('Xem hướng dẫn'))).props.onClick(); tree = render(); assert.equal(dialog.open, true);
assert.equal(content.payrollGuideSteps.length, 5);
for (const step of content.payrollGuideSteps) { const image = fs.readFileSync(path.join(root, 'public', step.image)); assert.equal(image.subarray(1, 4).toString(), 'PNG'); }
const documentFile = fs.readFileSync(path.join(root, 'public/payroll-guide/huong-dan-bang-cong.html'), 'utf8'); assert.equal((documentFile.match(/data:image\/png;base64/g) || []).length, 5, 'download is self-contained offline');
console.log('PASS: auto-open, close, same-route reopen/reset, modified click, manual reopen, five PNG steps and standalone offline guide');
