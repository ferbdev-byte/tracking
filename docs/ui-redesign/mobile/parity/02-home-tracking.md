# Parity 02 — Trang chủ, ca làm & theo dõi GPS, check-in, lịch sử, dịch vụ nền (`MT`)

- **Mảng:** 02 — Trang chủ (HomeTab), Ca làm (TrackingTab), check-in ảnh, lịch sử check-in, dịch vụ nền (GPS nền, foreground service, heartbeat, hàng đợi SQLite, đồng bộ/thử lại/cách ly, socket, khung riêng tư, khôi phục ca).
- **Nguồn kiểm kê:** `docs/ui-redesign/mobile/inventory/02-home-tracking.md`
- **Số dòng:** 99 (MT-001 … MT-099)
- **Theo trạng thái:** GIỮ NGUYÊN 83 · ẨN THEO QUYỀN 4 · CẦN LÀM RÕ 6 · ĐANG HỎNG 4 · GỘP 1 · CHƯA CÓ UI 1 · ĐỔI CHỖ 0

Quy ước: đường dẫn tương đối `apps/mobile/src/`; `tests/` = `apps/mobile/tests/`. "BE-AUTH" = mọi vai trò đã đăng nhập có phiên hợp lệ (`apps/api-server/src/routes/index.ts:74-76`). "Mọi vai trò Home" = vai trò ∉ {MANAGER, ADMIN}.

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MT-001 | Thanh tab | Tab "Trang chủ" | ∉ MANAGER/ADMIN / — | M-TAB › tab 1 "Trang chủ" (MANAGER/ADMIN: "Giám sát") | ẨN THEO QUYỀN | CHƯA CÓ → component (tab theo vai trò) |
| MT-002 | Trang chủ | Logo "FieldPulse" + nút avatar → Hồ sơ | Mọi vai trò Home / — | M-HOME › đầu trang › avatar | GIỮ NGUYÊN | tests/mobile-presentation.test.cjs |
| MT-003 | Trang chủ | Lời chào "Chào {tên} 👋", câu dẫn, ngày | Mọi vai trò Home / — | M-HOME › đầu trang › lời chào | GIỮ NGUYÊN | tests/mobile-presentation.test.cjs |
| MT-004 | Trang chủ | Thẻ "Ca làm hôm nay" + trạng thái "Trong ca/Tạm nghỉ/Tăng ca/Chưa vào ca" | Mọi vai trò Home / — (đọc bộ nhớ máy) | M-HOME › thẻ ca làm › nhãn trạng thái | GIỮ NGUYÊN | tests/mobile-presentation.test.cjs |
| MT-005 | Trang chủ | "Thời gian làm việc" HHh MMm (chặn 17:30/22:00, trừ giờ tạm rời) | Mọi vai trò Home / — | M-HOME › thẻ ca làm › đồng hồ | GIỮ NGUYÊN | tests/mobile-presentation.test.cjs (hiển thị); CHƯA CÓ → unit (công thức chặn/trừ break) |
| MT-006 | Trang chủ | Dòng gợi ý trạng thái ca | Mọi vai trò Home / — | M-HOME › thẻ ca làm › dòng gợi ý | GIỮ NGUYÊN | tests/mobile-presentation.test.cjs |
| MT-007 | Trang chủ | Nút "Vào ca làm"/"Mở ca làm việc" (hiệu ứng giả rồi mở tab Ca làm, không bắt đầu ca) | Mọi vai trò Home / — | M-HOME › thẻ ca làm › nút chính | CẦN LÀM RÕ | CHƯA CÓ → component (điều hướng) |
| MT-008 | Trang chủ | Dòng kết nối: "Ngoại tuyến · …" / "{n} mục đang chờ đồng bộ" / "Dữ liệu của bạn đã được đồng bộ" | Mọi vai trò Home / — | M-HOME › dưới thẻ ca › trạng thái đồng bộ | GIỮ NGUYÊN | CHƯA CÓ → component (đếm hàng đợi) |
| MT-009 | Trang chủ | Cảnh báo "Chưa có quyền vị trí. Kiểm tra quyền trước khi vào ca." | Mọi vai trò Home / — | M-HOME › cảnh báo quyền (dùng chung M-SYS) | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-010 | Trang chủ | Lối tắt "Phiếu lương" + chấm chưa đọc | Mọi vai trò Home / BE-AUTH (`/payroll/my-salary-slips`) | M-HOME › lối tắt › "Phiếu lương" → M-PAY | GIỮ NGUYÊN | tests/mobile-presentation.test.cjs |
| MT-011 | Trang chủ | Lối tắt "Bảng công" + chấm chưa đọc | Mọi vai trò Home / BE-AUTH (`/payroll/my-slips`) | M-HOME › lối tắt › "Bảng công" → M-PAY | GIỮ NGUYÊN | tests/mobile-presentation.test.cjs |
| MT-012 | Trang chủ | Lối tắt "Xin phép" | Mọi vai trò Home / (mảng Nghỉ phép) | M-HOME › lối tắt › "Xin phép" → M-LEAVE | GIỮ NGUYÊN | tests/mobile-presentation.test.cjs |
| MT-013 | Trang chủ | Lối tắt "Báo cáo" | Mọi vai trò Home / (mảng Báo cáo) | M-HOME › lối tắt › "Báo cáo" → M-REPORT | GIỮ NGUYÊN | tests/mobile-presentation.test.cjs |
| MT-014 | Trang chủ | Lối tắt "Nhân sự" | role ≠ EMPLOYEE (thực tế IT/SUPER_ADMIN/ACCOUNTANT) / (mảng Nhân sự) | M-HOME › lối tắt › "Nhân sự" → M-MGR | ẨN THEO QUYỀN | tests/mobile-presentation.test.cjs (ẩn mặc định) |
| MT-015 | Trang chủ | Quy tắc chấm chưa đọc (so id phiếu mới nhất với `last_seen_*`) | Mọi vai trò Home / BE-AUTH | M-HOME › lối tắt › chấm chưa đọc | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MT-016 | Trang chủ | "Nhịp hoạt động": thẻ thông báo lương/bảng công chưa đọc → đánh dấu đã đọc + mở chi tiết/danh sách | Mọi vai trò Home / BE-AUTH (`/notifications/my`, `PUT /notifications/:id/read`, chỉ của chính mình) | M-HOME › "Nhịp hoạt động" › thẻ thông báo | GIỮ NGUYÊN | CHƯA CÓ → component (đánh dấu đọc + điều hướng) |
| MT-017 | Trang chủ | Thẻ trống "Mọi thứ đã sẵn sàng"/"Ca làm của bạn đang mở" | Mọi vai trò Home / — | M-HOME › "Nhịp hoạt động" › trạng thái trống | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-018 | Trang chủ | Liên kết "Công việc có nhịp. Riêng tư có ranh giới." → Ca làm | Mọi vai trò Home / — | M-HOME › cuối trang › liên kết quyền riêng tư → M-SHIFT | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-019 | Trang chủ | Kéo để làm mới | Mọi vai trò Home / — | M-HOME › kéo làm mới | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-020 | Trang chủ | Tự làm mới khi focus + sự kiện `payroll-data-changed` | Mọi vai trò Home / BE-AUTH | M-HOME (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-021 | Trang chủ | Hiệu ứng vào trang + rung phản hồi (tôn trọng giảm chuyển động) | Mọi vai trò Home / — | M-HOME (chuyển động) | GIỮ NGUYÊN | tests/motion-preference.test.cjs; tests/mobile-motion.test.cjs |
| MT-022 | Trang chủ › Thời tiết | Thẻ thời tiết: khu vực (mặc định "Rạch Giá"), mô tả, nhiệt độ, "Dữ liệu cũ · chưa cập nhật được" | Mọi vai trò Home / ngoài (MET Norway) | M-HOME › thẻ thời tiết | GIỮ NGUYÊN | tests/weather.test.cjs |
| MT-023 | Trang chủ › Thời tiết | Tự cập nhật (60 s, tối thiểu 15 phút/lần, chỉ dùng vị trí khi đang trong ca & khung GPS, làm tròn ~5 km) | Mọi vai trò Home / ngoài | M-HOME › thẻ thời tiết (không vẽ) | GIỮ NGUYÊN | tests/weather.test.cjs |
| MT-024 | Trang chủ › Thời tiết | Nút "Nơi tôi đang ở" → hộp "Thời tiết nơi bạn đang ở" ["Hủy","Cập nhật một lần"] | Mọi vai trò Home / ngoài | M-HOME › thẻ thời tiết › nút "Nơi tôi đang ở" | GIỮ NGUYÊN | tests/weather.test.cjs (một phần); CHƯA CÓ → component (luồng đồng ý) |
| MT-025 | Trang chủ › Thời tiết | Liên kết "MET Norway · CC BY 4.0" | Mọi vai trò Home / — | M-HOME › thẻ thời tiết › ghi nguồn | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-026 | Thanh tab | Tab "Ca làm" | Mọi vai trò / — | M-TAB › tab "Ca làm" | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-027 | Ca làm (chưa vào ca) | Bảng "Bắt đầu ca khi bạn sẵn sàng." + thẻ "Ca làm & quyền riêng tư" ("Giờ hành chính: 08:00 - 17:30", 2 biến thể ghi chú) | Mọi vai trò / — | M-SHIFT › trạng thái chưa vào ca › thẻ quyền riêng tư | CẦN LÀM RÕ | tests/mobile-presentation.test.cjs |
| MT-028 | Ca làm (chưa vào ca) | Nút "Bắt đầu ca làm" (khung 07:30–08:15, IT bỏ qua; lỗi "Chưa được vào ca"; ngoại tuyến → hàng đợi) | Mọi vai trò / BE-AUTH + đúng userId + khung giờ (IT bỏ qua) | M-SHIFT › thẻ ca làm › nút "Bắt đầu ca" | GIỮ NGUYÊN | tests/tracking-admission-order.test.cjs; CHƯA CÓ → integration (ánh xạ lỗi 400/403/409/422) |
| MT-029 | Ca làm | Xin quyền vị trí → "Luôn cho phép" → thông báo (Android 13+), hộp "Cần quyền vị trí"/"Cần quyền 'Luôn cho phép'" | Mọi vai trò (chỉ khi trong khung GPS & không tạm dừng dev) / — | M-SYS › luồng xin quyền vị trí/nền/thông báo (gọi từ M-SHIFT) | GIỮ NGUYÊN | CHƯA CÓ → component (luồng quyền) |
| MT-030 | Ca làm | Quy tắc lấy GPS khi vào ca (gần nhất <2 phút & <200 m, mới 9 s, dự phòng <500 m) | Mọi vai trò / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MT-031 | Ca làm (ngoại tuyến) | Hàng đợi START ngoại tuyến; bị từ chối `ATTENDANCE_START_WINDOW` → về NO_SHIFT | Mọi vai trò / BE-AUTH | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → integration |
| MT-032 | Ca làm (trong ca) | Đầu trang "Đang trong ca làm," + tên + giờ + ngày | Mọi vai trò / — | M-SHIFT › đầu trang | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-033 | Ca làm (trong ca) | Đồng hồ đo: tiêu đề, "TẠM DỪNG GHI VỊ TRÍ"/"CÓ TÍN HIỆU VỊ TRÍ"/"ĐANG CHỜ TÍN HIỆU", "VỊ TRÍ GẦN NHẤT", "ĐỘ CHÍNH XÁC", "KẾT NỐI MẠNG"/"ĐANG NGOẠI TUYẾN" | Mọi vai trò / — | M-SHIFT › thẻ trạng thái GPS | GIỮ NGUYÊN | tests/mobile-presentation.test.cjs |
| MT-034 | Ca làm (trong ca) | Nút "Đồng bộ dữ liệu" (không ép, tôn trọng backoff) | Mọi vai trò / BE-AUTH | M-SHIFT › thẻ trạng thái GPS › nút đồng bộ | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-035 | Ca làm (trong ca) | Đồng hồ HH:MM:SS chạy mỗi giây | Mọi vai trò / — | M-SHIFT › thẻ trạng thái › thời gian làm việc | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MT-036 | Ca làm (ACTIVE) | Dòng "Nghỉ trưa 11:30 - 13:00: …" / "Ngoài giờ GPS (07:30 - 11:30, 13:00 - 17:30)" (làm mới 60 s) | Mọi vai trò / — | M-SHIFT › thanh thao tác › dòng chính sách | GIỮ NGUYÊN | tests/shift-lifecycle-mobile.test.ts (chính sách) |
| MT-037 | Ca làm (ACTIVE) | Nút "Check In" (khóa ngoài khung GPS) + xin quyền camera | Mọi vai trò / BE `checkin.create` | M-SHIFT › thanh thao tác › nút "Check-in ảnh" | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-038 | Ca làm › Camera | Màn chụp "Chụp ảnh tại điểm check-in", "CHỤP ẢNH", đóng | Mọi vai trò / — | M-SHIFT › check-in ảnh › bước chụp | GIỮ NGUYÊN | CHƯA CÓ → e2e (thiết bị) |
| MT-039 | Ca làm › Xem trước | "XÁC NHẬN CHECK-IN", "TẢI LÊN" (bước tiến trình), "Chụp lại", "Hủy", màn "Đã Check-in"/"Đã lưu offline, chưa gửi lên server" | Mọi vai trò / — | M-SHIFT › check-in ảnh › bước xem trước & kết quả | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-040 | Ca làm › Xem trước | Tải check-in (lưu ảnh, GPS, "Vẫn gửi (Không GPS)", lỗi máy chủ giữ ảnh, mạng lỗi → hàng đợi) | Mọi vai trò / BE-AUTH + `checkin.create` + khung GPS + tạm dừng dev | M-SHIFT › check-in ảnh › tải lên | GIỮ NGUYÊN | CHƯA CÓ → integration |
| MT-041 | Ca làm (OVERTIME) | Nút "Check In" khi tăng ca (không khóa theo khung) | Mọi vai trò / BE từ chối sau 17:30 | M-SHIFT › thanh thao tác (tăng ca) › "Check-in ảnh" | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-042 | Ca làm | Check-in tăng ca không ảnh/không GPS (nhánh chết) | — / BE `checkin.create` | M-SHIFT › check-in (chưa có nút gọi) | CẦN LÀM RÕ | CHƯA CÓ → unit |
| MT-043 | Ca làm (ACTIVE/OVERTIME) | Nút "Tạm Rời Ca" (chỉ khi có mạng) | Mọi vai trò / BE-AUTH (ca mở, ACTIVE/OVERTIME) | M-SHIFT › thanh thao tác › "Tạm rời ca" | GIỮ NGUYÊN | CHƯA CÓ → integration |
| MT-044 | Ca làm (ON_BREAK) | "ĐANG TẠM RỜI CA (GPS TẠM DỪNG)" + "TIẾP TỤC LÀM VIỆC" (ngoại tuyến → hàng đợi RESUME) | Mọi vai trò / BE-AUTH (422 `PRIVACY_WINDOW`) | M-SHIFT › thanh thao tác › "Tiếp tục làm việc" | GIỮ NGUYÊN | CHƯA CÓ → integration |
| MT-045 | Ca làm | Xác nhận buổi chiều mới bật lại GPS (sau 13:00) | Mọi vai trò / BE-AUTH | M-SHIFT › thanh thao tác › "Tiếp tục làm việc" (cùng nút MT-044) | GIỮ NGUYÊN | tests/shift-privacy.test.cjs |
| MT-046 | Ca làm (OVERTIME) | Dải "ĐANG TĂNG CA (THEO DÕI ĐẾN 22:00)" — GPS thực tế dừng 17:30 | OVERTIME (chỉ qua khôi phục từ server) / — | M-SHIFT › thanh thao tác › nhãn tăng ca | ĐANG HỎNG | CHƯA CÓ → unit (chính sách tăng ca) |
| MT-047 | Ca làm (trong ca) | Nút "Kết Thúc Ca" → "Kết thúc ca làm việc hôm nay?" ["Hủy","Kết thúc"]; dừng mọi dịch vụ | Mọi vai trò / BE-AUTH + đúng userId | M-SHIFT › thanh thao tác › "Kết thúc ca" | GIỮ NGUYÊN | CHƯA CÓ → integration |
| MT-048 | Ca làm (ACTIVE sau 17:30) | Nút khóa "Ca đã kết thúc lúc 17:30" | Mọi vai trò / — | M-SHIFT › thanh thao tác › trạng thái khóa | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-049 | Ca làm (ACTIVE) | Nhắc "Nhắc nhở kết thúc ca" lúc 17:15 và 17:25 | Mọi vai trò / — | M-SHIFT › hộp nhắc (M-SYS) | GIỮ NGUYÊN | CHƯA CÓ → unit (lịch nhắc) |
| MT-050 | Ca làm (trong ca) | "Nhật ký hoạt động" check-in hôm nay + trạng thái đồng bộ | Mọi vai trò / — (SQLite) | M-SHIFT › nhật ký trong ca (liên kết M-HIST) | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-051 | Ca làm (Android) | Thẻ "Mẹo duy trì GPS khi khóa máy" ["Mở Cài đặt","Đã hiểu"] | Android / — | M-SYS › nhắc tối ưu pin (gộp với MT-052) | GỘP | CHƯA CÓ → component |
| MT-052 | Ca làm (Android, ACTIVE) | Bảng "Cần tắt tiết kiệm pin" ["Mở cài đặt Pin","Bỏ qua, không nhắc lại"] | Android / — | M-SYS › nhắc tối ưu pin | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-053 | Ca làm | Huy hiệu "⚡ DIAGNOSTIC ACTIVE" (chạm 5 lần mở chẩn đoán) | developer / (M-DEV) | M-DEV › lối vào từ M-SHIFT | ẨN THEO QUYỀN | CHƯA CÓ → component |
| MT-054 | Ca làm | Hộp "Lỗi khởi động ca" ["Thoát ca","Thử lại"] | Mọi vai trò / — | M-SYS › hộp lỗi khôi phục | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MT-055 | Ca làm | Đối soát ca với server khi mở/`shift_restored` + làm mới hồ sơ (`/auth/me`) | Mọi vai trò / BE-AUTH | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/tracking-admission-order.test.cjs |
| MT-056 | Ca làm | Theo dõi GPS tiền cảnh (2 s, bỏ >500 m, lưu SQLite, phát socket) | Mọi vai trò (trong khung & ca) / socket kiểm tra ca + khung | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MT-057 | Ca làm | Quay lại app → khởi động lại theo dõi | Mọi vai trò / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/tracking-foreground-recovery.test.cjs |
| MT-058 | Ca làm | Có mạng lại → `syncAll` + tải lại nhật ký | Mọi vai trò / BE-AUTH | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → component |
| MT-059 | Ca làm (chưa vào ca) | Theo dõi không cần ca (`allowTrackingWithoutShift`) — bị chặn bởi mọi cổng riêng tư | cờ do SUPER_ADMIN bật / BE cần ca mở | M-INFRA (không vẽ) + ghi chú ở M-SHIFT | ĐANG HỎNG | CHƯA CÓ → integration |
| MT-060 | Ca làm | Tạm dừng GPS của developer (dừng theo dõi, chặn check-in, bỏ toạ độ) | developer / BE `rejectGpsPoint` | M-DEV (trạng thái) + M-INFRA | ẨN THEO QUYỀN | tests/developer-gps-privacy.test.cjs; tests/shift-privacy.test.cjs |
| MT-061 | Lịch sử Check-in | Màn "Lịch sử Check-in" (route có, không có lối vào) | Mọi vai trò / — | M-HIST › danh sách (cần lối vào từ M-SHIFT/M-PROFILE) | ĐANG HỎNG | CHƯA CÓ → component (điều hướng) |
| MT-062 | Lịch sử Check-in | Danh sách theo ngày, ảnh có dấu giờ/toạ độ, nhãn "Đã đồng bộ/Lỗi đồng bộ/Chờ đồng bộ" (lỗi khi không có toạ độ) | Mọi vai trò / — (SQLite) | M-HIST › danh sách theo ngày | ĐANG HỎNG | tests/checkin-photo-retention-cleanup.test.ts (chỉ đọc nguồn); CHƯA CÓ → component (dòng không GPS) |
| MT-063 | Thông báo hệ điều hành | Thông báo cục bộ "Tiếp tục làm việc chiều" 13:00/13:05/13:10 | Người đang trong ca, đã cấp quyền thông báo / — | M-NOTI › thông báo cục bộ PRIVACY_RESUME | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MT-064 | Thông báo hệ điều hành | Chạm PRIVACY_RESUME → tab Ca làm | đúng userId / — | M-NOTI › deep link → M-SHIFT | GIỮ NGUYÊN | CHƯA CÓ → unit (`notificationDestination` PRIVACY_RESUME) |
| MT-065 | Thông báo thường trực | Foreground service Android "FieldPulse — Đang theo dõi vị trí" / chỉ báo nền iOS | Khi tác vụ nền chạy / — | M-NOTI › thông báo thường trực (không vẽ trong app) | GIỮ NGUYÊN | tests/background-gps-reliability.test.cjs |
| MT-066 | Hộp hệ thống | "Khung giờ làm việc" / "…khung giờ 08:00 - 17:30." | Mọi vai trò / — | M-SYS › hộp ngoài giờ | CẦN LÀM RÕ | CHƯA CÓ → unit |
| MT-067 | Khởi động app | "Lưu ý hệ thống" (điểm GPS nền bị bỏ lỡ do cập nhật CSDL) | Mọi vai trò / — | M-SYS › hộp cảnh báo khởi động | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MT-068 | Khởi động/quay lại app | "Lỗi khôi phục ca" ["Thoát ca","Thử lại"] | Mọi vai trò / — | M-SYS › hộp lỗi khôi phục | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MT-069 | Nền | Tác vụ định vị nền (lọc riêng tư, ON_BREAK, khung giờ, độ chính xác, Kalman, lưu, đồng bộ nhẹ) | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/background-gps-reliability.test.cjs; tests/diagnostic-counts.test.ts |
| MT-070 | Nền | Bắt đầu theo dõi nền (High, 3 s, 2 m; Android chỉ khi app hiển thị) | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/background-service-lifecycle.test.cjs |
| MT-071 | Nền | Dừng theo dõi nền (kết thúc ca, riêng tư, đăng xuất, START bị từ chối, điều khoản) | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/background-service-lifecycle.test.cjs |
| MT-072 | Nền (Android native) | Hạn chót riêng tư ở tầng native (11:30/17:30) | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/native-privacy-deadline.test.cjs |
| MT-073 | Nền | Heartbeat 2 phút + khi quay lại app | — / BE-AUTH (cần ca mở) | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MT-074 | Nền | Vòng đồng bộ 5 s, backoff 15 s/60 s, Retry-After ≤60 s | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/syncLocationsOnly.test.ts |
| MT-075 | Nền | `syncAll` theo thứ tự + khóa + watchdog 45 s/120 s | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/watchdog.test.ts |
| MT-076 | Nền | Đồng bộ chấm công START/RESUME/END, cách ly 400/403/404/409/422 | — / BE-AUTH + đúng userId | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/gap004-retention-and-retry.test.ts |
| MT-077 | Nền | Đồng bộ vị trí (chặn khi START chờ, 409 cooldown 30 s + lùi 1/2/5/10 phút, 403 → OUT_OF_SHIFT) | — / BE-AUTH + đúng userId | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/syncLocationsOnly.test.ts |
| MT-078 | Nền | Đồng bộ nhẹ khi chạy nền (≥10 s, 1 lô 100) | — / BE-AUTH | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/syncLocationsOnly.test.ts |
| MT-079 | Nền | Đồng bộ check-in (lô không ảnh, từng ảnh multipart; cách ly giữ ảnh) | — / BE `checkin.create` | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/gap002b-sync-403-quarantine.test.ts |
| MT-080 | Nền | Lược đồ SQLite `tracking.db` + nâng cấp cột | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/gap003-sqlite-schema-upgrade.test.ts |
| MT-081 | Nền | Dọn dữ liệu khi khởi động (đã đồng bộ >7 ngày; ảnh đã đồng bộ >24 h) | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/checkin-photo-retention-cleanup.test.ts; tests/gap004-retention-and-retry.test.ts |
| MT-082 | Nền | `purgeSyncedCheckinPhotos` (không được gọi) | — / — | M-INFRA (không vẽ) | CẦN LÀM RÕ | CHƯA CÓ → unit |
| MT-083 | Nền | Mở cách ly OUT_OF_SHIFT/MAX_RETRIES khi START đồng bộ thành công | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/gap004-retention-and-retry.test.ts; tests/syncLocationsOnly.test.ts |
| MT-084 | Nền | Hàng đợi tách theo người dùng; đăng xuất giữ hàng đợi | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/gap001-mobile-sqlite-ownership.test.ts |
| MT-085 | Nền | Cổng riêng tư khi ghi (vị trí, check-in, chấm công) | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/developer-gps-privacy.test.cjs |
| MT-086 | Nền | Socket.IO (kết nối, `client_location_update`, `force_logout`) | Mọi người đã đăng nhập / BE socket kiểm tra ca + khung + dev pause | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/socket-lifecycle.test.cjs |
| MT-087 | Nền | Quy tắc `canCollectLocation` | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/shift-privacy.test.cjs |
| MT-088 | Nền | Cưỡng chế riêng tư cục bộ mỗi 10 s (17:30 → ENDED, sau 11:30 → ON_BREAK) | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/shift-privacy.test.cjs |
| MT-089 | Nền | Khôi phục ca khi khởi động/quay lại (server → máy, khởi động dịch vụ) | — / BE-AUTH | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/tracking-admission-order.test.cjs (một phần); CHƯA CÓ → integration (mạng) |
| MT-090 | Nền | 401 / 403 ACCOUNT_DISABLED → đăng xuất, giữ hàng đợi, bỏ qua captive portal | — / BE-AUTH | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/token-session-hardening.test.cjs (mảng đăng nhập) |
| MT-091 | Nền | Bộ lọc Kalman (tham số tiền cảnh/nền, reset >300 m) | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/background-gps-reliability.test.cjs |
| MT-092 | Nền | Tiện ích chính sách giờ (đồng bộ với backend) | — / BE dùng bản giống hệt | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/shift-lifecycle-mobile.test.ts |
| MT-093 | Nền | Bộ rung phản hồi (tôn trọng giảm chuyển động) | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/motion-preference.test.cjs (gián tiếp) |
| MT-094 | Nền | Ghi log/chỉ số chẩn đoán GPS & đồng bộ | — / — | M-INFRA (không vẽ) → hiển thị ở M-DEV | GIỮ NGUYÊN | tests/diagnostic-counts.test.ts; tests/diagnostic-report.test.cjs |
| MT-095 | Nền | Dịch vụ thời tiết MET Norway (User-Agent, cache theo người dùng) | — / ngoài | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/weather.test.cjs |
| MT-096 | (legacy) | `HomeScreen.backup.tsx` (dữ liệu giả "Nguyễn Văn A") | — / — | M-INFRA (không vẽ) — giữ file | CẦN LÀM RÕ | CHƯA CÓ → không cần (file không được import) |
| MT-097 | (chỉ backend) | Bắt đầu tăng ca `POST /attendance/overtime/start` | — / BE-AUTH | M-SHIFT › thanh thao tác › "Bắt đầu tăng ca" (chưa có) | CHƯA CÓ UI | CHƯA CÓ → integration |
| MT-098 | Nền | Khác biệt Android/iOS (foreground service, quyền thông báo, pin, chế độ nền iOS, chiều cao tab) | — / — | M-INFRA (không vẽ) | GIỮ NGUYÊN | tests/background-service-lifecycle.test.cjs (Android) |
| MT-099 | Hệ điều hành | Chuỗi giải thích quyền vị trí/nền/camera/thư viện ảnh | — / — | M-SYS › hộp xin quyền của hệ điều hành | GIỮ NGUYÊN | CHƯA CÓ → config snapshot |
