// M-PAY (Lương & phiếu lương): file labels by MIME, error/offline vs empty, "MỚI" rule, deep-link
// target, back button only off the tab root, slip/timesheet bodies, viewer zoom — rendered with
// react-native-web, without Expo, storage or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
global.__DEV__ = false;
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const RN = require('react-native-web');
const Module = require('node:module');
const original = Module._load;
const h = React.createElement;
const store = new Map();
const chain = () => new Proxy(function () {}, { get: () => chain, apply: () => chain() });
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if (id === 'expo-haptics') return {};
  if (id === 'expo-blur') return { BlurView: ({ children }) => children };
  if (id === 'react-native-safe-area-context') return { SafeAreaView: ({ children, style }) => h(RN.View, { style }, children), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
  if (id === 'react-native-gesture-handler') return { Gesture: chain(), GestureDetector: ({ children }) => children, GestureHandlerRootView: ({ children }) => children };
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {} };
  if (id === '@react-native-community/netinfo') return { __esModule: true, default: { fetch: async () => ({ isConnected: true }) } };
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: { getItem: async k => store.get(k) ?? null, setItem: async (k, v) => { store.set(k, v); } } };
  if (id === '../services/TokenStorage') return { getAuthToken: async () => 'token' };
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  if (id === '../utils/haptics' || id === '../../utils/haptics') return { hapticFeedback: { touch() {}, action() {}, selection() {} } };
  return original.call(this, id, parent, main);
};

