# Kiểm tra trước khi coi các hạng mục đã hoàn tất

## Phiên và thiết bị
- Migration bổ sung duy nhất `20261029180000_auth_sessions` phải có trước khi bật `AUTH_SESSIONS_ENABLED=true`.
- API `/auth/me/sessions` chỉ trả phiên của người đăng nhập; `/auth/logout` chỉ thu hồi token đang gọi.
- Token cũ được ghi nhận khi kết nối lại; không thể phân biệt hai thiết bị đang dùng cùng một token cũ. Đăng nhập mới tạo JWT riêng.
- Thu hồi chặn request tiếp theo; Socket được ngắt ngay trên instance xử lý và xác minh lại tối đa 15 giây trên instance khác. Request đã thực thi trước khi thu hồi không bị hoàn tác.
- Logout mất mạng chỉ khóa trên máy. Người dùng được báo server chưa xác nhận; có thể vào lại bằng phiên mới để thu hồi phiên cũ.

## GPS trên điện thoại thật — chưa nghiệm thu
1. Trong giờ hợp lệ, dùng tài khoản thử và ghi lại APK/runtime/OTA, giờ bắt đầu. Không dùng vị trí giả làm bằng chứng GPS thật.
2. Đi bộ 5 phút khi mở app; đối chiếu thời gian điểm trên máy và dashboard.
3. Khóa màn hình 15 phút, đổi Wi-Fi/4G rồi thử mất mạng 5 phút. Khi có mạng lại, đối chiếu số điểm chờ và thời gian server nhận.
4. Mất kết nối ngắn: danh sách không biến mất; điểm cũ phải ghi rõ thời gian/độ cũ, không giả là điểm mới.
5. Đúng 11:30 và 17:30: dừng thu thập và ẩn vị trí dashboard. Sau 13:00 chỉ tiếp tục khi người dùng xác nhận.
6. Đăng xuất/thu hồi phiên: dừng công việc GPS, không gửi bằng phiên cũ; không xóa hàng đợi chưa đồng bộ của tài khoản cũ.

## Công & Lương
- Preview phải có kỳ, tên/mã nhân viên, công/tăng ca, số tiền; chọn đúng người trước lần xác nhận cuối.
- Kiểm thử hai request phát hành đồng thời bằng dữ liệu giả: một lần chuyển trạng thái và một bộ thông báo. Dùng transaction/row lock đã có, không gửi lương thật để test.
- Gửi phiếu không phải chuyển tiền. Kế toán vẫn chuyển tiền thủ công; hệ thống không tuyên bố đã chuyển tiền.

## Backup và thử khôi phục — đã kiểm chứng ngày 29/10/2026
Đã sao lưu và khôi phục 30 bảng ứng dụng bằng PostgreSQL 17 với TLS verify-full. Toàn bộ số dòng khớp snapshot nhất quán; restore dùng role không phải superuser, container không có mạng. Bản dump được bảo vệ ACL ngoài Git. Phạm vi không gồm Supabase Storage/files hay dịch vụ Auth của nhà cung cấp. Bằng chứng: product-hardening/backup-restore-result.json (artifact riêng).
`scripts/database_backup.py` cần các PostgreSQL client tools đã cài; không tự cài, không in credentials.
1. Người quản trị đặt `DATABASE_BACKUP_URL` vào môi trường riêng; nếu nhà cung cấp dùng CA riêng, đặt `DATABASE_BACKUP_CA_FILE` trỏ tới chứng chỉ chính thức. Chạy `python scripts/database_backup.py backup <thư-mục-mới-ngoài-Git>`.
2. Bảo vệ file dump vì chứa dữ liệu nhân sự/lương/vị trí. Không đính kèm vào chat, Git hay thư mục public.
3. Tạo DB rỗng riêng trên localhost, tên bắt đầu `fieldpulse_restore_test_`, dùng role không phải superuser; đặt `RESTORE_TEST_DATABASE_URL`.
4. Chạy `python scripts/database_backup.py restore-test <thư-mục-backup>`. Tool từ chối DB từ xa, tên không đúng, DB đã có bảng hoặc checksum sai.
5. So sánh số lượng nhân viên, ca, kỳ/phiếu lương và kiểm tra đọc mẫu trong môi trường biệt lập trước khi ghi ngày phục hồi thành công.
6. Chưa chạy backup/restore thật thì không được ghi “backup đã bảo đảm”. Không xóa backup cũ trước khi bản mới được xác minh.

## Cập nhật và rollback
- Giữ APK/runtime/channel đang cài; chỉ OTA khi không thay native. Màn cập nhật hiển thị runtime và mã OTA để hỗ trợ.
- Khi có lỗi, IT republish nhóm OTA tốt đã xác minh trên đúng channel/runtime; không bắt nhân viên xóa dữ liệu.
- Đổi mật khẩu DB phải do chủ tài khoản tự nhập. Cập nhật DATABASE_URL/DIRECT_URL trên Render đồng bộ rồi kiểm tra API; chưa đổi thì rủi ro credential cũ vẫn tồn tại.
