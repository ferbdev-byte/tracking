import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Test hành vi màn Báo cáo (HR-RP, Calm Enterprise): render thật component thuần bằng react-dom/server
// + hợp đồng runtime của page.tsx (query, endpoint, validate, link Công & Lương, poll) bằng grep nguồn.
console.log('=== CALM REPORTS: TAB, KPI, ĐỐI SOÁT, THẺ BÁO CÁO, KHUNG XƯƠNG, HỢP ĐỒNG RUNTIME ===\n');

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === 'lucide-react') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), className: props?.className, 'aria-hidden': 'true' }) });
  return originalRequire.apply(this, arguments as any);
};
const { ReportTabs } = require('../src/components/calm/hr/ReportTabs');
const { ReportKpiCards } = require('../src/components/calm/hr/ReportKpiCards');
const { ReportSummarySkeleton, DailyReportsSkeleton } = require('../src/components/calm/hr/ReportSkeletons');
const { DailyReportCard, ReportContent } = require('../src/components/calm/hr/DailyReportCard');
const ReportReviewTable = require('../src/components/reports/ReportReviewTable').default;
const shared = require('../src/components/calm/hr/hrShared');
Module.prototype.require = originalRequire;

const r = (el: React.ReactElement) => renderToStaticMarkup(el);
const count = (html: string, needle: string) => html.split(needle).length - 1;
const noop = () => {};
const src = (p: string) => fs.readFileSync(path.resolve(__dirname, p), 'utf-8');

// 1. Tab (LR-068 / LR-H16): tablist + aria-label, role=tab, aria-selected, tabIndex quay vòng, phím ←/→/Home/End
let html = r(React.createElement(ReportTabs, { tabs: [{ id: 'summary', label: 'Tổng quan hoạt động' }, { id: 'daily', label: 'Báo cáo công việc' }], activeTab: 'daily', onChange: noop, ariaLabel: 'Chọn chế độ báo cáo' }));
assert.ok(html.includes('role="tablist"') && html.includes('aria-label="Chọn chế độ báo cáo"'));
assert.equal(count(html, 'role="tab"'), 2);
assert.ok(/role="tab" aria-selected="false" tabindex="-1"[^>]*><span>Tổng quan hoạt động<\/span>/.test(html));
assert.ok(/role="tab" aria-selected="true" tabindex="0"[^>]*><span>Báo cáo công việc<\/span>/.test(html));
const tabsSrc = src('../src/components/calm/hr/ReportTabs.tsx');
for (const k of ["'ArrowRight'", "'ArrowLeft'", "'Home'", "'End'"]) assert.ok(tabsSrc.includes(k), `phím ${k}`);
console.log('✓ 1. Tab tại chỗ: tablist, aria-selected, tabIndex, phím ←/→/Home/End');

// 2. KPI (LR-090…093): 4 thẻ, số vi-VN 1 thập phân, đơn vị, dòng phụ nguyên văn ("lần" trên thẻ)
const overview = { totalWorkHours: 1234.56, lateCount: 7, onTimeRate: 92.5, totalOvertimeHours: 12.345, approvedLeaveDays: 3, unauthorizedLeaveDays: 2, forgotEndShiftDays: 4 };
html = r(React.createElement(ReportKpiCards, { overview }));
assert.ok(html.includes('data-fp-motion="cards"'), 'motion cards');
assert.equal(count(html, 'class="hr-card hr-kpi calm-acc calm-acc-tile"'), 4);
assert.ok(html.includes('Tổng giờ làm việc') && html.includes('1.234,6') && html.includes('>giờ</span>'));
assert.ok(html.includes('Cần kiểm tra kết thúc ca: <strong') && html.includes('>4</strong> lần'));
assert.ok(html.includes('Tỷ lệ đúng giờ') && html.includes('92.5%') && html.includes('Số lượt đi trễ: <strong') && html.includes('>7</strong> lượt'));
assert.ok(html.includes('Tổng giờ tăng ca (OT)') && html.includes('12,3') && html.includes('Tăng ca ngoài khung giờ hành chính'));
assert.ok(html.includes('Nghỉ phép &amp; Vắng mặt') && html.includes('>ngày phép</span>') && html.includes('Vắng chưa có phép ghi nhận: <strong') && html.includes('>2</strong> ngày'));
console.log('✓ 2. 4 thẻ KPI: số vi-VN, đơn vị, dòng phụ nguyên văn');

