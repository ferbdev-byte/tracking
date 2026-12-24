# BẢNG KIỂM KÊ TÍNH NĂNG ỨNG DỤNG FIELD_PULSE MOBILE (TRƯỚC KHI CẢI TIẾN GIAO DIỆN)

> **Mục đích**: Khóa tính năng (Feature Lock) - Đảm bảo cải tiến 100% diện mạo và trải nghiệm UI/UX mà không làm mất, ẩn, hoặc thay đổi bất kỳ hành vi/logic nào của người dùng.

---

## 1. ĐIỀU HƯỚNG CHUNG (AppNavigator.tsx)

| STT | Tên thành phần / Tính năng | File:Line | Cách truy cập / Hành vi |
| :--- | :--- | :--- | :--- |
| N1 | Phân quyền Tab theo vai trò (`isManagerOrAdmin`) | `AppNavigator.tsx:103-118` | Nếu là MANAGER/ADMIN: hiển thị Tab "Giám sát" (`ManagerDashboardTab`), ngược lại hiển thị Tab "Tổng quan" (`HomeTab`). |
| N2 | 4 Tab chính cố định | `AppNavigator.tsx:110-118` | Tab 1: Tổng quan / Giám sát; Tab 2: Nhiệm vụ (`TasksTab`); Tab 3: Hiện trường (`TrackingTab`); Tab 4: Hồ sơ (`ProfileTab`). |
| N3 | Custom Tab Bar hiệu ứng kính BlurView | `AppNavigator.tsx:33-69` | Hiển thị icon (Home/LayoutDashboard, ClipboardList, MapPin, User), active dot, nhãn tiếng Việt, chiều cao chuẩn theo OS (`TAB_BAR_HEIGHT`). |
| N4 | Stack Navigator các màn hình con | `AppNavigator.tsx:122-141` | Chuyển tới: `Login`, `MainTabs`, `CheckinHistory`, `TaskDetail`, `LeaveScreen`, `ReportScreen`, `StaffScreen`. |
| N5 | Tự động đồng bộ ca làm từ server khi mở app | `AppNavigator.tsx:84-92` | Gọi `syncShiftFromServer(user.id)` và `restoreActiveShiftRuntime(user.id)` nếu trạng thái ca là `ACTIVE`. |

---

## 2. MÀN HÌNH ĐĂNG NHẬP (LoginScreen.tsx)

| STT | Tên thành phần / Tính năng | File:Line | Cách truy cập / Hành vi |
| :--- | :--- | :--- | :--- |
| L1 | Khối Logo và Tên thương hiệu | `LoginScreen.tsx:131-144` | Biểu tượng MapPin nền gradient, tiêu đề "FieldPulse", phụ đề "Intelligent Workspace". |
| L2 | Ô nhập "Tài khoản" | `LoginScreen.tsx:148-163` | `TextInput`, placeholder "Nhập tên đăng nhập...", icon User, `autoCapitalize="none"`, `editable={!loading}`. |
| L3 | Ô nhập "Mật khẩu" | `LoginScreen.tsx:165-180` | `TextInput`, placeholder "Nhập mật khẩu...", icon KeySquare, `secureTextEntry`, `editable={!loading}`. |
| L4 | Checkbox "Duy trì đăng nhập" | `LoginScreen.tsx:182-191` | Nút bấm bật/tắt state `rememberMe`, lưu vào AsyncStorage `'remember_me'`. |
| L5 | Nút "ĐĂNG NHẬP" | `LoginScreen.tsx:193-208` | `AnimatedButton` kích hoạt `handleLogin` (L67-111): kiểm tra rỗng, gọi API `/api/v1/auth/login`, lưu `auth_token`, kết nối socket, chuyển trang. |
| L6 | Hiển thị đang tải trên nút | `LoginScreen.tsx:199-206` | Khi `loading=true`: hiện `ActivityIndicator` trắng, vô hiệu hóa nút bấm và ô nhập. |
| L7 | Cảnh báo máy chủ khởi động chậm | `LoginScreen.tsx:211-215` | Hiện sau 5 giây chờ API: *"Máy chủ đang khởi động, vui lòng đợi (có thể mất tới 1 phút)"*. |
| L8 | Tự động đăng nhập | `LoginScreen.tsx:44-65` | Đọc `auth_token` và `user` trong AsyncStorage, tự động chuyển `MainTabs` nếu hợp lệ. |
| L9 | Bàn phím không che form | `LoginScreen.tsx:121-127` | `KeyboardAvoidingView` + `ScrollView` với `keyboardShouldPersistTaps="always"`. |

