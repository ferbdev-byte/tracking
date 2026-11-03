import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Test hành vi mảng 02 (trang /employees/[id] Calm): dock phát lại, bảng tọa độ, hợp đồng tĩnh của trang.
console.log('=== CALM EMPLOYEE (EMP): dock phát lại, độ trễ bảng tọa độ, hợp đồng trang ===\n');

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === 'lucide-react') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), className: props?.className, 'aria-hidden': 'true' }) });
  if (id === 'next/link') return { __esModule: true, default: ({ href, children, ...rest }: any) => React.createElement('a', { href, ...rest }, children) };
  return originalRequire.apply(this, arguments as any);
};
const RouteReplayControl = require('../src/components/RouteReplayControl').default;
const { formatDelay } = require('../src/components/LocationDataTable');
Module.prototype.require = originalRequire;

const noop = () => {};
const r = (props: any) => renderToStaticMarkup(React.createElement(RouteReplayControl, props));
const t0 = Date.parse('2026-11-03T00:58:00Z'), t1 = Date.parse('2026-11-03T02:41:00Z');
const base = { routePoints: [[9.97, 105.1, t0, 1.2, 12], [9.98, 105.11, t1, 5, 22]], currentIndex: 0, currentTime: t0, isPlaying: false, speed: 1 as const, onTimeChange: noop, onTogglePlay: noop, onSpeedChange: noop, onReset: noop, onFitRoute: noop, selectedDate: '2026-11-03' };

// 1. Trạng thái dock (DB-330)
let html = r({ ...base, loading: true });
assert.ok(html.includes('role="status"') && html.includes('Đang tải hành trình…'));
html = r({ ...base, error: 'Route quá 90 ngày' });
assert.ok(html.includes('role="alert"') && html.includes('Chưa tải được hành trình') && html.includes('Route quá 90 ngày'));
html = r({ ...base, routePoints: [] });
assert.ok(html.includes('Chưa có hành trình để xem lại') && html.includes('Chọn ngày khác hoặc chờ điểm GPS mới. Chỉ hiển thị dữ liệu được ghi nhận trong giờ làm việc.'));
console.log('✓ 1. Dock: đang tải (status), lỗi (alert), rỗng');

// 2. Điều khiển (DB-331…337)
html = r(base);
assert.ok(html.includes('aria-label="Xem lại hành trình"') && html.includes('>Xem lại<') && html.includes('aria-label="Về đầu hành trình"'));
assert.ok(html.includes('Xem toàn bộ') && html.includes('aria-label="Xem toàn bộ hành trình trên bản đồ"'), 'một nút Xem toàn bộ ở dock (DB-317/333 gộp)');
assert.ok(html.includes('Tốc độ xem') && html.includes('aria-label="Tốc độ xem lại"') && ['1', '2', '4', '8'].every((v) => html.includes(`>${v} phút / giây<`)));
assert.ok(html.includes('aria-label="Chọn giờ trên hành trình"') && html.includes('step="1000"') && html.includes('aria-valuetext="07:58"'));
assert.ok(html.includes('Bắt đầu 07:58') && html.includes('Ghi nhận cuối 09:41'));
assert.ok(html.includes('Chi tiết GPS') && html.includes('2026-11-03 · Giờ Việt Nam · Điểm 1/2') && html.includes('Ghi nhận gần nhất 07:58 · Tốc độ: 4 km/h · Sai số: ±12 m'));
assert.ok(!html.includes('Không có điểm GPS tại') && !html.includes('Dữ liệu đã giới hạn'));
html = r({ ...base, isPlaying: true, missingInterval: true, truncated: true, currentIndex: 1, currentTime: t1 });
assert.ok(html.includes('aria-label="Tạm dừng hành trình"') && html.includes('>Tạm dừng<'));
assert.ok(html.includes('Không có điểm GPS tại 09:41. Không suy đoán vị trí trong khoảng này.') && html.includes('role="status"'));
assert.ok(html.includes('Dữ liệu đã giới hạn, chưa phải toàn bộ hành trình') && html.includes('Điểm 2/2'));
html = r({ ...base, routePoints: [base.routePoints[0]] });
assert.ok(/aria-label="Xem lại hành trình"[^>]*disabled=""|disabled=""[^>]*aria-label="Xem lại hành trình"/.test(html), 'disabled < 2 điểm');
assert.ok(!r({ ...base, onFitRoute: undefined }).includes('Xem toàn bộ'));
console.log('✓ 2. Dock: play/pause aria, Về đầu, Xem toàn bộ, tốc độ 1/2/4/8, thanh trượt bước 1000, hố GPS, Chi tiết GPS, truncated');

