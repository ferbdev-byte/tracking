// Kế toán (/accounting/*) — tài khoản kế toán thử nghiệm; Sổ quỹ (sửa đầu kỳ) và Kết nối ngân hàng dùng SUPER_ADMIN.
// Mọi biểu mẫu chỉ mở để chụp rồi Hủy/Đóng: không ghi tiền, không nhập sao kê, không tạo kết nối.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const nav = 'nav[aria-label="Kế toán"]';
const openEntries = async ({ click, wait }) => { await click(`${nav} >> text=Hồ sơ`); await wait(1500); };
const openEntry = (title) => async (h) => { await openEntries(h); await h.click(`tr:has-text("${title}") >> text=Mở hồ sơ`); await h.wait(2000); };
const vnMonth = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
const statementFile = () => {
  const file = path.join(os.tmpdir(), 'sao-ke-minh-hoa.csv');
  const d = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  fs.writeFileSync(file, `Ngày giao dịch,Mã tham chiếu,Nội dung,Ghi nợ,Ghi có,Số dư\n${d},FT26309001,CK thue xe cho vat tu Khu A,800000,,20900000\n${d},FT26309002,CK com trua doi thi cong,450000,,20450000\n`);
  return file;
};

module.exports = {
  area: 'accounting',
  shots: [
    // ── Tổng quan
    {
      file: '01-tong-quan.png', as: 'accountant', url: '/accounting', waitFor: 'text=Cần xử lý hôm nay',
      marks: [
        { at: nav, label: 'Các tab Kế toán', place: 'below' },
        { at: 'label:has-text("Kỳ tra cứu")', label: 'Chọn tháng', place: 'below' },
        { at: 'nav[aria-label="Nghiệp vụ kế toán"]', label: 'Nghiệp vụ', place: 'below' },
        { at: 'text=Cần xử lý hôm nay', label: 'Việc đang chờ bạn', place: 'right' },
        { at: 'button:has-text("Xem hướng dẫn bằng hình ảnh")', label: 'Hướng dẫn của tab này', place: 'left' },
      ],
    },
    {
      file: '02-viec-cho.png', as: 'accountant', url: '/accounting', waitFor: 'text=Chờ ghi nhận thu/chi',
      prepare: async ({ scroll }) => { await scroll('text=Chờ ghi nhận thu/chi'); },
      marks: [
        { at: 'text=Chờ ghi nhận thu/chi >> xpath=ancestor::section[1]', label: 'Một nhóm việc', place: 'inside' },
        { at: 'button:text-is("Ghi nhận")', label: 'Nút mở đúng hồ sơ', place: 'left' },
      ],
    },
    {
      file: '03-so-lieu.png', as: 'accountant', url: '/accounting', waitFor: 'text=Cần xử lý hôm nay',
      prepare: async ({ scroll }) => { await scroll('text=/Số liệu tổng hợp/'); },
      marks: [
        { at: 'text=/Số liệu tổng hợp/ >> xpath=ancestor::section[1]', label: 'Số ghi sổ trong kỳ', place: 'inside' },
      ],
    },
    // ── Cần xử lý
    {
      file: '04-can-xu-ly.png', as: 'accountant', url: '/accounting/worklist', waitFor: 'text=Chưa phân loại',
      marks: [
        { at: 'text=/^1\. Chưa phân loại/', label: 'Giao dịch chưa biết là gì', place: 'right' },
        { at: 'select >> nth=0', label: 'Chọn loại', place: 'below' },
        { at: 'button:text-is("Phân loại")', label: 'Phân loại', place: 'right' },
      ],
    },
    {
      file: '05-can-xu-ly-nhom.png', as: 'accountant', url: '/accounting/worklist', waitFor: 'text=Chưa phân loại',
      prepare: async ({ scroll }) => { await scroll('text=/Tiền co-founder cấp/'); },
      marks: [
        { at: 'text=/2. Đã phân loại, chưa ghi sổ/', label: 'Tạo hồ sơ hoặc khớp', place: 'right' },
        { at: 'text=/^Tiền co-founder cấp \\(/', label: 'Tiền cấp: không phải thu, chi', place: 'right' },
        { at: 'text=/Hồ sơ chuyển khoản chưa thấy trên ngân hàng/', label: 'Cần kiểm tra lại', place: 'right' },
      ],
    },
    // ── Sổ quỹ ACB
    {
      file: '06-so-quy.png', as: 'accountant', url: '/accounting/cashbook', waitFor: 'text=Số dư hệ thống cuối kỳ',
      marks: [
        { at: '.acct-metric:has-text("Số dư hệ thống cuối kỳ")', label: 'Số dư theo các khoản đã ghi', place: 'below' },
        { at: '.acct-metric:has-text("Số dư ACB gần nhất")', label: 'Số dư ACB kế toán đã nhập', place: 'below' },
        { at: '.acct-metric:has-text("Cần kiểm tra")', label: 'Khoản lệch / chưa nhập', place: 'below' },
        { at: 'button:has-text("Tuần này")', label: 'Chọn khoảng ngày', place: 'below' },
      ],
    },
    {
      file: '07-so-quy-bang.png', as: 'accountant', url: '/accounting/cashbook', waitFor: 'text=Số dư hệ thống cuối kỳ',
      prepare: async ({ scroll }) => { await scroll('table'); },
      marks: [
        { at: 'td:has-text("Chưa nhập số dư")', label: 'Chưa nhập số dư ACB', place: 'left', dx: -330 },
        { at: 'td:has-text("Lệch")', label: 'Lệch: cần kiểm tra', place: 'left', dx: -330 },
        { at: 'td:has(span:text-is("Khớp")) >> nth=0', label: 'Khớp', place: 'left', dx: -330 },
        { at: 'button:has-text("Xuất Excel đối chiếu")', label: 'Xuất Excel', place: 'left' },
      ],
    },
    {
      file: '08-ghi-nhan-chuyen-khoan.png', as: 'accountant', url: '/accounting', waitFor: 'text=Cần xử lý hôm nay',
      prepare: async (h) => {
        await openEntry('Chi phí vận chuyển thử E2E')(h);
        await h.click('button:has-text("Ghi nhận đã chi tiền")'); await h.wait(1800);
        await h.fill('label:has-text("Số dư ACB sau giao dịch") input', '20200000'); await h.wait(500);
        await h.scroll('text=Đọc từ ảnh biên lai');
      },
      marks: [
        { at: 'text=Đọc từ ảnh biên lai >> xpath=ancestor::*[contains(@class,"acct-card")][1]', label: 'Đọc từ ảnh chuyển khoản (tùy chọn)', place: 'inside-bottom' },
        { at: 'select:has(option:has-text("Tiền mặt"))', label: 'Chuyển khoản thủ công' },
        { at: 'label:has-text("Mã giao dịch") input', label: 'Mã giao dịch trên tin nhắn' },
        { at: 'label:has-text("Số dư ACB sau giao dịch")', label: 'Số dư ACB theo tin nhắn', place: 'right' },
      ],
    },
    {
      file: '09-so-du-dau-ky.png', as: 'superadmin', url: '/accounting/cashbook', waitFor: 'text=Số dư hệ thống cuối kỳ',
      prepare: async ({ click, wait }) => { await click('button:has-text("Sửa số dư đầu kỳ")'); await wait(800); },
      marks: [
        { at: 'text=Số dư đầu kỳ >> xpath=ancestor::section[1]', label: 'Chỉ SUPER_ADMIN: số dư ACB tại ngày đầu kỳ', place: 'inside-bottom' },
      ],
      cleanup: async ({ click }) => { await click('section:has-text("Số dư đầu kỳ") >> button:text-is("Hủy")'); },
    },
    // ── Dòng tiền
    {
      file: '10-dong-tien.png', as: 'accountant', url: '/accounting/cashflow', waitFor: 'text=Số liệu kỳ này',
      marks: [
        { at: 'text=Trạng thái đồng bộ ngân hàng >> xpath=ancestor::section[1]', label: 'Nguồn giao dịch', place: 'inside-bottom' },
        { at: 'text=Số liệu kỳ này >> xpath=ancestor::section[1]', label: 'Tiền vào, ra trong tháng', place: 'inside-bottom' },
      ],
    },
    {
      file: '11-dong-tien-so-du.png', as: 'accountant', url: '/accounting/cashflow', waitFor: 'text=Số liệu kỳ này',
      prepare: async ({ scroll }) => { await scroll('text=Chênh lệch và giao dịch thiếu'); },
      marks: [
        { at: 'text=Giao dịch chưa phân loại >> xpath=ancestor::*[self::a or self::button][1]', label: 'Mở Cần xử lý', place: 'below' },
        { at: 'text=Giao dịch chưa khớp >> xpath=ancestor::*[self::a or self::button][1]', label: 'Mở Đối soát', place: 'below' },
        { at: 'text=Số dư: ngân hàng và sổ là hai việc khác nhau >> xpath=ancestor::section[1]', label: 'Số dư ngân hàng ≠ số dư theo sổ', place: 'inside-bottom' },
      ],
    },
    {
      file: '12-dong-tien-cap.png', as: 'accountant', url: '/accounting/cashflow', waitFor: 'text=Số liệu kỳ này',
      prepare: async ({ scroll }) => { await scroll('text=Tiền cấp đã ghi nhận'); },
      marks: [
        { at: 'text=/Đề xuất ghép tiền cấp/ >> xpath=ancestor::section[1]', label: 'Gợi ý ghép: bạn xác nhận', place: 'inside-bottom' },
        { at: 'text=Tiền cấp đã ghi nhận >> xpath=ancestor::section[1]', label: 'Tiền co-founder đã cấp', place: 'inside-bottom' },
      ],
    },
    // ── Hồ sơ
    {
      file: '13-ho-so.png', as: 'accountant', url: '/accounting', waitFor: 'text=Cần xử lý hôm nay',
      prepare: openEntries,
      marks: [
        { at: 'nav[aria-label="Nghiệp vụ kế toán"]', label: 'Chọn nghiệp vụ', place: 'below' },
        { at: 'button:text-is("Lập hồ sơ")', label: 'Lập hồ sơ mới', place: 'left' },
        { at: 'button:has-text("Chờ thu / chi")', label: 'Lọc nhanh', place: 'below' },
        { at: 'text=Mở hồ sơ >> nth=0', label: 'Mở hồ sơ', place: 'left' },
      ],
    },
    {
      file: '14-lap-ho-so.png', as: 'accountant', url: '/accounting', waitFor: 'text=Cần xử lý hôm nay',
      prepare: async (h) => { await openEntries(h); await h.click('button:text-is("Lập hồ sơ")'); await h.wait(1500); },
      marks: [
        { at: 'text=1. Loại và đối tượng >> xpath=..', label: '4 bước', place: 'below' },
        { at: 'text=Đây là nghiệp vụ gì? >> xpath=following::select[1]', label: 'Thu tiền / Chi tiền …', place: 'below' },
        { at: 'text=/Người \/ đơn vị liên quan/ >> xpath=following::input[1]', label: 'Gõ để tìm đối tượng', place: 'below' },
        { at: 'button:has-text("Tiếp: Số tiền và ngày")', label: 'Tiếp', place: 'above' },
      ],
      cleanup: async ({ click }) => { await click('button:has-text("Hủy, đóng lại")'); },
    },
    {
      file: '15-chi-tiet-ho-so.png', as: 'accountant', url: '/accounting', waitFor: 'text=Cần xử lý hôm nay',
      prepare: openEntry('Chi phí vận chuyển thử E2E'),
      marks: [
        { at: 'text=Trạng thái hồ sơ >> xpath=ancestor::*[contains(@class,"acct-card") or contains(@class,"card")][1]', label: 'Số tiền và trạng thái', place: 'left' },
        { at: 'text=Bước tiếp theo (việc của bạn):', label: 'Việc phải làm tiếp', place: 'above' },
        { at: 'role=tablist >> nth=-1', label: 'Thông tin, chứng từ, tiền, điều chỉnh, lịch sử', place: 'above' },
        { at: 'button:has-text("Ghi nhận đã chi tiền")', label: 'Ghi nhận', place: 'above' },
      ],
    },
    // ── Đối soát
    {
      file: '16-doi-soat.png', as: 'accountant', url: '/accounting/bank', waitFor: 'text=Tìm đúng giao dịch', viewport: { width: 1440, height: 920 },
      marks: [
        { at: 'input[aria-label="Kỳ sao kê"]', label: 'Chọn tháng sao kê', place: 'below' },
        { at: 'input[aria-label="Tìm mã, người nhận, nội dung hoặc số tiền"]', label: 'Tìm giao dịch', place: 'below' },
        { at: 'button:has-text("Chưa khớp:")', label: 'Lọc theo trạng thái', place: 'below' },
        { at: 'button[aria-label="Đối soát giao dịch FT26309001"]', label: 'Đối soát từng dòng', place: 'left' },
        { at: 'button:has-text("Xuất Excel · mọi trang")', label: 'Xuất Excel', place: 'left' },
      ],
    },
    {
      file: '17-nhap-sao-ke.png', as: 'accountant', url: '/accounting/bank', waitFor: 'text=Tìm đúng giao dịch',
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
      file: '18-khop-giao-dich.png', as: 'accountant', url: '/accounting/bank', waitFor: 'text=Tìm đúng giao dịch',
      prepare: async ({ page, click, wait }) => {
        await click('button[aria-label="Đối soát giao dịch FT26309001"]'); await wait(2000);
      },
      marks: [
        { at: 'select[aria-label="Khoản thu chi"]', label: 'Chọn khoản đã ghi đúng số tiền', place: 'below' },
        { at: 'input[aria-label="Căn cứ đối soát"], textarea[aria-label="Căn cứ đối soát"]', label: 'Ghi căn cứ', place: 'above' },
        { at: 'button:has-text("Xác nhận khớp")', label: 'Xác nhận khớp', place: 'above' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    // ── Báo cáo
    {
      file: '19-bao-cao.png', as: 'accountant', url: '/accounting/cofounder', waitFor: 'text=1. Tổng tiền đã cấp cho kế toán',
      marks: [
        { at: 'text=1. Tổng tiền đã cấp cho kế toán >> xpath=ancestor::*[contains(@class,"card")][1]', label: 'Đã cấp', place: 'below' },
        { at: 'text=2. Tiền kế toán đã chi >> xpath=ancestor::*[contains(@class,"card")][1]', label: 'Đã chi', place: 'below' },
        { at: 'text=5. Tiền còn chưa quyết toán >> xpath=ancestor::*[contains(@class,"card")][1]', label: 'Chưa quyết toán', place: 'below' },
        { at: ':is(a,button):has-text("Xuất Excel giao dịch")', label: 'Xuất Excel', place: 'left' },
      ],
    },
    {
      file: '20-bao-cao-chi-tiet.png', as: 'accountant', url: '/accounting/cofounder', waitFor: 'text=1. Tổng tiền đã cấp cho kế toán',
      prepare: async ({ scroll }) => { await scroll('text=6. Sai lệch cần xử lý'); },
      marks: [
        { at: 'text=3a. Chi theo đối tượng', label: 'Chi cho ai', place: 'right' },
        { at: 'text=3b. Chi theo mục đích', label: 'Chi để làm gì', place: 'right' },
        { at: ':is(a,button):has-text("Phân loại ngay")', label: 'Phân loại khoản còn thiếu', place: 'right' },
        { at: 'text=6. Sai lệch cần xử lý', label: 'Sai lệch', place: 'right' },
      ],
    },
    // ── Thiết lập
    {
      file: '21-thiet-lap.png', as: 'accountant', url: '/accounting/accounts', waitFor: 'text=Quỹ tiền mặt văn phòng',
      marks: [
        { at: 'nav[aria-label="Mục Thiết lập"]', label: 'Tài khoản & quỹ / Kết nối tự động', place: 'below' },
        { at: 'text=Đọc trước khi thêm >> xpath=ancestor::*[contains(@class,"acct-card")][1]', label: 'Đọc trước khi thêm', place: 'inside-bottom' },
        { at: 'header >> button:has-text("Thêm tài khoản")', label: 'Thêm tài khoản', place: 'left' },
      ],
    },
    {
      file: '22-them-tai-khoan.png', as: 'accountant', url: '/accounting/accounts', waitFor: 'text=Quỹ tiền mặt văn phòng',
      prepare: async ({ click, wait }) => { await click('header >> button:has-text("Thêm tài khoản")'); await wait(1200); },
      marks: [
        { at: 'text=Tên gọi dễ nhớ >> xpath=following::input[1]', label: 'Tên gọi', place: 'below' },
        { at: 'text=4 số cuối tài khoản (tùy chọn) >> xpath=following::input[1]', label: 'Chỉ 4 số cuối', place: 'below' },
        { at: 'text=Số dư đầu kỳ (VND, tùy chọn) >> xpath=following::input[1]', label: 'Số dư đầu kỳ + ngày bắt đầu', place: 'below' },
        { at: 'button:has-text("Lưu tài khoản")', label: 'Lưu', place: 'left' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    // ── Kết nối ngân hàng tự động
    {
      file: '23-ket-noi.png', as: 'superadmin', url: '/accounting/accounts', waitFor: 'text=Quỹ tiền mặt văn phòng',
      prepare: async ({ scroll }) => { await scroll('#ket-noi'); },
      marks: [
        { at: '#ket-noi .acct-card >> nth=0', label: 'Quy tắc an toàn', place: 'inside-bottom' },
        { at: '#ket-noi button:has-text("Thêm kết nối")', label: 'Thêm kết nối (SUPER_ADMIN)', place: 'left' },
      ],
    },
    {
      file: '24-them-ket-noi.png', as: 'superadmin', url: '/accounting/accounts', waitFor: 'text=Quỹ tiền mặt văn phòng',
      prepare: async ({ click, wait, scroll }) => { await scroll('#ket-noi'); await click('#ket-noi button:has-text("Thêm kết nối")'); await wait(1200); },
      marks: [
        { at: 'text=Tài khoản (đã khai báo ở danh mục) >> xpath=following::select[1]', label: 'Tài khoản', place: 'below' },
        { at: 'text=Nhà cung cấp >> xpath=following::select[1]', label: 'Nhà cung cấp', place: 'below' },
        { at: 'text=Môi trường >> xpath=following::select[1]', label: 'Thử nghiệm / thật', place: 'below' },
        { at: 'button:has-text("Tạo (chưa kết nối)")', label: 'Tạo (chưa kết nối)', place: 'left' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
  ],
};