---

## 3. MÀN HÌNH CHÍNH / TỔNG QUAN (HomeScreen.tsx)

| STT | Tên thành phần / Tính năng | File:Line | Cách truy cập / Hành vi |
| :--- | :--- | :--- | :--- |
| H1 | Header: Ngày tháng & Lời chào | `HomeScreen.tsx:268-280` | Thứ, ngày, tháng tiếng Việt (`vi-VN`); Họ tên hoặc username nhân viên. |
| H2 | Avatar người dùng & Trạng thái Online | `HomeScreen.tsx:282-380` | Vòng sóng ripple liên tục, ảnh đại diện `profile.avatarUrl` hoặc icon User; Chấm tròn xanh (Online) / cam (Offline). |
| H3 | Pill trạng thái Mạng (ONLINE / OFFLINE) | `HomeScreen.tsx:384-408` | Icon Wifi xanh khi Online; WifiOff đỏ khi mất mạng. |
| H4 | Pill dữ liệu chờ đồng bộ (ĐANG CHỜ) | `HomeScreen.tsx:409-421` | Hiện icon CloudOff và số lượng `{queueCount} ĐANG CHỜ` nếu có dữ liệu offline chưa gửi. |
| H5 | Cảnh báo thiếu quyền vị trí | `HomeScreen.tsx:424-435` | Hiện hộp cảnh báo đỏ nếu `!hasLocationPerm`: *"Bạn chưa cấp quyền Vị trí..."*. |
| H6 | Hero Card: Trạng thái ca làm việc | `HomeScreen.tsx:438-472` | Phụ đề & Tiêu đề: "TRẠNG THÁI CA LÀM / Đang hoạt động" nếu active; "SẴN SÀNG LÀM VIỆC / Chưa vào ca" nếu chưa có ca. |
| H7 | Hero Card: Bộ đếm thời gian ca làm | `HomeScreen.tsx:474-483` | Hiển thị `elapsedTime` ("00h 00m"), tự động dừng chặn tại mốc 17:30 UTC+7. |
| H8 | Hero Card: Nút hành động chính | `HomeScreen.tsx:485-523` | Nếu Active: nút "Theo dõi lộ trình" chuyển sang `TrackingTab`; Nếu Chưa vào ca: nút "Bắt đầu làm việc" chuyển sang `TrackingTab`. |
| H9 | Quick Actions: Nút "Xin phép" | `HomeScreen.tsx:533-551` | Chuyển sang màn hình `LeaveScreen`. |
| H10 | Quick Actions: Nút "Báo cáo" | `HomeScreen.tsx:553-571` | Chuyển sang màn hình `ReportScreen`. |
| H11 | Quick Actions: Nút "Nhân sự" | `HomeScreen.tsx:573-593` | Chỉ hiển thị khi `role !== 'EMPLOYEE'`, chuyển sang màn hình `StaffScreen`. |
| H12 | Bento Stat: GPS Tracking | `HomeScreen.tsx:598-631` | Hiển thị trạng thái "Hoạt động" (xanh) hoặc "Tạm dừng" (xám). |
| H13 | Bento Stat: Trạng thái đồng bộ | `HomeScreen.tsx:633-670` | Hiển thị "Đã hoàn tất" (xanh) hoặc `{queueCount} chờ xử lý` (cam). |
| H14 | Activity Timeline: Tiến trình hoạt động | `HomeScreen.tsx:672-770` | Các mốc thời gian trong ngày (check-in, đang theo dõi vị trí...), thanh phần trăm tiến độ ca làm việc. |
| H15 | Kéo để làm mới (Pull to refresh) | `HomeScreen.tsx:252-261` | `RefreshControl` kích hoạt `loadData()`. |

---

## 4. MÀN HÌNH HIỆN TRƯỜNG & CHỈNH CA / CHECK-IN (TrackingScreen.tsx)

