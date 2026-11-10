// Phòng ban & Đội nhóm (/organization) — SUPER_ADMIN thử nghiệm. Hộp thoại chỉ mở để chụp rồi Hủy.
const ready = 'text=Phòng Kỹ thuật';
const tabManagers = 'role=tab[name=/Người phụ trách/]';
const assign = async ({ click, wait }) => { await click(tabManagers); await wait(1000); await click('button:has-text("Gán người phụ trách")'); await wait(1000); };
const cancel = async ({ page }) => { await page.locator('button:has-text("Hủy")').last().click().catch(() => page.keyboard.press('Escape')); };
module.exports = {
  area: 'organization',
  shots: [
    {
      file: '01-tong-quan.png', url: '/organization', waitFor: ready,
      marks: [
        { at: 'text=Tổ chức gốc >> xpath=ancestor::*[contains(@class,"card")][1]', label: 'Số phòng, đội, phân công', place: 'below' },
        { at: 'role=tablist >> nth=0', label: 'Cấu trúc / Người phụ trách', place: 'below' },
        { at: 'button:has-text("Thêm Phòng Ban")', label: 'Thêm phòng ban', place: 'left' },
      ],
    },
    {
      file: '02-tao-phong.png', url: '/organization', waitFor: ready,
      prepare: async ({ click, wait }) => { await click('button:has-text("Thêm Phòng Ban")'); await wait(1000); },
      marks: [
        { at: 'input[placeholder^="Ví dụ: Phòng Kỹ Thuật"]', label: 'Tên phòng ban', place: 'below' },
        { at: 'button:has-text("Tạo Mới")', label: 'Tạo Mới', place: 'above' },
      ],
      cleanup: cancel,
    },
    {
      file: '04-tao-doi.png', url: '/organization', waitFor: ready,
      prepare: async ({ click, wait }) => { await click('button[aria-label="Thêm đội ngũ vào phòng ban này"] >> nth=1'); await wait(1000); },
      marks: [
        { at: 'button:has-text("Tạo Đội Ngũ")', label: 'Tạo Đội Ngũ', place: 'above' },
      ],
      cleanup: cancel,
    },
    {
      file: '05-nhan-su.png', url: '/organization', waitFor: ready, viewport: { width: 1280, height: 1180 },
      prepare: async ({ click, wait }) => { await click('summary:has-text("Xem 6 nhân sự trong phòng")'); await wait(800); },
      marks: [
        { at: 'input[placeholder="Tìm phòng ban, đội nhóm, nhân sự…"]', label: 'Tìm phòng, đội, nhân sự', place: 'below' },
        { at: 'summary:has-text("Xem 6 nhân sự trong phòng")', label: 'Xem nhân sự trong phòng', place: 'right' },
      ],
    },
    {
      file: '03-cau-truc.png', url: '/organization', waitFor: ready,
      marks: [
        { at: 'button:has-text("Sửa tên") >> nth=0', label: 'Sửa tên tổ chức', place: 'left' },
        { at: 'button[aria-label="Sửa tên phòng ban"] >> nth=0', label: 'Sửa tên phòng', place: 'left' },
        { at: 'button[aria-label="Xóa phòng ban"] >> nth=0', label: 'Xóa phòng', place: 'below' },
      ],
    },
    {
      file: '06-phu-trach-phong.png', url: '/organization', waitFor: ready,
      prepare: assign,
      marks: [
        { at: 'text=Nhân Sự Được Phân Công >> xpath=following::select[1]', label: 'Chọn người', place: 'below' },
        { at: 'label:has-text("Phòng ban") >> nth=0', label: 'Phạm vi: cả phòng', place: 'below' },
        { at: 'text=Chọn Phòng Ban Quản Lý >> xpath=following::select[1]', label: 'Chọn phòng', place: 'below' },
        { at: 'button:has-text("Xác Nhận")', label: 'Xác nhận', place: 'left' },
      ],
      cleanup: cancel,
    },
    {
      file: '07-phu-trach-doi.png', url: '/organization', waitFor: ready,
      // chọn phòng có đội (Phòng Kỹ thuật) để ô chọn đội hiện ra
      prepare: async (h) => { await assign(h); await h.click('label:has-text("Đội ngũ (Team)")'); await h.wait(800); await h.page.locator('role=dialog >> select >> nth=-1').selectOption({ label: 'Phòng Kỹ thuật' }); await h.wait(800); },
      marks: [
        { at: 'label:has-text("Đội ngũ (Team)")', label: 'Phạm vi: một đội', place: 'below' },
        { at: 'role=dialog >> select >> nth=-1', label: 'Chọn đúng đội', place: 'below' },
      ],
      cleanup: cancel,
    },
    {
      file: '08-kiem-tra-phan-cong.png', url: '/organization', waitFor: ready,
      prepare: async ({ click, wait }) => { await click(tabManagers); await wait(1200); },
      marks: [
        { at: 'tr:has-text("Phạm Quản Lý")', label: 'Người · loại phạm vi · phạm vi', place: 'above' },
        { at: 'button:has-text("Gán người phụ trách")', label: 'Gán thêm', place: 'left' },
      ],
    },
    {
      file: '09-thu-hoi.png', url: '/organization', waitFor: ready,
      prepare: async ({ click, wait }) => { await click(tabManagers); await wait(1000); await click('button:has-text("Hủy phân công")'); await wait(1000); },
      marks: [
        { at: 'text=Bạn có chắc muốn thu hồi', label: 'Đọc người và phạm vi', place: 'above' },
        { at: 'button:has-text("Hủy Bỏ")', label: 'Giữ nguyên', place: 'below' },
        { at: 'button:text-is("Xác Nhận")', label: 'Thu hồi', place: 'below' },
      ],
      cleanup: cancel,
    },
  ],
};
