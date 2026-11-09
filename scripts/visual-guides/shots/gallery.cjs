// Thư viện ảnh (/gallery) — ảnh check-in hôm nay do demo-data.cjs tạo.
const roster = 'aside[aria-label="Danh sách nhân viên"]';
const pick = async ({ click, wait }) => { await click(`${roster} >> text=Nguyễn Văn An`); await wait(1200); };
module.exports = {
  area: 'gallery',
  shots: [
    {
      file: '01-chon-nhan-vien.png', url: '/gallery', waitFor: `${roster} >> text=Nguyễn Văn An`,
      prepare: pick,
      marks: [
        { at: `${roster} input`, label: 'Gõ tên để tìm nhanh', place: 'below' },
        { at: `${roster} button:has-text("Nguyễn Văn An")`, label: 'Bấm tên nhân viên', place: 'right' },
        { at: 'text=2 ảnh', label: 'Số ảnh hôm nay', place: 'left' },
      ],
    },
    {
      file: '02-mo-anh.png', url: '/gallery', waitFor: `${roster} >> text=Nguyễn Văn An`,
      prepare: pick,
      marks: [{ at: 'button:has-text("10:05:00")', label: 'Bấm một ô ảnh để mở', place: 'below' }],
    },
    {
      file: '03-chung-thuc.png', url: '/gallery', waitFor: `${roster} >> text=Nguyễn Văn An`,
      prepare: async (h) => { await pick(h); await h.click('button:has-text("10:05:00")'); await h.wait(1500); },
      marks: [
        { at: 'text=1. TỌA ĐỘ GPS >> xpath=../..', label: 'Vị trí GPS', place: 'below' },
        { at: 'text=2. THỜI GIAN >> xpath=../..', label: 'Giờ chụp', place: 'below' },
        { at: 'a:has-text("Mở Google Maps")', label: 'Xem trên Google Maps', place: 'below' },
        { at: 'button:text-is("Đóng") >> nth=-1', label: 'Đóng', place: 'left' },
      ],
      cleanup: async ({ page }) => { await page.keyboard.press('Escape'); },
    },
  ],
};