// 3. Độ trễ bảng tọa độ (DB-361): ≤60 s xanh, >60 s hổ phách "Nm Ns", >600 s đỏ "Nm"
assert.deepEqual(formatDelay(12), { text: '12s', tone: 'ok' });
assert.deepEqual(formatDelay(60), { text: '60s', tone: 'ok' });
assert.deepEqual(formatDelay(125), { text: '2m 5s', tone: 'warn' });
assert.deepEqual(formatDelay(600), { text: '10m 0s', tone: 'warn' });
assert.deepEqual(formatDelay(660), { text: '11m', tone: 'danger' });
console.log('✓ 3. formatDelay: ngưỡng 60 s / 600 s');

// 4. Hợp đồng tĩnh của trang /employees/[id] (giữ CLARIFY 1 & 4, ?date=, ?map=, quyền, nhãn)
const page = fs.readFileSync(path.resolve(__dirname, '../src/app/employees/[id]/page.tsx'), 'utf-8');
assert.ok(!page.includes('fp-legacy'), 'đã gỡ wrapper fp-legacy');
for (const s of [
  "localStorage.getItem('adminToken')", 'io(API_URL', "'user_locations_batch'", "'new_checkin'", 'newSocket.close()', 'useParams()', "searchParams.get('date')",
  'router.replace(`/employees/${encodeURIComponent(employeeId)}?date=${next}&map=${mapEngine}`', 'aria-label="Chọn nhân viên xem lộ trình"', 'employeeOptions.length > 1 &&',
  "canAssignRole && !['IT', 'SUPER_ADMIN'].includes(employeeInfo?.role)", 'Phân quyền', '/profile`', '/avatar`', 'Lưu Thay Đổi', 'Đang lưu...', 'Chọn ảnh đại diện',
  '-- Chưa gán phòng ban --', '-- Chọn phòng ban trước --', '-- Không gán Team --', '-- Chọn vai trò --', 'closeOnBackdrop={false}', 'closeLabel="Đóng hồ sơ nhân sự"',
  'title="Bản đồ Leaflet tiêu chuẩn"', 'title="Bản đồ MapLibre GL (Thử nghiệm)"', 'Hành trình đã ghi nhận', 'aria-label="Ngày trước"', 'aria-label="Ngày sau"', 'aria-label="Chọn ngày xem lộ trình"',
  "'Hôm nay'", "'Hôm qua'", 'aria-label="Về bảng điều khiển"', 'aria-label="Chỉnh sửa hồ sơ"', 'Lộ trình trong ngày', 'Hồ sơ nhân viên', 'Chi tiết GPS và bảng dữ liệu', 'showGpsDetails &&',
  'COPY TỌA ĐỘ', "alert('Đã copy tọa độ!')", 'toFixed(8)', 'Không tìm thấy nhân viên', 'Không thể tải lịch sử di chuyển', 'historyRes.status === 403', 'kind="forbidden"',
  'Không có dữ liệu GPS', 'Chưa có bản ghi lộ trình hoặc check-in nào trong ngày này.', 'Chưa có hoạt động nào', 'Nhật ký hành trình', 'Bấm một mốc để xem vị trí.',
  'a.time.getTime() - b.time.getTime()', 'Quãng đường ước tính', 'Lần check-in', 'Xem ảnh', '<LocationDataTable employeeId={employeeId} dateStr={date} />', '/history?date=', '/route?date=',
]) assert.ok(page.includes(s), `employees/[id]/page.tsx thiếu: ${s}`);
assert.ok(!page.includes('Xem toàn bộ'), 'nút nổi "Xem toàn bộ" gộp vào dock (DB-317)');
const table = fs.readFileSync(path.resolve(__dirname, '../src/components/LocationDataTable.tsx'), 'utf-8');
for (const s of ["url.searchParams.append('limit', '50')", 'data.total', 'data.nextCursor', 'Đang đồng bộ...', 'Tải thêm dữ liệu', '/locations`', 'Nhật ký Tọa độ', 'Thời gian (Thiết bị)', 'Tọa độ (Lat, Lng)', 'Độ chính xác', 'Độ trễ']) assert.ok(table.includes(s), `LocationDataTable thiếu: ${s}`);
console.log('✓ 4. Trang nhân viên: adminToken, socket phụ, ?date=&map=, quyền Phân quyền, nhãn/aria, bảng tọa độ (DB-360 giữ hiện trạng)');

console.log('\n=== CALM EMPLOYEE PASS ===');
