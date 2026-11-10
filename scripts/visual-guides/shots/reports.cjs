// Báo cáo (/reports) — SUPER_ADMIN thử nghiệm.
const ready = 'text=Tổng giờ làm việc';
const tabDaily = 'role=tab[name=/Báo cáo công việc/]';
module.exports = {
  area: 'reports',
  shots: [
    {
      file: '01-tong-quan.png', url: '/reports', waitFor: ready,
      prepare: async ({ scroll }) => { await scroll('text=Những mục cần xem trước'); },
      marks: [
        { at: '.hr-kpis', label: 'Bốn thẻ tổng quan', place: 'above' },
        { at: 'text=Những mục cần xem trước', label: 'Mục cần xem trước', place: 'right' },
      ],
    },
    {
      file: '02-chon-ky.png', url: '/reports', waitFor: ready,
      marks: [
        { at: 'button:text-is("Tuần này") >> xpath=..', label: 'Chọn kỳ nhanh', place: 'below' },
        { at: 'button:text-is("Tùy chọn")', label: 'Tự chọn ngày', place: 'below' },
        { at: 'text=/^Kỳ đang xem:/', label: 'Kiểm tra kỳ đang xem', place: 'below' },
      ],
    },
    {
      file: '03-phan-nhom.png', url: '/reports', waitFor: ready,
      prepare: async ({ click, wait, scroll }) => { await click('button:text-is("Đội nhóm")'); await wait(1800); await scroll('text=/^Chi tiết theo/'); },
      marks: [
        { at: 'text=/^Chi tiết theo/', label: 'Bảng theo đội nhóm', place: 'right' },
      ],
    },
    {
      file: '04-loc-doi-soat.png', url: '/reports', waitFor: ready,
      prepare: async ({ click, wait, scroll }) => { await click('button:has-text("Xem mục cần đối soát")'); await wait(1500); await scroll('text=/^Chi tiết theo/'); },
      marks: [
        { at: 'button:has-text("Cần đối soát") >> nth=-1', label: 'Bộ lọc đang chọn', place: 'below' },
        { at: 'text=Sắp xếp >> xpath=following::select[1]', label: 'Sắp xếp', place: 'below' },
        { at: 'summary:has-text("Xem đủ chỉ số") >> nth=0', label: 'Xem đủ chỉ số', place: 'left' },
      ],
    },
    {
      file: '05-xu-huong.png', url: '/reports', waitFor: ready,
      prepare: async ({ click, wait, scroll }) => { await scroll('text=Xem xu hướng theo ngày'); await click('text=Xem xu hướng theo ngày'); await wait(2500); await scroll('text=Xem xu hướng theo ngày'); },
      marks: [{ at: 'text=Xem xu hướng theo ngày', label: 'Bấm để mở / thu gọn biểu đồ', place: 'right' }],
    },
    {
      file: '06-xuat-excel.png', url: '/reports', waitFor: ready,
      marks: [
        { at: 'text=/^Kỳ đang xem:/', label: 'Kỳ và cách xem', place: 'below' },
        { at: 'button:has-text("Xuất Excel toàn kỳ")', label: 'Xuất Excel toàn kỳ', place: 'left' },
      ],
    },
    {
      file: '07-sang-cong-luong.png', url: '/reports', waitFor: ready,
      marks: [{ at: 'a:has-text("Công & Lương tháng")', label: 'Sang Công & Lương', place: 'left' }],
    },
    {
      file: '08-bao-cao-cong-viec.png', url: '/reports', waitFor: ready,
      prepare: async ({ click, wait }) => { await click(tabDaily); await wait(1800); },
      marks: [
        { at: tabDaily, label: 'Báo cáo công việc', place: 'below' },
        { at: 'button:text-is("Hôm nay")', label: 'Chọn ngày', place: 'below' },
        { at: 'text=/^Đang hiển thị/', label: 'Số báo cáo khớp', place: 'below' },
      ],
    },
    {
      file: '09-doc-day-du.png', url: '/reports', waitFor: ready,
      prepare: async ({ click, wait }) => { await click(tabDaily); await wait(1800); },
      marks: [
        { at: 'article:has-text("Nguyễn Văn An"), div.calm-card:has-text("Kế hoạch mai: nghiệm thu") >> nth=0', label: 'Tên, mã NV, ngày, nội dung', place: 'below' },
      ],
    },
    {
      file: '10-khong-co-ket-qua.png', url: '/reports', waitFor: ready,
      prepare: async ({ click, wait, page }) => { await click(tabDaily); await wait(1500); await page.locator('input[placeholder*="Tìm"]').last().fill('không có báo cáo này'); await wait(1200); },
      marks: [
        { at: 'button:has-text("Xem tất cả báo cáo"), button:has-text("Xóa bộ lọc") >> nth=0', label: 'Bỏ bộ lọc', place: 'right' },
      ],
    },
  ],
};
