// Bảng điều khiển (/) — SUPER_ADMIN thử nghiệm. Dữ liệu hôm nay từ demo-data.cjs. Chỉ có dữ liệu trong khung giờ GPS (xem fake-clock.cjs).
// Từ 1280 px: bản đồ bên trái, cột phải gồm bốn thẻ số, danh sách nhân viên và Trợ lý AI. Chụp 1440×1000 để cột phải hiện đủ.
const panel = 'section[aria-label="Danh sách nhân viên"]';
const TALL = { width: 1440, height: 1000 };
module.exports = {
  area: 'dashboard',
  shots: [
    {
      file: '01-tong-quan.png', url: '/', waitFor: `${panel} >> text=Nguyễn Văn An`, viewport: TALL,
      marks: [
        { at: '[aria-label="Chỉ số theo dõi"]', label: 'Bốn thẻ số: bấm một thẻ để lọc danh sách', place: 'inside-bottom' },
        { at: panel, label: 'Danh sách nhân viên', place: 'left' },
        { at: 'section[aria-label="Bản đồ trực tiếp"]', label: 'Bản đồ trực tiếp', place: 'inside-bottom', dx: 260, dy: -70 },
        { at: 'button:has-text("Xem hướng dẫn bằng hình ảnh")', label: 'Mở lại hướng dẫn này', place: 'above' },
      ],
    },
    {
      file: '02-tim-loc.png', url: '/', waitFor: `${panel} >> text=Nguyễn Văn An`, viewport: TALL,
      marks: [
        { at: `${panel} [role="tablist"]`, label: 'Chọn cách xem', place: 'left' },
        { at: `${panel} input[placeholder^="Tìm theo tên"]`, label: 'Gõ tên hoặc mã NV', place: 'left' },
        { at: `${panel} select >> nth=0`, label: 'Lọc theo điểm', place: 'left' },
        { at: `${panel} select >> nth=1`, label: 'Lọc theo trạng thái', place: 'below' },
        { at: '[aria-label="Làm mới dữ liệu"]', label: 'Làm mới', place: 'left' },
      ],
    },
    {
      file: '03-ban-do.png', url: '/', waitFor: `${panel} >> text=Nguyễn Văn An`,
      clip: { at: 'section[aria-label="Bản đồ trực tiếp"]', pad: 8 },
      marks: [
        { at: 'section[aria-label="Bản đồ trực tiếp"] >> text=Vệ tinh', label: 'Đổi kiểu bản đồ', place: 'below' },
        { at: 'section[aria-label="Bản đồ trực tiếp"] >> text=Về Công ty', label: 'Quay về công ty', place: 'left' },
      ],
    },
    {
      // ngăn chi tiết che cột phải (danh sách nhân viên): khung 1 đánh dấu tên ở đầu ngăn thay cho dòng tên trong danh sách
      file: '04-chi-tiet-nhan-vien.png', url: '/', waitFor: `${panel} >> text=Nguyễn Văn An`, viewport: { width: 1280, height: 1000 },
      prepare: async ({ click, wait }) => { await click(`${panel} >> text=Nguyễn Văn An`); await wait(1800); },
      marks: [
        { at: 'role=dialog >> .calm-drw-head', label: 'Tên và mã NV', place: 'left' },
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
        { at: 'button:has-text("Xem lại")', label: 'Phát lại đường đi', place: 'above', dx: 100 },
        { at: 'text=NHẬT KÝ HÀNH TRÌNH', label: 'Các mốc trong ngày', place: 'right', dy: -40 },
      ],
    },
    {
      file: '05-tro-ly.png', url: '/', waitFor: 'text=Trợ lý AI', viewport: { width: 1440, height: 1200 },
      prepare: async ({ scroll }) => { await scroll('text=Trợ lý AI'); },
      marks: [
        { at: '#calm-alert-title', label: 'Việc cần chú ý hôm nay', place: 'left' },
        { at: '.calm-alert-row >> nth=0 >> button:has-text("Lộ trình")', label: 'Xem đường đi', place: 'below' },
        { at: '.calm-alert-row >> nth=0 >> button:has-text("Chi tiết")', label: 'Xem chi tiết', place: 'below' },
        { at: 'button:has-text("Xem hết")', label: 'Xem tất cả', place: 'left' },
      ],
    },
  ],
};
