import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Test hành vi mảng 02 (Bảng điều khiển Calm): render thật bằng react-dom/server + mock module như tests/calm-rail.test.ts.
console.log('=== CALM DASHBOARD (DB): KPI, danh sách, hoạt động, theo điểm, trợ lý cảnh báo, drawer, modal ảnh ===\n');

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === '@/icons') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), className: props?.className, 'aria-hidden': 'true' }) });
  if (id === 'next/link') return { __esModule: true, default: ({ href, children, ...rest }: any) => React.createElement('a', { href: typeof href === 'string' ? href : String(href), ...rest }, children) };
  if (id === 'next/image') return { __esModule: true, default: ({ src, alt, fill: _f, sizes: _s, ...rest }: any) => React.createElement('img', { src, alt, ...rest }) };
  if (id === 'next/navigation') return { usePathname: () => '/', useRouter: () => ({ push() {}, replace() {} }), useParams: () => ({ id: 'u1' }), useSearchParams: () => ({ get: () => null }) };
  if (id.endsWith('lib/motion')) return { useGSAP() {}, animateStagger() {}, animateFadeUp() {}, animateModalEnter() {}, gsap: { set() {}, fromTo() {} }, isReducedMotion: () => true };
  if (id.endsWith('LucianRollingNumber')) return { LucianRollingNumber: ({ value, label, className }: any) => React.createElement('span', { 'aria-live': 'polite', 'aria-label': label, className }, String(value)) };
  if (id.endsWith('TiltCard')) return { __esModule: true, default: ({ children, className }: any) => React.createElement('div', { className }, children) };
  if (id.endsWith('lib/operationalCache')) return { operationalFetch: async () => ({ ok: false }) };
  if (id.endsWith('hooks/useVisibilityInterval')) return { useVisibilityInterval: () => {} };
  return originalRequire.apply(this, arguments as any);
};
const { KpiStrip, kpiTileName } = require('../src/components/dashboard/KpiStrip');
const ui = require('../src/components/dashboard/DashboardUI');
const { EmployeeList } = require('../src/components/dashboard/EmployeeList');
const { ActivityFeed } = require('../src/components/dashboard/ActivityFeed');
const { LocationGroupList } = require('../src/components/dashboard/LocationGroupList');
const { AlertAssistant } = require('../src/components/dashboard/AlertAssistant');
const EmployeeDetailModal = require('../src/components/EmployeeDetailModal').default;
const CheckinPhotoModal = require('../src/components/CheckinPhotoModal').default;
const logic = require('../src/components/calm/dashboard/dashboardLogic');
Module.prototype.require = originalRequire;

const noop = () => {};
const r = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const count = (html: string, needle: string) => html.split(needle).length - 1;

