import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// PY-ADJ (Điều chỉnh lương ở trang kỳ lương) + ẩn Kiểm tra chấm công với ACCOUNTANT.
// Render thật bằng react-dom/server + mock module; thao tác chạy trực tiếp handler với hook giả (không DOM).
console.log('=== CALM PAYROLL ADJUST: ĐIỀU CHỈNH LƯƠNG, CÔNG CHUẨN, TAB THEO VAI TRÒ ===\n');

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
let token: string | null = `h.${b64({ userId: 'u-me', role: 'SUPER_ADMIN' })}.s`;
let role = 'SUPER_ADMIN';
let search = new URLSearchParams('month=2026-10');
const calls: { url: string; init: any }[] = [];
let reply: { status: number; body: any } = { status: 200, body: { data: [] } };
const authFetch = async (url: string, init: any = {}) => { calls.push({ url, init }); const r = reply; return { ok: r.status < 400, status: r.status, json: async () => r.body } as any; };

// Hook giả cho phần "bấm nút": giữ state giữa các lần gọi component như một lần render.
let states: any[] = [], refs: any[] = [], si = 0, ri = 0;
const shim: any = {
  ...React,
  useState: (init: any) => { const i = si++; if (!(i in states)) states[i] = typeof init === 'function' ? init() : init; return [states[i], (v: any) => { states[i] = typeof v === 'function' ? v(states[i]) : v; }]; },
  useRef: (v: any) => { const i = ri++; return refs[i] ||= { current: v }; },
  useId: () => 'fid', useMemo: (f: any) => f(), useEffect: () => {},
};
shim.default = shim;
let useShim = false;

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === 'react' && (useShim || /WorkPayWorkspace/.test(this.filename || ''))) return useShim ? shim : { ...React, default: { ...React, useSyncExternalStore: (_s: any, get: any) => get() }, useSyncExternalStore: (_s: any, get: any) => get() };
  if (id === 'lucide-react') return new Proxy({}, { get: (_t, name) => () => React.createElement('svg', { 'data-icon': String(name), 'aria-hidden': 'true' }) });
  if (id === 'next/link') return { __esModule: true, default: ({ href, children, ...rest }: any) => React.createElement('a', { href: String(href), ...rest }, children) };
  if (id === 'next/navigation') return { usePathname: () => '/timesheets', useRouter: () => ({ push() {}, replace() {} }), useSearchParams: () => search };
  if (id === 'next/dynamic') return { __esModule: true, default: () => () => React.createElement('div', { 'data-dynamic': '1' }) };
  if (/(lib\/|\.\/)auth$/.test(id)) return { authFetch, getToken: () => token, getUserInfo: () => ({ username: 'x', role }), canViewPayroll: (r?: string) => r === 'ACCOUNTANT' || r === 'SUPER_ADMIN' };
  if (id.endsWith('lib/payrollApi')) return { formatVND: (n: number) => `${n} đ` };
  if (id.endsWith('hooks/useSurfaceMotion')) return { useSurfaceMotion: () => {} };
  if (id.endsWith('PayrollGuide')) return { __esModule: true, default: () => null };
  return originalRequire.apply(this, arguments as any);
};
const Adj = require('../src/components/payroll/PayrollAdjustments');
const WorkPayWorkspace = require('../src/components/payroll/WorkPayWorkspace').default;
const { standardWorkDays } = require('../src/components/payroll/standardWorkDays');
const adjPath = require.resolve('../src/components/payroll/PayrollAdjustments');
delete require.cache[adjPath];
useShim = true;
const AdjShim = require('../src/components/payroll/PayrollAdjustments');
useShim = false;
Module.prototype.require = originalRequire;

const render = (C: any, props: any = {}) => renderToStaticMarkup(React.createElement(C, props));
const nodes = (t: any): any[] => !t || typeof t !== 'object' ? [] : Array.isArray(t) ? t.flatMap(nodes) : [t, ...nodes(t.props?.children), ...nodes(t.props?.footer)];
const text = (t: any): string => t == null || typeof t === 'boolean' ? '' : Array.isArray(t) ? t.map(text).join('') : typeof t === 'object' ? text(t.props?.children) : String(t);
const button = (tree: any, label: string) => nodes(tree).find(n => n.type === 'button' && text(n).includes(label));
const run = (C: any, props: any) => { si = 0; ri = 0; return C(props); };
const fresh = () => { states = []; refs = []; calls.length = 0; };

