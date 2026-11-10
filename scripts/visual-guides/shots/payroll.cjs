// Công & Lương (/timesheets, /payroll/[id]) — SUPER_ADMIN thử nghiệm, kỳ nháp tháng hiện tại (seed e2e + file Excel minh họa).
// Hộp phát hành / xóa chỉ mở để chụp rồi Hủy; không phát hành thật.
const os = require('node:os');
const path = require('node:path');
const { build } = require('../demo-timesheet.cjs');

const vn = () => new Date(Date.now() + 7 * 3600e3);
const excel = async () => build(path.join(os.tmpdir(), 'bang-cham-cong-minh-hoa.xlsx'), vn().getUTCMonth() + 1, vn().getUTCFullYear());
const PERIOD = '/payroll/e2e-payroll-cur';
const ready = 'text=Danh sách bảng công nhân viên';
const openImport = async ({ click, wait }) => { await click('button:has-text("Bắt đầu · Tải Excel chấm công")'); await wait(1200); };

module.exports = {
  area: 'payroll',
  shots: [
    // ── Kiểm tra chấm công
    {
      file: '01-kiem-tra-cham-cong.png', url: '/timesheets?tab=month', waitFor: 'text=Xem từng ngày',
      prepare: async ({ scroll }) => { await scroll('text=Xem từng ngày >> nth=0'); },
      marks: [
        { at: 'input[aria-label="Kỳ làm việc"]', label: 'Chọn tháng', place: 'below' },
        { at: 'button:has-text("Tổng hợp nhân viên") >> xpath=..', label: 'Ba cách xem', place: 'above' },
        { at: 'input[placeholder^="Tên, mã NV"]', label: 'Tìm nhân viên', place: 'below' },
        { at: 'button:has-text("Xuất công hệ thống toàn kỳ")', label: 'Xuất Excel', place: 'right' },
        { at: 'text=Xem từng ngày >> nth=0', label: 'Xem từng ngày', place: 'left' },
      ],
    },
    {
      file: '02-tung-ngay.png', url: '/timesheets?tab=month', waitFor: 'text=Xem từng ngày',
      prepare: async ({ click, wait }) => { await click('tr:has-text("Nguyễn Văn An") >> text=Xem từng ngày'); await wait(1500); },
      marks: [
        { at: 'text=Đơn vị trong ô: giờ làm · Bấm ô để xem chi tiết', label: 'Số trong ô = giờ làm', place: 'right' },
        { at: 'tr:has-text("Nguyễn Văn An") >> td >> nth=2', label: 'Bấm ô để xem ngày đó', place: 'below' },
        { at: 'text=/— Chưa có ghi nhận/', label: 'Ý nghĩa ký hiệu', place: 'above' },
      ],
    },
    {
      file: '03-can-xac-nhan.png', url: '/timesheets?tab=month', waitFor: 'text=Xem từng ngày',
      prepare: async ({ click, wait, scroll }) => { await click('button:has-text("Cần xác nhận (")'); await wait(1500); await scroll('text=/giờ ghi nhận/ >> nth=0'); },
      marks: [
        { at: 'button:has-text("Cần xác nhận (")', label: 'Cần xác nhận', place: 'below' },
        { at: 'text=/giờ ghi nhận/ >> nth=0', label: 'Bấm dòng để xem bằng chứng', place: 'right' },
        { at: 'button:has-text("Tra cứu ca / số lần check-in từng ngày")', label: 'Tra cứu ca từng ngày', place: 'left' },
      ],
    },
    {
      file: '04-bang-chung-ngay.png', url: '/timesheets?tab=month', waitFor: 'text=Xem từng ngày',
      prepare: async ({ click, wait, waitFor }) => { await click('button:has-text("Cần xác nhận (")'); await wait(1200); await click('text=/giờ ghi nhận/ >> nth=0'); await waitFor('text=Chỉ xem bằng chứng.'); await wait(1800); },
      marks: [
        { at: 'text=Cần kiểm tra >> nth=-1 >> xpath=..', label: 'Lý do cần xác nhận', place: 'left' },
        { at: 'text=Chỉ xem bằng chứng.', label: 'Chỉ để xem', place: 'below' },
        { at: ':is(a,button):has-text("Xem lộ trình & check-in ngày này")', label: 'Xem lộ trình ngày này', place: 'above' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    // ── Lập & gửi lương
    {
      file: '05-lap-gui-luong.png', url: '/timesheets?tab=payroll', waitFor: 'table >> text=Tiếp tục lập lương',
      marks: [
        { at: 'button:has-text("Bắt đầu · Tải Excel chấm công")', label: 'Nhập Excel đã duyệt', place: 'below' },
        { at: 'summary:has-text("Thêm")', label: 'Hồ sơ lương, kỳ trống', place: 'left' },
        { at: 'table >> text=Tiếp tục lập lương', label: 'Mở kỳ đang lập', place: 'left' },
      ],
    },
    {
      file: '06-chon-file.png', url: '/timesheets?tab=payroll', waitFor: 'table >> text=Tiếp tục lập lương',
      prepare: openImport,
      marks: [{ at: 'text=Kéo thả file bảng chấm công vào đây >> xpath=ancestor::*[contains(@class,"border-dashed") or contains(@class,"dashed")][1]', label: 'Bấm hoặc kéo file .xlsx vào đây', place: 'inside' }],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    {
      file: '07-doi-chieu.png', url: '/timesheets?tab=payroll', waitFor: 'table >> text=Tiếp tục lập lương', viewport: { width: 1440, height: 900 },
      prepare: async (h) => { await openImport(h); await h.page.locator('input[type=file]').first().setInputFiles(await excel()); await h.wait(2500); },
      marks: [
        { at: 'text=Áp dụng cho kỳ: >> xpath=..', label: 'Đúng tháng, năm', place: 'below' },
        { at: 'button:has-text("Không khớp (")', label: 'Xem dòng không khớp', place: 'below' },
        { at: 'tr:has-text("Không tìm thấy")', label: 'Dòng này sẽ không được nhập', place: 'above' },
        { at: 'button:has-text("Áp dụng vào bảng công")', label: 'Áp dụng', place: 'above' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    // ── Chi tiết kỳ lương
    {
      // cao 1040: thanh "Kỳ lương này đang ở bước nào" đẩy danh sách nhân viên xuống dưới 800
      file: '08-chi-tiet-ky.png', url: PERIOD, waitFor: ready, viewport: { width: 1280, height: 1040 },
      marks: [
        { at: 'button:has-text("Hồ sơ lương")', label: 'Mức lương tháng', place: 'below' },
        { at: 'button:has-text("Đính kèm phiếu lương")', label: 'File phiếu lương', place: 'below' },
        { at: 'button:has-text("Phát hành bảng công")', label: 'Phát hành công', place: 'below' },
        { at: 'button:has-text("Phát hành phiếu lương")', label: 'Phát hành phiếu', place: 'above' },
        { at: 'button:has-text("Nhập bảng chấm công")', label: 'Nhập lại Excel', place: 'left' },
      ],
    },
    {
      file: '09-ho-so-luong.png', url: PERIOD, waitFor: ready, viewport: { width: 1440, height: 900 },
      prepare: async ({ click, wait }) => { await click('button:has-text("Hồ sơ lương")'); await wait(1500); },
      marks: [
        { at: 'input[placeholder*="mã NV, phòng ban"] >> nth=-1', label: 'Tìm nhân viên', place: 'below' },
        { at: 'text=/Chỉ hiện chưa có hồ sơ/', label: 'Người chưa có mức lương', place: 'below' },
        { at: 'tr:has-text("Nguyễn Văn An") >> input >> nth=0', label: 'Gõ số tiền tháng', place: 'below' },
        { at: 'button:has-text("Lưu thay đổi") >> nth=-1', label: 'Lưu', place: 'above' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    {
      file: '10-sua-khoan.png', url: PERIOD, waitFor: ready,
      prepare: async ({ click, wait }) => { await click('tr:has-text("Nguyễn Văn An") >> button:has-text("Xem & Sửa khoản")'); await wait(1500); },
      marks: [
        { at: 'text=Thực lĩnh (Net) >> xpath=..', label: 'Thực lĩnh', place: 'below' },
        { at: 'role=dialog >> button:has-text("Sửa") >> nth=0', label: 'Sửa từng khoản', place: 'left' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    {
      file: '11-dinh-kem.png', url: PERIOD, waitFor: ready,
      prepare: async ({ click, wait }) => { await click('button:has-text("Đính kèm phiếu lương")'); await wait(1200); },
      marks: [
        { at: 'text=Nhấn để chọn file phiếu lương hoặc kéo thả vào đây', label: 'Chọn nhiều file PDF/ảnh', place: 'below' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    {
      file: '12-phat-hanh-cong.png', url: PERIOD, waitFor: ready,
      prepare: async ({ click, wait }) => { await click('button:has-text("Phát hành bảng công")'); await wait(1000); },
      marks: [
        { at: 'button:has-text("Xác nhận phát hành")', label: 'Xác nhận', place: 'above' },
        { at: 'button:has-text("Hủy bỏ")', label: 'Hủy', place: 'above' },
      ],
      cleanup: async ({ click }) => { await click('button:has-text("Hủy bỏ")'); },
    },
    {
      file: '13-phat-hanh-phieu.png', url: PERIOD, waitFor: ready,
      prepare: async ({ click, wait }) => { await click('button:has-text("Phát hành phiếu lương")'); await wait(1000); },
      marks: [
        { at: 'text=Số phiếu sẵn sàng phát hành: >> xpath=..', label: 'Số phiếu sẽ gửi', place: 'above' },
        { at: 'button:has-text("Hủy bỏ")', label: 'Hủy nếu chưa chắc', place: 'above' },
      ],
      cleanup: async ({ click }) => { await click('button:has-text("Hủy bỏ")'); },
    },
    {
      file: '14-dieu-chinh.png', url: PERIOD, waitFor: ready,
      prepare: async ({ scroll }) => { await scroll('text=Lịch sử thay đổi trạng thái kỳ công'); },
      marks: [
        { at: 'text=Điều chỉnh lương >> nth=0', label: 'Điều chỉnh phiếu đã phát hành', place: 'right' },
        { at: 'button:has-text("Lập yêu cầu điều chỉnh")', label: 'Lập yêu cầu', place: 'left' },
        { at: 'button:has-text("Chờ duyệt (")', label: 'Lọc theo trạng thái', place: 'below' },
      ],
    },
  ],
};
