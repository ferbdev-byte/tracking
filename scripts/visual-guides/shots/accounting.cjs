// Kế toán (/accounting/*), giao diện 07/11/2026 (cột mục màu bên trái). Việc hằng ngày (Hôm nay, Thu chi) chụp bằng tài khoản
// kế toán thử nghiệm; các trang chỉ SUPER_ADMIN vào được từ 06/11/2026 (Tiền công ty, Thiết lập) chụp bằng SUPER_ADMIN thử nghiệm.
// Mọi biểu mẫu chỉ mở để chụp rồi Hủy/Đóng: không ghi tiền, không nhập sao kê, không tạo kết nối.
// Dữ liệu: seed e2e + scripts/visual-guides/demo-accounting.cjs.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const nav = 'nav[aria-label="Kế toán"]';
const today = 'section[aria-label="Việc chính hôm nay"]';
const UNPAID = 'Chi phí vận chuyển vật tư đợt 2'; // đã ghi nhận, chưa ghi tiền (demo-accounting.cjs)
const WIDE = { width: 1600, height: 900 }; // cột mục Kế toán chiếm 250 px: ở 1280–1440 thẻ số của Sổ quỹ và Tổng quan bị xuống dòng
/** Cuộn để phần tử nằm ngay dưới thanh tiêu đề (scrollIntoViewIfNeeded đặt nó giữa màn, dễ lộ phần trên bị cắt dở). */
const toTop = async ({ page, wait }, sel, gap = 96) => {
  const box = await page.locator(sel).first().boundingBox();
  await page.mouse.move(860, 420);
  await page.mouse.wheel(0, box.y - gap);
  await wait(400);
};
const openCash = async ({ click, wait }) => { await click(`${nav} >> text=Thu chi`); await wait(1500); };
const openEntry = async (h) => { await openCash(h); await h.click(`button[aria-label$=": ${UNPAID}"]`); await h.wait(2000); };
const openPay = async (h) => { await openEntry(h); await h.click('role=dialog >> .calm-drawer-footer >> button:has-text("Ghi đã chi")'); await h.wait(1800); };
const openAdvanced = async ({ click, wait, scroll }) => { await click('summary:has-text("Nâng cao: quản trị kết nối ngân hàng")'); await wait(1000); await scroll('#ket-noi'); };
const statementFile = () => {
  const file = path.join(os.tmpdir(), 'sao-ke-minh-hoa.csv');
  const d = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  // hai dòng CHƯA có trong sao kê minh họa đã nhập (demo-accounting.cjs), để bước Xem trước báo "2 dòng mới"; chỉ xem trước, không lưu
  fs.writeFileSync(file, `Ngày giao dịch,Mã tham chiếu,Nội dung,Ghi nợ,Ghi có,Số dư\n${d},FT26310001,CK mua van phong pham,320000,,20130000\n${d},FT26310002,Khach Hoa Binh chuyen tien dot 2,,3000000,23130000\n`);
  return file;
};