// 3. Panel Đối soát + bảng chi tiết (LR-094…107): giữ cách đọc key/label/code (LR-103 ĐANG HỎNG, không sửa)
const base = { key: 'a', label: 'Đặng Ngọc Cường', code: 'NV001', department: 'Vận hành', totalWorkDays: 2, totalWorkHours: 16, totalOvertimeHours: 0, lateCount: 0, onTimeRate: 100, approvedLeaveDays: 0, unauthorizedLeaveDays: 0, forgotEndShiftDays: 0 };
const rows = [{ ...base, lateCount: 1, forgotEndShiftDays: 1 }, { ...base, key: 'b', label: 'Bình', code: 'NV002', totalWorkHours: 8, unauthorizedLeaveDays: 1 }, { ...base, key: 'c', label: 'Chi', code: 'NV003', totalWorkHours: 20.25 }];
html = r(React.createElement(ReportReviewTable, { rows, groupBy: 'user' }));
assert.ok(html.includes('aria-label="Đối soát báo cáo"') && html.includes('Những mục cần xem trước'));
assert.ok(html.includes('2 nhân viên có số liệu cần đối soát trong kỳ. Kiểm tra tại Bảng công trước khi chốt kỳ.'));
assert.ok(html.includes('>Xem mục cần đối soát</button>'));
for (const l of ['Kiểm tra kết thúc ca', 'Vắng chưa có phép ghi nhận', 'Có lượt vào ca trễ']) assert.ok(html.includes(`<span class="hr-tile-label">${l}</span>`), `lối tắt ${l}`);
assert.ok(html.includes('Một nhân viên có thể xuất hiện ở nhiều mục. Các dấu hiệu này cần kiểm tra, chưa phải kết luận vi phạm.'));
assert.ok(html.includes('Chi tiết theo nhân viên') && html.includes('role="status"') && html.includes('>3/3 nhân viên</span>'));
assert.ok(html.includes('aria-label="Tìm trong báo cáo tổng hợp"') && html.includes('placeholder="Tìm nhân viên, mã hoặc phòng ban…"'));
assert.ok(html.includes('aria-label="Sắp xếp báo cáo"') && html.includes('>Giờ làm nhiều nhất</option>') && html.includes('>Tên A–Z</option>') && html.includes('>Lượt vào trễ nhiều nhất</option>'));
assert.ok(html.includes('aria-label="Lọc trường hợp báo cáo"'));
for (const c of ['Tất cả', 'Cần đối soát', 'Có lượt vào trễ', 'Vắng chưa có phép ghi nhận', 'Kiểm tra kết thúc ca']) assert.ok(html.includes(`>${c}</button>`), `chip ${c}`);
assert.ok(/aria-pressed="true"[^>]*>Tất cả<\/button>/.test(html), 'mặc định Tất cả');
assert.ok(!html.includes('>Xóa bộ lọc</button>'), 'không tìm/lọc → không có Xóa bộ lọc');
assert.ok(html.includes('Tổng hợp theo nhân viên; các chỉ số dựa trên kỳ đã chọn'));
for (const col of ['Nhân viên', 'Ngày công', 'Giờ làm', 'Tăng ca (giờ)', 'Cần đối soát / chi tiết']) assert.ok(html.includes(`>${col}</th>`), `cột ${col}`);
assert.ok(html.includes('class="hr-table hr-table--review"') && html.includes('class="hr-table-wrap"'), 'bảng rộng trong hộp overflow-x:auto');
assert.ok(html.includes('<th scope="row"><span class="hr-rowbtn-title">Chi</span><span class="hr-note">NV003 · Vận hành</span></th>'), 'ô đầu dòng đọc label/code/department (giữ nguyên)');
assert.ok(html.indexOf('>Chi<') < html.indexOf('>Đặng Ngọc Cường<') && html.indexOf('>Đặng Ngọc Cường<') < html.indexOf('>Bình<'), 'sắp xếp giờ làm nhiều nhất');
assert.ok(html.includes('>20,3</td>') && html.includes('>16</td>'), 'số vi-VN 1 thập phân');
assert.ok(html.includes('Kiểm tra kết thúc ca: 1 ngày') && html.includes('Vắng chưa có phép ghi nhận: 1 ngày') && html.includes('Vào ca trễ: 1 lượt') && html.includes('Chưa có mục cần đối soát'));
assert.equal(count(html, '>Xem đủ chỉ số</summary>'), 3);
assert.ok(html.includes('Đúng giờ: 100%') && html.includes('Nghỉ phép đã duyệt: 0 ngày'));
assert.ok(html.includes('Bộ lọc chỉ thay đổi danh sách này. Xuất Excel lấy toàn bộ kỳ và cách phân nhóm đã chọn.'));
assert.ok(!html.includes('Xem thêm'), '≤ 20 dòng → không có Xem thêm');
const many = Array.from({ length: 24 }, (_, i) => ({ ...base, key: `k${i}`, label: `NV ${i}`, totalWorkHours: i }));
html = r(React.createElement(ReportReviewTable, { rows: many, groupBy: 'team' }));
assert.ok(html.includes('>Xem thêm 4 đội nhóm</button>') && html.includes('>Đội nhóm</th>') && html.includes('0 thành viên'), 'phân trang client 20 + đơn vị đội nhóm');
assert.equal(count(html, '<th scope="row">'), 20);
html = r(React.createElement(ReportReviewTable, { rows: [], groupBy: 'department' }));
assert.ok(html.includes('Chưa có mục nào cần đối soát theo dữ liệu của kỳ này.') && html.includes('Không có kết quả phù hợp') && html.includes('Hiện tất cả phòng ban</button>'));
const reviewSrc = src('../src/components/reports/ReportReviewTable.tsx');
assert.ok(reviewSrc.includes('row.key') && reviewSrc.includes('row.label') && reviewSrc.includes('[row.code, row.department]'), 'giữ nguyên key/label/code (LR-103/098/099 ĐANG HỎNG, không sửa)');
assert.ok(reviewSrc.includes("scrollIntoView({ behavior: 'auto', block: 'start' })"), 'Xem mục cần đối soát cuộn tới bảng');
assert.ok(reviewSrc.includes('useEffect(() => setLimit(20), [rows, query, filter, sort])'), 'reset phân trang');
console.log('✓ 3. Đối soát + bảng chi tiết: copy, chip/lối tắt chung state, sort/tìm/đếm, Xem đủ chỉ số, Xem thêm 20, key/label/code giữ nguyên');

