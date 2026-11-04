import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Test hành vi màn Đơn nghỉ phép (HR-LV, Calm Enterprise): render thật các component thuần bằng react-dom/server
// (mock module như tests/calm-rail.test.ts) + hợp đồng runtime của page.tsx (API, query, sự kiện, poll) bằng grep nguồn.
console.log('=== CALM LEAVES: BẢNG ĐƠN, THẺ LỌC, HÀNG LOẠT, LỊCH, DRAWER, DIALOG, HỢP ĐỒNG RUNTIME ===\n');

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === 'lucide-react') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), className: props?.className, 'aria-hidden': 'true' }) });
  if (id === 'next/link') {
    return {
      __esModule: true,
      default: ({ href, children, ...rest }: any) => React.createElement('a', { href: typeof href === 'string' ? href : String(href), ...rest }, children),
    };
  }
  return originalRequire.apply(this, arguments as any);
};
const { LeaveStatusTiles } = require('../src/components/calm/hr/LeaveStatusTiles');
const { LeaveTable, LeaveTableSkeleton } = require('../src/components/calm/hr/LeaveTable');
const { LeaveBulkBar } = require('../src/components/calm/hr/LeaveBulkBar');
const { LeaveDetailDrawer } = require('../src/components/calm/hr/LeaveDetailDrawer');
const { HrDialog } = require('../src/components/calm/hr/HrDialog');
const shared = require('../src/components/calm/hr/hrShared');
const LeaveCalendar = require('../src/components/LeaveCalendar').default;
Module.prototype.require = originalRequire;

const r = (el: React.ReactElement) => renderToStaticMarkup(el);
const count = (html: string, needle: string) => html.split(needle).length - 1;
const noop = () => {};

const leaves = [
  { id: 'p1', type: 'ANNUAL', startDate: '2026-11-03T00:00:00.000Z', endDate: '2026-11-04T00:00:00.000Z', reason: 'Việc gia đình', status: 'PENDING', createdAt: '2026-11-01', user: { id: 'u1', fullName: 'Nguyễn Văn An', employeeCode: 'nv001' } },
  { id: 'a1', type: 'SICK', startDate: '2026-11-03', endDate: '2026-11-03', reason: 'Ốm', status: 'APPROVED', createdAt: '2026-11-01', user: { id: 'u2', fullName: 'Trần Thị Bình', employeeCode: 'NV002' } },
  { id: 'r1', type: 'UNPAID', startDate: '2026-11-10', endDate: '2026-11-12', reason: 'Lý do dài ' + 'x'.repeat(50), status: 'REJECTED', rejectReason: 'Thiếu người', createdAt: '2026-11-01', user: { id: 'u3', fullName: 'Lê Văn Chi', employeeCode: 'NV003' } },
  { id: 'c1', type: 'WEIRD', startDate: '2026-11-20', endDate: '2026-11-21', reason: 'Khác', status: 'CANCELLED', createdAt: '2026-11-01', user: { id: 'u4', fullName: 'Phạm Dũng', employeeCode: 'NV004' } },
];

