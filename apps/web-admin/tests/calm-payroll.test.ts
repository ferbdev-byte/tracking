import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Mảng 06 Công & Lương (Calm Enterprise): render thật bằng react-dom/server + mock module (như tests/calm-rail.test.ts).
// Kiểm nhãn / aria / trạng thái của WorkPayWorkspace, DailyReconciliation, TimesheetExportModal, PayrollPeriods, /payroll/[id].
console.log('=== CALM PAYROLL: WORKSPACE, ĐỐI SOÁT, XUẤT BẢNG CÔNG, KỲ LƯƠNG, CHI TIẾT KỲ ===\n');

const root = path.resolve(__dirname, '../src');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf-8');
let search = new URLSearchParams('month=2026-10');
const Stub = (name: string) => ({ __esModule: true, default: (props: any) => React.createElement('div', { 'data-stub': name, 'data-open': props?.open ? '1' : undefined }) });

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === '@/icons') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), 'aria-hidden': 'true', className: props?.className }) });
  if (id === 'next/link') return { __esModule: true, default: ({ href, children, ...rest }: any) => React.createElement('a', { href: String(href), ...rest }, children) };
  if (id === 'next/navigation') return { usePathname: () => '/timesheets', useRouter: () => ({ push() {}, replace() {} }), useSearchParams: () => search, useParams: () => ({ id: 'p1' }) };
  if (id === 'next/dynamic') return { __esModule: true, default: (_loader: any, opts?: any) => () => React.createElement('div', { 'data-dynamic': '1' }, opts?.loading ? opts.loading() : null) };
  if (/(lib\/|\.\/)auth$/.test(id)) return { getUserInfo: () => null, canViewPayroll: (r?: string) => r === 'ACCOUNTANT' || r === 'SUPER_ADMIN', canPreparePayroll: (r?: string) => r === 'ACCOUNTANT' || r === 'SUPER_ADMIN', canManagePayroll: (r?: string) => r === 'SUPER_ADMIN', authFetch: async () => ({ ok: false }) };
  if (id.endsWith('lib/timesheetExporter')) return { downloadTimesheetExcel: async () => {} };
  if (id.endsWith('lib/payrollApi')) return { getPayrollPeriods: async () => [], payrollPeriodsUrl: () => 'http://api.test/api/v1/admin/payroll/periods', createPayrollPeriod: async () => ({}), getPayrollPeriodDetail: async () => ({}), formatPeriodName: (s: string) => s || '', formatVND: (n: number) => String(n), calculateEffectiveWorkDays: () => ({}) };
  if (id.endsWith('hooks/useSurfaceMotion')) return { useSurfaceMotion: () => {} };
  if (id.endsWith('lib/motion')) return { useGSAP: () => {}, animateTableRows: () => {}, animateModalEnter: () => null };
  if (id.endsWith('providers/ToastProvider')) return { useToast: () => ({ showToast() {} }) };
  if (id.endsWith('components/ConfirmModal')) return Stub('confirm');
  if (/(TimesheetImportModal|SalaryProfileImportModal|SlipSalaryItemsModal|SalaryFilesUploadModal|PayrollGuide|PayrollPreparation)$/.test(id)) return Stub(id.split('/').pop()!);
  return originalRequire.apply(this, arguments as any);
};
const WorkPayWorkspace = require('../src/components/payroll/WorkPayWorkspace').default;
const DailyReconciliation = require('../src/components/payroll/DailyReconciliation').default;
const TimesheetExportModal = require('../src/components/TimesheetExportModal').default;
const PayrollPeriods = require('../src/components/payroll/PayrollPeriods').default;
const DetailPage = require('../src/app/payroll/[id]/page').default;
Module.prototype.require = originalRequire;

const render = (C: any, props: any = {}) => renderToStaticMarkup(React.createElement(C, props));
const count = (html: string, needle: string) => html.split(needle).length - 1;