| STT | Tên thành phần / Tính năng | File:Line | Cách truy cập / Hành vi |
| :--- | :--- | :--- | :--- |
| T1 | Trạng thái CHƯA VÀO CA (`NO_SHIFT` / `ENDED`) | `TrackingScreen.tsx:1458-1574` | Dashboard thông tin ca: giờ hành chính 08:00 - 17:30, bảo vệ quyền riêng tư (GPS tắt). |
| T2 | Nút "BẮT ĐẦU CA LÀM" | `TrackingScreen.tsx:1518-1573` | Kích hoạt `handleStartShift` (L587-745): yêu cầu quyền Foreground/Background/Notification; lấy GPS fresh với timeout 9s; gọi API `/api/v1/attendance/start`; lưu SQLite event; khởi động socket, foreground watch, background tracking, heartbeat, sync interval. |
| T3 | Trạng thái ĐANG TRONG CA (`ACTIVE`) | `TrackingScreen.tsx:1576-1824` | Hiển thị lời chào, đồng hồ thời gian thực, ngày tháng tiếng Việt. |
| T4 | Radar Tọa độ GPS & Nút Đồng bộ thủ công | `TrackingScreen.tsx:1605-1699` | Vòng tròn radar hiển thị trạng thái GPS, nút xoay `handleManualSync` (L547-560) ép đồng bộ toàn bộ hàng đợi; hiển thị khoảng cách và thời gian đã trôi qua. |
| T5 | Nhật ký hoạt động trong ca (`todayCheckins`) | `TrackingScreen.tsx:1701-1822` | Danh sách mốc check-in hôm nay: giờ, tọa độ lat/lng, ảnh thumbnail, trạng thái (Đã đồng bộ máy chủ / Lỗi mạng / Đang tải lên...). |
| T6 | Banner quy định theo giờ (Giờ nghỉ trưa & Ngoài giờ) | `TrackingScreen.tsx:1839-1862` | 11:30 - 13:00: *"Nghỉ trưa 11:30 - 13:00: GPS và chấm công tạm nghỉ"*; Ngoài 08:00 - 17:30: *"Ngoài giờ làm việc (08:00 - 17:30)"*. |
| T7 | Nút "Check In" (Hiện trường) | `TrackingScreen.tsx:1871-1889` | Kích hoạt `handleCapturePhoto("REGULAR")`, mở Modal Camera toàn màn hình. Bị disabled khi `policy !== 'ALLOWED'`. |
| T8 | Nút "Tăng Ca" (Overtime Check-in) | `TrackingScreen.tsx:1890-1903` | Kích hoạt `handleCapturePhoto("OVERTIME")`, ghi nhận check-in tăng ca không bắt buộc GPS/camera. |
| T9 | Nút "Kết Thúc Ca" | `TrackingScreen.tsx:1905-1943` | Kích hoạt `handleEndShift` (L747-899): hộp thoại xác nhận; đọc GPS; gọi `/api/v1/attendance/end`; lưu DB; ngắt socket; tắt background GPS và heartbeat. Nếu sau 17:30 hiển thị *"Ca đã kết thúc lúc 17:30"*. |
| T10 | Modal Camera chụp ảnh hiện trường | `TrackingScreen.tsx:1227-1301` | `CameraView` toàn màn hình: nút đóng X, khung ngắm `sceneFinder`, nút "CHỤP ẢNH" `takePicture` (chất lượng 0.5), thông tin bảo mật. |
| T11 | Modal Xem trước & Xác nhận Check-in | `TrackingScreen.tsx:1303-1413` | Hiển thị ảnh chụp, nút X hủy, nút "TẢI LÊN" (gửi FormData ảnh + GPS lên `/api/v1/checkins`), nút "Chụp lại" `retakeCheckin`, nút "Hủy". |
| T12 | Xử lý ngoại tuyến & Không GPS khi Check-in | `TrackingScreen.tsx:1059-1085, 1142-1146` | Nếu không có GPS: hỏi người dùng *"Vẫn gửi (Không GPS)"*; Nếu mất mạng: tự động lưu vào SQLite `isSynced = 0`, ảnh copy vào thư mục nội bộ `documentDirectory` bền vững. |
| T13 | Hoàn thành Check-in (Success Animation) | `TrackingScreen.tsx:1312-1325` | Vòng tròn xanh CheckCircle2: "Đã Check-in" (nếu online) hoặc "Đã lưu offline, chưa gửi lên server" (nếu offline). |
| T14 | Hộ tống pin (BatteryOptimizationGuard) | `TrackingScreen.tsx:1946` | Nhắc nhở người dùng tắt tối ưu hóa pin để không bị Android ngắt GPS chạy nền. |