// 1. Map nhãn loại nghỉ / trạng thái (LR-031, LR-035) + ngày ISO thô (LR-032) + nhận diện 403 (LR-021 / LR-R04)
assert.deepEqual(shared.LEAVE_TYPES, { SICK: 'Nghỉ ốm', ANNUAL: 'Nghỉ phép năm', UNPAID: 'Nghỉ không lương', OTHER: 'Khác' });
assert.equal(shared.leaveTypeLabel('ZZZ'), 'ZZZ', 'mã lạ in thô');
assert.deepEqual(Object.fromEntries(Object.entries(shared.LEAVE_STATUS).map(([k, v]: any) => [k, v.label])), { PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối', CANCELLED: 'Đã hủy' });
assert.equal(shared.leaveStatusLabel('ODD'), 'ODD'); assert.equal(shared.leaveStatusTone('ODD'), 'mute');
assert.equal(shared.isoDay('2026-11-03T00:00:00.000Z'), '2026-11-03');
assert.equal(shared.isForbiddenMessage('[403] {"error":"Forbidden"}'), true);
assert.equal(shared.isForbiddenMessage('[500] Lỗi'), false);
assert.equal(shared.isForbiddenMessage('Lỗi kết nối API'), false);
assert.ok(shared.forbiddenMessage('đơn nghỉ phép', 'ACCOUNTANT', '[403] Forbidden').includes('Vai trò ACCOUNTANT không được xem đơn nghỉ phép. Chỉ SUPER_ADMIN, ADMIN và IT.'));
assert.ok(shared.forbiddenMessage('x', 'ACCOUNTANT', '[403] Forbidden').includes('[403] Forbidden'), 'chuỗi máy chủ in nguyên văn');
console.log('✓ 1. Map nhãn loại/trạng thái, ngày ISO thô, nhận diện [403] → Không có quyền (nêu vai trò + chuỗi thô)');

// 2. Thẻ lọc nhanh (LR-006…008): đếm toàn danh sách, "…" khi tải, aria-pressed theo trạng thái lọc
let html = r(React.createElement(LeaveStatusTiles, { pending: 1, approved: 1, total: 4, loading: false, filterStatus: 'PENDING', onPick: noop }));
assert.ok(html.includes('aria-label="Lọc nhanh theo trạng thái"'));
for (const l of ['Chờ xử lý', 'Đã duyệt', 'Tất cả đơn']) assert.ok(html.includes(`>${l}</span>`), `tile ${l}`);
assert.equal(count(html, 'aria-pressed="true"'), 1);
assert.ok(/Chờ xử lý<\/span><span[^>]*>1</.test(html) && /Tất cả đơn<\/span><span[^>]*>4</.test(html));
html = r(React.createElement(LeaveStatusTiles, { pending: 1, approved: 1, total: 4, loading: true, filterStatus: 'ALL', onPick: noop }));
assert.equal(count(html, '>…<'), 3, 'đang tải → …');
assert.ok(/Tất cả đơn<\/span>/.test(html) && /aria-pressed="true"[^>]*>(?:(?!<\/button>).)*?<span class="hr-tile-label">Tất cả đơn/.test(html));
console.log('✓ 2. Thẻ Chờ xử lý / Đã duyệt / Tất cả đơn: số đếm, "…" khi tải, aria-pressed');

// 3. Bảng đơn (LR-027…037): cột, checkbox (title), tên + mã hoa, loại, Từ/Đến ISO, lý do + tooltip, Từ chối:, pill, nút Duyệt/Từ chối chỉ PENDING
const tableProps = { leaves, selectedIds: new Set(['p1']), allPendingSelected: true, somePendingSelected: false, hasPending: true, bulkProcessing: false, processingId: null, onToggleSelectAll: noop, onToggleSelectRow: noop, onApprove: noop, onReject: noop, onOpen: noop };
html = r(React.createElement(LeaveTable, tableProps));
for (const col of ['Nhân viên', 'Loại nghỉ', 'Thời gian', 'Lý do', 'Trạng thái', 'Thao tác']) assert.ok(html.includes(`<th scope="col">${col}</th>`), `cột ${col}`);
assert.ok(html.includes('title="Chọn tất cả đơn chờ duyệt đang hiển thị"') && html.includes('aria-label="Chọn tất cả đơn chờ duyệt đang hiển thị"'));
assert.ok(/type="checkbox"[^>]*title="Chọn đơn của Nguyễn Văn An"[^>]*checked=""/.test(html), 'checkbox dòng PENDING, đã chọn');
assert.ok(/title="Chọn tất cả đơn chờ duyệt đang hiển thị"[^>]*checked=""/.test(html), 'checkbox đầu bảng checked khi chọn hết PENDING');
assert.equal(count(html, 'title="Chọn đơn của'), 1, 'chỉ dòng PENDING có checkbox');
assert.equal(count(html, 'aria-hidden="true">—</span>'), 3, 'dòng khác hiện —');
assert.ok(html.includes('>NV001</span>') && html.includes('>NV002</span>'), 'mã NV viết hoa');
assert.ok(html.includes('aria-label="Mở chi tiết đơn của Nguyễn Văn An"'), 'ô Nhân viên là nút mở drawer');
for (const t of ['Nghỉ phép năm', 'Nghỉ ốm', 'Nghỉ không lương']) assert.ok(html.includes(`>${t}</td>`), `loại ${t}`);
assert.ok(html.includes('>WEIRD</td>'), 'mã lạ in thô');
assert.ok(html.includes('Từ: 2026-11-03') && html.includes('Đến: 2026-11-04'), 'ISO thô, không DD/MM');
assert.ok(/title="Việc gia đình"[^>]*>Việc gia đình</.test(html), 'tooltip lý do');
assert.ok(html.includes('Từ chối: Thiếu người') && /title="Thiếu người"/.test(html), 'dòng Từ chối: chỉ khi REJECTED có lý do');
assert.equal(count(html, 'Từ chối: '), 1);
for (const s of ['Chờ duyệt', 'Đã duyệt', 'Từ chối', 'Đã hủy']) assert.ok(html.includes(`calm-chip--${s === 'Chờ duyệt' ? 'warn' : s === 'Đã duyệt' ? 'ok' : s === 'Từ chối' ? 'danger' : 'mute'}">${s}</span>`), `pill ${s}`);
assert.ok(html.includes('title="Duyệt"') && html.includes('aria-label="Duyệt đơn của Nguyễn Văn An"'));
assert.ok(html.includes('title="Từ chối"') && html.includes('aria-label="Từ chối đơn của Nguyễn Văn An"'));
assert.equal(count(html, 'title="Duyệt"'), 1, 'nút Duyệt chỉ trên PENDING');
assert.ok(html.includes('class="hr-card hr-table-wrap"') && html.includes('class="hr-table hr-table--leaves"'), 'bảng trong hộp overflow-x:auto');
assert.ok(!html.includes('ĐANG HỎNG') && !html.includes('ĐỀ XUẤT') && !html.includes('THEO QUYỀN'), 'không ship ký hiệu prototype');
console.log('✓ 3. Bảng đơn: 7 cột, checkbox tri-state/dòng, mã hoa, map loại, ISO thô, lý do+tooltip, Từ chối:, pill, nút Duyệt/Từ chối (aria-label) chỉ PENDING');

// 4. Trạng thái xử lý / disabled (LR-028/029/036)
html = r(React.createElement(LeaveTable, { ...tableProps, processingId: 'p1' }));
assert.ok(html.includes('Đang xử lý...'), 'dòng đang xử lý');
assert.ok(!html.includes('title="Duyệt"'), 'ẩn nút khi dòng đang xử lý');
assert.ok(/type="checkbox"[^>]*disabled=""[^>]*title="Chọn đơn của Nguyễn Văn An"/.test(html) || /type="checkbox"[^>]*title="Chọn đơn của Nguyễn Văn An"[^>]*disabled=""/.test(html), 'checkbox dòng disabled khi đang xử lý');
html = r(React.createElement(LeaveTable, { ...tableProps, bulkProcessing: true }));
assert.ok(/disabled=""[^>]*title="Chọn tất cả/.test(html) || /title="Chọn tất cả[^>]*disabled=""/.test(html), 'checkbox đầu bảng disabled khi bulk');
assert.ok(/<button[^>]*class="hr-ibtn hr-ibtn--ok"[^>]*disabled=""/.test(html), 'nút Duyệt disabled khi bulk');
html = r(React.createElement(LeaveTable, { ...tableProps, hasPending: false, leaves: leaves.slice(1) }));
assert.ok(/disabled=""[^>]*title="Chọn tất cả/.test(html) || /title="Chọn tất cả[^>]*disabled=""/.test(html), 'checkbox đầu bảng disabled khi không có PENDING');
html = r(React.createElement(LeaveTableSkeleton));
assert.ok(html.includes('aria-busy="true"') && html.includes('animate-pulse') && count(html, '<tr class="hr-sk-row">') === 5, 'khung xương 5 dòng, animate-pulse để motion bỏ qua');
assert.equal(count(html, '<th scope="col">'), 6, 'khung xương có 6 cột chữ');
assert.ok(html.includes('<th scope="col" class="hr-table-check">'), 'khung xương có ô checkbox');
console.log('✓ 4. Đang xử lý..., disabled theo dòng/bulk/không PENDING, khung xương 5×6 aria-busy');

// 5. Thanh hàng loạt (LR-048): badge, "Đã chọn n đơn chờ duyệt", Bỏ chọn, Duyệt (n), Từ chối (n), Đang xử lý...
html = r(React.createElement(LeaveBulkBar, { count: 3, processing: false, onClear: noop, onApprove: noop, onReject: noop }));
assert.ok(html.includes('role="region"') && html.includes('aria-label="Hành động hàng loạt"'));
assert.ok(html.includes('Đã chọn <strong>3</strong> đơn chờ duyệt'));
assert.ok(html.includes('>Bỏ chọn</button>') && html.includes('Duyệt (3)</button>') && html.includes('Từ chối (3)</button>'));
assert.ok(html.includes('class="hr-bulk"'), 'sticky đáy vùng cuộn (CSS .hr-bulk)');
html = r(React.createElement(LeaveBulkBar, { count: 2, processing: true, onClear: noop, onApprove: noop, onReject: noop }));
assert.equal(count(html, 'Đang xử lý...'), 2);
assert.equal(count(html, 'disabled=""'), 3);
assert.equal(r(React.createElement(LeaveBulkBar, { count: 0, processing: false, onClear: noop, onApprove: noop, onReject: noop })), '', 'ẩn khi không chọn');
console.log('✓ 5. Thanh hàng loạt: nhãn, Đang xử lý..., disabled, ẩn khi 0');

// 6. Lịch nghỉ (LR-011…016): aria-label, tiêu đề, input month 1900-01…2099-12, T2…CN, n đã duyệt, Có đơn chờ, aria-pressed ngày
html = r(React.createElement(LeaveCalendar, { leaves, month: '2026-11', onMonth: noop, day: '2026-11-03', onDay: noop }));
assert.ok(html.includes('aria-label="Lịch nghỉ phép"') && html.includes('Lịch nghỉ trong tháng') && html.includes('Số người đã duyệt · đơn chờ duyệt chưa phải lịch nghỉ chính thức.'));
assert.ok(/<input aria-label="Tháng lịch nghỉ" type="month" min="1900-01" max="2099-12"[^>]*value="2026-11"/.test(html));
assert.ok(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].every(d => html.includes(`>${d}</span>`)), 'hàng thứ bắt đầu Thứ Hai');
assert.equal(count(html, 'class="hr-blank"'), 6, '2026-11-01 là Chủ nhật → 6 ô trống đầu (lưới Thứ Hai)');
assert.equal(count(html, '<button type="button" class="hr-day"'), 30);
assert.equal(count(html, 'aria-pressed="true"'), 1, 'ngày đang chọn');
assert.ok(/aria-pressed="true"[^>]*><span class="hr-day-n">3<\/span><span class="hr-day-ap">1 đã duyệt<\/span><span class="hr-day-pd">Có đơn chờ<\/span>/.test(html), 'ngày 3: 1 người APPROVED + Có đơn chờ (PENDING không cộng)');
assert.ok(/<span class="hr-day-n">4<\/span><span class="hr-day-ap">0 đã duyệt<\/span><span class="hr-day-pd">Có đơn chờ<\/span>/.test(html), 'ngày 4 chỉ có đơn chờ');
assert.equal(count(html, 'Có đơn chờ'), 2, 'PENDING phủ 03–04');
assert.ok(html.includes('aria-label="Lưới ngày trong tháng, bắt đầu Thứ Hai"'));
assert.equal(count(r(React.createElement(LeaveCalendar, { leaves, month: 'bad', onMonth: noop, day: '', onDay: noop })), 'class="hr-day"'), 0, 'tháng sai regex → lưới rỗng');
console.log('✓ 6. Lịch nghỉ: panel, chọn tháng, lưới Thứ Hai, n đã duyệt (distinct APPROVED), Có đơn chờ, aria-pressed');

// 7. Drawer chi tiết đơn: role=dialog, tiêu đề, tên/mã/loại/ngày/lý do, nút Duyệt/Từ chối chỉ PENDING, Từ chối: khi REJECTED, trạng thái cuối
html = r(React.createElement(LeaveDetailDrawer, { leave: leaves[0], onClose: noop, busy: false, onApprove: noop, onReject: noop }));
assert.ok(html.includes('role="dialog"') && html.includes('aria-modal="true"') && html.includes('>Chi tiết đơn</h2>') && html.includes('aria-label="Đóng chi tiết đơn"'));
assert.ok(html.includes('Nguyễn Văn An') && html.includes('>NV001</div>') && html.includes('>Nghỉ phép năm</span>') && html.includes('>2026-11-03</span>') && html.includes('>2026-11-04</span>') && html.includes('Việc gia đình'));
assert.ok(html.includes('>Duyệt</button>') && html.includes('Từ chối…</button>'), 'nút trong footer drawer cho PENDING');
html = r(React.createElement(LeaveDetailDrawer, { leave: leaves[2], onClose: noop, busy: false, onApprove: noop, onReject: noop }));
assert.ok(html.includes('<strong>Từ chối:</strong> Thiếu người') && html.includes('Đơn đã ở trạng thái cuối'));
assert.ok(!html.includes('>Duyệt</button>'), 'không có nút trên đơn đã xử lý');
assert.equal(r(React.createElement(LeaveDetailDrawer, { leave: null, onClose: noop, busy: false, onApprove: noop, onReject: noop })), '');
console.log('✓ 7. Drawer chi tiết đơn: dialog, dữ liệu đơn, Duyệt/Từ chối chỉ PENDING, lý do từ chối, trạng thái cuối');

// 8. Dialog dùng chung (GỘP LR-042/050): role=dialog aria-modal aria-labelledby, X đóng, actions
html = r(React.createElement(HrDialog, { open: true, title: 'Từ chối đơn xin phép', onClose: noop, actions: React.createElement('button', null, 'Từ chối'), children: React.createElement('textarea', { placeholder: 'Nhập lý do bắt buộc...' }) }));
assert.ok(/<div role="dialog" aria-modal="true" aria-labelledby="([^"]+)"[^>]*class="hr-dialog">/.test(html));
assert.ok(html.includes('Từ chối đơn xin phép</h2>') && html.includes('aria-label="Đóng"') && html.includes('placeholder="Nhập lý do bắt buộc..."') && html.includes('>Từ chối</button>'));
assert.equal(r(React.createElement(HrDialog, { open: false, title: 'x', onClose: noop, actions: null, children: null })), '');
const dialogSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/calm/hr/HrDialog.tsx'), 'utf-8');
assert.ok(dialogSrc.includes("e.key === 'Escape'") && dialogSrc.includes("e.key !== 'Tab'") && dialogSrc.includes('restoreFocusRef'), 'Esc + focus trap + trả focus');
console.log('✓ 8. HrDialog: role/aria, X đóng, Esc, focus trap, trả focus');