// 1. Khung workspace (PY-001…015, 019, 034, 039, H08): nhãn, Kỳ làm việc, SubTabs, seg chế độ xem, toolbar, loading
let html = render(WorkPayWorkspace, { initialTab: 'month' });
assert.ok(html.includes('Quản lý công và lương') && html.includes('<h1 class="py-h1">Công &amp; Lương</h1>'), 'eyebrow + H1');
assert.ok(html.includes('Chọn tháng trước. Lập lương từ Excel hoặc kiểm tra ghi nhận từ app ở khu riêng.'), 'intro');
assert.ok(/<input[^>]*aria-label="Kỳ làm việc"[^>]*type="month"[^>]*min="2000-01"[^>]*max="2100-12"[^>]*value="2026-10"/.test(html), 'Kỳ làm việc type=month min/max/value');
assert.ok(html.includes('aria-label="Khu vực Công và Lương"'), 'SubTabs nav label');
assert.ok(/<a[^>]*href="\/timesheets\?month=2026-10&amp;tab=month"[^>]*aria-current="page"/.test(html), 'tab Kiểm tra chấm công active, giữ ?month & ?tab');
assert.ok(!html.includes('Lập &amp; gửi lương'), 'tab Lập & gửi lương ẩn khi chưa hydrate / không FIN');
assert.ok(html.includes('aria-label="Chế độ kiểm tra chấm công"'), 'seg chế độ xem');
assert.ok(/aria-pressed="true"[^>]*>Tổng hợp nhân viên/.test(html) && /aria-pressed="false"[^>]*>Chi tiết từng ngày/.test(html) && /aria-pressed="false"[^>]*>Cần xác nhận/.test(html), 'aria-pressed theo chế độ');
assert.ok(html.includes('placeholder="Tên, mã NV, phòng ban…"') && html.includes('Tìm nhân viên'), 'ô tìm');
assert.ok(html.includes('Tải lại') && /<button[^>]*disabled[^>]*>.*Xuất công hệ thống toàn kỳ/.test(html), 'Tải lại + Xuất (disabled khi chưa có dữ liệu)');
assert.ok(html.includes('Công hệ thống · chưa phải bảng Excel / lương đã duyệt') && html.includes('href="/timesheets?month=2026-10&amp;tab=payroll"') && html.includes('Mở kỳ Excel / phiếu lương'), 'details nguồn + link tab payroll');
assert.ok(html.includes('Không có GPS không đồng nghĩa với nghỉ làm'), 'câu copy §11.4 (1)');
assert.ok(/role="status"[^>]*aria-busy="true"[\s\S]*Đang tổng hợp công tháng 2026-10…/.test(html), 'loading role=status');
assert.ok(!html.includes('fp-legacy') && !html.includes('ĐANG HỎNG') && !html.includes('ĐỀ XUẤT'), 'không wrapper legacy, không ký hiệu prototype');
console.log('✓ 1. Khung Công & Lương: nhãn, Kỳ làm việc, SubTabs giữ ?month/?tab, seg chế độ xem, toolbar, loading');

// 2. Tab review + tab payroll qua ?tab= (PY-002, H01, PY-040)
html = render(WorkPayWorkspace, { initialTab: 'review' });
assert.ok(/aria-pressed="true"[^>]*>Cần xác nhận/.test(html), '/reconciliation → Cần xác nhận pressed');
search = new URLSearchParams('month=2026-10&tab=payroll');
html = render(WorkPayWorkspace, { initialTab: 'month' });
assert.ok(html.includes('data-dynamic="1"') && html.includes('Đang mở các kỳ lương…'), '?tab=payroll thắng → PayrollPeriods (dynamic) với fallback');
assert.ok(!html.includes('aria-label="Chế độ kiểm tra chấm công"'), 'không render khu chấm công ở tab payroll');
search = new URLSearchParams('month=2026-10');
console.log('✓ 2. ?tab= tường minh luôn thắng; /reconciliation mở review; tab payroll lazy với "Đang mở các kỳ lương…"');

