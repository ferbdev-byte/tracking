# Feature Parity Matrix — FieldPulse mobile (Calm Enterprise redesign)

Ngày: 2026-11-03. Trạng thái: **kiểm kê và ma trận xong, chờ chủ sản phẩm trả lời câu hỏi §4 và duyệt bản đồ `MOBILE-TARGET-IA.md` trước khi vẽ prototype**. Chỉ đọc source; không sửa `apps/mobile`.

## 1. Phạm vi và cách đọc
`apps/mobile` ở working tree (Expo 57, RN 0.86, React Navigation 7; ~18.200 dòng, 19 màn, 30 service), đối chiếu từng lời gọi API với route/guard `apps/api-server`. Khuôn: `mobile/_FORMAT.md`. Mỗi mảng 2 file: `inventory/0N` (kiểm kê, `path:line` từng dòng) và `parity/0N` (cột `ID | Màn hình hiện tại | Chức năng | Vai trò FE/BE | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test`). Không có trạng thái "BỎ".

## 2. Tổng hợp (đếm lại độc lập bằng script)
| Mảng | File | Dòng | GIỮ NGUYÊN | ĐỔI CHỖ | GỘP | ẨN THEO QUYỀN | ĐANG HỎNG | CHƯA CÓ UI | CẦN LÀM RÕ |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Khung, đăng nhập, hồ sơ, hệ thống, developer | `parity/01-shell-login-profile.md` | 173 | 115 | 2 | 4 | 32 | 6 | 2 | 12 |
| Trang chủ, ca làm & GPS, check-in, dịch vụ nền | `parity/02-home-tracking.md` | 99 | 83 | 0 | 1 | 4 | 4 | 1 | 6 |
| Công việc, nghỉ phép, báo cáo, quản lý | `parity/03-work-leave-manager.md` | 97 | 73 | 0 | 0 | 3 | 9 | 5 | 7 |
| Lương & phiếu lương | `parity/04-payroll.md` | 82 | 66 | 0 | 0 | 6 | 5 | 2 | 3 |
| **Tổng** | | **451** | **337** | **2** | **5** | **45** | **24** | **10** | **28** |

## 3. Điểm nặng nhất (ĐANG HỎNG / lệch nghiệp vụ), theo tác động
| # | Vấn đề | Ảnh hưởng | ID |
|---|---|---|---|
| 1 | `/auth/terms*` chưa mount ở backend (RB-299) | `TermsGate` khóa toàn app với người chưa có biên nhận lưu sẵn, đồng thời dừng GPS/đồng bộ/heartbeat/socket | MS (01) |
| 2 | MANAGER/ADMIN: tab "Giám sát" thay Trang chủ, mà chỉ Trang chủ có lối vào Nghỉ phép / Báo cáo ngày / Danh bạ; SUPER_ADMIN không có "Giám sát" | MANAGER (chỉ dùng mobile) không tạo được đơn nghỉ, báo cáo ngày | MS, MW |
| 3 | Mobile không có duyệt/từ chối đơn nghỉ (backend cho MANAGER trong phạm vi) | MANAGER phải dùng web — mà web chặn MANAGER | MW |
| 4 | Theo dõi khi không có ca (`allowTrackingWithoutShift`) không hoạt động: mọi kiểm tra riêng tư đòi ca ACTIVE/OVERTIME, server từ chối điểm | Nhân viên EXEMPT không được theo dõi như thiết kế | MT |
| 5 | Banner tăng ca "THEO DÕI ĐẾN 22:00" nhưng GPS dừng 17:30; không có nút bắt đầu tăng ca (API có) | Sai thông tin, mất dữ liệu tăng ca | MT |
| 6 | Danh bạ nhân sự luôn rỗng (đọc `response.data.data`, API trả mảng); nhãn vai trò so chữ thường → ai cũng "Nhân viên" (cả ở Hồ sơ) | Màn vô dụng, nhãn sai | MW, MS |
| 7 | Báo cáo ngày tải lại mỗi 20 s ghi đè ô đang gõ; "hôm nay" tính theo UTC | Mất nội dung người dùng gõ | MW |
| 8 | Lịch sử check-in không có lối vào; còn crash với check-in không có GPS (`latitude.toFixed` trên null) | Màn chết | MT, MS |
| 9 | Chữ "08:00 - 17:30" viết cứng, khác quy tắc thật (GPS từ 07:30; vào ca 07:30–08:15) | Hướng dẫn sai | MT, MS |
| 10 | Nút "Vào ca làm" ở Trang chủ chỉ chạy hiệu ứng và mở tab Ca làm, không vào ca | Gây hiểu nhầm | MT |
| 11 | Lương: nhãn PDF sai ("ẢNH GỐC" vì so `'pdf'` với `application/pdf`); lỗi mạng/429 hiện như "Chưa có phiếu"; "đã xem" chỉ lưu trên máy | Hiển thị sai, che lỗi | MP |
| 12 | Cập nhật nhiệm vụ offline bị server từ chối (4xx) bị xóa khỏi hàng đợi không báo | Mất thao tác im lặng | MW |
| 13 | "Duy trì đăng nhập" không có tác dụng khi mở lại app; "Thông báo đẩy: Bật" là chữ cứng; `SupportModal` gửi giả lập, không có lối vào | Cài đặt giả | MS |

Đã sửa trong lúc kiểm kê (2026-11-03, nhánh `feat/calm-enterprise-redesign`, `0c6dbc30`): backend còn tính công chuẩn dự phòng "ngày − 2" ở `PayrollService.calculateEffectiveWorkDays` → nay dùng chung "ngày − 4".

## 4. Câu hỏi cần chủ sản phẩm trả lời (chặn thiết kế) — xem `MOBILE-TARGET-IA.md` §4
## 5. Bước tiếp theo
Trả lời §4 → duyệt `MOBILE-TARGET-IA.md` → prototype màn điện thoại trên canvas `designs/fieldpulse-accounting-screens/` (design system Calm Enterprise dùng chung) → duyệt → triển khai từng màn (test hành vi trước khi đổi markup; Expo: đọc docs đúng SDK 57) → build EAS.
