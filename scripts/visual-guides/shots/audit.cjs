// Nhật ký (/audit-log) — SUPER_ADMIN thử nghiệm.
const ready = 'text=Bảng nhật ký thao tác';
module.exports = {
  area: 'audit',
  shots: [
    {
      file: '01-bo-loc.png', url: '/audit-log', waitFor: ready,
      marks: [
        { at: 'button:text-is("7 ngày qua")', label: 'Chọn nhanh khoảng ngày', place: 'below' },
        { at: 'button:text-is("Tùy chọn")', label: 'Hoặc tự chọn ngày', place: 'right' },
        { at: 'text=Loại thao tác >> xpath=following::select[1]', label: 'Loại thao tác', place: 'below' },
        { at: 'text=Người thực hiện >> xpath=following::select[1]', label: 'Người thực hiện', place: 'below' },
      ],
    },
    {
      file: '02-bang-nhat-ky.png', url: '/audit-log', waitFor: ready, viewport: { width: 1440, height: 800 },
      prepare: async ({ scroll }) => { await scroll(ready); },
      marks: [
        { at: 'table thead', label: 'Thời gian · Người làm · Hành động · Đối tượng', place: 'above' },
        { at: 'table tbody tr >> nth=0 >> button:has-text("Xem")', label: 'Xem chi tiết', place: 'left' },
      ],
    },
    {
      file: '03-chi-tiet.png', url: '/audit-log', waitFor: ready,
      prepare: async ({ click, wait }) => { await click('table tbody tr >> nth=0 >> button:has-text("Xem")'); await wait(1200); },
      marks: [],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
    {
      file: '04-cuoi-trang.png', url: '/audit-log', waitFor: ready,
      prepare: async ({ scroll }) => { await scroll('text=/Hiện \\d+ bản ghi/'); },
      marks: [{ at: 'text=/Hiện \\d+ bản ghi/', label: 'Số bản ghi và khoảng ngày đang xem', place: 'above' }],
    },
  ],
};
