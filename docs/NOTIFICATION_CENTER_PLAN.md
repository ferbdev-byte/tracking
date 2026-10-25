# Trung tâm thông báo

Đã triển khai ngày 28/10/2026: khung bên phải, nhóm nghiệp vụ, lọc chưa đọc, deep link, read receipts riêng theo tài khoản dùng bảng Notification hiện có (không migration), kết quả thao tác công/lương cho người thực hiện. Trạng thái đọc cập nhật khi làm mới/poll; không đồng nghĩa xử lý công việc. Xem mã nguồn và kiểm tra tại `notification-feed.test.cjs`, `web-notification-read.test.cjs`, `payroll-operator-notification.test.cjs`.

Các phần bên dưới là ghi nhận phương án trước triển khai.

## Hiện trạng đã kiểm tra

`apps/web-admin/src/components/NotificationCenter.tsx` tổng hợp đơn phép, báo cáo và cảnh báo vận hành, giới hạn 50 mục. Poll khi tab hiển thị mỗi 60 giây và làm mới qua một số sự kiện Socket. Trạng thái đã đọc lưu trong localStorage; chưa đồng bộ giữa thiết bị. Cảnh báo geofence qua Socket dùng thời điểm nhận làm ID nên có thể lặp. Danh sách được dựng lại sau mỗi lần tải, không phải lịch sử giao nhận bền vững.

## Trải nghiệm đề xuất

- **Cần xử lý:** đơn nghỉ phép chờ duyệt, ca cần xác nhận. Nút ghi rõ “Xem đơn”, “Kiểm tra ca”, mở đúng đối tượng và kỳ/ngày.
- **Hoạt động:** báo cáo mới, bảng công/phiếu lương đã phát hành. Gom các sự kiện cùng loại và đối tượng; không dùng mỗi điểm GPS làm thông báo.
- **Cập nhật hệ thống:** thông báo phiên bản và thay đổi tính năng, tách khỏi việc vận hành.
- Có bộ lọc Chưa đọc / Tất cả, ngày giờ rõ ràng và trạng thái tải/lỗi. Đánh dấu đã đọc chỉ xác nhận đã xem, không duyệt đơn hoặc giải quyết cảnh báo.
- Mất tín hiệu chỉ là tình trạng kết nối, không kết luận vắng mặt/gian lận. Ngoài khung được phép theo dõi không tạo cảnh báo mất GPS và không đưa tọa độ cũ vào nội dung.

## Triển khai theo hai bước

1. Cải thiện popup hiện tại: phân nhóm, lời gọi hành động, chống lặp, giữ ngữ cảnh điều hướng. Ghi rõ trạng thái đã đọc chỉ trên thiết bị này. Chưa cần migration.
2. Hộp thư do server quản lý: lưu sự kiện cùng ID ổn định, người nhận và trạng thái đọc theo tài khoản; phân trang theo cursor. Socket chỉ báo có thay đổi, API là nguồn dữ liệu chuẩn. Dùng outbox cùng giao dịch nghiệp vụ để tránh báo đã phát hành khi giao dịch thất bại; retry có idempotency. Giai đoạn này cần schema/migration riêng, chưa được áp dụng trong đề xuất.

## Quyền và kiểm tra bắt buộc

Server kiểm tra người nhận và phạm vi phòng ban/đội nhóm ở cả danh sách, đọc chi tiết và đánh dấu đã đọc. Deep link không thay thế kiểm tra quyền của endpoint đích. Không gửi nội dung lương nhạy cảm trong push; người nhận đăng nhập để xem.

Kiểm tra: không trùng khi poll + Socket; sự kiện được giải quyết không còn ở Cần xử lý; đọc không đồng nghĩa xử lý; lỗi mạng không báo thành công; đổi tài khoản không thấy thông báo cũ; thiết bị khác đồng bộ đọc ở bước 2; ngoài giờ không phát sinh cảnh báo GPS.

Chưa thay đổi API, schema, cấu hình push hoặc dữ liệu người dùng.