// 1. Logic thuần
assert.equal(logic.isForbiddenTrackingError('Employees fetch failed: 403 Forbidden - no text'), true);
assert.equal(logic.isForbiddenTrackingError('Dashboard fetch failed: 403 Forbidden - x'), true);
assert.equal(logic.isForbiddenTrackingError('Dashboard fetch failed: 500 Internal Server Error - x'), false, '500 vẫn là lỗi thường (DB-003 giữ hiện trạng)');
assert.equal(logic.isForbiddenTrackingError(null), false);
assert.equal(logic.toggleActivityTab('LIST'), 'FEED');
assert.equal(logic.toggleActivityTab('FEED'), 'LIST');
assert.equal(logic.ACTIVITY_PANEL_STORAGE_KEY, 'fp.dashboard.activityPanel.v2');
assert.deepEqual(logic.STATUS_FILTER_OPTIONS.map((o: any) => o.label), ['Tất cả trạng thái', 'Đang hoạt động / Trong ca', 'Đã kết thúc ca', 'Mất kết nối', 'Cần chú ý']);
assert.equal(logic.trackingTone('LIVE'), 'ok'); assert.equal(logic.trackingTone('OFFLINE'), 'danger'); assert.equal(logic.trackingTone(undefined), 'mute');
// DB-230: REST gửi trạng thái ca của bảng Attendance (ACTIVE / ON_BREAK / OVERTIME / ENDED); WORKING đến từ socket START_SHIFT
// và từ người được theo dõi không cần ca; NOT_STARTED khi hôm nay chưa có ca. Trạng thái riêng tư nằm ở trackingStatus, không vào đây.
assert.deepEqual(
  ['ACTIVE', 'WORKING', 'OVERTIME', 'ON_BREAK', 'ENDED', 'NOT_STARTED', 'PRIVACY_PAUSED', undefined].map((s) => logic.shiftStatusChip(s)),
  [
    { label: 'ĐANG LÀM', tone: 'ok' }, { label: 'ĐANG LÀM', tone: 'ok' }, { label: 'TĂNG CA', tone: 'info' }, { label: 'TẠM RỜI CA', tone: 'warn' },
    { label: 'KẾT THÚC', tone: 'mute' }, { label: 'CHƯA VÀO CA', tone: 'warn' }, { label: 'CHƯA VÀO CA', tone: 'warn' }, { label: 'CHƯA VÀO CA', tone: 'warn' },
  ],
);
// DB-113 / DB-222: ngoài các mức tín hiệu, nhãn nói đúng lý do theo ca (trước đây mọi trường hợp đều ghi "Chưa vào ca")
assert.deepEqual(
  [['ON_BREAK', 'ON_BREAK'], ['AFTERNOON_PENDING', 'ON_BREAK'], ['PRIVACY_PAUSED', 'ENDED'], ['GPS_PENDING', 'ACTIVE'], ['AFTERNOON_PENDING', 'ACTIVE'],
    ['PRIVACY_PAUSED', 'OVERTIME'], ['PRIVACY_PAUSED', 'NOT_STARTED'], ['PRIVACY_PAUSED', undefined], [undefined, undefined]].map(([t, s]) => logic.idleTrackingLabel(t, s)),
  ['Tạm rời ca', 'Tạm rời ca', 'Đã kết thúc ca', 'Chờ điểm GPS mới', 'Chưa xác nhận làm việc', 'Tạm dừng để bảo vệ riêng tư', 'Chưa vào ca', 'Chưa vào ca', 'Chưa vào ca'],
);
// BACKGROUND (app chạy nền, GPS trong 5 phút) và OVERTIME vẫn đang có tín hiệu: cùng tông và màu chấm với RECENT, không phải màu ngoại tuyến
for (const s of ['BACKGROUND', 'OVERTIME']) { assert.equal(logic.trackingTone(s), 'info'); assert.equal(logic.trackingDotColor(s), logic.trackingDotColor('RECENT')); }
// DB-095: "trong ca" = ca đang mở theo đúng các giá trị REST và socket gửi, không chỉ riêng WORKING
assert.deepEqual(['WORKING', 'ACTIVE', 'ON_BREAK', 'OVERTIME', 'ENDED', 'NOT_STARTED', 'PRIVACY_PAUSED', '', undefined].map((s) => logic.isOpenShift(s)), [true, true, true, true, false, false, false, false, false]);
// DB-095: một điều kiện "Đang hoạt động / Trong ca" cho cả danh sách và số "(+N kết quả)" của gợi ý: [trạng thái marker, trạng thái ca, theo dõi không cần ca]
assert.deepEqual(
  [['IDLE', 'ACTIVE', false], ['OFFLINE', 'ON_BREAK', false], ['ONLINE', 'NOT_STARTED', false], ['BACKGROUND', undefined, false], ['WORKING', 'ENDED', false],
    ['IDLE', 'NOT_STARTED', true], ['IDLE', 'NOT_STARTED', false], ['OFFLINE', 'ENDED', undefined]].map(([m, s, a]) => logic.matchesWorkingFilter(m, s, a)),
  [true, true, true, true, true, true, false, false],
);
console.log('✓ 1. dashboardLogic: 403 → không có quyền, 500 → không; toggle tab; 5 nhãn bộ lọc trạng thái; chip ca theo 6 trạng thái; nhãn khi không có tín hiệu; ca đang mở');

// 2. KPI (DB-040…046)
let html = r(KpiStrip, { countCheckedIn: 5, countLive: 4, countStale: 2, countOffline: 1, currentFilter: 'STALE', onFilterChange: noop });
assert.ok(html.includes('aria-label="Chỉ số theo dõi"'));
for (const t of ['Lọc nhân viên vào ca', 'Lọc nhân viên trực tuyến', 'Lọc nhân viên trễ tín hiệu', 'Lọc nhân viên ngoại tuyến']) assert.ok(html.includes(`title="${t}"`), t);
for (const l of ['Số nhân viên vào ca', 'Số nhân viên GPS trực tuyến', 'Số nhân viên trễ tín hiệu', 'Số nhân viên ngoại tuyến']) assert.ok(html.includes(`aria-label="${l}"`), l);
assert.equal(count(html, 'aria-pressed="true"'), 1);
assert.ok(/aria-pressed="true"[^>]*title="Lọc nhân viên trễ tín hiệu"/.test(html), 'thẻ đang lọc = Trễ tín hiệu');
assert.ok(html.includes('is-warn') && html.includes('is-danger'), 'viền nhấn khi stale/offline > 0');
assert.ok(html.includes('>Vào ca<') && html.includes('>Trực tuyến<') && html.includes('>Trễ tín hiệu<') && html.includes('>Ngoại tuyến<'));
html = r(KpiStrip, { countCheckedIn: 0, countLive: 0, countStale: 0, countOffline: 0, currentFilter: 'ALL', onFilterChange: noop, loading: true });
assert.ok(html.includes('aria-busy="true"') && !html.includes('aria-live'), 'đang tải: skeleton, không số');
assert.ok(!html.includes('is-warn') && !html.includes('is-danger'));
assert.deepEqual(['CHECKED_IN', 'LIVE', 'STALE', 'OFFLINE', 'ALL'].map((k) => kpiTileName(k)), ['Vào ca', 'Trực tuyến', 'Trễ tín hiệu', 'Ngoại tuyến', undefined], 'tên thẻ số dùng lại cho chip gợi ý bỏ lọc');
console.log('✓ 2. KpiStrip: 4 thẻ aria-pressed/title/nhãn số, viền nhấn >0, skeleton aria-busy, tên thẻ theo mã');