---

## 5. MÀN HÌNH NHIỆM VỤ & ĐIỂM HẸN (TasksScreen.tsx & TaskDetailScreen.tsx)

| STT | Tên thành phần / Tính năng | File:Line | Cách truy cập / Hành vi |
| :--- | :--- | :--- | :--- |
| K1 | Danh sách nhiệm vụ được giao | `TasksScreen.tsx:87-147` | Thẻ nhiệm vụ: tiêu đề, mô tả, badge trạng thái (Chờ thực hiện / Đang thực hiện / Hoàn thành), thời hạn, số điểm hẹn, nút mở chi tiết. |
| K2 | Kéo để làm mới & Đồng bộ nhiệm vụ | `TasksScreen.tsx:47-55` | Kích hoạt `syncAll` và `fetchTasks(userId)`. |
| K3 | Trạng thái rỗng (Empty State) | `TasksScreen.tsx:81-85` | Thông báo: *"Chưa có nhiệm vụ nào được giao."*. |
| K4 | Chi tiết nhiệm vụ (`TaskDetailScreen.tsx`) | `TaskDetailScreen.tsx:34-110` | Header tên nhiệm vụ, danh sách các điểm hẹn (Point timeline) kèm tọa độ lat/lng. |
| K5 | Nút "Đánh dấu đã đến" từng điểm hẹn | `TaskDetailScreen.tsx:51-58` | Cập nhật trạng thái điểm hẹn thành `COMPLETED`, lưu hàng đợi offline `queueTaskUpdate` và kích hoạt `syncTaskUpdates`. |
| K6 | Nút cập nhật trạng thái nhiệm vụ | `TaskDetailScreen.tsx:100-135` | Bắt đầu nhiệm vụ (`IN_PROGRESS`) hoặc Hoàn thành nhiệm vụ (`COMPLETED`). |

---

## 6. MÀN HÌNH HỒ SƠ & CÀI ĐẶT (ProfileScreen.tsx, EditProfileModal.tsx, SupportModal.tsx)

| STT | Tên thành phần / Tính năng | File:Line | Cách truy cập / Hành vi |
| :--- | :--- | :--- | :--- |
| P1 | Thông tin cá nhân & Ảnh đại diện | `ProfileScreen.tsx:90-120` | Avatar lớn, họ tên, username, vai trò (Admin / Quản lý / Nhân viên), phòng ban. |
| P2 | Nút "Chỉnh sửa thông tin" | `ProfileScreen.tsx:135-150` | Mở `EditProfileModal.tsx` để cập nhật họ tên, số điện thoại, email. |
| P3 | Nút "Đổi mật khẩu" | `ProfileScreen.tsx:152-170` | Mở modal đổi mật khẩu: mật khẩu hiện tại, mật khẩu mới (tối thiểu 8 ký tự), xác nhận mật khẩu; gọi `/api/v1/auth/password/change`. |
| P4 | Nút "Trợ giúp & Hỗ trợ" | `ProfileScreen.tsx:172-185` | Mở `SupportModal.tsx` xem số hotline hỗ trợ kỹ thuật hoặc thông tin hệ thống. |
| P5 | Nút "ĐĂNG XUẤT" | `ProfileScreen.tsx:210-230` | Xóa `auth_token`, `user`, ngắt kết nối socket, điều hướng về `Login`. |

---

## 7. MÀN HÌNH LỊCH SỬ CHECK-IN (CheckinHistoryScreen.tsx)

