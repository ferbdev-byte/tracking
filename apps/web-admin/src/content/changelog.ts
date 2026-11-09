/**
 * Nhật ký Cập nhật Phiên bản Hệ thống FieldPulse
 * Lưu trữ lịch sử phát triển và các tính năng mới đã được triển khai.
 * Người dùng có thể dễ dàng bổ sung hoặc chỉnh sửa các phiên bản tiếp theo tại file này.
 */

export interface ChangelogItem {
  version: string;
  releaseDate: string; // Định dạng chuẩn: YYYY-MM-DD
  title: string;
  description: string;
  type: 'feature' | 'fix' | 'improvement' | 'security';
}

export const SYSTEM_CHANGELOG: ChangelogItem[] = [
  {
    version: '2.5.0',
    releaseDate: '2026-10-29',
    title: 'Công & Lương: nhập Excel, kiểm tra và chọn người nhận phiếu',
    description: 'Nhập Excel chấm công để xem danh sách nhân viên, ngày công và giờ tăng ca. Kiểm tra mức lương, điều chỉnh các khoản theo kỳ rồi tích đúng người cần gửi phiếu về app. Kế toán chuyển tiền thủ công; phát phiếu không phải chuyển tiền.',
    type: 'improvement',
  },
  {
    version: '2.5.0',
    releaseDate: '2026-10-29',
    title: 'Hướng dẫn bằng hình ảnh ngay tại chức năng đang dùng',
    description: 'Công & Lương, Báo cáo và Phòng ban & Đội nhóm có hướng dẫn từng bước với ảnh minh họa, phóng to và tải bản HTML để xem offline hoặc In/Lưu PDF. Chỉ mở khi bấm nút; chuyển tab hay vào lại trang không tự bật.',
    type: 'feature',
  },
  {
    version: '2.5.0',
    releaseDate: '2026-10-29',
    title: 'Chuyển động giao diện và thông báo rõ ràng hơn',
    description: 'Bổ sung chuyển động GSAP ngắn cho menu, nội dung và hộp thoại; hỗ trợ giảm chuyển động và không chạy lại liên tục. Trung tâm thông báo giữ sự kiện thao tác thực tế, bỏ mục trạng thái kỳ công tự tạo lặp lại; nhật ký kiểm toán được giữ riêng.',
    type: 'improvement',
  },
  {
    version: '2.4.0',
    releaseDate: '2026-10-11',
    title: 'Trung tâm Thông báo Vận hành & Tài liệu Hướng dẫn',
    description: 'Chuyển đổi chuông thông báo thành Trung tâm thông báo thời gian thực 2 tab (Thông báo vận hành & Nhật ký cập nhật). Tích hợp trang Hướng dẫn sử dụng Quản trị viên trực tiếp trong hệ thống với mục lục tương tác và hỗ trợ in/xuất PDF.',
    type: 'feature',
  },
  {
    version: '2.3.0',
    releaseDate: '2026-10-10',
    title: 'Bảng cảnh báo Trợ lý thông minh & Huy hiệu Đơn phép',
    description: 'Tự động phát hiện và cảnh báo 7 loại bất thường vận hành (chưa vào ca, mất tín hiệu, ngoài vùng geofence, quên kết thúc ca, đơn phép chờ duyệt, chưa nộp báo cáo, tăng ca). Hiển thị huy hiệu đếm số lượng đơn chờ duyệt trên thanh điều hướng.',
    type: 'feature',
  },
  {
    version: '2.2.0',
    releaseDate: '2026-10-09',
    title: 'Xuất Bảng công Excel 2 Sheet Chuẩn hóa',
    description: 'Hỗ trợ xuất bảng công định dạng Excel gồm Bảng tổng hợp công tháng và Bảng nhật ký chi tiết từng ngày. Tự động loại trừ 1.5 giờ nghỉ trưa (11:30 - 13:00), tính giờ tăng ca ngoài giờ và ghi nhận các trường hợp đi trễ chính xác.',
    type: 'improvement',
  },
  {
    version: '2.1.0',
    releaseDate: '2026-10-08',
    title: 'Xét duyệt Đơn xin phép & Quản lý Báo cáo ngày',
    description: 'Quy trình tiếp nhận và phê duyệt đơn xin nghỉ phép của nhân viên (bắt buộc nhập lý do khi từ chối). Cổng theo dõi báo cáo công việc cuối ngày của nhân sự hiện trường theo ngày và phòng ban.',
    type: 'feature',
  },
  {
    version: '2.0.0',
    releaseDate: '2026-10-06',
    title: 'Nâng cấp Bảng điều khiển Trung tâm & Geofence',
    description: 'Tối ưu hiệu năng tải dữ liệu, hiển thị danh tính nhân viên rõ ràng kèm mã nhân viên, chế độ xem phân nhóm theo công trình/điểm check-in, và biểu đồ trực quan hóa lưu lượng check-in theo khung giờ.',
    type: 'improvement',
  },
  {
    version: '1.0.0',
    releaseDate: '2026-10-04',
    title: 'Phát hành Nền tảng Quản trị FieldPulse',
    description: 'Khởi chạy hệ thống giám sát định vị thời gian thực, quản lý ca làm việc và check-in hiện trường.',
    type: 'feature',
  },
];