// 3. DashboardUI: nhãn trạng thái, lần cuối thấy, dòng nhân viên (DB-112…116)
const labels = ['LIVE', 'RECENT', 'STALE', 'GPS_STALE_HEARTBEAT_RECENT', 'OFFLINE', 'NOT_TRACKING', 'BACKGROUND', 'OVERTIME', 'ON_BREAK', 'GPS_PENDING', 'PRIVACY_PAUSED'].map((s) => ui.getTrackingBadge(s).label);
assert.deepEqual(labels, ['Trực tuyến', 'Gần đây', 'Trễ tín hiệu', 'Đợi GPS', 'Ngoại tuyến', 'Mất GPS', 'Gần đây', 'Tăng ca', 'Tạm rời ca', 'Chờ điểm GPS mới', 'Chưa vào ca']);
const nowMs = Date.now();
assert.equal(ui.getLastSeenText(undefined), 'Chưa có tín hiệu');
assert.equal(ui.getLastSeenText(new Date(nowMs - 30_000).toISOString()), 'Vừa xong');
assert.equal(ui.getLastSeenText(new Date(nowMs - 5 * 60_000).toISOString()), '5 phút trước');
assert.equal(ui.getLastSeenText(new Date(nowMs - 2 * 3_600_000).toISOString()), '2h trước');
assert.equal(ui.getLastSeenText(new Date(nowMs - 30 * 3_600_000).toISOString()), 'Mất tín hiệu');
const marker = { userId: 'u1', userName: 'Trần Thị B', trackingStatus: 'STALE', deviceTime: new Date(nowMs - 18 * 60_000).toISOString(), department: null, team: 'Kho Bình Tân' };
html = r(ui.EmployeeRow, { m: marker, emp: { id: 'u1' }, isAttention: true, now: nowMs, isSelected: true, onSelectEmployee: noop, index: 0 });
assert.ok(html.includes('aria-pressed="true"') && html.includes('Trần Thị B') && html.includes('Chưa phân phòng · Kho Bình Tân · 18 phút trước'));
assert.ok(html.includes('18m'), 'chip chú ý = phút từ deviceTime');
html = r(ui.EmployeeRow, { m: { ...marker, trackingStatus: 'LIVE' }, emp: { id: 'u1' }, isAttention: false, now: nowMs, isSelected: false, onSelectEmployee: noop, index: 0 });
assert.ok(html.includes('aria-pressed="false"') && html.includes('>Trực tuyến<'));
// DB-113: dòng của người không có tín hiệu nói theo ca của chính người đó
const rowFor = (trackingStatus: string, shiftStatus?: string) => r(ui.EmployeeRow, { m: { ...marker, trackingStatus }, emp: { id: 'u1', shift: shiftStatus ? { status: shiftStatus } : undefined }, isAttention: false, now: nowMs, isSelected: false, onSelectEmployee: noop, index: 0 });
assert.ok(rowFor('PRIVACY_PAUSED', 'ENDED').includes('>Đã kết thúc ca<') && rowFor('PRIVACY_PAUSED', 'NOT_STARTED').includes('>Chưa vào ca<') && rowFor('PRIVACY_PAUSED').includes('>Chưa vào ca<'));
assert.ok(rowFor('BACKGROUND', 'ACTIVE').includes('>Gần đây<') && rowFor('OVERTIME', 'OVERTIME').includes('>Tăng ca<') && rowFor('ON_BREAK', 'ON_BREAK').includes('>Tạm rời ca<'), 'người đang trong ca không còn ghi "Chưa vào ca"');
console.log('✓ 3. DashboardUI: nhãn trạng thái (6 mức tín hiệu + chạy nền, tăng ca, tạm rời ca, chờ GPS, kết thúc ca), lần cuối thấy, dòng aria-pressed + chip chú ý "{n}m"');