// 4. Thẻ báo cáo công việc (LR-123…125, LR-H11)
const report = { id: 'r1', userId: 'u', organizationId: 'o', date: '2026-11-03T00:00:00.000Z', content: 'Nội dung', createdAt: '2026-11-03T01:00:00.000Z', updatedAt: '2026-11-03T02:00:00.000Z', user: { id: 'u', fullName: 'Nguyễn Văn An', employeeCode: 'nv001' } };
html = r(React.createElement(DailyReportCard, { report }));
assert.ok(html.includes('aria-label="Báo cáo của Nguyễn Văn An ngày 03/11/2026"'));
assert.ok(html.includes('aria-hidden="true">N</span>') && html.includes('Nguyễn Văn An') && html.includes('>NV001</div>') && html.includes('calm-chip--info">03/11/2026</span>'));
assert.ok(html.includes('class="hr-clamp"') && html.includes('>Nội dung</p>') && !html.includes('Đọc báo cáo đầy đủ'), 'ngắn → không có nút mở rộng');
assert.ok(html.includes('Cập nhật: '));
html = r(React.createElement(DailyReportCard, { report: { ...report, content: 'x'.repeat(361), user: { id: 'u', fullName: '', employeeCode: '' } } }));
assert.ok(html.includes('aria-expanded="false"') && html.includes('Đọc báo cáo đầy đủ'), '> 360 ký tự → nút mở rộng');
assert.ok(html.includes('Không xác định') && html.includes('Không có mã NV') && html.includes('aria-hidden="true">?</span>'), 'fallback tên/mã/avatar');
assert.ok(r(React.createElement(ReportContent, { content: 'x'.repeat(360) })).includes('Đọc báo cáo đầy đủ') === false, 'đúng 360 → không nút');
console.log('✓ 4. Thẻ báo cáo: avatar, tên/mã hoa + fallback, chip ngày DD/MM/YYYY, clamp 5 dòng, nút > 360 ký tự, Cập nhật:');

// 5. Khung xương (LR-088, LR-120)
html = r(React.createElement(ReportSummarySkeleton));
assert.ok(html.includes('aria-busy="true"') && html.includes('animate-pulse') && count(html, 'class="hr-card hr-kpi"') === 4, '4 KPI + chart + bảng');
html = r(React.createElement(DailyReportsSkeleton));
assert.ok(html.includes('aria-busy="true"') && count(html, 'class="hr-card hr-sk-card"') === 6, 'lưới 6 thẻ');
console.log('✓ 5. Khung xương aria-busy: 4 KPI + chart + bảng · 6 thẻ');