// 3. Đối soát ngày (PY-041…059): tiêu đề gộp (h2, không h1), điều hướng ngày, bộ lọc, KPI, skeleton 6 dòng
html = render(DailyReconciliation, { initialDate: '2026-10-05' });
assert.ok(html.includes('<h2 class="py-h2">Đối soát &amp; Chấm công</h2>') && !html.includes('<h1'), 'h2 vùng, không H1 thứ hai (GỘP)');
assert.ok(html.includes('Reconciliation Report'), 'nhãn phụ giữ');
for (const label of ['aria-label="Ngày trước"', 'aria-label="Ngày tiếp theo"', 'aria-label="Chọn ngày"', '>Hôm nay<', 'Xuất bảng công', 'aria-label="Tìm kiếm nhân viên"', 'placeholder="Tìm nhân viên..."', 'aria-label="Lọc theo trạng thái"']) assert.ok(html.includes(label), label);
assert.ok(/type="date"[^>]*value="2026-10-05"/.test(html), 'ô ngày từ initialDate');
for (const opt of ['Tất cả trạng thái', 'Đang làm việc', 'Đã kết thúc', 'Chưa bắt đầu', 'Chỉ Check-in']) assert.ok(html.includes(`>${opt}</option>`), `option ${opt}`);
for (const k of ['Tổng nhân sự', 'Hoạt động', 'Không HĐ', 'Lượt Check-in']) assert.ok(html.includes(k), `KPI ${k}`);
assert.ok(html.includes('— bản ghi') && count(html, '<tr>') >= 7, '6 dòng skeleton + đầu bảng, bộ đếm "—" khi tải');
for (const col of ['Nhân sự', 'Trạng thái', 'Ca làm việc', 'Check-in', 'Hành động']) assert.ok(html.includes(`>${col}</th>`), `cột ${col}`);
assert.ok(!html.includes('cursor-pointer'), 'KPI không còn giả bấm được (PY-H07)');
console.log('✓ 3. Đối soát ngày: tiêu đề gộp, điều hướng ngày, lọc 5 trạng thái, KPI, skeleton 6 dòng');

// 4. Modal Xuất bảng công (PY-060…071)
html = render(TimesheetExportModal, { open: true, onClose() {} });
assert.ok(/role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby=/.test(html), 'dialog a11y');
assert.ok(html.includes('Xuất bảng công Excel') && html.includes('Tải file .xlsx gồm sheet Tổng hợp &amp; Chi tiết ngày'), 'tiêu đề + mô tả');
assert.ok(html.includes('aria-label="Đóng xuất bảng công"'), 'nút ×');
assert.ok(/aria-pressed="true"[^>]*>.*Theo tháng/.test(html) && html.includes('Khoảng ngày (Tối đa 31 ngày)'), 'chế độ Theo tháng mặc định');
assert.ok(html.includes('Chọn tháng') && /type="month"/.test(html) && !/type="month"[^>]*min=/.test(html), 'Chọn tháng không min/max');
assert.ok(html.includes('Phòng ban / Đơn vị') && html.includes('>Tất cả phòng ban</option>') && html.includes('Nhân viên cụ thể') && html.includes('Tất cả nhân viên (0)'), 'bộ lọc');
assert.ok(html.includes('Quy tắc tính toán áp dụng:') && html.includes('Giờ làm: 08:00 - 11:30 &amp; 13:00 - 17:30') && html.includes('Đi trễ: Bắt đầu ca sau 08:15') && html.includes('Asia/Ho_Chi_Minh'), 'gợi ý quy tắc');
assert.ok(html.includes('>Hủy</button>') && html.includes('Tải file .xlsx'), 'chân');
assert.equal(render(TimesheetExportModal, { open: false, onClose() {} }), '', 'đóng → không render');
console.log('✓ 4. Modal Xuất bảng công: dialog, chế độ, bộ lọc, quy tắc, nút');

// 5. Danh sách kỳ (PY-072…098) trước hydrate: header, Thêm, gợi ý, toolbar, loading; nút FIN ẩn khi chưa biết vai trò
html = render(PayrollPeriods, { month: '2026-10' });
assert.ok(html.includes('Lập &amp; gửi lương') && html.includes('Kỳ công đã nhập từ Excel và phiếu lương. Không tự lấy số giờ từ app để ghi đè công đã duyệt.'), 'header');
assert.ok(!html.includes('Bắt đầu · Tải Excel chấm công'), 'nút nhập Excel chỉ khi canPreparePayroll');
assert.ok(html.includes('<details class="py-menu">') && html.includes('Hồ sơ lương nhân viên') && !html.includes('Tạo kỳ trống thủ công'), 'Thêm (details) · Tạo kỳ chỉ SUPER_ADMIN');
assert.ok(html.includes('Bắt đầu ở đâu?') && html.includes('Không cần tạo kỳ trước khi nhập Excel.'), 'gợi ý');
assert.ok(html.includes('placeholder="Tìm theo tên kỳ công hoặc ghi chú..."'), 'tìm');
for (const opt of ['Tất cả trạng thái', 'Đang chuẩn bị', 'Đã gửi cho nhân viên', 'Đã thu hồi']) assert.ok(html.includes(`>${opt}</option>`), `lọc ${opt}`);
assert.ok(/role="status"[^>]*aria-busy="true"/.test(html) && count(html, 'calm-skeleton') === 5, 'skeleton 5 dòng');
assert.ok(html.includes('data-stub="TimesheetImportModal"'), 'TimesheetImportModal luôn mount');
console.log('✓ 5. Kỳ lương: header, Thêm, gợi ý, toolbar, skeleton 5 dòng');

