# Bản đồ thiết kế mobile (Target IA) — FieldPulse, Calm Enterprise

Ngày: 2026-11-03. Đề xuất để duyệt. Mọi dòng `mobile/parity/0N` đã trỏ về một mã dưới đây. Không mã nào là "bỏ".

## 0. Nguyên tắc
1. Giữ 100% chức năng, mọi dịch vụ nền (GPS, heartbeat, hàng đợi offline, đồng bộ, socket, khung giờ riêng tư) **không đổi hành vi** khi đổi giao diện.
2. Dùng chung design system Calm Enterprise với web (`designs/fieldpulse-accounting/`): nền sáng `#F6F7F9`, chữ `#121A2B`, nhấn navy `#1B2F5B`, Geist; chạm ≥ 44 px; tôn trọng giảm chuyển động.
3. Một màn một việc chính; chi tiết trong bottom sheet. Mọi màn có đủ trạng thái: đang tải / trống / lỗi (không che lỗi thành "trống") / không có quyền / offline (đang chờ đồng bộ).
4. Vai trò quyết định tab, không quyết định việc có thể vào màn hay không — mọi màn mà backend cho phép phải có đường vào.

## 1. Thanh tab dưới (đề xuất)
| Vai trò | Tab 1 | Tab 2 | Tab 3 | Tab 4 | Tab 5 |
|---|---|---|---|---|---|
| Nhân viên (USER) | **Hôm nay** (`M-HOME`) | **Ca làm** (`M-SHIFT`) | **Công việc** (`M-TASK`) | **Lương** (`M-PAY`) | **Tôi** (`M-PROFILE`) |
| MANAGER | **Đội** (`M-MGR`: giám sát + duyệt) | **Hôm nay** | **Ca làm** | **Công việc** | **Tôi** |
| ADMIN / SUPER_ADMIN / IT (nếu được vào app) | **Đội** | **Hôm nay** | **Ca làm** | **Công việc** | **Tôi** |
"Tôi" chứa: Nghỉ phép, Báo cáo ngày, Lịch sử check-in, Danh bạ (theo quyền), Ngày nghỉ (chỉ xem), Phiên đăng nhập, Thông báo, Hỗ trợ, Phiên bản & cập nhật, Developer (chỉ developer). Hôm nay chứa lối tắt tới các việc trong ngày (vào ca, báo cáo, đơn nghỉ đang chờ).