// 4. EmployeeList (DB-098…100, 110, 111, 118, 119). Giờ cố định 10:00 VN (trong giờ GPS): câu rỗng không phụ thuộc giờ máy chạy test
const base = { attentionMarkers: [], normalMarkers: [], filteredMarkers: [], employees: [], now: Date.parse('2026-11-03T03:00:00Z'), selectedEmployeeId: null, setSelectedEmployeeId: noop, isInitialLoading: false };
assert.ok(r(EmployeeList, { ...base, isInitialLoading: true }).includes('aria-busy="true"'));
assert.ok(r(EmployeeList, base).includes('Chưa có nhân viên nào vào ca hôm nay'));
assert.ok(r(EmployeeList, { ...base, employees: [{ id: 'u1' }] }).includes('Chưa ai trong ca có vị trí trên bản đồ. Bấm các ô số để xem từng người.'));
assert.ok(r(EmployeeList, { ...base, hasActiveFilters: true }).includes('Không tìm thấy nhân viên phù hợp với bộ lọc'));
const sug = (n: number) => Array.from({ length: n }, (_, i) => ({ filterKey: `k${i}`, label: i === 0 ? 'Phòng Kho' : 'Trạng thái: Cần chú ý', gainCount: 3, onRemove: noop }));
html = r(EmployeeList, { ...base, hasActiveFilters: true, filterSuggestions: sug(2), onResetFilters: noop });
assert.ok(html.includes('Không tìm thấy nhân viên') && html.includes('Không có nhân viên nào thỏa mãn tất cả tiêu chí bộ lọc đang chọn.'));
assert.ok(html.includes('aria-label="Bỏ lọc Phòng Kho, hiển thị thêm 3 kết quả"') && html.includes('title="Bỏ bộ lọc này"') && html.includes('(+3 kết quả)'));
assert.ok(html.includes('Xóa toàn bộ bộ lọc') && html.includes('role="status"'), '≥2 gợi ý → nút xóa toàn bộ');
assert.ok(!r(EmployeeList, { ...base, hasActiveFilters: true, filterSuggestions: sug(1), onResetFilters: noop }).includes('Xóa toàn bộ bộ lọc'), '1 gợi ý → không có nút xóa toàn bộ');
// Ngoài giờ GPS trang ẩn cả danh sách (page.tsx) trong khi các ô số vẫn đếm: câu rỗng nói danh sách tạm ẩn và giờ mở lại, không hứa "(+N kết quả)"
const pausedAt = (iso: string, extra = {}) => r(EmployeeList, { ...base, employees: [{ id: 'u1' }], now: Date.parse(iso), ...extra });
assert.ok(pausedAt('2026-11-03T19:00:00Z').includes('Ngoài khung giờ GPS, danh sách tạm ẩn để bảo vệ quyền riêng tư. Mở lại lúc 07:30.'), '02:00 VN');
assert.ok(pausedAt('2026-11-03T11:00:00Z').includes('Mở lại lúc 07:30 sáng mai.'), '18:00 VN');
assert.ok(pausedAt('2026-11-03T05:00:00Z').includes('Mở lại lúc 13:00.'), '12:00 VN, nghỉ trưa');
html = pausedAt('2026-11-03T19:00:00Z', { hasActiveFilters: true, filterSuggestions: sug(2), onResetFilters: noop });
assert.ok(html.includes('Ngoài khung giờ GPS') && !html.includes('Xóa toàn bộ bộ lọc') && !html.includes('(+3 kết quả)'), 'ngoài khung giờ GPS không gợi ý bỏ lọc');
const m2 = { ...marker, userId: 'u2', userName: 'Lê C', trackingStatus: 'LIVE' };
html = r(EmployeeList, { ...base, now: nowMs, attentionMarkers: [marker], normalMarkers: [m2], filteredMarkers: [marker, m2], employees: [{ id: 'u1' }, { id: 'u2' }] });
assert.ok(html.includes('Cần chú ý') && html.includes('>Nhân viên<') && html.indexOf('Cần chú ý') < html.indexOf('>Nhân viên<'));
assert.equal(count(html, 'class="calm-row"'), 2);
console.log('✓ 4. EmployeeList: skeleton, 3 câu rỗng, câu ngoài giờ GPS (giờ mở lại, không gợi ý bỏ lọc), chip gợi ý + Xóa toàn bộ bộ lọc khi ≥2, nhóm Cần chú ý trước Nhân viên');

// 5. ActivityFeed (DB-150…155)
const feedBase = { isOpen: true, activities: [], onSelectCheckin: noop, onSelectEmployee: noop, employees: [{ id: 'u1', fullName: 'Nguyễn Văn A', employeeCode: 'nv001' }], geofences: [] };
assert.equal(r(ActivityFeed, { ...feedBase, isOpen: false }), '');
html = r(ActivityFeed, { ...feedBase, isLoading: true });
assert.ok(html.includes('aria-label="Hoạt động gần đây"') && html.includes('Đang tải...') && html.includes('aria-busy="true"'));
html = r(ActivityFeed, feedBase);
assert.ok(html.includes('Chưa có hoạt động') && html.includes('Hôm nay chưa có hoạt động check-in hoặc vào ca nào.'));
const acts = [
  { id: 'a1', userId: 'u1', type: 'CHECK_IN', hasPhoto: true, latitude: 10, longitude: 106, timestamp: new Date().toISOString() },
  { id: 'a2', userId: 'u9', userName: 'User', type: 'CHECK_IN', timestamp: new Date().toISOString() },
  { id: 'a3', userId: 'u1', type: 'START_SHIFT', timestamp: new Date().toISOString() },
  { id: 'a4', userId: 'u1', type: 'END_SHIFT', timestamp: new Date().toISOString() },
  { id: 'a5', userId: 'u1', type: 'GEOFENCE_VIOLATION', timestamp: new Date().toISOString() },
];
html = r(ActivityFeed, { ...feedBase, activities: acts });
assert.ok(html.includes('Nguyễn Văn A (NV001)') && html.includes('>Nhân viên<'), 'tên + (MÃ); fallback "Nhân viên"');
assert.ok(html.includes('Check-in') && html.includes('Ngoài vùng') && html.includes('Không có GPS'));
assert.equal(count(html, 'aria-label="Xem ảnh check-in"'), 1);
for (const t of ['Bắt đầu ca', 'Kết thúc ca', 'Vượt rào Geofence']) assert.ok(html.includes(t), t);
html = r(ActivityFeed, { ...feedBase, activities: Array.from({ length: 30 }, (_, i) => ({ id: `x${i}`, userId: 'u1', type: 'START_SHIFT' })) });
assert.equal(count(html, 'class="calm-feed-item"'), 25, 'tối đa 25 dòng');
console.log('✓ 5. ActivityFeed: aria-label, đang tải, rỗng, 4 loại sự kiện + chip vị trí + nút Ảnh, tối đa 25');

