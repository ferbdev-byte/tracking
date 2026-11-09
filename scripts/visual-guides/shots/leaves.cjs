// Đơn nghỉ phép (/leaves) — đơn mẫu của seed e2e. Mọi hộp xác nhận đều được Hủy, không duyệt thật.
const tab = (name) => `.hr-page button:text-is("${name}")`;
const ready = 'table >> text=Nguyễn Văn An';
module.exports = {
  area: 'leaves',
  shots: [
    {
      file: '01-tong-quan.png', url: '/leaves', waitFor: ready,
      marks: [
        { at: '.hr-page button:has-text("Chờ xử lý")', label: 'Bấm thẻ để lọc nhanh', place: 'inside' },
        { at: 'input[placeholder^="Tìm tên"]', label: 'Tìm theo tên hoặc mã NV', place: 'below' },
        { at: '.hr-page select', label: 'Chọn trạng thái', place: 'below' },
        { at: 'table tbody tr >> nth=1', label: 'Mỗi dòng là một đơn: bấm để xem chi tiết', place: 'below' },
      ],
    },
    {
      file: '02-chi-tiet.png', url: '/leaves', waitFor: ready,
      prepare: async ({ click, wait }) => { await click(ready); await wait(1000); },
      marks: [
        { at: 'role=dialog >> text=Lý do >> xpath=..', label: 'Đọc ngày nghỉ và lý do', place: 'above' },
        { at: 'role=dialog >> button:text-is("Duyệt")', label: 'Duyệt', place: 'above' },
        { at: 'role=dialog >> button:has-text("Từ chối")', label: 'Từ chối (ghi lý do)', place: 'right' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    {
      file: '03-duyet-nhanh.png', url: '/leaves', waitFor: ready,
      prepare: async ({ click, wait }) => { await click('button[aria-label="Duyệt đơn của Nguyễn Văn An"]'); await wait(800); },
      marks: [
        { at: 'role=dialog >> button:has-text("Xác nhận")', label: 'Xác nhận duyệt', place: 'above' },
        { at: 'role=dialog >> button:has-text("Hủy")', label: 'Hủy nếu bấm nhầm', place: 'below' },
      ],
      cleanup: async ({ click }) => { await click('role=dialog >> button:has-text("Hủy")'); },
    },
    {
      file: '04-chon-nhieu.png', url: '/leaves', waitFor: ready,
      prepare: async ({ click, wait }) => { await click('table thead input[type="checkbox"]'); await wait(800); },
      marks: [
        { at: 'table thead input[type="checkbox"]', label: 'Chọn tất cả, hoặc tích từng đơn', place: 'right', pad: 8 },
        { at: 'button:has-text("Duyệt (2)")', label: 'Duyệt các đơn đã chọn', place: 'above' },
        { at: 'button:has-text("Từ chối (2)")', label: 'Từ chối các đơn đã chọn', place: 'below' },
        { at: 'button:has-text("Bỏ chọn")', label: 'Bỏ chọn', place: 'below' },
      ],
      cleanup: async ({ click }) => { await click('table thead input[type="checkbox"]'); },
    },
    {
      file: '05-lich-nghi.png', url: '/leaves', waitFor: ready,
      prepare: async ({ click, wait }) => { await click(tab('Lịch nghỉ')); await wait(1500); },
      marks: [
        { at: tab('Lịch nghỉ'), label: 'Lịch nghỉ', place: 'below' },
        { at: 'input[type="month"]', label: 'Đổi tháng', place: 'below' },
        { at: 'text=Có đơn chờ >> nth=0', label: 'Ngày có đơn chờ duyệt', place: 'below' },
      ],
    },
  ],
};