const items = [{ id: 'i-base', slipId: 's1', group: 'INCOME', name: 'Lương cơ bản', amount: 5000000, order: 0, note: null, createdAt: '', updatedAt: '' }, { id: 'i-ded', slipId: 's1', group: 'DEDUCTION', name: 'Tạm ứng', amount: 500000, order: 1, note: null, createdAt: '', updatedAt: '' }];
const slip = (id: string, salaryStatus: string) => ({ id, salaryStatus, netSalary: 4500000, items, user: { id: `u-${id}`, fullName: `NV ${id}`, employeeCode: id.toUpperCase() } });
const published = slip('s1', 'PUBLISHED');
const draftSlip = slip('s2', 'DRAFT');
const adj = (over: any = {}) => ({ id: 'a1', slipId: 's1', periodId: 'p1', status: 'PENDING', reason: 'Bổ sung tăng ca tháng 10', requestedById: 'u-other', originalNetSalary: 4500000, deltaNetSalary: 300000, proposedNetSalary: 4800000, decidedById: null, decidedAt: null, decisionNote: null, createdAt: '2026-11-01T02:00:00Z', lines: [{ id: 'l1', itemId: 'i-base', group: 'INCOME', name: 'Lương cơ bản', beforeAmount: 5000000, afterAmount: 5200000 }, { id: 'l2', itemId: 'i-ded', group: 'DEDUCTION', name: 'Tạm ứng', beforeAmount: 500000, afterAmount: 400000 }], ...over });