// 6. LocationGroupList (DB-130…135)
const grpBase = { employees: [], checkins: [], geofences: [], selectedEmployeeId: null, setSelectedEmployeeId: noop, searchQuery: '', selectedPointFilter: 'ALL', selectedStatusFilter: 'ALL' };
assert.ok(r(LocationGroupList, { ...grpBase, isInitialLoading: true }).includes('aria-busy="true"'));
assert.ok(r(LocationGroupList, grpBase).includes('Chưa có nhân viên nào tại các điểm hôm nay.'));
const emps = [
  { id: 'u1', fullName: 'Nguyễn Văn A', username: 'a', employeeCode: 'nv001', shift: { status: 'WORKING' }, lastCheckinTime: new Date().toISOString() },
  { id: 'u2', fullName: 'Võ F', username: 'f', shift: { status: 'ENDED' } },
  { id: 'u3', fullName: 'Lê C', username: 'c', shift: { status: 'ACTIVE' } },
  { id: 'u4', fullName: 'Phạm D', username: 'd', shift: { status: 'ON_BREAK' } },
  { id: 'u5', fullName: 'Hoàng E', username: 'e', shift: { status: 'OVERTIME' } },
  { id: 'u6', fullName: 'Đỗ G', username: 'g', shift: { status: 'NOT_STARTED' } },
];
html = r(LocationGroupList, { ...grpBase, employees: emps });
assert.ok(html.includes('>Khác<') && html.includes('6 thành viên') && html.includes('aria-expanded="true"'));
assert.equal(count(html, '>Đang làm<'), 2, 'ca đang mở (WORKING, ACTIVE) → "Đang làm" dù GPS đã cũ (DB-132)');
assert.ok(html.includes('>Tạm rời ca<') && html.includes('>Tăng ca<') && html.includes('>Đã check-out<') && count(html, '>Offline<') === 1, 'tạm rời ca, tăng ca, kết thúc ca có nhãn riêng; chỉ người chưa vào ca còn "Offline"');
assert.ok(r(LocationGroupList, { ...grpBase, employees: emps, selectedStatusFilter: 'WORKING' }).includes('4 thành viên'), 'bộ lọc Trong ca của tab nhóm gồm mọi ca đang mở');
assert.ok(r(LocationGroupList, { ...grpBase, employees: emps, selectedStatusFilter: 'OFFLINE' }).includes('1 thành viên'));
assert.ok(html.includes('NV001') && html.includes('Chưa check-in'));
assert.ok(r(LocationGroupList, { ...grpBase, employees: emps, searchQuery: 'zzz' }).includes('Không có nhân viên nào phù hợp bộ lọc đang chọn.'));
assert.ok(r(LocationGroupList, { ...grpBase, employees: emps, selectedStatusFilter: 'ATTENTION' }).includes('Không tìm thấy nhân viên'), 'Cần chú ý rỗng ở tab nhóm (DB-134)');
console.log('✓ 6. LocationGroupList: skeleton, rỗng, nhóm Khác + chip trạng thái theo ca, Chưa check-in, lọc');