## 2. Màn hình
| Mã | Màn | Nội dung chính | Gộp từ |
|---|---|---|---|
| `M-LOGIN` | Đăng nhập / đăng ký / điều khoản | form, ghi nhớ, đăng ký bằng định danh (theo cờ), cổng điều khoản | LoginScreen, components/login, TermsGate |
| `M-HOME` | Hôm nay | thẻ ca hôm nay (trạng thái thật + nút đúng hành vi), giờ làm đúng quy tắc, thời tiết, việc cần làm, thông báo lương mới | HomeScreen, HomeDashboard, WeatherCard |
| `M-SHIFT` | Ca làm | vào/kết thúc ca, check-in ảnh, trạng thái GPS & đồng bộ, khung giờ riêng tư, tăng ca | TrackingScreen, ShiftStartPanel, TrackingInstrument |
| `M-HIST` | Lịch sử check-in & ca | danh sách theo ngày, ảnh, vị trí (có/không GPS) | CheckinHistoryScreen (hiện không có lối vào) |
| `M-TASK` | Công việc + chi tiết | danh sách, chi tiết, cập nhật trạng thái/ảnh, hàng đợi offline | TasksScreen, TaskDetailScreen |
| `M-LEAVE` | Nghỉ phép | tạo/hủy đơn, trạng thái; MANAGER: hàng chờ duyệt | LeaveScreen (+ duyệt — `CHƯA CÓ UI`) |
| `M-REPORT` | Báo cáo ngày | soạn/gửi, không bị ghi đè khi đang gõ | ReportScreen |
| `M-PAY` | Lương | bảng công, phiếu lương, chi tiết, tệp phiếu | Payroll/Salary List/Detail |
| `M-MGR` | Đội | giám sát đội (trạng thái thật, không gộp riêng tư thành "CHƯA CA"), danh bạ | ManagerDashboardScreen, StaffScreen |
| `M-PROFILE` | Tôi | hồ sơ, sửa hồ sơ, nhãn vai trò đúng, ngày nghỉ (chỉ xem), phiên, hỗ trợ, cập nhật | ProfileScreen, EditProfileModal, ExemptDaysModal, AccountSessionsSheet, SupportModal, AppReleaseInfo |
| `M-DEV` | Developer | DeveloperLab, chẩn đoán | DeveloperLab, DiagnosticModal |
| `M-NOTI` | Thông báo đẩy | deep link mở đúng màn/bản ghi | PushNotificationsBridge |
| `M-SYS` | Cảnh báo hệ thống | quyền vị trí/nền/camera/thông báo, tối ưu pin, cập nhật app | BatteryOptimizationGuard, AppUpdateNotice |
| `M-INFRA` | (không vẽ) | dịch vụ nền, hàng đợi, đồng bộ | services/* |

## 3. Trạng thái hiển thị dùng chung
Đang tải (skeleton) · Trống · Lỗi (kèm Thử lại; 429 nói rõ "thử lại sau") · Không có quyền · Offline / đang chờ đồng bộ (đếm số mục chờ) · Ngoài khung giờ (nói rõ giờ).

## 4. Câu hỏi chặn thiết kế
1. **Cổng điều khoản (RB-299):** mount `/auth/terms*` ở backend (controller đã có) để cổng hoạt động, hay tạm tắt cổng?
2. **Ai được dùng app mobile:** chỉ nhân viên + MANAGER, hay cả ADMIN/SUPER_ADMIN/IT? Thanh tab ở §1 phụ thuộc câu này.
3. **MANAGER duyệt nghỉ phép trên mobile** (backend đã cho phép trong phạm vi) — làm không?
4. **Theo dõi khi không có ca** (`allowTrackingWithoutShift`, hiện không chạy): sửa cho chạy, hay bỏ cờ này?
5. **Tăng ca:** thêm nút "Bắt đầu tăng ca" và theo dõi GPS tới 22:00 như banner, hay sửa banner theo hành vi hiện tại (dừng 17:30)?
6. **Các lỗi đang hỏng ở §3 của ma trận** (danh bạ rỗng, báo cáo bị ghi đè, nhãn vai trò, nhãn PDF, lỗi mạng hiện như trống, hàng đợi xóa im lặng, "Duy trì đăng nhập", lịch sử check-in crash): sửa luôn trong đợt redesign mobile?

## 5. Quyết định của chủ sản phẩm (2026-11-03)
1. **Mọi vai trò** được dùng app mobile. Nhân viên: 5 tab (Hôm nay · Ca làm · Công việc · Lương · Tôi). MANAGER, ADMIN, SUPER_ADMIN, IT: tab **Đội** đứng đầu + Hôm nay · Ca làm · Công việc · Tôi (Lương nằm trong "Tôi"). Mọi màn backend cho phép đều có đường vào.
2. **MANAGER duyệt/từ chối đơn nghỉ trên mobile** trong phạm vi phòng/đội được gán (API có sẵn; không đổi quy tắc phạm vi).
3. **Tăng ca:** thêm nút "Bắt đầu tăng ca" (API có sẵn), GPS theo dõi trong ca tăng ca tới 22:00 như banner.
4. **Sửa hết các lỗi đang hỏng** ở `MOBILE-PARITY-MATRIX.md` §3 trong đợt redesign, gồm mount `/auth/terms*` ở backend (controller có sẵn) để cổng điều khoản hoạt động, và cho chạy theo dõi khi không có ca (`allowTrackingWithoutShift`).
5. Đã có trước: nhân viên chấm công linh hoạt nghỉ cố định 4 Chủ nhật đầu tháng từ 11/2026 (màn Ngày nghỉ chỉ xem); công chuẩn = số ngày trong tháng − 4.
