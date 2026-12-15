// B116: reading a receipt image needs the saved document id from the upload answer (it was undefined, so every
// scan hit /documents/undefined/scan), warns when the money direction is the opposite of the record, and a Gemini
// failure still keeps the saved image and the new version.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
let states = [], si = 0;
const react = { useState(initial) { const i = si++; if (!(i in states)) states[i] = initial; return [states[i], (v) => (states[i] = v)]; } };
const mod = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/components/accounting/ReceiptScan.tsx'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText,
  { module: mod, exports: mod.exports, AbortSignal, FormData, Blob, Error, console, require(id) { if (id === 'react') return react; if (id === 'react/jsx-runtime') return require(id); if (id === './types') return { inputStyle: '', money: String }; throw Error(id); } });
const nodes = (t) => (!t ? [] : Array.isArray(t) ? t.flatMap(nodes) : typeof t !== 'object' ? [] : [t, ...nodes(t.props?.children)]);
const text = (t) => (t == null ? '' : Array.isArray(t) ? t.map(text).join('') : typeof t === 'object' ? text(t.props.children) : String(t));
const flush = () => new Promise((r) => setImmediate(r));

async function run({ upload, scan, incoming = false }) {
  states = []; const calls = [], reads = [];
  const request = async (p) => {
    calls.push(p);
    if (p.endsWith('/documents')) return { json: async () => upload };
    if (typeof scan === 'function') return scan();
    return { json: async () => scan };
  };
  const props = { request, entryId: 'e1', version: 3, expected: '500000', incoming, onRead: (...a) => reads.push(a) };
  const render = () => { si = 0; return mod.exports.default(props); };
  const input = nodes(render()).find((n) => n.type === 'input');
  input.props.onChange({ target: { files: [new File([new Uint8Array(10)], 'bien-lai.png', { type: 'image/png' })], value: 'x' } });
  await flush(); await flush();
  return { calls, reads, shown: text(render()) };
}

(async () => {
  const receipt = { kind: 'TRANSFER_RECEIPT', direction: 'IN', amount: '500000', date: '2026-12-01', reference: 'FT1', note: 'x', bankBalanceAfter: null };
  let r = await run({ upload: { success: true, already: false, id: 'd1', version: 4 }, scan: receipt });
  assert.deepEqual(r.calls, ['/entries/e1/documents', '/documents/d1/scan'], 'scan uses the id the server returned');
  assert.equal(r.reads[0][1], 4, 'new version handed back so the payment confirm does not conflict');
  assert.equal(r.reads[0][2].id, 'd1');
  assert.ok(r.shown.includes('tiền VÀO tài khoản') && r.shown.includes('khoản chi'), 'incoming money on an expense is flagged');

  r = await run({ upload: { success: true, already: false, id: 'd1', version: 4 }, scan: { ...receipt, direction: 'OUT' } });
  assert.ok(!r.shown.includes('Kiểm tra lại ảnh'), 'same direction: no warning');

  r = await run({ upload: { success: true, already: false }, scan: receipt });
  assert.deepEqual(r.calls, ['/entries/e1/documents'], 'no scan call without an id');
  assert.equal(r.reads.length, 0);
  assert.ok(r.shown.includes('Chưa tải được ảnh'));

  r = await run({ upload: { success: true, already: false, id: 'd1', version: 4 }, scan: () => { throw Error('Chưa đọc được ảnh. Nhập tay.'); } });
  assert.equal(r.reads[0][1], 4, 'failed read still updates the version');
  assert.ok(r.shown.includes('Đã lưu ảnh làm chứng từ. Chưa đọc được ảnh. Nhập tay.'), r.shown);
  console.log('PASS: receipt scan uses the saved document id, keeps the new version, warns on opposite direction, clear message when reading fails');
})().catch((e) => { console.error(e); process.exitCode = 1; });