// 7. AlertAssistant (DB-060…080): 10:00 giờ VN → quy tắc 1 bắn cho nhân viên chưa vào ca, loại trừ ADMIN
const realNow = Date.now;
Date.now = () => Date.parse('2026-11-03T03:00:00Z');
try {
  const alertBase = { markers: {}, checkins: [], geofences: [], onSelectEmployee: noop };
  html = r(AlertAssistant, { ...alertBase, employees: [], loading: true });
  assert.ok(html.includes('Trợ lý AI') && html.includes('Đang quét...') && html.includes('aria-busy="true"') && !html.includes('Xem hết'));
  html = r(AlertAssistant, { ...alertBase, employees: [] });
  assert.ok(html.includes('Mọi thứ ổn') && html.includes('Chưa có dữ liệu nhân viên hôm nay.'));
  const staff = [
    { id: 'e5', fullName: 'Hoàng E', username: 'e', employeeCode: 'NV005', role: 'USER', department: 'Kinh doanh', shift: { status: 'NOT_STARTED' } },
    { id: 'e7', fullName: 'Quản trị viên', username: 'admin', role: 'ADMIN', shift: { status: 'NOT_STARTED' } },
    // B179: miễn chấm công, kể cả khi nhãn bị ẩn (hideAttendanceMode) và kể cả khi vào ca sau 08:15
    { id: 'e8', fullName: 'Người Miễn', username: 'mien', role: 'IT', attendanceMode: 'EXEMPT', hideAttendanceMode: true, shift: { status: 'NOT_STARTED' } },
    { id: 'e9', fullName: 'Miễn Vào Trễ', username: 'mien2', role: 'USER', attendanceMode: 'EXEMPT', shift: { status: 'ENDED', startTime: '2026-11-03T02:00:00Z' } },
  ];
  html = r(AlertAssistant, { ...alertBase, employees: staff });
  assert.ok(!html.includes('✨'), 'không emoji');
  assert.ok(html.includes('aria-label="1 cảnh báo"') && html.includes('title="Mở rộng danh sách cảnh báo"') && html.includes('Xem hết'));
  assert.ok(html.includes('Hôm nay: 0 đang làm, 0 trễ, 1 cần chú ý') && html.includes('is-attention'));
  assert.ok(html.includes('Chưa vào ca sau 08:15 (chưa có phép đã duyệt)') && html.includes('>Vừa<') && html.includes('Hoàng E'));
  assert.ok(!html.includes('Quản trị viên'), 'ADMIN bị loại khỏi cảnh báo (DB-077)');
  assert.ok(!html.includes('Người Miễn') && !html.includes('Miễn Vào Trễ'), 'người miễn chấm công không bị cảnh báo chưa vào ca, không bị tính trễ (B179)');
  assert.ok(html.includes('title="Xem lộ trình hôm nay"') && html.includes('title="Xem chi tiết nhân viên"') && html.includes('>Lộ trình<') && html.includes('>Chi tiết<'));
  assert.ok(!html.includes('Bảng cảnh báo thông minh'), 'modal đóng mặc định');
  // Ca còn mở từ hôm trước không tính là "đang làm" hôm nay (cùng luật ô Vào ca), nhưng vẫn có cảnh báo mất tín hiệu; ca mở hôm nay vẫn tính
  html = r(AlertAssistant, { ...alertBase, employees: [...staff,
    { id: 'e10', fullName: 'Ca Hôm Qua', username: 'cahq', role: 'USER', trackingStatus: 'GPS_PENDING', shift: { status: 'ACTIVE', startTime: '2026-11-02T12:00:00Z' } },
    { id: 'e11', fullName: 'Ca Hôm Nay', username: 'cahn', role: 'USER', trackingStatus: 'GPS_PENDING', shift: { status: 'ACTIVE', startTime: '2026-11-03T01:00:00Z' } },
  ] });
  assert.ok(html.includes('Hôm nay: 1 đang làm, 0 trễ, 2 cần chú ý'), 'trước đây: 2 đang làm');
  assert.ok(html.includes('aria-label="2 cảnh báo"') && html.includes('Ca Hôm Qua') && !html.includes('Ca Hôm Nay'));
} finally { Date.now = realNow; }
console.log('✓ 7. AlertAssistant: đang quét, rỗng, quy tắc 1 + chip Vừa + Lộ trình/Chi tiết, loại ADMIN, không emoji, ca mở từ hôm trước không tính đang làm');