| STT | Tên thành phần / Tính năng | File:Line | Cách truy cập / Hành vi |
| :--- | :--- | :--- | :--- |
| C1 | Danh sách check-in nhóm theo ngày | `CheckinHistoryScreen.tsx:63-125` | Gom nhóm theo `dateStr` (`vi-VN`), icon Calendar. |
| C2 | Thẻ chi tiết check-in | `CheckinHistoryScreen.tsx:75-120` | Thời gian, ảnh chụp hiện trường (thumbnail), tọa độ GPS, nhãn trạng thái đồng bộ (Đã đồng bộ / Chờ tải lên). |
| C3 | Trạng thái rỗng & Đang tải | `CheckinHistoryScreen.tsx:56-62` | `ActivityIndicator` khi tải; text *"Chưa có dữ liệu lịch sử."* khi rỗng. |

---

## 8. CÁC MÀN HÌNH MỞ RỘNG (LeaveScreen.tsx, ReportScreen.tsx, StaffScreen.tsx, ManagerDashboardScreen.tsx)

| STT | Tên thành phần / Tính năng | File:Line | Cách truy cập / Hành vi |
| :--- | :--- | :--- | :--- |
| E1 | `LeaveScreen`: Danh sách đơn nghỉ phép | `LeaveScreen.tsx:140-200` | Danh sách đơn: loại nghỉ (ốm, phép năm, không lương), ngày bắt đầu - kết thúc, lý do, trạng thái (Chờ duyệt / Đã duyệt / Từ chối). |
| E2 | `LeaveScreen`: Form gửi đơn xin nghỉ | `LeaveScreen.tsx:205-320` | Chọn loại nghỉ, chọn ngày bắt đầu & kết thúc (`DatePickerModal.tsx`), nhập lý do, nút "GỬI ĐƠN". |
| E3 | `ReportScreen`: Báo cáo hàng ngày | `ReportScreen.tsx:100-220` | Hiển thị báo cáo hôm nay (nếu có); ô nhập nội dung công việc hoàn thành trong ngày, nút gửi báo cáo. |
| E4 | `StaffScreen`: Danh bạ nhân sự | `StaffScreen.tsx:70-160` | Thanh tìm kiếm tên/phòng ban, danh sách nhân viên, nút gọi điện thoại nhanh (`Linking.openURL('tel:...')`). |
| E5 | `ManagerDashboardScreen`: Giám sát đội ngũ | `ManagerDashboardScreen.tsx:80-210` | Thống kê số lượng nhân viên online/offline, danh sách trạng thái từng nhân viên (LIVE, GẦN ĐÂY, TÍN HIỆU CŨ, OFFLINE), lần check-in cuối. |

---

## 9. QUY TẮC NGHIỆP VỤ CỐT LÕI (BẢO TOÀN TUYỆT ĐỐI)
1. **Quy tắc giờ làm việc**:
   - 08:00: Bắt đầu giờ hành chính.
   - 08:15: Giới hạn ca check-in đầu giờ.
   - 11:30 - 13:00: Giờ nghỉ trưa (tạm dừng định vị GPS & chấm công bảo vệ quyền riêng tư).
   - 13:00: Tiếp tục ca làm việc buổi chiều.
   - 17:30: Hết giờ hành chính, khóa nút và dừng GPS tự động.
2. **Quy tắc mạng và ngoại tuyến**:
   - Khi mất mạng: Tất cả tọa độ GPS, sự kiện ca làm việc, ảnh check-in đều ghi vào SQLite cục bộ (`LocationQueue`, `AttendanceQueue`, `CheckinQueue`).
   - Ảnh chụp được copy sang `documentDirectory` bền vững để không bị Android/iOS dọn rác bộ nhớ tạm.
   - Khi có mạng trở lại: `NetInfo.addEventListener` tự động kích hoạt `syncAll` đẩy dữ liệu lên server theo cơ chế tuần tự, chống nghẽn mạng.
3. **Quy tắc GPS**:
   - Tọa độ phát socket và lưu DB là đúng điểm máy giao, không làm mượt. Bộ lọc `LocationKalmanFilter` từng kéo điểm lùi khoảng 250 m khi xe chạy nên đã bỏ khỏi tác vụ nền (B228). Máy bỏ điểm sai số trên 500 m; server bỏ bước nhảy trên 150 km/h khi vẽ lộ trình.
   - Không spam socket: chỉ phát socket khi di chuyển hoặc sau chu kỳ định kỳ.