module.exports = {
  area: 'accounting',
  shots: [
    // ── Hôm nay
    {
      file: '01-tong-quan.png', as: 'accountant', url: '/accounting', waitFor: today,
      marks: [
        { at: nav, label: 'Các mục Kế toán', place: 'below' },
        { at: today, label: 'Việc chính hôm nay: bấm ô để mở', place: 'inside-bottom', dx: 240 },
        { at: 'input[placeholder^="Ví dụ: chi 350k"]', label: 'Ghi nhanh bằng một câu', dx: 430 },
        { at: 'a:has-text("Xem video hướng dẫn")', label: 'Video của trang này', place: 'left' },
      ],
    },
    {
      file: '02-viec-cho.png', as: 'accountant', url: '/accounting', waitFor: today,
      prepare: async ({ scroll }) => { await scroll('.acct-todo'); },
      marks: [
        { at: '.acct-todo-row >> nth=0', label: 'Một việc đang chờ', place: 'above', dx: 150 },
        { at: '.acct-todo-row >> nth=0 >> button', label: 'Mở đúng hồ sơ', place: 'left' },
      ],
    },
    {
      file: '03-so-lieu.png', as: 'accountant', url: '/accounting', waitFor: today,
      prepare: async ({ scroll }) => { await scroll('#money-h'); },
      marks: [
        { at: 'section[aria-labelledby="money-h"]', label: 'Số theo sổ', place: 'inside-bottom', dx: 420, dy: -60 },
      ],
    },
    // ── Tiền công ty › Sao kê cần xử lý
    {
      file: '04-can-xu-ly.png', as: 'superadmin', url: '/accounting/worklist', waitFor: 'text=Chưa phân loại',
      prepare: async ({ scroll }) => { await scroll('text=/^1\\. Chưa phân loại/'); },
      marks: [
        { at: 'text=/^1\\. Chưa phân loại/', label: 'Giao dịch chưa biết là gì', place: 'right' },
        { at: 'select[aria-label="Loại giao dịch"] >> nth=0', label: 'Chọn loại', place: 'below', dx: 410 },
        { at: 'button:text-is("Phân loại") >> nth=0', label: 'Phân loại', place: 'right' },
      ],
    },
    {
      file: '05-can-xu-ly-nhom.png', as: 'superadmin', url: '/accounting/worklist', waitFor: 'text=Chưa phân loại',
      prepare: async ({ scroll }) => { await scroll('text=/^Tiền nhận từ người cấp tiền \\(/'); },
      marks: [
        { at: 'text=/2. Đã phân loại, chưa ghi sổ/', label: 'Tạo hồ sơ hoặc khớp', place: 'right' },
        { at: 'text=/^Tiền nhận từ người cấp tiền \\(/', label: 'Tiền cấp', place: 'right' },
        { at: 'text=/Hồ sơ chuyển khoản chưa thấy trên ngân hàng/', label: 'Cần kiểm tra lại', place: 'right' },
      ],
    },
    // ── Tiền công ty › Sổ quỹ ACB (cũ)
    {
      file: '06-so-quy.png', as: 'superadmin', url: '/accounting/cashbook', waitFor: 'text=Số dư hệ thống cuối kỳ', viewport: WIDE,
      marks: [
        { at: '.acct-metric:has-text("Số dư hệ thống cuối kỳ")', label: 'Số dư theo các khoản đã ghi', place: 'below' },
        { at: '.acct-metric:has-text("Số dư ACB gần nhất")', label: 'Số dư ACB kế toán đã nhập', place: 'below' },
        { at: '.acct-metric:has-text("Cần kiểm tra")', label: 'Khoản lệch / chưa nhập', place: 'below' },
        { at: 'button:has-text("Tuần này")', label: 'Chọn khoảng ngày', place: 'right', dx: 370 },
      ],
    },
    {
      file: '07-so-quy-bang.png', as: 'superadmin', url: '/accounting/cashbook', waitFor: 'text=Số dư hệ thống cuối kỳ', viewport: WIDE,
      prepare: async (h) => { await toTop(h, 'section[aria-label="Khoảng ngày"]'); },
      // ba ô đầu không gắn nhãn: chữ trong ô đã nói rõ, nhãn sẽ che tên hồ sơ
      marks: [
        { at: 'td:has-text("Chưa nhập số dư")', scroll: false },
        { at: 'td:has-text("Lệch")' },
        { at: 'td:has(span:text-is("Khớp")) >> nth=0' },
        { at: 'button:has-text("Xuất Excel đối chiếu")', label: 'Xuất Excel', place: 'right' },
      ],
    },
    {
      file: '08-ghi-nhan-chuyen-khoan.png', as: 'accountant', url: '/accounting', waitFor: today,
      prepare: async (h) => {
        await openPay(h);
        await h.fill('role=dialog >> label:has-text("Số dư ACB sau giao dịch") input', '20200000'); await h.wait(500);
      },
      marks: [
        { at: 'role=dialog >> .acct-card:has-text("Đọc từ ảnh biên lai")', label: 'Đọc từ ảnh chuyển khoản (tùy chọn)', place: 'right' },
        { at: 'role=dialog >> select:has(option:has-text("Tiền mặt"))', label: 'Chuyển khoản thủ công', dx: 190 },
        { at: 'role=dialog >> label:has-text("Số phiếu / mã giao dịch") input', label: 'Mã giao dịch trên tin nhắn', place: 'below' },
        { at: 'role=dialog >> label:has-text("Số dư ACB sau giao dịch")', label: 'Số dư ACB theo tin nhắn', place: 'right' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    {
      file: '09-so-du-dau-ky.png', as: 'superadmin', url: '/accounting/cashbook', waitFor: 'text=Số dư hệ thống cuối kỳ',
      prepare: async ({ click, wait }) => { await click('button:has-text("Sửa số dư đầu kỳ")'); await wait(800); },
      marks: [
        { at: 'text=Số dư đầu kỳ >> xpath=ancestor::section[1]', label: 'Chỉ SUPER_ADMIN đặt số dư đầu kỳ', place: 'inside', dx: 400 },
      ],
      cleanup: async ({ click }) => { await click('section:has-text("Số dư đầu kỳ") >> button:text-is("Hủy")'); },
    },
    // ── Tiền công ty › Chi tiết tiền & tiền cấp
    {
      file: '10-dong-tien.png', as: 'superadmin', url: '/accounting/cashflow', waitFor: 'text=Tiền đi từ đâu đến đâu', viewport: { width: 1280, height: 1020 },
      marks: [
        { at: 'button:has-text("Từ ngày chuyển đổi") >> xpath=..', label: 'Chọn khoảng xem', place: 'above' },
        { at: '#money-status >> xpath=ancestor::section[1]', label: 'Dữ liệu đã đủ chưa', place: 'inside-bottom', dx: 420 },
        { at: 'section[aria-label="Sơ đồ dòng tiền"]', label: 'Tiền đi từ đâu đến đâu', place: 'inside-bottom', dx: 420 },
      ],
    },
    {
      file: '11-dong-tien-so-du.png', as: 'superadmin', url: '/accounting/cashflow', waitFor: 'text=Tiền đi từ đâu đến đâu',
      prepare: async ({ scroll }) => { await scroll('#money-tx'); },
      marks: [
        { at: '#money-check >> xpath=ancestor::section[1]', label: 'Số dư ngân hàng = tiền công ty + tiền riêng', place: 'inside', dx: 190 },
        { at: '#money-check >> xpath=ancestor::section[1] >> a:has-text("Phân loại ngay")', label: 'Mở Sao kê cần xử lý', place: 'below' },
        { at: '#money-tx >> xpath=ancestor::section[1]', label: 'Giao dịch đã ghép hồ sơ chưa', place: 'inside-bottom', dx: 380 },
      ],
    },
    {
      file: '12-dong-tien-cap.png', as: 'superadmin', url: '/accounting/cashflow', waitFor: 'text=Tiền đi từ đâu đến đâu',
      prepare: async ({ scroll }) => { await scroll('text=Lịch sử tiền cấp'); },
      marks: [
        { at: '#tien-cap', label: 'Gợi ý ghép: bạn xác nhận', place: 'inside-bottom', dx: 380 },
        { at: 'text=Lịch sử tiền cấp >> xpath=ancestor::section[1]', label: 'Tiền cấp đã ghi nhận', place: 'inside-bottom', dx: 380 },
      ],
    },
    // ── Thu chi
    {
      file: '13-ho-so.png', as: 'accountant', url: '/accounting', waitFor: today,
      prepare: async (h) => { await openCash(h); await h.scroll('table.acct-table tbody tr >> nth=0'); },
      marks: [
        { at: 'input[type="month"]', label: 'Chọn tháng', place: 'above' },
        { at: 'input[aria-label="Tìm hồ sơ kế toán"]', label: 'Tìm người, nội dung', place: 'above' },
        { at: '[aria-label="Lọc theo trạng thái"]', label: 'Lọc nhanh', place: 'above', dx: 480 },
        { at: `button[aria-label$=": ${UNPAID}"]`, label: 'Ghi tiền hoặc mở hồ sơ', place: 'below', dx: -110 },
      ],
    },
    {
      file: '14-lap-ho-so.png', as: 'accountant', url: '/accounting', waitFor: today, viewport: { width: 1280, height: 1040 },
      prepare: async (h) => { await openCash(h); await h.click('header >> button:has-text("Ghi khoản chi")'); await h.wait(1500); },
      marks: [
        { at: 'role=dialog >> [aria-label="Loại khoản"]', label: 'Khoản chi / Khoản thu', place: 'right' },
        { at: 'role=dialog >> input[placeholder="Ví dụ: Hòa Phát"]', label: 'Gõ tên rồi chọn bên dưới', place: 'right' },
        { at: 'role=dialog >> input[placeholder="Ví dụ: 1.500.000"]', label: 'Số tiền', place: 'right' },
        { at: 'role=dialog >> fieldset:has-text("Đã chi tiền chưa?")', label: 'Tiền đã đi chưa?', place: 'right' },
        { at: 'role=dialog >> button[type="submit"]:has-text("Ghi khoản chi")', label: 'Ghi', place: 'left' },
      ],
      cleanup: async ({ click }) => { await click('role=dialog >> button:text-is("Hủy")'); },
    },
    {
      file: '15-chi-tiet-ho-so.png', as: 'accountant', url: '/accounting', waitFor: today,
      prepare: openEntry,
      marks: [
        { at: 'role=dialog >> .acct-metrics', label: 'Trạng thái, giá trị, đã chi, còn phải chi', place: 'inside-bottom', dx: 250, dy: -30 },
        { at: 'role=dialog >> .acct-info', label: 'Việc phải làm tiếp', place: 'below', dx: 150 },
        { at: 'role=dialog >> role=tablist', label: 'Thông tin, chứng từ, tiền, điều chỉnh, lịch sử', place: 'below', dx: 280 },
        { at: 'role=dialog >> .calm-drawer-footer >> button:has-text("Ghi đã chi")', label: 'Ghi tiền đã chi', place: 'above' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    // ── Tiền công ty › Nhập sao kê & đối soát
    {
      // 1920: bảng sao kê cần khoảng 1170 px; màn hẹp hơn phải kéo ngang mới thấy cột Thao tác
      file: '16-doi-soat.png', as: 'superadmin', url: '/accounting/bank', waitFor: 'text=Tìm đúng giao dịch', viewport: { width: 1920, height: 1080 },
      marks: [
        { at: 'input[aria-label="Kỳ sao kê"]', label: 'Chọn tháng sao kê', place: 'below' },
        { at: 'input[aria-label="Tìm mã, người nhận, nội dung hoặc số tiền"]', label: 'Tìm giao dịch', place: 'above', dx: 300 },
        { at: '[aria-label="Trạng thái đối soát"][role="group"]', label: 'Lọc theo trạng thái', place: 'right', dx: 90 },
        { at: 'button[aria-label="Đối soát giao dịch FT26309001"]', label: 'Đối soát từng dòng', place: 'above', dx: -120 },
        { at: 'button:has-text("Xuất Excel · mọi trang")', label: 'Xuất Excel', place: 'above' },
      ],
    },
    {
      file: '17-nhap-sao-ke.png', as: 'superadmin', url: '/accounting/bank', waitFor: 'text=Tìm đúng giao dịch',
      prepare: async ({ page, click, wait }) => {
        await click('header >> button:has-text("Nhập sao kê")'); await wait(1200);
        const sel = page.locator('select[aria-label="Tài khoản của sao kê"]');
        const values = await sel.locator('option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean));
        if (values.length) await sel.selectOption(values[values.length - 1]);
        await page.locator('input[aria-label="Chọn tệp sao kê"]').setInputFiles(statementFile()); await wait(2500);
      },
      marks: [
        { at: 'select[aria-label="Tài khoản của sao kê"]', label: 'Chọn đúng tài khoản', place: 'below' },
        { at: 'input[aria-label="Chọn tệp sao kê"]', label: 'Chọn tệp .xlsx / .csv', place: 'below' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    {
      file: '18-khop-giao-dich.png', as: 'superadmin', url: '/accounting/bank', waitFor: 'text=Tìm đúng giao dịch',
      prepare: async ({ click, wait }) => { await click('button[aria-label="Đối soát giao dịch FT26309001"]'); await wait(2000); },
      marks: [
        { at: 'select[aria-label="Khoản thu chi"]', label: 'Chọn khoản đã ghi đúng số tiền', place: 'below', dx: 240 },
        { at: 'input[aria-label="Căn cứ đối soát"], textarea[aria-label="Căn cứ đối soát"]', label: 'Ghi căn cứ', place: 'above', dx: 100, dy: 4 },
        { at: 'button:has-text("Xác nhận khớp")', label: 'Xác nhận khớp', place: 'above' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    // ── Tiền công ty › Tổng quan (báo cáo tiền cấp)
    {
      file: '19-bao-cao.png', as: 'superadmin', url: '/accounting/cofounder', waitFor: 'text=1. Tổng tiền đã cấp cho kế toán', viewport: WIDE,
      marks: [
        { at: 'text=1. Tổng tiền đã cấp cho kế toán >> xpath=ancestor::*[contains(@class,"card")][1]', label: 'Đã cấp', place: 'below' },
        { at: 'text=2. Tiền kế toán đã chi >> xpath=ancestor::*[contains(@class,"card")][1]', label: 'Đã chi', place: 'below' },
        { at: 'text=Tiền tạm ứng chưa quyết toán và chi phí cuối cùng >> xpath=ancestor::*[contains(@class,"card")][1]', label: 'Chưa quyết toán', place: 'below' },
        { at: ':is(a,button):has-text("Xuất Excel giao dịch")', label: 'Xuất Excel', place: 'above', dx: 330 },
      ],
    },
    {
      file: '20-bao-cao-chi-tiet.png', as: 'superadmin', url: '/accounting/cofounder', waitFor: 'text=1. Tổng tiền đã cấp cho kế toán', viewport: WIDE,
      prepare: async (h) => { await toTop(h, 'text=3a. Chi theo đối tượng >> xpath=ancestor::section[1]'); },
      marks: [
        { at: 'text=3a. Chi theo đối tượng >> xpath=ancestor::section[1]', label: 'Chi cho ai', place: 'inside-bottom', dx: 230 },
        { at: 'text=3b. Chi theo mục đích >> xpath=ancestor::section[1]', label: 'Chi để làm gì', place: 'inside-bottom', dx: 230 },
        { at: ':is(a,button):has-text("Phân loại ngay")', label: 'Phân loại khoản còn thiếu', place: 'right' },
        { at: 'text=6. Sai lệch cần xử lý >> xpath=ancestor::section[1]', label: 'Sai lệch', place: 'inside-bottom', dx: 260 },
      ],
    },
    // ── Thiết lập
    {
      file: '21-thiet-lap.png', as: 'superadmin', url: '/accounting/accounts', waitFor: 'text=Quỹ tiền mặt văn phòng',
      marks: [
        { at: 'nav[aria-label="Mục Thiết lập"]', label: 'Các phần của trang Thiết lập', place: 'inside-bottom', dx: 280 },
        { at: 'text=Đọc trước khi thêm >> xpath=ancestor::*[contains(@class,"acct-card")][1]', label: 'Đọc trước khi thêm', place: 'inside', dx: 430, dy: 12 },
        { at: 'header >> button:has-text("Thêm tài khoản")', label: 'Thêm tài khoản', place: 'right' },
      ],
    },
    {
      file: '22-them-tai-khoan.png', as: 'superadmin', url: '/accounting/accounts', waitFor: 'text=Quỹ tiền mặt văn phòng', viewport: { width: 1280, height: 1000 },
      prepare: async ({ click, wait }) => { await click('header >> button:has-text("Thêm tài khoản")'); await wait(1200); },
      // các ô trong ngăn không gắn nhãn: biểu mẫu hai cột sát nhau, nhãn sẽ che tên ô và dòng gợi ý bên dưới
      marks: [
        { at: 'text=Tên gọi dễ nhớ >> xpath=following::input[1]' },
        { at: 'text=4 số cuối tài khoản (tùy chọn) >> xpath=following::input[1]' },
        { at: 'text=Số dư đầu ngày D (VND, tùy chọn) >> xpath=following::input[1]' },
        { at: 'button:has-text("Lưu tài khoản")', label: 'Lưu', place: 'left' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    // ── Thiết lập › Kết nối (nâng cao): kết nối ngân hàng tự động
    {
      file: '23-ket-noi.png', as: 'superadmin', url: '/accounting/accounts', waitFor: 'text=Quỹ tiền mặt văn phòng',
      prepare: openAdvanced,
      marks: [
        { at: '#ket-noi .acct-card >> nth=0', label: 'Quy tắc an toàn', place: 'inside-bottom' },
        { at: '#ket-noi button:has-text("Thêm kết nối")', label: 'Thêm kết nối (SUPER_ADMIN)', place: 'right' },
      ],
    },
    {
      file: '24-them-ket-noi.png', as: 'superadmin', url: '/accounting/accounts', waitFor: 'text=Quỹ tiền mặt văn phòng',
      prepare: async (h) => { await openAdvanced(h); await h.click('#ket-noi button:has-text("Thêm kết nối")'); await h.wait(1200); },
      marks: [
        // <label> bọc luôn ô chọn của nó: không dùng following::select (sẽ đánh dấu nhầm sang ô kế bên).
        // Không gắn nhãn cho ba ô này: nhãn sẽ che tên ô ở hàng dưới.
        { at: 'role=dialog >> label:has-text("Tài khoản (đã khai báo ở danh mục)") >> select' },
        { at: 'role=dialog >> label:has-text("Nhà cung cấp") >> select' },
        { at: 'role=dialog >> label:has-text("Môi trường") >> select' },
        { at: 'button:has-text("Tạo (chưa kết nối)")', label: 'Tạo (chưa kết nối)', place: 'left' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
  ],
};