// 8. EmployeeDetailModal (DB-220…235)
const employee = {
  id: 'u2', fullName: 'Trần Thị B', username: 'b', employeeCode: 'nv002', role: 'USER', roleName: 'Nhân viên',
  trackingStatus: 'STALE', trackingStatusLabel: 'Trễ tín hiệu', isLocationStale: true, secondsSinceLastGps: 1080,
  attendanceMode: 'EXEMPT', department: 'Kho', team: 'Kho Bình Tân',
  shift: { status: 'ACTIVE', startTime: '2026-11-03T00:55:40Z', endTime: null, lastHeartbeatAt: '2026-11-03T02:40:02Z' },
  checkinLocation: null, lastKnownLocation: { latitude: 9.97612, longitude: 105.10884, timestamp: '2026-11-03T02:24:00Z', accuracy: 35, speed: 0 },
};
assert.equal(r(EmployeeDetailModal, { employee, open: false, onClose: noop }), '');
html = r(EmployeeDetailModal, { employee, open: true, onClose: noop });
assert.ok(html.includes('role="dialog"') && html.includes('aria-modal="true"') && html.includes('aria-label="Chi tiết nhân viên Trần Thị B"'));
assert.ok(html.includes('NV002') && html.includes('Nhân viên') && html.includes('aria-label="Đóng"'));
assert.ok(html.includes('TRỄ TÍN HIỆU') && html.includes('Cập nhật: 1080s trước') && html.includes('STALE'));
assert.ok(html.includes('Chế độ: Miễn chấm công') && html.includes('Founder duyệt - Làm việc linh hoạt') && html.includes('>EXEMPT<') && html.includes('>Ngày nghỉ<') && html.includes('Tháng:'));
assert.ok(!html.includes('Thêm ngày nghỉ') && !html.includes('Xóa ngày nghỉ'), 'EXEMPT: không còn chọn/xóa ngày nghỉ (nghỉ cố định 4 Chủ nhật từ 11/2026)');
assert.ok(html.includes('Phòng ban') && html.includes('>Kho<') && html.includes('>Nhóm<') && html.includes('Kho Bình Tân'));
assert.ok(html.includes('Ca làm việc hôm nay') && html.includes('>ĐANG LÀM<') && !html.includes('CHƯA VÀO CA'), 'ca đang mở (ACTIVE) → ĐANG LÀM (DB-230)');
assert.ok(html.includes('Check-in') && html.includes('Check-out') && html.includes('Heartbeat:'));
assert.ok(html.includes('Vị trí Check-in') && html.includes('Chưa có vị trí check-in') && html.includes('Vị trí Lần cuối') && html.includes('9.976120, 105.108840') && html.includes('±35m') && html.includes('0 km/h'));
assert.ok(html.includes('Nhật ký Hoạt động') && html.includes('Không có hoạt động nào hôm nay'));
assert.ok(/href="\/employees\/u2\?date=\d{4}-\d{2}-\d{2}"[^>]*>[\s\S]*Xem lộ trình \/ Chi tiết/.test(html), 'một nút chân → /employees/:id?date=hôm nay');
html = r(EmployeeDetailModal, { employee: { ...employee, trackingStatus: 'LIVE', isLocationStale: false, attendanceMode: 'NORMAL', shift: { status: 'WORKING' } }, open: true, onClose: noop });
assert.ok(html.includes('TRỰC TUYẾN') && html.includes('ĐANG LÀM') && html.includes('Vị trí Hiện tại') && !html.includes('Miễn chấm công'));
// DB-222: ngoài các mức tín hiệu, banner nói theo ca của người đó thay vì luôn "CHƯA VÀO CA"
const drawer = (over: any) => r(EmployeeDetailModal, { employee: { ...employee, isLocationStale: false, attendanceMode: 'NORMAL', ...over }, open: true, onClose: noop });
html = drawer({ trackingStatus: 'ON_BREAK', shift: { ...employee.shift, status: 'ON_BREAK' } });
assert.ok(count(html, 'TẠM RỜI CA') === 2 && !html.includes('CHƯA VÀO CA'), 'tạm rời ca: banner và chip cùng ghi TẠM RỜI CA');
html = drawer({ trackingStatus: 'OVERTIME', shift: { ...employee.shift, status: 'OVERTIME' } });
assert.ok(count(html, 'TĂNG CA') === 2 && html.includes('calm-drw-banner is-recent') && !html.includes('CHƯA VÀO CA'), 'tăng ca, GPS mới: banner TĂNG CA');
html = drawer({ trackingStatus: 'BACKGROUND' });
assert.ok(html.includes('GẦN ĐÂY') && html.includes('calm-drw-banner is-recent') && !html.includes('CHƯA VÀO CA'), 'app chạy nền, GPS mới: banner GẦN ĐÂY');
html = drawer({ trackingStatus: 'PRIVACY_PAUSED', shift: { ...employee.shift, status: 'ENDED', endTime: '2026-11-03T10:30:00Z' } });
assert.ok(html.includes('ĐÃ KẾT THÚC CA') && html.includes('>KẾT THÚC<') && !html.includes('CHƯA VÀO CA'), 'ca đã kết thúc: banner ĐÃ KẾT THÚC CA');
html = drawer({ trackingStatus: 'PRIVACY_PAUSED', shift: { status: 'NOT_STARTED', startTime: null, endTime: null } });
assert.equal(count(html, 'CHƯA VÀO CA'), 2, 'hôm nay chưa có ca: banner và chip vẫn ghi CHƯA VÀO CA');
html = drawer({ trackingStatus: 'GPS_PENDING', trackingStatusLabel: 'Chờ điểm GPS mới', secondsSinceLastGps: null });
assert.ok(html.includes('CHỜ ĐIỂM GPS MỚI') && !html.includes('Chờ điểm GPS mới'), 'dòng phụ không lặp lại đúng câu của banner');
console.log('✓ 8. EmployeeDetailModal: dialog aria, banner (tín hiệu hoặc lý do theo ca), EXEMPT + ngày nghỉ, phòng/nhóm, ca (ACTIVE→ĐANG LÀM), vị trí, nhật ký, chân drawer');

// 9. CheckinPhotoModal (DB-241)
assert.equal(r(CheckinPhotoModal, { checkinId: 'c1', open: false, onClose: noop }), '');
html = r(CheckinPhotoModal, { checkinId: 'c1', open: true, onClose: noop });
assert.ok(html.includes('role="dialog"') && html.includes('aria-modal="true"') && html.includes('Ảnh Check-in') && html.includes('aria-label="Đóng ảnh check-in"'));
console.log('✓ 9. CheckinPhotoModal: dialog + nút đóng có aria-label');

