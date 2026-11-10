// Tài khoản (/accounts) — SUPER_ADMIN thử nghiệm. Hộp thoại chỉ mở để chụp rồi Đóng/Hủy, không tạo hay sửa tài khoản.
const tab = (re) => `role=tab[name=/${re}/]`;
const ready = 'text=Hoàng Văn Em';
const row = 'tr:has-text("Hoàng Văn Em")';
module.exports = {
  area: 'accounts',
  shots: [
    {
      file: '01-danh-sach.png', url: '/accounts', waitFor: ready,
      marks: [
        { at: 'input[placeholder^="Tìm tài khoản"]', label: 'Tìm theo tên, username', place: 'below' },
        { at: '.calm-org-page :is(button,[role=combobox]):has-text("Tất cả Vai trò")', label: 'Vai trò', place: 'below' },
        { at: '.calm-org-page :is(button,[role=combobox]):has-text("Tất cả Trạng thái")', label: 'Trạng thái', place: 'below' },
        { at: '.calm-org-page :is(button,[role=combobox]):has-text("Tất cả Phòng ban")', label: 'Phòng ban', place: 'below' },
        { at: 'button:has-text("Thêm Nhân Viên")', label: 'Thêm tài khoản mới', place: 'below' },
      ],
    },
    {
      file: '02-them-nhan-vien.png', url: '/accounts', waitFor: ready,
      prepare: async ({ click, wait }) => { await click('button:has-text("Thêm Nhân Viên")'); await wait(1000); },
      marks: [
        { at: 'input[placeholder="nv_nguyenvan_a"]', label: 'Tên đăng nhập', place: 'below' },
        { at: 'input[placeholder="Nhập mật khẩu"]', label: 'Mật khẩu đủ 4 điều kiện', place: 'above' },
        { at: 'role=dialog >> select >> nth=0', label: 'Vai trò', place: 'above' },
        { at: 'role=dialog >> select >> nth=1', label: 'Chọn phòng rồi chọn đội', place: 'below' },
        { at: 'button:has-text("Tạo Tài Khoản")', label: 'Tạo tài khoản', place: 'above' },
      ],
      cleanup: async ({ click }) => { await click('button:text-is("Đóng")'); },
    },
    {
      file: '03-thao-tac-dong.png', url: '/accounts', waitFor: ready, viewport: { width: 1600, height: 800 },
      prepare: async ({ scroll }) => { await scroll(row); },
      marks: [
        { at: `${row} >> button:has-text("Đổi phòng/đội")`, label: 'Đổi phòng/đội', place: 'below' },
        { at: `${row} >> button:has-text("TẮT")`, label: 'GPS ngoài ca', place: 'below' },
        { at: 'a[aria-label="Hồ sơ nhân viên Hoàng Văn Em"]', label: 'Hồ sơ', place: 'above' },
        { at: 'button[aria-label="Đổi mật khẩu nv05"]', label: 'Đổi mật khẩu', place: 'below' },
        { at: 'button[aria-label="Vô hiệu hóa nv05"]', label: 'Khóa', place: 'above', dx: 16 },
        { at: 'button[aria-label="Xóa tài khoản nv05"]', label: 'Xóa', place: 'below' },
      ],
    },
    {
      file: '04-doi-phong-doi.png', url: '/accounts', waitFor: ready,
      prepare: async ({ click, wait }) => { await click(`${row} >> button:has-text("Đổi phòng/đội")`); await wait(800); },
      marks: [
        { at: 'role=dialog >> .calm-drawer-body', label: 'Chọn phòng → chọn đội → Lưu phòng/đội', place: 'inside-bottom' },
      ],
      cleanup: async ({ click }) => { await click('button:text-is("Hủy")'); },
    },
    {
      // 1440: ở 1280 bảng tràn ngang, mất cột Employee
      file: '05-ma-tran-quyen.png', url: '/accounts', waitFor: ready, viewport: { width: 1440, height: 800 },
      prepare: async ({ click, wait }) => { await click(tab('Ma trận quyền')); await wait(1200); },
      marks: [
        { at: tab('Ma trận quyền'), label: 'Ma trận quyền', place: 'below' },
        { at: 'text=TÍNH NĂNG & TÁC VỤ >> xpath=ancestor::tr[1]', label: 'Mỗi cột là một vai trò', place: 'below' },
      ],
    },
    {
      file: '06-lich-ca.png', url: '/accounts', waitFor: ready,
      prepare: async ({ click, wait, scroll }) => { await click(tab('Lịch ca')); await wait(1200); await scroll('button:has-text("Lưu giờ rảnh")'); },
      marks: [
        { at: tab('Lịch ca'), label: 'Lịch ca & Giờ rảnh', place: 'below' },
        { at: 'button:has-text("Lưu giờ rảnh")', label: 'Lưu giờ rảnh', place: 'left' },
      ],
    },
    {
      file: '07-luu-tru.png', url: '/accounts', waitFor: ready,
      prepare: async ({ click, wait }) => { await click(tab('Lưu trữ')); await wait(1200); },
      marks: [
        { at: tab('Lưu trữ'), label: 'Lưu trữ dữ liệu', place: 'below' },
        { at: 'button:has-text("Dọn dẹp GPS cũ")', label: 'Dọn GPS cũ (đang khóa)', place: 'below' },
      ],
    },
  ],
};
