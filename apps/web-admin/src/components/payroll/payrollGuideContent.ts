export const payrollGuideSteps = [
  {
    title: 'Chọn kỳ và file Excel',
    image: '/payroll-guide/01-chon-excel.png', width: 1024, height: 545,
    alt: 'Khung nhập bảng chấm công: chọn file Excel định dạng xlsx, tối đa 5MB.',
    actions: [
      'Chuẩn bị tài khoản nhân viên và mã NV khớp với cột Mã NV trong Excel. Mức lương được thiết lập riêng, không lấy từ file công.',
      'Trong Công & Lương, chọn kỳ ở trên rồi mở tab Lương & Phát hành, bấm Nhập bảng chấm công rồi chọn file .xlsx (tối đa 5MB). Người nhập cần được cấp quyền thao tác này.',
      'Kiểm tra đúng tháng và năm hệ thống đọc từ tiêu đề. Có thể chọn lại nếu cần. Kỳ chưa có sẽ được tạo thành bản nháp; kỳ đã phát hành không được nhập đè.'
    ],
    check: 'Đúng file, đúng kỳ. 8 giờ = 1 công; công chuẩn áp dụng là 28.'
  },
  {
    title: 'Đối soát rồi áp dụng công',
    image: '/payroll-guide/02-doi-soat.png', width: 1024, height: 620,
    alt: 'Bản xem trước Excel với mã nhân viên, công chuẩn, công thực tế và trạng thái Khớp.',
    actions: [
      'Mở các nhóm Khớp, Không khớp và Cảnh báo. Đối chiếu tên, mã NV, công thực tế, công tính và giờ tăng ca từng người.',
      'Dòng Không tìm thấy hoặc tài khoản vô hiệu không được nhập. Nhờ quản trị kiểm tra tài khoản/mã nhân viên rồi nhập lại; không coi các dòng này là đã lưu.',
      'Bấm Áp dụng vào bảng công. Nếu nhập lại kỳ nháp đã có dữ liệu, đọc xác nhận trước khi đồng ý cập nhật. Kiểm tra thông báo thành công và số nhân viên đã nhập.'
    ],
    check: 'Số dòng khớp phải bằng số nhân viên bạn dự định nhập. Không tự quy phần vượt công chuẩn (số ngày trong tháng − 4) thành tiền thưởng.'
  },
  {
    title: 'Thiết lập mức lương một lần',
    image: '/payroll-guide/03-muc-luong.png', width: 1152, height: 414,
    alt: 'Hồ sơ lương: nhập lương cơ bản, thưởng công việc, trách nhiệm và lưu thay đổi.',
    actions: [
      'Mở Hồ sơ lương hoặc Thiết lập mức lương. Tìm nhân viên bằng tên/mã NV; có thể lọc Chỉ hiện chưa có hồ sơ.',
      'Kế toán nhập ba mức tiền tháng: Lương cơ bản, Thưởng công việc, Lương trách nhiệm. Kiểm tra Tổng danh nghĩa và ghi chú, rồi bấm Lưu thay đổi.',
      'Hồ sơ này được dùng cho các kỳ sau, chỉ sửa khi mức lương thay đổi. Không phải nhập lại mỗi tháng. Các con số trên ảnh là dữ liệu minh họa, không phải mức lương mặc định.'
    ],
    check: 'Mỗi nhân viên cần có mức lương được kế toán xác nhận trước khi lập phiếu.'
  },
  {
    title: 'Lập và duyệt phiếu hàng loạt',
    image: '/payroll-guide/04-lap-phieu.png', width: 1280, height: 720,
    alt: 'Bảng chuẩn bị phiếu lương với các khoản kế toán nhập và phiếu xem trước bên phải.',
    actions: [
      'Mở đúng kỳ nháp rồi bấm Chuẩn bị phiếu lương. Hệ thống tính tiền tháng theo công thực tế/công chuẩn, tối đa bằng công chuẩn (số ngày trong tháng − 4: tháng 30 ngày là 26, tháng 31 ngày là 27).',
      'Nhập hoặc duyệt tiền tăng ca, thưởng đủ ngày, hỗ trợ khác và khấu trừ cho từng người. Tăng ca và thưởng là khoản riêng do kế toán quyết định.',
      'Bấm tên nhân viên để xem phiếu chi tiết. Sau khi sửa tiền, bấm Cập nhật xem trước. Đối chiếu số tiền, chọn ô xác nhận, rồi bấm Lưu phiếu nháp.'
    ],
    check: 'Lưu nháp chưa gửi cho nhân viên. Dữ liệu thay đổi sau xem trước thì cần xem và duyệt lại.'
  },
  {
    title: 'Phát hành và kiểm tra trên app',
    image: '/payroll-guide/05-phat-hanh.png', width: 448, height: 329,
    alt: 'Hộp xác nhận phát hành phiếu lương cho số nhân viên sẵn sàng nhận.',
    actions: [
      'Kiểm tra lần cuối danh sách và số người nhận. Bấm Chốt & phát hành bảng công, đọc xác nhận rồi phát hành để nhân viên xem công.',
      'Bấm Phát hành phiếu lương và xác nhận riêng để nhân viên nhận phiếu. Bảng công và phiếu lương có hai trạng thái phát hành độc lập.',
      'Nhân viên mở Trang chủ trên mobile: nhận thông báo Bảng công đã có và Lương đã về, rồi vào đúng tháng để xem. Mở lại màn hình hoặc kéo xuống làm mới nếu đang xem dữ liệu cũ.'
    ],
    check: 'Phát hành phiếu không chuyển tiền ngân hàng. Thông báo trong app đã được kiểm chứng; thông báo màn hình khóa cần cấu hình push riêng.'
  }
];