// 10. Hợp đồng tĩnh của app/page.tsx (cùng tiêu chí hôm nay; chuỗi khóa/sự kiện là API công khai)
const page = fs.readFileSync(path.resolve(__dirname, '../src/app/page.tsx'), 'utf-8');
assert.ok(!page.includes('fp-legacy'), 'đã gỡ wrapper fp-legacy');
for (const s of [
  "'select-dashboard-employee'", "'toggle-activity-feed'", "'fp_map_engine'", 'ACTIVITY_PANEL_STORAGE_KEY', 'isForbiddenTrackingError(error)',
  'id="dashboard-scroll"', 'window.innerWidth < 1024', 'useSurfaceMotion(motionScope', "new Event('resize')", 'role="tablist"', 'role="tab"',
  'aria-label="Chọn engine bản đồ"', 'showEngineSwitcher &&', 'Định vị đang tạm dừng để bảo vệ quyền riêng tư.', 'placeholder="Tìm theo tên, mã NV hoặc ID..."',
  'aria-label="Xóa tìm kiếm"', 'aria-label="Làm mới dữ liệu"', 'Khác (ngoài điểm)', 'Tất cả điểm', 'kind="forbidden"', 'Danh sách ({filteredMarkers.length})',
  'open={drawerOpen}', "e.key === 'Escape'", 'isGpsDisplayWindow(Date.now())',
]) assert.ok(page.includes(s), `page.tsx thiếu: ${s}`);
// DECISIONS-2026-11-03 §2: ACCOUNTANT vào `/` (đăng nhập, logo, URL) → thay bằng /accounting
assert.ok(page.includes("getUserInfo()?.role === 'ACCOUNTANT') router.replace('/accounting')"), 'page.tsx: ACCOUNTANT → router.replace(/accounting)');
// DB-095: bộ lọc "Đang hoạt động / Trong ca" của tab Danh sách giữ người có ca đang mở dù điểm GPS đã cũ (trước đây chỉ nhận shift.status === 'WORKING')
// (danh sách và số "(+N kết quả)" của gợi ý gọi cùng một hàm, để hai nơi không lệch nhau nữa)
assert.equal(count(page, '!matchesWorkingFilter(m.status, emp?.shift?.status, emp?.allowTrackingWithoutShift || m.allowTrackingWithoutShift)'), 2, 'page.tsx: bộ lọc Trong ca và số gợi ý dùng chung matchesWorkingFilter');
assert.ok(!page.includes("emp?.shift?.status === 'WORKING'") && !page.includes("m.status !== 'WORKING'"), 'page.tsx: không còn bản sao riêng của điều kiện Trong ca');
// Chip gợi ý bỏ lọc ghi tên thẻ số và tên điểm như trên màn hình, không ghi mã (CHECKED_IN, id điểm, OTHER)
assert.ok(page.includes('kpiTileName(selectedTrackingFilter)') && !page.includes('`Theo dõi: ${selectedTrackingFilter}`'), 'page.tsx: gợi ý thẻ số ghi tên thẻ');
assert.ok(page.includes("selectedPointFilter === 'OTHER' ? 'Khác (ngoài điểm)'") && page.includes('geofences.find((gf) => gf.id === selectedPointFilter)?.name') && !page.includes('`Vị trí: ${selectedPointFilter}`'), 'page.tsx: gợi ý điểm ghi tên điểm');
// DB-095: người đã kết thúc ca không còn điểm GPS trên bản đồ, nên lựa chọn "Đã kết thúc ca" phải lấy cả danh sách nhân viên và xét theo
// trạng thái ca (trước đây xét marker.status, không bao giờ là ENDED). Số "(+N kết quả)" của gợi ý dùng cùng điều kiện; nhãn gợi ý là chữ, không phải mã.
for (const s of [
  "selectedStatusFilter === 'OFFLINE' || selectedStatusFilter === 'ENDED'", "statusF === 'OFFLINE' || statusF === 'ENDED'",
  "selectedStatusFilter === 'ENDED' && (emp?.shift?.status || m.status) !== 'ENDED'", "statusF === 'ENDED' && (emp?.shift?.status || m.status) !== 'ENDED'",
]) assert.ok(page.includes(s), `page.tsx thiếu: ${s}`);
assert.ok(!page.includes("&& m.status !== 'ENDED'"), 'page.tsx: không còn xét marker.status cho Đã kết thúc ca');
assert.ok(/selectedStatusFilter === 'ENDED'\s*\? 'Đã kết thúc ca'/.test(page), 'page.tsx: gợi ý bỏ lọc ghi "Đã kết thúc ca", không ghi mã ENDED');
const hero = fs.readFileSync(path.resolve(__dirname, '../src/components/dashboard/NetworkTerrainHero.tsx'), 'utf-8');
assert.ok(hero.includes("'fp_hero_collapsed'") && hero.includes('aria-expanded={!collapsed}') && hero.includes('innerHeight < 900') && hero.includes('Hiện không gian 3D') && hero.includes("new Event('resize')"));
const modal = fs.readFileSync(path.resolve(__dirname, '../src/components/EmployeeDetailModal.tsx'), 'utf-8');
// From 11/2026 EXEMPT staff rest on the first 4 Sundays: the drawer only reads the month, it never writes or deletes days off.
assert.ok(modal.includes('/exempt-days?month=') && modal.includes('new AbortController()'));
assert.ok(!modal.includes("method: 'DELETE'") && !modal.includes("method: 'POST'") && !modal.includes('Xác nhận xóa ngày nghỉ'), 'drawer has no day-off write calls');
console.log('✓ 10. page.tsx / hero / drawer: ACCOUNTANT → /accounting, không fp-legacy, giữ khóa localStorage, sự kiện window, resize, cửa sổ GPS, ngày nghỉ chỉ xem');

console.log('\n=== CALM DASHBOARD PASS ===');