// 9. Hợp đồng runtime page.tsx: API/URL/query/sự kiện/poll/cache/toast giữ nguyên; không còn fp-legacy
const page = fs.readFileSync(path.resolve(__dirname, '../src/app/leaves/page.tsx'), 'utf-8');
assert.ok(!page.includes('fp-legacy'), 'gỡ wrapper fp-legacy');
assert.ok(page.includes('data-fp-motion-scope') && page.includes("useSurfaceMotion(motionScope, !loading, 'leaves')"), 'motion scope (workspace-motion)');
assert.ok(page.includes('peekOperationalCache<LeaveRequest[] | { data?: LeaveRequest[] }>(leavesUrl)'), 'SWR cache đầu');
assert.ok(page.includes('operationalFetch(`${API_URL}/api/v1/leaves`, undefined, maxAgeMs)'), 'GET /leaves qua operationalFetch + maxAge');
assert.ok(page.includes('useVisibilityInterval((isPeriodic) => fetchLeaves(true, isPeriodic ? 10000 : undefined), 20000, {'), 'poll 20 s / maxAge 10 s');
assert.ok(page.includes("window.addEventListener('notification-open-record', openRecord)") && page.includes("if (target.pathname !== '/leaves') return;"), 'nghe notification-open-record');
assert.ok(page.includes("new URLSearchParams(window.location.search).get('request')") && page.includes("if (request) { setFocusedRequest(request); setFilterStatus('ALL'); }"), 'deep link ?request=');
assert.ok(page.includes("window.location.href = '/login'"), 'không token → /login');
assert.ok(page.includes('authFetch(`${API_URL}/api/v1/leaves/${id}/status`') && page.includes("body: JSON.stringify({ status: 'APPROVED' })"), 'PUT status APPROVED');
assert.ok(page.includes("body: JSON.stringify({ status: 'REJECTED', rejectReason: rejectModal.reason })"), 'PUT status REJECTED (chưa trim — giữ)');
assert.ok(page.includes('authFetch(`${API_URL}/api/v1/leaves/bulk-decision`') && page.includes("method: 'POST'") && page.includes('rejectReason: reason'), 'POST bulk-decision');
assert.equal(count(page, "window.dispatchEvent(new Event('leaves-updated'))"), 3, 'leaves-updated sau duyệt lẻ, từ chối lẻ, bulk');
for (const t of ['Đơn này đã được xử lý trước đó', 'Đã duyệt đơn thành công', 'Bắt buộc nhập lý do từ chối', 'Đã từ chối đơn', 'Lỗi khi xử lý hàng loạt', 'Thất bại: ${firstReason} (${errors.length} đơn lỗi)', 'đơn lỗi (vui lòng kiểm tra lại)', "'Failed to approve'", "'Failed to reject'"]) assert.ok(page.includes(t), `toast/thông điệp: ${t}`);
assert.ok(page.includes('res.status === 400 || res.status === 409'), 'ánh xạ 400/409 giữ nguyên (ĐANG HỎNG LR-040/046)');
assert.ok(page.includes('title: \'Xác nhận duyệt\'') && page.includes('Bạn có chắc chắn muốn duyệt đơn xin phép này?') && page.includes('Xác nhận duyệt hàng loạt') && page.includes('Bạn có chắc chắn muốn duyệt ${selectedIds.size} đơn xin phép đã chọn?'), 'ConfirmModal copy');
assert.ok(page.includes('<ConfirmModal'), 'ConfirmModal dùng chung');
for (const s of ['Xử lý đơn đang chờ, kiểm tra lịch nghỉ và theo dõi kết quả duyệt.', 'Tìm tên, mã nhân viên...', 'aria-label="Lọc trạng thái đơn"', 'Tất cả trạng thái', 'Đang xem đơn được mở từ thông báo.', 'Xem tất cả đơn', 'người đã được duyệt nghỉ', 'Bỏ lọc ngày', 'Không tìm thấy đơn xin phép phù hợp', 'Chưa có đơn xin phép nào', 'Hiện chưa có nhân viên nào gửi yêu cầu xin nghỉ phép trong hệ thống.', 'Xóa bộ lọc', 'Từ chối đơn xin phép', 'Lý do từ chối', 'Nhập lý do bắt buộc...', 'Từ chối hàng loạt (', 'Lý do từ chối chung', 'Nhập lý do bắt buộc áp dụng chung...', 'Xác nhận từ chối (', 'aria-label="Chế độ xem đơn nghỉ"', 'Danh sách đơn', 'Lịch nghỉ']) assert.ok(page.includes(s), `copy: ${s}`);
assert.ok(page.includes("useState('PENDING'); // Default to PENDING"), 'mặc định lọc PENDING');
assert.ok(page.includes("l.user?.fullName?.toLowerCase().includes(q)") && !page.includes("normalize('NFD')"), 'tìm không bỏ dấu (khác Reports)');
assert.ok(page.includes('disabled={bulkProcessing || !bulkRejectModal.reason.trim()}'), 'nút từ chối hàng loạt tắt khi trim rỗng');
assert.ok(page.includes("kind=\"forbidden\"") && page.includes('isForbiddenMessage(error)'), '403 → StateBlock Không có quyền');
assert.ok(page.includes('kind="error"') && page.includes('onAction={() => fetchLeaves()}'), 'lỗi khác → StateBlock lỗi + Thử lại');
assert.ok(!page.includes('role ===') && !page.includes('canView'), 'không chặn vai trò trong trang');
assert.ok(!page.includes('localStorage') && !page.includes('sessionStorage'), 'không dùng storage (LR-H15)');
console.log('✓ 9. page.tsx: cache/poll/sự kiện/deep link/endpoint/payload/toast/copy giữ nguyên, không fp-legacy, không gate vai trò');

// 10. CSS: thanh hàng loạt sticky, chạm 44 px, reduced-motion, responsive 360
const css = fs.readFileSync(path.resolve(__dirname, '../src/components/calm/hr/calm-hr.css'), 'utf-8');
assert.ok(/\.hr-bulk\s*\{[^}]*position:\s*sticky;[^}]*bottom:\s*16px/.test(css));
assert.ok(/\(pointer:\s*coarse\)[^}]*\{[^}]*min-height:\s*44px/.test(css));
assert.ok(css.includes('@media (prefers-reduced-motion: reduce)') && css.includes('@media (max-width: 767.98px)'));
assert.ok(css.includes('.hr-table-wrap { overflow-x: auto; }') && css.includes('.hr-table--leaves { min-width: 860px; }'));
assert.ok(css.includes('.hr-dialog-root') && /\.hr-dialog-root\s*\{[^}]*z-index:\s*9999/.test(css), 'modal từ chối z-index như hôm nay');
console.log('✓ 10. CSS: sticky bulk, chạm ≥ 44 px, reduced-motion, overflow-x bảng, z-index modal');

console.log('\n=== CALM LEAVES PASS ===');
