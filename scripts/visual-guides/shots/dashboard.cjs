// Bảng điều khiển (/) — SUPER_ADMIN thử nghiệm. Dữ liệu hôm nay từ demo-data.cjs.
const panel = 'section[aria-label="Danh sách nhân viên"]';
module.exports = {
  area: 'dashboard',
  shots: [
    {
      file: '01-tong-quan.png', url: '/', waitFor: `${panel} >> text=Nguyễn Văn An`,
      marks: [
        { at: '[aria-label="Chỉ số theo dõi"]', label: 'Bốn thẻ số: bấm một thẻ để lọc danh sách', place: 'below' },
        { at: panel, label: 'Danh sách nhân viên', place: 'inside-bottom' },
        { at: 'section[aria-label="Bản đồ trực tiếp"]', label: 'Bản đồ trực tiếp', place: 'inside-bottom' },
        { at: 'button:has-text("Xem hướng dẫn bằng hình ảnh")', label: 'Mở lại hướng dẫn này', place: 'left' },
      ],
    },
    {
      file: '02-tim-loc.png', url: '/', waitFor: `${panel} >> text=Nguyễn Văn An`,
      marks: [
        { at: `${panel} [role="tablist"]`, label: 'Chọn cách xem' },
        { at: `${panel} input[placeholder^="Tìm theo tên"]`, label: 'Gõ tên hoặc mã NV' , place: 'right'},
        { at: `${panel} select >> nth=0`, label: 'Lọc theo điểm', place: 'below' },
        { at: `${panel} select >> nth=1`, label: 'Lọc theo trạng thái', place: 'below' },
        { at: '[aria-label="Làm mới dữ liệu"]', label: 'Làm mới', place: 'left' },
      ],
    },
    {
      file: '03-ban-do.png', url: '/', waitFor: `${panel} >> text=Nguyễn Văn An`,
      clip: { at: 'section[aria-label="Bản đồ trực tiếp"]', pad: 8 },
      marks: [
        { at: 'section[aria-label="Bản đồ trực tiếp"] >> text=Vệ tinh', label: 'Đổi kiểu bản đồ', place: 'below' },
        { at: 'section[aria-label="Bản đồ trực tiếp"] >> text=Về Công ty', label: 'Quay về công ty', place: 'below' },
      ],
    },
    {
      file: '04-chi-tiet-nhan-vien.png', url: '/', waitFor: `${panel} >> text=Nguyễn Văn An`,
      prepare: async ({ click, wait }) => { await click(`${panel} >> text=Nguyễn Văn An`); await wait(1800); },
      marks: [
        { at: `${panel} button:has-text("Nguyễn Văn An")`, label: 'Bấm tên nhân viên', place: 'below' },
        { at: 'text=Ca làm việc hôm nay >> xpath=ancestor::*[contains(@class,"rounded") or contains(@class,"card")][1]', label: 'Giờ vào ca, kết thúc ca', place: 'left' },
        { at: 'button:visible:has-text("Xem ảnh") >> nth=0', label: 'Xem ảnh check-in', place: 'left' },
        { at: 'text=Xem lộ trình / Chi tiết', label: 'Mở lộ trình trong ngày', place: 'above' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    {
      file: '06-lo-trinh.png', url: '/', waitFor: `${panel} >> text=Nguyễn Văn An`,
      prepare: async ({ click, wait, waitFor }) => { await click(`${panel} >> text=Nguyễn Văn An`); await wait(1500); await click('text=Xem lộ trình / Chi tiết'); await waitFor('text=Lộ trình trong ngày', 30000); await wait(2500); },
      marks: [
        { at: 'select:has(option:has-text("Trần Thị Bình"))', label: 'Đổi nhân viên', place: 'right' },
        { at: 'button:has-text("Hôm qua")', label: 'Hôm nay / Hôm qua', place: 'right' },
        { at: 'input[type="date"]', label: 'Chọn ngày khác', place: 'right' },
        { at: 'button:has-text("Xem lại")', label: 'Phát lại đường đi', place: 'below' },
        { at: 'text=NHẬT KÝ HÀNH TRÌNH', label: 'Các mốc trong ngày', place: 'right' },
      ],
    },
    {
      file: '05-tro-ly.png', url: '/', waitFor: 'text=Trợ lý AI',
      prepare: async ({ scroll }) => { await scroll('text=Trợ lý AI'); },
      marks: [
        { at: '#calm-alert-title', label: 'Việc cần chú ý hôm nay', place: 'right' },
        { at: '.calm-alert-row >> nth=0 >> button:has-text("Lộ trình")', label: 'Xem đường đi', place: 'below' },
        { at: '.calm-alert-row >> nth=0 >> button:has-text("Chi tiết")', label: 'Xem chi tiết', place: 'below' },
        { at: 'button:has-text("Xem hết")', label: 'Xem tất cả', place: 'left' },
      ],
    },
  ],
};