// 6. Hợp đồng runtime page.tsx: query, endpoint, validate, link Công & Lương, poll, export, guard kỳ; không fp-legacy
const page = src('../src/app/reports/page.tsx');
assert.ok(!page.includes('fp-legacy'), 'gỡ wrapper fp-legacy');
assert.ok(page.includes('data-fp-motion-scope') && page.includes("useSurfaceMotion(motionScope, !(activeTab === 'summary' ? summaryLoading : dailyLoading), activeTab)"));
assert.ok(page.includes("params.get('date')") && page.includes("if (params.get('tab') === 'daily') setActiveTab('daily');") && page.includes("setFocusedReport(params.get('report') || '')"), 'đọc ?tab=daily&date=&report=');
assert.ok(page.includes("/^\\d{4}-\\d{2}-\\d{2}$/.test(date) ? date : today"), 'date regex else hôm nay VN');
assert.ok(page.includes("if (target.pathname !== '/reports') return;") && page.includes("setActiveTab('daily'); setFocusedReport(target.searchParams.get('report') || ''); setDailySearchQuery('');"), 'notification-open-record');
assert.ok(page.includes('/api/v1/admin/reports/summary?from=${fromDate}&to=${toDate}&groupBy=${groupBy}') && page.includes("isRefresh ? '&refresh=1' : ''") && page.includes('isRefresh ? 0 : undefined'), 'summary URL + refresh=1 + maxAge 0');
assert.ok(page.includes('const data = readReportSummary(json)') && page.includes("throw new Error('Dữ liệu chưa khớp kỳ đang chọn. Vui lòng tải lại.')"), 'guard lệch kỳ');
for (const v of ['Vui lòng chọn đầy đủ ngày bắt đầu và ngày kết thúc', 'Ngày bắt đầu không được lớn hơn ngày kết thúc', 'Ngày kết thúc không được vượt quá ngày hôm nay', 'Khoảng thời gian tối đa được chọn là 62 ngày']) assert.ok(page.includes(v), `validate: ${v}`);
assert.ok(page.includes("T00:00:00+07:00") && page.includes('diffDays > 62'), 'đếm inclusive +07:00');
assert.ok(page.includes('operationalFetch(`${API_URL}/api/v1/reports`, undefined, maxAgeMs)'), 'GET /reports không tham số (LR-111 giữ)');
assert.ok(page.includes("{ enabled: !!userInfo && activeTab === 'daily' }") && page.includes('fetchDailyReports(true, isPeriodic ? 10000 : undefined)'), 'poll daily 20 s chỉ khi tab daily');
assert.ok(page.includes('canViewPayroll(userInfo?.role) && <Link href={`/timesheets?month=${fromDate.slice(0, 7)}&tab=review`}') && page.includes('Công &amp; Lương tháng {Number(fromDate.slice(5, 7))} →'), 'link Công & Lương theo canViewPayroll');
assert.ok(page.includes('await downloadPeriodSummaryExcel(summaryData)') && page.includes('disabled={isExporting || summaryLoading || !summaryData || !summaryMatches}') && page.includes("'Đang xuất…' : 'Xuất Excel toàn kỳ'"), 'xuất Excel');
assert.ok(page.includes('<ReportGuide section={activeTab} />'), 'hướng dẫn hình ảnh theo tab (report-guide)');
assert.ok(page.includes('<ReportReviewTable rows={summaryData.breakdown} groupBy={groupBy} />'));
assert.ok(page.includes("'Đã làm mới dữ liệu báo cáo!'") && page.includes('aria-label="Làm mới báo cáo" title="Lấy số liệu mới nhất"'));
assert.ok(page.includes("{ id: 'this_week', label: 'Tuần này' }") && page.includes("{ id: 'custom', label: 'Tùy chọn' }") && page.includes('ariaLabel="Chọn khoảng thời gian báo cáo"'), 'preset kỳ');
assert.ok(page.includes("setPreset('custom');") && page.includes('<LucianDateRangeCalendar') && page.includes('maxDate={today}'), 'khoảng ngày → custom, maxDate hôm nay');
assert.ok(page.includes('aria-label="Phân nhóm báo cáo"') && page.includes("aria-pressed={groupBy === 'user'}") && page.includes("aria-pressed={groupBy === 'department'}"), 'nhóm theo + aria-pressed');
for (const s of ['Lưu ý khi đọc báo cáo:', 'Không thể tải báo cáo', 'Không có dữ liệu trong khoảng thời gian này', 'Xem dữ liệu tháng này', 'Kỳ đang xem: ', 'Đang tải số liệu…', 'Cập nhật lúc ', 'Xem xu hướng theo ngày', 'Biểu đồ xu hướng giờ làm việc &amp; Tăng ca', 'Tổng hợp toàn bộ nhân sự theo từng ngày trong giai đoạn từ', 'Giờ làm việc', 'Tăng ca (OT)', 'Đang tải biểu đồ xu hướng…', 'Đang hiển thị {filteredDailyReports.length} báo cáo', "' trong tất cả ngày'", 'aria-label="Tìm báo cáo công việc"', 'Tìm tên, mã hoặc nội dung…', 'aria-label="Lọc ngày báo cáo công việc"', 'Xóa bộ lọc', 'Không tìm thấy báo cáo phù hợp', 'Xem tất cả báo cáo', 'Chưa có báo cáo nào', 'Hiện chưa có nhân sự nào gửi báo cáo công việc trên hệ thống.', 'Đang xem báo cáo được mở từ thông báo.', 'Chọn kỳ → xem tổng quan → lọc trường hợp cần kiểm tra. Đối chiếu và lập lương tại Công & Lương.', 'Đọc nội dung công việc nhân viên đã gửi. Tìm theo tên, mã hoặc nội dung báo cáo.', '1. Chọn kỳ báo cáo', '2. Xem theo', 'aria-pressed={dailyFilterDate === today}', 'aria-pressed={!dailyFilterDate}', 'Hôm nay', 'Tất cả ngày']) assert.ok(page.includes(s), `copy: ${s}`);
assert.ok(page.includes('kind="forbidden"') && page.includes('status === 403') && page.includes('isForbiddenMessage(dailyError)'), '403 → Không có quyền (summary theo status, daily theo [403])');
assert.ok(page.includes('setShowTrends(event.currentTarget.open)') && page.includes('{showTrends && ('), 'chart nạp lười');
assert.ok(!page.includes('LucianSlidingTabs') && !page.includes('LucianBloomSkeleton') && !page.includes('EmptyState3D'), 'thay primitive dùng chung ở mảng khác bằng Calm');
console.log('✓ 6. page.tsx: query/deep link, summary+refresh, validate, guard kỳ, GET /reports, poll daily, link Công & Lương, export, copy, không fp-legacy');