(async () => {
  // 1. Công chuẩn web = số ngày trong tháng − 4 (cùng công thức backend)
  for (const [y, m, d] of [[2026, 2, 24], [2024, 2, 25], [2026, 4, 26], [2026, 10, 27]]) assert.equal(standardWorkDays(y, m), d, `${m}/${y}`);
  for (const [y, m] of [[2026, 0], [2026, 13], [2026, 1.5]]) assert.throws(() => standardWorkDays(y, m));
  console.log('✓ 1. standardWorkDays: 28→24, 29→25, 30→26, 31→27; tháng sai bị từ chối');

  // 2. Kiểm tra giống máy chủ + payload đúng hợp đồng {reason, lines[{itemId|name+group, afterAmount}]}
  const L = (o: any) => ({ key: 1, itemId: '', name: '', group: 'OTHER', after: '', ...o });
  const err = (r: any) => (r as any).error;
  assert.match(err(Adj.buildAdjustment(undefined, 'Lý do hợp lệ', [L({ itemId: 'i-base', after: '1' })])), /Chọn một phiếu/);
  assert.match(err(Adj.buildAdjustment(draftSlip, 'Lý do hợp lệ', [L({ itemId: 'i-base', after: '1' })])), /phiếu đã phát hành/);
  assert.match(err(Adj.buildAdjustment(published, '  abc ', [L({ itemId: 'i-base', after: '1' })])), /5 đến 500/);
  assert.match(err(Adj.buildAdjustment(published, 'x'.repeat(501), [L({ itemId: 'i-base', after: '1' })])), /5 đến 500/);
  assert.match(err(Adj.buildAdjustment(published, 'Lý do hợp lệ', [])), /1 đến 50/);
  assert.match(err(Adj.buildAdjustment(published, 'Lý do hợp lệ', Array.from({ length: 51 }, (_, i) => L({ name: `K${i}`, after: '1' })))), /1 đến 50/);
  for (const bad of ['-1', '1,5', 'abc', '', '1000000000000']) assert.match(err(Adj.buildAdjustment(published, 'Lý do hợp lệ', [L({ itemId: 'i-base', after: bad })])), /số nguyên VND không âm/, bad);
  assert.match(err(Adj.buildAdjustment(published, 'Lý do hợp lệ', [L({ itemId: 'i-base', after: '1' }), L({ itemId: 'i-base', after: '2' })])), /một lần/);
  assert.match(err(Adj.buildAdjustment(published, 'Lý do hợp lệ', [L({ itemId: 'nope', after: '1' })])), /không thuộc phiếu/);
  assert.match(err(Adj.buildAdjustment(published, 'Lý do hợp lệ', [L({ name: '  ', after: '1' })])), /tên khoản mục mới/);
  assert.match(err(Adj.buildAdjustment(published, 'Lý do hợp lệ', [L({ itemId: 'i-base', after: '5.000.000' })])), /không làm thay đổi/);
  const ok = Adj.buildAdjustment(published, '  Bổ sung tăng ca  ', [L({ itemId: 'i-base', after: '5.200.000' }), L({ itemId: 'i-ded', after: '400000' }), L({ name: 'Phụ cấp xăng', group: 'OTHER', after: '50 000' }), L({ name: 'Phạt', group: 'DEDUCTION', after: '20000' })]);
  assert.deepEqual(ok, { payload: { reason: 'Bổ sung tăng ca', lines: [{ itemId: 'i-base', afterAmount: 5200000 }, { itemId: 'i-ded', afterAmount: 400000 }, { name: 'Phụ cấp xăng', group: 'OTHER', afterAmount: 50000 }, { name: 'Phạt', group: 'DEDUCTION', afterAmount: 20000 }] }, delta: 200000 + 100000 + 50000 - 20000 });
  console.log('✓ 2. buildAdjustment: lý do 5–500, 1–50 dòng, tiền nguyên ≥0, khoản trùng/lạ, khoản mới tên+nhóm, phải có thay đổi; Δ khấu trừ đổi dấu');

  // 3. API: đúng endpoint/method/body; lỗi máy chủ (403) giữ nguyên văn
  token = `h.${b64({ userId: 'u-me', role: 'SUPER_ADMIN' })}.s`;
  assert.equal(Adj.currentUserId(), 'u-me');
  token = 'broken'; assert.equal(Adj.currentUserId(), null); token = `h.${b64({ userId: 'u-me' })}.s`;
  calls.length = 0; reply = { status: 200, body: { data: [adj()] } };
  assert.equal((await Adj.adjustmentApi.list())[0].id, 'a1');
  await Adj.adjustmentApi.create('s 1', { reason: 'Lý do hợp lệ', lines: [] });
  await Adj.adjustmentApi.approve('a1', ''); await Adj.adjustmentApi.approve('a1', 'ok'); await Adj.adjustmentApi.reject('a1', 'Sai số liệu'); await Adj.adjustmentApi.cancel('a1');
  assert.deepEqual(calls.map(c => [c.url.replace(/^.*\/api\/v1\/admin\/payroll/, ''), c.init.method || 'GET', c.init.body]), [
    ['/adjustments', 'GET', undefined], ['/slips/s%201/adjustments', 'POST', JSON.stringify({ reason: 'Lý do hợp lệ', lines: [] })],
    ['/adjustments/a1/approve', 'POST', '{}'], ['/adjustments/a1/approve', 'POST', '{"note":"ok"}'], ['/adjustments/a1/reject', 'POST', '{"note":"Sai số liệu"}'], ['/adjustments/a1/cancel', 'POST', undefined]]);
  assert.ok(calls.every(c => c.init.cache === 'no-store'), 'no-store');
  reply = { status: 403, body: { error: 'Người lập yêu cầu không được tự duyệt hoặc tự từ chối', code: 'PAYROLL_FORBIDDEN' } };
  await assert.rejects(() => Adj.adjustmentApi.approve('a1', ''), (e: any) => e.status === 403 && e.message === 'Người lập yêu cầu không được tự duyệt hoặc tự từ chối');
  console.log('✓ 3. adjustmentApi: 6 endpoint có sẵn, POST body đúng, no-store, lỗi máy chủ nguyên văn');

  // 4. Chi tiết: quyền hiển thị theo vai trò / người lập (máy chủ vẫn quyết định)
  const detail = (props: any) => render(Adj.AdjustmentDetail, { adjustment: adj(), slip: published, userId: 'u-me', onClose() {}, onChanged() {}, ...props });
  let html = detail({ role: 'SUPER_ADMIN' });
  assert.ok(/role="dialog"[^>]*aria-modal="true"/.test(html) && html.includes('Chi tiết điều chỉnh lương'), 'drawer a11y');
  assert.ok(/<button[^>]*>Duyệt<\/button>/.test(html) && !/<button[^>]*disabled=""[^>]*>Duyệt/.test(html) && html.includes('Từ chối…') && !html.includes('Hủy yêu cầu'), 'SUPER_ADMIN khác người lập: Duyệt/Từ chối, không Hủy');
  assert.ok(html.includes('+200000 đ') && html.includes('+100000 đ') && html.includes('+300000 đ') && html.includes('4800000 đ'), 'Δ dòng (khấu trừ giảm = +) và Δ thực lãnh');
  html = detail({ role: 'SUPER_ADMIN', adjustment: adj({ requestedById: 'u-me' }) });
  assert.ok(/<button[^>]*disabled=""[^>]*>Duyệt<\/button>/.test(html) && html.includes('không thể tự duyệt') && html.includes('Hủy yêu cầu'), 'SUPER_ADMIN là người lập: Duyệt khóa, có Hủy');
  html = detail({ role: 'ACCOUNTANT', adjustment: adj({ requestedById: 'u-me' }) });
  assert.ok(!html.includes('>Duyệt<') && html.includes('Hủy yêu cầu') && html.includes('Chờ SUPER_ADMIN duyệt'), 'ACCOUNTANT người lập: chỉ Hủy');
  html = detail({ role: 'ACCOUNTANT' });
  assert.ok(!html.includes('>Duyệt<') && !html.includes('Hủy yêu cầu'), 'ACCOUNTANT khác người lập: chỉ xem');
  html = detail({ role: 'SUPER_ADMIN', adjustment: adj({ status: 'REJECTED', decisionNote: 'Sai số liệu', decidedAt: '2026-11-02T00:00:00Z' }) });
  assert.ok(!html.includes('>Duyệt<') && !html.includes('Hủy yêu cầu') && html.includes('đã được xử lý') && html.includes('Sai số liệu') && html.includes('Đã từ chối'), 'đã xử lý: không thao tác');
  console.log('✓ 4. Chi tiết: Duyệt/Từ chối chỉ SUPER_ADMIN và khóa khi là người lập; Hủy cho người lập khi chờ; đã xử lý thì chỉ xem');

  // 5. Thao tác thật qua handler: duyệt, 403 hiển thị, từ chối cần lý do ≥5, hủy
  let changed: any;
  const dprops = (over: any = {}) => ({ adjustment: adj(), slip: published, role: 'SUPER_ADMIN', userId: 'u-me', onClose() {}, onChanged: (r: any) => { changed = r; }, ...over });
  fresh(); reply = { status: 200, body: { data: adj({ status: 'APPROVED' }) } };
  let tree = run(AdjShim.AdjustmentDetail, dprops());
  await button(tree, 'Duyệt').props.onClick();
  assert.equal(changed.status, 'APPROVED'); assert.equal(calls[0].url.endsWith('/adjustments/a1/approve'), true);
  fresh(); reply = { status: 403, body: { error: 'Người lập yêu cầu không được tự duyệt hoặc tự từ chối', code: 'PAYROLL_FORBIDDEN' } }; changed = null;
  tree = run(AdjShim.AdjustmentDetail, dprops());
  await button(tree, 'Duyệt').props.onClick(); tree = run(AdjShim.AdjustmentDetail, dprops());
  const alert = nodes(tree).find(n => n.props?.role === 'alert');
  assert.equal(text(alert), 'Không được phép (403): Người lập yêu cầu không được tự duyệt hoặc tự từ chối'); assert.equal(changed ?? null, null);
  fresh(); reply = { status: 200, body: { data: adj({ status: 'REJECTED' }) } };
  tree = run(AdjShim.AdjustmentDetail, dprops());
  button(tree, 'Từ chối').props.onClick(); tree = run(AdjShim.AdjustmentDetail, dprops());
  assert.equal(button(tree, 'Xác nhận từ chối').props.disabled, true, 'từ chối cần lý do');
  nodes(tree).find(n => n.type === 'textarea').props.onChange({ target: { value: ' Sai ' } }); tree = run(AdjShim.AdjustmentDetail, dprops());
  assert.equal(button(tree, 'Xác nhận từ chối').props.disabled, true, '< 5 ký tự sau trim');
  nodes(tree).find(n => n.type === 'textarea').props.onChange({ target: { value: 'Sai số liệu tăng ca' } }); tree = run(AdjShim.AdjustmentDetail, dprops());
  await button(tree, 'Xác nhận từ chối').props.onClick();
  assert.equal(calls.at(-1)!.init.body, '{"note":"Sai số liệu tăng ca"}'); assert.equal(changed.status, 'REJECTED');
  fresh(); reply = { status: 200, body: { data: adj({ status: 'CANCELLED', requestedById: 'u-me' }) } };
  tree = run(AdjShim.AdjustmentDetail, dprops({ role: 'ACCOUNTANT', adjustment: adj({ requestedById: 'u-me' }) }));
  await button(tree, 'Hủy yêu cầu').props.onClick();
  assert.ok(calls[0].url.endsWith('/adjustments/a1/cancel')); assert.equal(changed.status, 'CANCELLED');
  console.log('✓ 5. Handler: Duyệt gọi /approve; 403 hiện nguyên văn; Từ chối khóa tới khi lý do ≥5; Hủy gọi /cancel');

  // 6. Form lập yêu cầu: chỉ phiếu đã phát hành, lỗi hiển thị trước khi gọi API, gửi đúng payload, lỗi máy chủ hiển thị
  html = render(Adj.AdjustmentForm, { slips: [published], onClose() {}, onCreated() {} });
  for (const label of ['Phiếu lương (chỉ phiếu đã phát hành) *', 'Lý do điều chỉnh * (5–500 ký tự)', 'Số tiền sau * (VND)', '+ Khoản mới (tên + nhóm)', 'Thêm dòng', 'Gửi yêu cầu', 'aria-label="Xóa dòng 1"']) assert.ok(html.includes(label.replace(/&/g, '&amp;')), label);
  let created: any;
  const fprops = { slips: [published], onClose() {}, onCreated: (r: any) => { created = r; } };
  fresh(); reply = { status: 400, body: { error: 'Phiếu này đang có một yêu cầu điều chỉnh chờ duyệt' } };
  tree = run(AdjShim.AdjustmentForm, fprops);
  const form = () => nodes(tree).find(n => n.type === 'form');
  await form().props.onSubmit({ preventDefault() {} }); tree = run(AdjShim.AdjustmentForm, fprops);
  assert.equal(calls.length, 0, 'không gọi API khi chưa hợp lệ');
  assert.match(text(nodes(tree).find(n => n.props?.role === 'alert')), /5 đến 500/);
  nodes(tree).find(n => n.type === 'textarea').props.onChange({ target: { value: 'Bổ sung tăng ca tháng 10' } }); tree = run(AdjShim.AdjustmentForm, fprops);
  nodes(tree).find(n => n.type === 'input' && n.props.inputMode === 'numeric').props.onChange({ target: { value: '5.300.000' } }); tree = run(AdjShim.AdjustmentForm, fprops);
  assert.match(text(nodes(tree).find(n => n.props?.role === 'status')), /\+300000 đ/);
  await form().props.onSubmit({ preventDefault() {} }); tree = run(AdjShim.AdjustmentForm, fprops);
  assert.ok(calls[0].url.endsWith('/slips/s1/adjustments')); assert.deepEqual(JSON.parse(calls[0].init.body), { reason: 'Bổ sung tăng ca tháng 10', lines: [{ itemId: 'i-base', afterAmount: 5300000 }] });
  assert.equal(text(nodes(tree).find(n => n.props?.role === 'alert')), 'Phiếu này đang có một yêu cầu điều chỉnh chờ duyệt'); assert.equal(created ?? null, null);
  reply = { status: 201, body: { data: adj({ id: 'a2' }) } };
  await form().props.onSubmit({ preventDefault() {} });
  assert.equal(created.id, 'a2');
  console.log('✓ 6. Form: chỉ phiếu đã phát hành, chặn trước khi gọi API, Δ dự kiến, payload đúng hợp đồng, lỗi 400 nguyên văn');

  // 7. Khu "Điều chỉnh lương" trên trang kỳ: trạng thái tải, lọc theo trạng thái, nút lập khóa khi chưa có phiếu đã phát hành
  html = render(Adj.default, { periodId: 'p1', slips: [published, draftSlip], role: 'ACCOUNTANT' });
  assert.ok(html.includes('<h3 id="py-adj-title" class="py-h2">Điều chỉnh lương</h3>') && /role="status"[^>]*aria-busy="true"/.test(html) && html.includes('Đang tải điều chỉnh lương'), 'tiêu đề + StateBlock loading');
  assert.ok(html.includes('aria-label="Lọc điều chỉnh theo trạng thái"') && /aria-pressed="true"[^>]*>Tất cả/.test(html) && ['Chờ duyệt', 'Đã duyệt', 'Đã từ chối', 'Đã hủy'].every(l => html.includes(`>${l} (`)), 'seg lọc trạng thái');
  assert.ok(!/<button[^>]*disabled=""[^>]*>Lập yêu cầu điều chỉnh/.test(html), 'có phiếu đã phát hành → nút lập bật');
  html = render(Adj.default, { periodId: 'p1', slips: [draftSlip], role: 'ACCOUNTANT' });
  assert.ok(/<button[^>]*disabled=""[^>]*>Lập yêu cầu điều chỉnh/.test(html), 'chưa có phiếu đã phát hành → khóa');
  console.log('✓ 7. Khu Điều chỉnh lương: StateBlock tải, lọc 5 trạng thái, nút lập theo phiếu đã phát hành');

  // 8. ACCOUNTANT không thấy tab Kiểm tra chấm công; vai trò khác giữ nguyên
  role = 'ACCOUNTANT'; search = new URLSearchParams('month=2026-10&tab=month');
  for (const initialTab of ['month', 'review']) {
    html = render(WorkPayWorkspace, { initialTab });
    assert.ok(!html.includes('Kiểm tra chấm công') && !html.includes('aria-label="Chế độ kiểm tra chấm công"') && html.includes('Lập &amp; gửi lương') && html.includes('data-dynamic="1"'), `ACCOUNTANT ${initialTab} → tab lương`);
  }
  role = 'SUPER_ADMIN';
  html = render(WorkPayWorkspace, { initialTab: 'month' });
  assert.ok(html.includes('Kiểm tra chấm công') && html.includes('Lập &amp; gửi lương') && html.includes('aria-label="Chế độ kiểm tra chấm công"'), 'SUPER_ADMIN giữ cả hai tab');
  search = new URLSearchParams('month=2026-10');
  for (const r of ['ADMIN', 'IT']) {
    role = r;
    html = render(WorkPayWorkspace, { initialTab: 'review' });
    assert.ok(html.includes('Kiểm tra chấm công') && !html.includes('Lập &amp; gửi lương') && /aria-pressed="true"[^>]*>Cần xác nhận/.test(html), `${r} giữ như cũ`);
  }
  const src = require('fs').readFileSync(require('path').join(__dirname, '../src/components/payroll/WorkPayWorkspace.tsx'), 'utf8');
  assert.ok(src.includes("router.replace(`/payroll?month=${month}`, { scroll: false })"), 'ACCOUNTANT vào /timesheets hoặc /reconciliation được chuyển sang /payroll');
  console.log('✓ 8. ACCOUNTANT: ẩn Kiểm tra chấm công, /timesheets & /reconciliation → /payroll; SUPER_ADMIN/ADMIN/IT giữ nguyên');

  console.log('\n=== ALL CALM PAYROLL ADJUST CHECKS PASSED ===');
})().catch(e => { console.error(e); process.exitCode = 1; });