(async () => {
  const api = require('../src/api/payroll.ts');
  const list = require('../src/screens/PayrollListScreen.tsx');
  const salaryList = require('../src/screens/SalaryListScreen.tsx');
  const payrollDetail = require('../src/screens/PayrollDetailScreen.tsx');
  const salaryDetail = require('../src/screens/SalaryDetailScreen.tsx');
  const render = el => renderToStaticMarkup(el);

  // --- MP-071: money stays "1.234.567 ₫".
  assert.equal(api.formatVND(1234567), '1.234.567 ₫');
  assert.equal(api.formatVND(null), '0 ₫');
  assert.equal(api.formatVND(1500.6), '1.501 ₫');

  // --- MP-043: file label by the MIME type the server stores.
  const kind = s => api.salaryFileKind(s);
  assert.equal(kind({ hasSalaryFile: true, salaryFileType: 'application/pdf', salaryFileUrl: 'https://x/sign/a?token=1' }), 'pdf');
  assert.equal(kind({ hasSalaryFile: true, salaryFileType: 'APPLICATION/PDF' }), 'pdf');
  assert.equal(kind({ hasSalaryFile: true, salaryFileType: 'pdf' }), 'pdf');
  assert.equal(kind({ salaryFileUrl: 'https://x/sign/slip.pdf?token=1' }), 'pdf', 'URL path ends in .pdf');
  assert.equal(kind({ hasSalaryFile: true, salaryFileType: 'image/jpeg', salaryFileUrl: 'https://x/a.jpg' }), 'image');
  assert.equal(kind({ hasSalaryFile: true, salaryFileType: 'image/png', salaryFileUrl: null }), 'image', 'signing failed: still an image slip');
  assert.equal(kind({ hasSalaryFile: false, salaryFileType: null, salaryFileUrl: null }), 'none');
  assert.equal(kind({}), 'none');
  assert.deepEqual(api.SALARY_FILE_LABEL, { pdf: 'TÀI LIỆU PDF', image: 'ẢNH GỐC', none: 'ĐIỆN TỬ' });
  assert.equal(api.periodLine('Kỳ bảng lương 10/2026'), 'Kỳ Bảng công 10/2026');
  assert.equal(api.serverErrorText({ response: { data: { error: 'Không tìm thấy phiếu lương' } } }), 'Không tìm thấy phiếu lương');

  // --- MP-026: storage keys unchanged; only the newest slip is recorded as seen.
  assert.equal(api.LAST_SEEN_PAYROLL_SLIP_KEY, 'last_seen_payroll_slip_id');
  assert.equal(api.LAST_SEEN_SALARY_SLIP_KEY, 'last_seen_salary_slip_id');
  assert.equal(salaryList.LAST_SEEN_SALARY_SLIP_KEY, 'last_seen_salary_slip_id', 'old export kept');
  store.set('last_seen_payroll_slip_id', 'new-1');
  await api.rememberSeenSlip('last_seen_payroll_slip_id', 'old-9', 'new-1');
  assert.equal(store.get('last_seen_payroll_slip_id'), 'new-1', 'opening an older timesheet does not re-arm "MỚI"');
  await api.rememberSeenSlip('last_seen_salary_slip_id', 'new-2', 'new-2');
  assert.equal(store.get('last_seen_salary_slip_id'), 'new-2');
  await api.rememberSeenSlip('last_seen_salary_slip_id', 'x', undefined);
  assert.equal(store.get('last_seen_salary_slip_id'), 'new-2', 'unknown newest: nothing written');
  for (const file of ['PayrollDetailScreen', 'SalaryDetailScreen']) {
    const src = fs.readFileSync(path.join(__dirname, `../src/screens/${file}.tsx`), 'utf8');
    assert.doesNotMatch(src, /AsyncStorage\.setItem\(/, `${file} records "seen" only through rememberSeenSlip`);
    assert.match(src, /latest === true \? slipId : latest === false \? null : \(await getMy\w+Slips\(\)/, `${file}: list passes latest; deep link looks up the newest`);
    assert.match(src, /markNotificationRead\(notificationId\)/, `${file} marks the opening notification read`);
  }

  // --- MP-017/040/052: error, 429, server, offline are their own states — never "Chưa có …".
  assert.deepEqual(list.payErrorState(new Error('x'), true, 'X').kind, 'offline');
  assert.equal(list.payErrorState({ response: { status: 429, data: { error: 'Bạn đã xem phiếu lương quá nhiều lần. Vui lòng thử lại sau 15 phút.' } } }, false, 'X').kind, 'rateLimited');
  assert.match(list.payErrorState({ response: { status: 429 } }, false, 'X').message, /15 phút/);
  assert.equal(list.payErrorState({ response: { status: 500, data: { error: 'DB down' } } }, false, 'X').message, 'DB down');
  assert.equal(list.payErrorState({ isAxiosError: true, message: 'Network Error' }, false, 'X').title, 'Không kết nối được máy chủ');
  assert.equal(list.payErrorState({ response: { status: 404, data: { error: 'Không tìm thấy phiếu lương' } } }, false, 'X').title, 'Không tìm thấy phiếu lương');
  assert.equal(list.payErrorState({ response: { status: 403 } }, false, 'X').kind, 'noPermission');

  // --- Deep-link target (Hôm nay notice / push): by id, else month + year.
  const items = [{ id: 'a', month: 10, year: 2026 }, { id: 'b', month: 9, year: 2026 }];
  assert.equal(list.findSlip(items, { slipId: 'b' }), 1);
  assert.equal(list.findSlip(items, { month: '10', year: '2026' }), 0);
  assert.equal(list.findSlip(items, { slipId: 'zz' }), -1);
  assert.equal(list.findSlip(items, null), -1);

  const salaries = [
    { id: 's10', month: 10, year: 2026, periodName: 'Kỳ lương tháng 10/2026', netSalary: 11000000, hasSalaryFile: true, salaryFileType: 'application/pdf', salaryFileUrl: 'https://x/s', actualWorkDays: 25, standardWorkDays: 27, salaryPublishedAt: '2026-11-05T03:00:00Z' },
    { id: 's9', month: 9, year: 2026, periodName: 'Kỳ lương tháng 9/2026', netSalary: 10500000, hasSalaryFile: true, salaryFileType: 'image/jpeg', salaryFileUrl: 'https://x/i', actualWorkDays: 26, standardWorkDays: 26 },
    { id: 's8', month: 8, year: 2026, periodName: 'Kỳ lương tháng 8/2026', netSalary: 10000000, hasSalaryFile: false, actualWorkDays: 24, standardWorkDays: null },
  ];
  const copy = { loading: 'Đang tải danh sách phiếu lương...', emptyTitle: 'Chưa có phiếu lương', emptyBody: 'Phiếu lương hàng tháng sẽ xuất hiện tại đây ngay khi kế toán phát hành.', errorTitle: 'Không tải được danh sách phiếu lương', refreshLabel: 'Làm mới danh sách phiếu lương' };
  const view = props => render(h(list.SlipListView, { items: salaries, lastSeenId: null, status: 'ready', refreshing: false, copy, onRefresh() {}, onRetry() {},
    renderItem: (item, isNew, index) => h(salaryList.SalaryCard, { item, isNew, index, onPress() {} }), ...props }));

  const loading = view({ status: 'loading' });
  assert.match(loading, /aria-busy="true"/);
  assert.match(loading, /Đang tải danh sách phiếu lương\.\.\./);
  for (const [error, offline, text] of [
    [{ isAxiosError: true, message: 'Network Error' }, false, /Không kết nối được máy chủ/],
    [{ response: { status: 429, data: { error: 'Bạn đã xem phiếu lương quá nhiều lần. Vui lòng thử lại sau 15 phút.' } } }, false, /thử lại sau 15 phút/],
    [{ response: { status: 500 } }, false, /Máy chủ đang gặp sự cố/],
    [new Error('Network Error'), true, /Cần mạng để xem lương/],
  ]) {
    const out = view({ status: 'error', error, offline });
    assert.match(out, text);
    assert.match(out, />Thử lại</, 'retry on every failure');
    assert.doesNotMatch(out, /Chưa có phiếu lương/, 'a failure is never shown as empty');
    assert.doesNotMatch(out, /Phiếu lương tháng/);
  }
  assert.match(view({ status: 'error', error: { response: { status: 500 } } }), /role="alert"/);
  assert.match(view({ status: 'error', error: new Error('x'), offline: true }), /không được lưu trên máy \(bảo mật\)/);
  const empty = view({ items: [] });
  assert.match(empty, /Chưa có phiếu lương/);
  assert.match(empty, />Làm mới</, 'empty state can refresh too (MP-015/038)');
  assert.doesNotMatch(empty, /role="alert"/);

  // Ready: MP-041…046 + "MỚI" only on the newest when unseen.
  const ready = view({ updatedAt: new Date(2026, 10, 5, 9, 41) });
  assert.equal((ready.match(/>Mới</g) || []).length, 1); // kiểu D sets no line in capitals (B270): "Mới", "Công tính", "Ảnh"
  // Direction B (canvas B-Luong, 09/11/2026): the newest slip is the teal card, its amount hidden until the eye is pressed;
  // older months are short rows under "Các tháng trước" with no amount in the list.
  assert.match(ready, /aria-label="Phiếu lương tháng 10\/2026, thực lĩnh đang ẩn, TÀI LIỆU PDF, mới"/);
  assert.match(ready, />•••••• ₫</);
  assert.doesNotMatch(ready, /11\.000\.000|10\.500\.000|10\.000\.000/, 'no amount on screen until the eye is pressed');
  assert.match(ready, /aria-label="Hiện số tiền"/);
  assert.match(ready, /aria-label="Xem chi tiết phiếu lương tháng 10\/2026"/);
  assert.equal((ready.match(/>Các tháng trước</g) || []).length, 1, 'one heading over the older months');
  assert.match(ready, /aria-label="Phiếu lương tháng 9\/2026, 26\/26 công, ẢNH GỐC"/);
  assert.match(ready, /aria-label="Phiếu lương tháng 8\/2026, 24 công, ĐIỆN TỬ"/);
  assert.match(ready, /25\/27 công/, 'standard days as returned by the API');
  assert.match(ready, />24 công · đã phát hành</, 'no "/x" when the standard is null');
  assert.match(ready, /Phát hành: /);
  assert.match(ready, /Tháng 8\/2026/);
  assert.match(ready, /Đã phát hành/);
  assert.match(ready, /Kéo xuống để làm mới · Cập nhật lúc 09:41/);
  assert.match(ready, /aria-label="Làm mới danh sách phiếu lương"/);
  assert.equal((view({ lastSeenId: 's10' }).match(/>Mới</g) || []).length, 0, 'seen newest: no badge');
  assert.equal((view({ lastSeenId: 's9' }).match(/>Mới</g) || []).length, 1, 'older slip seen: newest still new');

  // --- Bảng công card: API standard days, no money (MP-018…022, MP-081/082).
  const ts10 = { id: 't10', month: 10, year: 2026, periodName: 'Bảng lương tháng 10/2026', standardWorkDays: 27, actualWorkDays: 25, effectiveWorkDays: 25, overDays: 0, isOverStandard: false, leaveDays: 2, leaveHours: 16, overtimeHours: 6, note: 'Ghi chú mẫu', status: 'PUBLISHED', publishedAt: '2026-11-04T03:00:00Z' };
  const card = render(h(list.PayrollCard, { item: ts10, isNew: true, onPress() {} }));
  assert.match(card, /Bảng công tháng 10\/2026/);
  assert.match(card, /Bảng công tháng 10\/2026<\/div>.*Bảng công tháng 10\/2026/s, 'periodName "bảng lương" reads "Bảng công"');
  assert.match(card, /Công tính/);
  assert.match(card, /min\(thực tế, chuẩn\)/);
  assert.match(card, /27 công/);
  assert.match(card, /2 ngày \(16h\)/);
  assert.match(card, />6h</);
  assert.match(card, />Mới</);
  assert.doesNotMatch(card, /₫/, 'timesheet never shows money');
  const nullStd = render(h(list.PayrollCard, { item: { ...ts10, standardWorkDays: null, publishedAt: null }, isNew: false, onPress() {} }));
  assert.match(nullStd, /--/);
  assert.match(nullStd, /Đã hoàn tất/);
  for (const file of ['PayrollListScreen', 'PayrollDetailScreen', 'SalaryListScreen', 'SalaryDetailScreen']) {
    const src = fs.readFileSync(path.join(__dirname, `../src/screens/${file}.tsx`), 'utf8');
    assert.doesNotMatch(src, /(\?\?|\|\|)\s*2[68]\b|\b2[68]\s*công/, `${file}: no hard-coded standard days`);
    assert.doesNotMatch(src, /standardWorkDays\s*(\?\?|\|\|)/, `${file}: standard days come from the API as is`);
    assert.doesNotMatch(src, /['"]#[0-9a-fA-F]{3,8}['"]|rgba?\(/, `${file}: theme tokens only`);
    assert.doesNotMatch(src, /adjust(ment)?s?\b|Điều chỉnh/i, `${file}: no salary adjustments on the employee screens (MP-080)`);
  }

  // --- Lương shell: no back button as the tab root, back as a stack route (MP-013/036).
  const tabRoot = render(h(salaryList.default, { navigation: { goBack() {}, navigate() {} }, route: { name: 'PayTab', key: 'PayTab-1' } }));
  assert.match(tabRoot, />Lương</);
  assert.match(tabRoot, /Chỉ phiếu của bạn, đã phát hành/);
  assert.doesNotMatch(tabRoot, /aria-label="Quay lại"/, 'tab root has nothing to go back to');
  assert.match(tabRoot, /role="tablist"/);
  assert.match(tabRoot, /role="tab"[^>]*aria-selected="true"[^>]*>|aria-selected="true"[^>]*role="tab"/);
  assert.match(tabRoot, />Phiếu lương</);
  assert.match(tabRoot, />Bảng công</);
  assert.match(tabRoot, /Đang tải danh sách phiếu lương\.\.\./);
  const stacked = render(h(salaryList.default, { navigation: { goBack() {}, navigate() {} }, route: { name: 'SalaryList', params: { tab: 'payroll' } } }));
  assert.match(stacked, /aria-label="Quay lại"/);

  // --- Công & Lương colours (07/11/2026): each part in the web colour, its purpose line under the tabs, every pair 4.5:1.
  const { calm, tints } = require('../src/theme/designTokens.ts');
  // kiểu D (he-thong.md mục 4): the theme tints by name (leaf, river blue, gold ink); the other looks keep the web's pairs
  const kieuD = require('../src/theme/uiKieu.ts').UI_KIEU === 'd';
  const pair = (name, fg, bg) => (kieuD ? [tints[name].fg, tints[name].bg] : [fg, bg]);
  assert.deepEqual(salaryList.PAY_TABS.map(p => [p.key, p.label, p.tint.fg, p.tint.bg]), [
    ['salary', 'Phiếu lương', ...pair('green', '#0F6E56', '#E1F5EE')], ['payroll', 'Bảng công', ...pair('blue', '#185FA5', '#E6F1FB')], ['advance', 'Ứng lương', ...pair('amber', '#993C1D', '#FAECE7')],
  ], 'Phiếu lương green and Bảng công blue as on the web; Ứng lương as the hub (kiểu D: leaf, river blue, gold ink)');
  const lum = hex => { const v = hex.slice(1).match(/../g).map(x => parseInt(x, 16) / 255).map(x => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  for (const p of salaryList.PAY_TABS) {
    for (const [fg, bg, what] of [[p.tint.fg, calm.surface, 'tab name'], [calm.onNavy, p.tint.fg, 'chosen tab'], [p.tint.fg, p.tint.bg, 'icon on its square'], [calm.ink, p.tint.tile, 'purpose line']]) {
      assert.ok(ratio(fg, bg) >= 4.5, `${p.key} ${what}: ${fg} on ${bg} (${ratio(fg, bg).toFixed(2)})`);
    }
  }
  assert.match(tabRoot, /Số tiền thực lĩnh của bạn mỗi tháng/, 'the open part says what it is for');
  assert.doesNotMatch(tabRoot, /Ngày công, ngày nghỉ, tăng ca/, 'only the open part\'s line');
  assert.match(stacked, /Ngày công, ngày nghỉ, tăng ca mỗi kỳ lương/, 'a notification to Bảng công opens with its line');
  const advance = render(h(salaryList.default, { navigation: { goBack() {}, navigate() {} }, route: { name: 'SalaryList', params: { tab: 'advance' } } }));
  assert.match(advance, /Khoản bạn ứng trước, sẽ trừ vào phiếu lương/);
  assert.doesNotMatch(salaryList.PAY_TABS.map(p => p.purpose).join(' '), /đã nhận tiền|đã chuyển khoản/i, 'no claim that money arrived');
  const payrollRoute = render(h(list.default, { navigation: { goBack() {} }, route: { name: 'PayrollList' } }));
  assert.match(payrollRoute, />Bảng công của tôi</);
  assert.match(payrollRoute, /aria-label="Quay lại"/);
  assert.match(payrollRoute, /Đang tải bảng công\.\.\./);

  // --- Chi tiết bảng công (MP-031…035).
  const tsBody = render(h(payrollDetail.PayrollDetailBody, { slip: { ...ts10, isOverStandard: true, overDays: 1 } }));
  for (const text of [/Công tính trong tháng/,/min\(công thực tế, công chuẩn\)/, /Ngày phát hành: /, /Thông tin công &amp; Giờ làm/, /Công chuẩn/, /27 công/, /6 giờ/,
    /Phần vượt \(1 ngày\) được ghi nhận vào giờ tăng ca\./, /Thời gian nghỉ trong tháng/, /2 ngày/, /16 giờ/, /Ghi chú từ quản trị/, /Ghi chú mẫu/]) assert.match(tsBody, text);
  assert.doesNotMatch(tsBody, /₫/);
  assert.doesNotMatch(render(h(payrollDetail.PayrollDetailBody, { slip: { ...ts10, note: null } })), /Ghi chú từ quản trị/);
  assert.match(render(h(payrollDetail.default, { navigation: { goBack() {} }, route: { params: { slipId: 't10' } } })), /Đang tải chi tiết bảng công\.\.\./);

  // --- Chi tiết phiếu lương (MP-054…070, MP-076…079).
  const slip = {
    ...salaries[0], totalIncome: 12000000, totalOther: 500000, totalDeduction: 1500000, netSalary: 11000000, remainingAdvance: 1000000, leaveDays: 2, leaveHours: 16, overtimeHours: 6, note: 'Đã trừ tạm ứng kỳ 10.',
    user: { id: 'u', fullName: 'Nguyễn Văn A', employeeCode: 'NV0001', department: 'Phòng Kỹ thuật', position: 'Kỹ thuật viên' },
    items: [
      { id: 'i1', group: 'INCOME', name: 'Lương cơ bản', amount: 10000000, order: 1, note: null },
      { id: 'i2', group: 'INCOME', name: 'Phụ cấp', amount: 2000000, order: 2, note: 'Phụ cấp xăng xe' },
      { id: 'i3', group: 'OTHER', name: 'Thưởng', amount: 500000, order: 3, note: null },
      { id: 'i4', group: 'DEDUCTION', name: 'Trừ tạm ứng', amount: 1500000, order: 4, note: null },
    ],
  };
  const noop = () => {};
  const body = props => render(h(salaryDetail.SalaryDetailBody, { slip, onOpenFile: noop, onRenewLink: noop, onToggleImage: noop, onZoom: noop, ...props }));
  const pdf = body();
  for (const text of [/Phiếu lương tháng 10\/2026/, /Đã phát hành/, /Thực lĩnh/, /11\.000\.000 ₫/, /Nguyễn Văn A/, /Mã NV: NV0001 • Phòng Kỹ thuật/, /Chức vụ: Kỹ thuật viên/, />NA</,
    /Phát hành: /, /Chi tiết các khoản lương/, /27 công/, /25 công/, /Các khoản thu nhập/, /Các khoản khác/, /Các khoản khấu trừ/, /Phụ cấp xăng xe/, /-1\.500\.000 ₫/,
    /Tổng thu nhập/, /12\.000\.000 ₫/, /Tổng khoản khác/, /Tổng khấu trừ/, /Thông tin thêm từ phiếu/, /Tạm ứng còn lại/, /1\.000\.000 ₫/, /2 ngày \(16 giờ\)/, /Ghi chú kế toán: Đã trừ tạm ứng kỳ 10\./,
    /Phiếu lương bản gốc/, /Tài liệu PDF chính thức từ kế toán/, />PDF</, />Xem file PDF</, /aria-label="Mở tệp phiếu lương gốc \(PDF\) bằng ứng dụng ngoài"/, /Thông tin bảo mật/]) assert.match(pdf, text);
  assert.doesNotMatch(pdf, /Xem file ảnh|Lấy liên kết mới/);
  const plain = body({ slip: { ...slip, totalOther: 0, totalDeduction: 0, items: slip.items.filter(i => i.group === 'INCOME'), remainingAdvance: 0, leaveDays: 0, leaveHours: 0, overtimeHours: 0, note: null } });
  assert.doesNotMatch(plain, /Tổng khoản khác|Tổng khấu trừ|Thông tin thêm từ phiếu/, 'zero totals and empty extras stay hidden');
  const noItems = body({ slip: { ...slip, items: [] } });
  assert.match(noItems, /Phiếu lương chi tiết đang được kế toán cập nhật/);
  assert.doesNotMatch(noItems, /Tổng thu nhập/);
  const image = { ...slip, salaryFileType: 'image/jpeg', salaryFileUrl: 'https://x/i.jpg' };
  const closed = body({ slip: image });
  assert.match(closed, />Xem file ảnh</);
  assert.match(closed, /aria-expanded="false"/);
  assert.match(closed, />Ảnh</);
  assert.match(closed, /aria-label="Mở ảnh phiếu lương gốc bằng ứng dụng ngoài"/);
  const open = body({ slip: image, showImage: true });
  assert.match(open, />Thu gọn ảnh</);
  assert.match(open, /aria-expanded="true"/);
  assert.match(open, /aria-label="Phóng to ảnh phiếu lương toàn màn hình"/);
  const expired = body({ slip: { ...image, salaryFileUrl: null, hasSalaryFile: true } });
  assert.match(expired, /Lấy liên kết mới/, 'unsigned / expired link has its own state (MP-076)');
  assert.doesNotMatch(expired, /Xem file ảnh/);
  assert.match(body({ linkBroken: true }), /Lấy liên kết mới/);
  assert.match(body({ slip: { ...slip, hasSalaryFile: false, salaryFileUrl: null, salaryFileType: null } }), /Phiếu điện tử/);
  assert.doesNotMatch(pdf, /điều chỉnh|adjust/i);
  assert.match(render(h(salaryDetail.default, { navigation: { goBack() {} }, route: { params: { slipId: 's10' } } })), /Đang tải chi tiết phiếu lương\.\.\./);

  const b = salaryDetail.salaryBreakdown({ items: slip.items });
  assert.deepEqual([b.totalIncome, b.totalOther, b.totalDeduction, b.net], [12000000, 500000, 1500000, 11000000], 'client sum only when the server sends none');
  assert.equal(salaryDetail.salaryBreakdown({ ...slip, netSalary: 9 }).net, 9, 'server net wins');

  // --- MP-069 viewer: gesture-handler pinch/pan/double-tap + buttons, not iOS-only ScrollView zoom.
  assert.equal(salaryDetail.stepZoom(1, 1), 1.5);
  assert.equal(salaryDetail.stepZoom(1.7, 1), 2);
  assert.equal(salaryDetail.stepZoom(4, 1), 4);
  assert.equal(salaryDetail.stepZoom(1.5, -1), 1);
  assert.equal(salaryDetail.stepZoom(1, -1), 1);
  assert.equal(salaryDetail.clampZoom(9), 4);
  assert.equal(salaryDetail.clampZoom(0.2), 1);
  const detailSrc = fs.readFileSync(path.join(__dirname, '../src/screens/SalaryDetailScreen.tsx'), 'utf8');
  assert.doesNotMatch(detailSrc, /maximumZoomScale/);
  assert.match(detailSrc, /Gesture\.Pinch\(\)/);
  assert.match(detailSrc, /onRequestClose=\{onClose\}/, 'Android back closes the viewer');
  assert.ok(salaryDetail.LINK_TTL_MS < 600000, 'renew signed link before the 600 s expiry');

  console.log('PASS: M-PAY — MIME file labels, error/offline ≠ empty, newest-only "MỚI", deep-link target, tab-root back, slip/timesheet bodies, viewer zoom');
})().catch(error => { console.error(error); process.exit(1); });