// 7. Biểu đồ + popover khoảng ngày + seg kỳ: token Calm, Esc
const chart = src('../src/components/reports/PeriodTrendsBarChart.tsx');
assert.ok(chart.includes('Chưa có dữ liệu theo ngày') && chart.includes('dataKey="workHours"') && chart.includes('dataKey="overtimeHours"') && chart.includes('maxBarSize={40}') && chart.includes('Số lượt trễ:'), 'chart giữ cột/tooltip');
assert.ok(chart.includes('className="hr-trend-work"') && chart.includes('className="hr-trend-ot"') && !chart.includes('#3b82f6') && !chart.includes('#f59e0b'), 'màu → token (CSS .hr-trend-*)');
const css = src('../src/components/calm/hr/calm-hr.css');
assert.ok(css.includes('.hr-trend-work .recharts-rectangle { fill: var(--calm-navy); }') && css.includes('.hr-trend-ot .recharts-rectangle { fill: var(--calm-warning-text); }'));
const range = src('../src/components/ui/LucianDateRangeCalendar.tsx');
assert.ok(range.includes("if (e.key === 'Escape') setIsOpen(false);") && range.includes("document.addEventListener('pointerdown', handleClickOutside)"), 'popover: đóng khi bấm ngoài + Esc');
assert.ok(range.includes('aria-label="Bộ chọn khoảng ngày"') && range.includes('aria-haspopup="dialog"') && range.includes("WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']") && range.includes('onChange({ from: tempStart, to: tempStart })'), 'popover: nhãn, hàng thứ CN, chỉ start → from=to');
const seg = src('../src/components/ui/lucian-047.css');
assert.ok(seg.includes('var(--calm-navy') && seg.includes('var(--calm-surface-sunken') && !seg.includes('#fa5d19'), 'seg kỳ dùng token Calm');
const cal = src('../src/components/ui/lucian-030.css');
assert.ok(cal.includes('var(--calm-navy') && !cal.includes('#fa5d19') && cal.includes('z-index: 3400'), 'popover ngày dùng token Calm, z-index giữ');
console.log('✓ 7. Chart token Calm, popover khoảng ngày (Esc, CN đầu), seg kỳ token Calm');

console.log('\n=== CALM REPORTS PASS ===');