// 6. Chi tiết kỳ trước hydrate → Đang tải; không wrapper legacy
html = render(DetailPage);
assert.ok(/role="status"[^>]*aria-busy="true"/.test(html) && html.includes('Đang tải chi tiết kỳ công') && !html.includes('fp-legacy'), '/payroll/[id] loading');
console.log('✓ 6. /payroll/[id]: trạng thái Đang tải (StateBlock), không fp-legacy');

// 7. Nguồn: không còn import CSS kế toán ở WorkPayWorkspace; 4 page.tsx bỏ wrapper; hợp đồng URL / chính sách công chuẩn giữ
const wpw = read('components/payroll/WorkPayWorkspace.tsx');
assert.ok(!wpw.includes('accounting.css') && !wpw.includes('design-c.css'), 'bỏ import accounting.css / design-c.css');
assert.ok(wpw.includes("router.replace(`/timesheets?month=${nextMonth}&tab=${nextTab}`, { scroll: false })"), 'changeContext giữ router.replace');
assert.ok(wpw.includes('selected.date.startsWith(month)') && wpw.includes("params.get('date')?.startsWith(month)"), 'guard ngày thuộc tháng + initialDate từ ?date=');
for (const p of ['app/timesheets/page.tsx', 'app/payroll/page.tsx', 'app/reconciliation/page.tsx', 'app/payroll/[id]/page.tsx']) assert.ok(!read(p).includes('fp-legacy'), `${p} bỏ fp-legacy`);
assert.ok(read('app/timesheets/page.tsx').includes('role="status"') && !read('app/payroll/page.tsx').includes('role="status"'), 'fallback role=status chỉ ở /timesheets');
assert.ok(!read('components/payroll/PayrollPeriods.tsx').includes('standardWorkDays={'), 'PP không còn truyền chuẩn cố định 28');
assert.ok(read('components/payroll/TimesheetImportModal.tsx').includes('standardWorkDays(probe.year, probe.month)'), 'TIM áp công chuẩn theo tháng của file (ngày trong tháng − 4)');
const detail = read('app/payroll/[id]/page.tsx');
assert.ok(!detail.includes('Số ngày trong tháng - 2') && detail.includes('standardWorkDays(period.year, period.month)') && detail.includes('STANDARD_WORK_DAYS_RULE'), 'PD: công chuẩn = ngày trong tháng − 4 theo kỳ');
assert.ok(detail.includes('<PayrollAdjustments periodId={periodId}'), 'PD có khu Điều chỉnh lương');
assert.ok(detail.includes('data?.url') && !detail.includes('signedUrl') && detail.includes('res.newlyPublishedCount') && !detail.includes('res.readySlips') && !detail.includes("salaryFileType === 'pdf'"), 'B116: xem trước đọc data.url, câu báo phát hành đọc đúng trường máy chủ, nhãn PDF theo kiểu MIME');
assert.ok(detail.includes('<PayrollPreparation') && detail.includes("onPublish={isSuperAdmin ?"), 'B116: nút Tính phiếu lương mở hộp chuẩn bị; chỉ SUPER_ADMIN gửi được');
assert.ok(read('components/payroll/SalaryFilesUploadModal.tsx').includes('uploadResult.matched'), 'SFU giữ hợp đồng của modal (payrollApi tự đổi tên trường máy chủ)');
for (const f of ['components/payroll/WorkPayWorkspace.tsx', 'components/payroll/PayrollPeriods.tsx', 'components/payroll/DailyReconciliation.tsx', 'components/TimesheetExportModal.tsx', 'app/payroll/[id]/page.tsx']) assert.ok(!/text-white|bg-slate-|bg-black\/|backdrop-blur/.test(read(f).replace(/message=\{[\s\S]*?\}\n\s*confirmText/g, '')), `${f} không còn class tối (ngoài message ConfirmModal portal)`);
console.log('✓ 7. Nguồn: bỏ CSS kế toán + fp-legacy, hợp đồng URL, công chuẩn = ngày trong tháng − 4 ở cả hai lối vào, luồng ĐANG HỎNG giữ nguyên');

console.log('\n=== ALL CALM PAYROLL CHECKS PASSED ===');
