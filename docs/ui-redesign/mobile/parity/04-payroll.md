# Parity 04 — Lương & phiếu lương (prefix `MP`)

- Khu vực: Lương & phiếu lương (Bảng công + Phiếu lương) của app mobile
- Nguồn kiểm kê: `docs/ui-redesign/mobile/inventory/04-payroll.md`
- Số hàng: **82**
- Theo trạng thái: `GIỮ NGUYÊN` 66 · `ẨN THEO QUYỀN` 6 · `ĐANG HỎNG` 5 · `CẦN LÀM RÕ` 3 · `CHƯA CÓ UI` 2 · `ĐỔI CHỖ` 0 · `GỘP` 0

Ghi chú vai trò: "Mọi vai trò" = mọi tài khoản đăng nhập được mobile (EMPLOYEE/USER, MANAGER, ADMIN, IT, ACCOUNTANT, SUPER_ADMIN); backend luôn giới hạn về **phiếu của chính mình**. BE = `authenticate + requireAuthSession` (`routes/index.ts:74-76`) + limiter 60/15 phút (`routes/payroll.ts:92-100`).

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MP-001 | Trang chủ | Ô lối tắt "Phiếu lương" + chấm chưa đọc | FE: có HomeTab (không MANAGER/ADMIN) / BE: — | M-HOME › Lối tắt › ô "Phiếu lương" | ẨN THEO QUYỀN | CHƯA CÓ → render test (mobile-presentation.test.cjs chỉ truyền prop, không assert) |
| MP-002 | Trang chủ | Ô lối tắt "Bảng công" + chấm chưa đọc | FE: như MP-001 / BE: — | M-HOME › Lối tắt › ô "Bảng công" | ẨN THEO QUYỀN | CHƯA CÓ → render test |
| MP-003 | Trang chủ | Tính chưa đọc + tìm thông báo lương (focus, sự kiện `payroll-data-changed`) | FE: có HomeTab / BE: mọi vai trò, của mình | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit (HomeScreen.checkPayrollAlerts) |
| MP-004 | Trang chủ › "Nhịp hoạt động" | Thẻ thông báo "Lương đã về" → đánh dấu đọc → danh sách phiếu lương | FE: có HomeTab / BE: thông báo của mình | M-NOTI + M-HOME › Nhịp hoạt động › thẻ thông báo | ẨN THEO QUYỀN | CHƯA CÓ → unit (openNotice); nguồn: payroll-publication-notification.test.ts |
| MP-005 | Trang chủ › "Nhịp hoạt động" | Thẻ thông báo "Bảng công đã có" → đánh dấu đọc → danh sách bảng công | FE: có HomeTab / BE: thông báo của mình | M-NOTI + M-HOME › Nhịp hoạt động › thẻ thông báo | ẨN THEO QUYỀN | CHƯA CÓ → unit; nguồn: payroll-publication-notification.test.ts |
| MP-006 | Hồ sơ | Dòng "Phiếu lương của tôi" + "MỚI" | FE: mọi vai trò / BE: — | M-PROFILE › Thông tin công việc › dòng "Phiếu lương của tôi" (dẫn M-PAY) | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-007 | Hồ sơ | Dòng "Bảng công của tôi" + "MỚI" | FE: mọi vai trò / BE: — | M-PROFILE › Thông tin công việc › dòng "Bảng công của tôi" (dẫn M-PAY) | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-008 | Hồ sơ | Kiểm tra "MỚI" cho 2 dòng | FE: mọi vai trò / BE: của mình | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MP-009 | (đẩy) | Chạm đẩy `SALARY_SLIP` → chi tiết/danh sách phiếu lương, chỉ khi đúng người dùng | FE: mọi vai trò / BE: gửi khi ACCOUNTANT/SUPER_ADMIN phát hành | M-NOTI › deep link → M-PAY › chi tiết phiếu lương | GIỮ NGUYÊN | push-notifications.test.cjs |
| MP-010 | (đẩy) | Chạm đẩy `PAYROLL` → chi tiết/danh sách bảng công | FE: mọi vai trò / BE: gửi khi SUPER_ADMIN phát hành | M-NOTI › deep link → M-PAY › chi tiết bảng công | GIỮ NGUYÊN | push-notifications.test.cjs |
| MP-011 | (nền) | Nhận đẩy / app active → phát `payroll-data-changed` | FE: mọi vai trò (sau TermsGate) / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit (PushNotificationsBridge) |
| MP-012 | Stack | 4 route `SalaryList`, `SalaryDetail`, `PayrollList`, `PayrollDetail` | FE: không gate / BE: của mình | M-INFRA (không vẽ) — giữ tên route cho deep link | GIỮ NGUYÊN | CHƯA CÓ → navigation test |
| MP-013 | Bảng công | Tiêu đề "Bảng công của tôi" + quay lại | FE: mọi vai trò / BE: — | M-PAY › Bảng công › đầu trang | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-014 | Bảng công | Tải danh sách khi focus (`/payroll/my-slips`) | FE: mọi vai trò / BE: của mình, đã phát hành | M-PAY › Bảng công › danh sách | GIỮ NGUYÊN | CHƯA CÓ → HTTP test (scope my-slips) |
| MP-015 | Bảng công | Kéo để làm mới | FE: mọi vai trò / BE: như MP-014 | M-PAY › Bảng công › danh sách (kéo xuống) | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-016 | Bảng công | "Đang tải bảng công..." | FE: mọi vai trò / BE: — | M-PAY › Bảng công › trạng thái tải | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-017 | Bảng công | Rỗng "Chưa có bảng công" (lỗi mạng/429 cũng hiện thế này) | FE: mọi vai trò / BE: — | M-PAY › Bảng công › trạng thái rỗng (+ cần trạng thái lỗi riêng) | ĐANG HỎNG | CHƯA CÓ → render test (empty vs error) |
| MP-018 | Bảng công | Thẻ "Bảng công tháng M/Y" + `periodName` (thay "bảng lương"→"Bảng công") | FE: mọi vai trò / BE: — | M-PAY › Bảng công › thẻ kỳ › tiêu đề | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-019 | Bảng công | Huy hiệu "MỚI" / "Đã phát hành" | FE: mọi vai trò / BE: — | M-PAY › Bảng công › thẻ kỳ › huy hiệu | GIỮ NGUYÊN | CHƯA CÓ → unit (last_seen) |
| MP-020 | Bảng công | "CÔNG TÍNH" — "min(thực tế, chuẩn)" | FE: mọi vai trò / BE: server tính | M-PAY › Bảng công › thẻ kỳ › số nổi bật | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-021 | Bảng công | Chip "Công chuẩn", "Công thực tế", "Nghỉ", "Tăng ca" | FE: mọi vai trò / BE: — | M-PAY › Bảng công › thẻ kỳ › hàng chỉ số | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-022 | Bảng công | "Phát hành: {ngày}" / "Đã hoàn tất" + "Xem chi tiết" | FE: mọi vai trò / BE: — | M-PAY › Bảng công › thẻ kỳ › chân thẻ | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-023 | Bảng công | Chạm thẻ → ghi đã xem (thẻ đầu) → chi tiết | FE: mọi vai trò / BE: — | M-PAY › Bảng công › chạm thẻ kỳ | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MP-024 | Chi tiết bảng công | Tiêu đề "Chi tiết bảng công" + quay lại | FE: mọi vai trò / BE: — | M-PAY › Chi tiết bảng công › đầu trang | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-025 | Chi tiết bảng công | Tải chi tiết (`/payroll/my-slips/:id`, 404 nếu không phải của mình/chưa phát hành) | FE: mọi vai trò / BE: của mình | M-PAY › Chi tiết bảng công | GIỮ NGUYÊN | payroll-system.test.ts (service); CHƯA CÓ → HTTP test |
| MP-026 | Chi tiết bảng công | Ghi "đã xem" mọi `slipId` (mở phiếu cũ làm "MỚI" hiện lại) | FE: mọi vai trò / BE: — | M-INFRA (không vẽ) | ĐANG HỎNG | CHƯA CÓ → unit |
| MP-027 | Chi tiết bảng công | Đánh dấu thông báo đã đọc khi có `notificationId` (đường thực tế không chạy) | FE: mọi vai trò / BE: thông báo của mình | M-NOTI (không vẽ) | CẦN LÀM RÕ | CHƯA CÓ → unit |
| MP-028 | Chi tiết bảng công | "Đang tải chi tiết bảng công..." | FE: mọi vai trò / BE: — | M-PAY › Chi tiết bảng công › trạng thái tải | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-029 | Chi tiết bảng công | Lỗi (thông điệp server / "Không thể tải chi tiết bảng công") + "Thử lại" | FE: mọi vai trò / BE: 404/429/500 | M-PAY › Chi tiết bảng công › trạng thái lỗi | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-030 | Chi tiết bảng công | Kéo để làm mới | FE: mọi vai trò / BE: — | M-PAY › Chi tiết bảng công (kéo xuống) | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-031 | Chi tiết bảng công | Thẻ chính: kỳ, "Đã phát hành", "CÔNG TÍNH TRONG THÁNG", "min(công thực tế, công chuẩn)", "Ngày phát hành" | FE: mọi vai trò / BE: — | M-PAY › Chi tiết bảng công › thẻ chính | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-032 | Chi tiết bảng công | "Thông tin công & Giờ làm" (Công chuẩn, Công thực tế, Công tính, Tăng ca) | FE: mọi vai trò / BE: — | M-PAY › Chi tiết bảng công › khối công & giờ | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-033 | Chi tiết bảng công | Ghi chú vượt chuẩn "Phần vượt (… ngày) được ghi nhận vào giờ tăng ca." | FE: mọi vai trò / BE: `isOverStandard` | M-PAY › Chi tiết bảng công › khối công & giờ › ghi chú | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-034 | Chi tiết bảng công | "Thời gian nghỉ trong tháng" (ngày, giờ nghỉ + giải thích) | FE: mọi vai trò / BE: — | M-PAY › Chi tiết bảng công › khối nghỉ | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-035 | Chi tiết bảng công | "Ghi chú từ quản trị" | FE: mọi vai trò / BE: — | M-PAY › Chi tiết bảng công › khối ghi chú | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-036 | Phiếu lương | Tiêu đề "Phiếu lương" + quay lại | FE: mọi vai trò / BE: — | M-PAY › Phiếu lương › đầu trang | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-037 | Phiếu lương | Tải danh sách khi focus (`/payroll/my-salary-slips`) | FE: mọi vai trò / BE: của mình, `salaryStatus` đã phát hành | M-PAY › Phiếu lương › danh sách | GIỮ NGUYÊN | payroll-adjustments-http.test.ts (không lộ điều chỉnh); CHƯA CÓ → HTTP test (scope) |
| MP-038 | Phiếu lương | Kéo để làm mới | FE: mọi vai trò / BE: — | M-PAY › Phiếu lương › danh sách (kéo xuống) | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-039 | Phiếu lương | "Đang tải danh sách phiếu lương..." | FE: mọi vai trò / BE: — | M-PAY › Phiếu lương › trạng thái tải | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-040 | Phiếu lương | Rỗng "Chưa có phiếu lương" (lỗi cũng hiện thế này) | FE: mọi vai trò / BE: — | M-PAY › Phiếu lương › trạng thái rỗng (+ cần trạng thái lỗi riêng) | ĐANG HỎNG | CHƯA CÓ → render test (empty vs error) |
| MP-041 | Phiếu lương | Thẻ "Phiếu lương tháng M/Y" + `periodName` | FE: mọi vai trò / BE: — | M-PAY › Phiếu lương › thẻ kỳ › tiêu đề | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-042 | Phiếu lương | Huy hiệu "MỚI" / "Đã phát hành" | FE: mọi vai trò / BE: — | M-PAY › Phiếu lương › thẻ kỳ › huy hiệu | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MP-043 | Phiếu lương | Nhãn tệp "TÀI LIỆU PDF" / "ẢNH GỐC" / "ĐIỆN TỬ" (PDF bị nhận là ảnh do so `'pdf'` với MIME) | FE: mọi vai trò / BE: — | M-PAY › Phiếu lương › thẻ kỳ › nhãn loại tệp | ĐANG HỎNG | CHƯA CÓ → unit (MIME → nhãn) |
| MP-044 | Phiếu lương | "Thực lĩnh" trên thẻ | FE: mọi vai trò / BE: của mình | M-PAY › Phiếu lương › thẻ kỳ › số tiền | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-045 | Phiếu lương | "{thực tế}/{chuẩn} công" | FE: mọi vai trò / BE: — | M-PAY › Phiếu lương › thẻ kỳ › dòng công | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-046 | Phiếu lương | "Phát hành: {ngày}" / "Tháng M/Y" + "Xem chi tiết" | FE: mọi vai trò / BE: — | M-PAY › Phiếu lương › thẻ kỳ › chân thẻ | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-047 | Phiếu lương | Chạm thẻ → ghi đã xem (thẻ đầu) → chi tiết | FE: mọi vai trò / BE: — | M-PAY › Phiếu lương › chạm thẻ kỳ | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MP-048 | Chi tiết phiếu lương | Tiêu đề "Chi tiết phiếu lương" + quay lại | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương › đầu trang | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-049 | Chi tiết phiếu lương | Nút mở tệp ở tiêu đề (icon, URL ký 10 phút) | FE: mọi vai trò / BE: URL ký của mình | M-PAY › Chi tiết phiếu lương › đầu trang › nút mở tệp (cần nhãn trợ năng) | GIỮ NGUYÊN | CHƯA CÓ → unit (Linking) |
| MP-050 | Chi tiết phiếu lương | Tải chi tiết (`/payroll/my-salary-slips/:id`) | FE: mọi vai trò / BE: của mình, 404 nếu không | M-PAY › Chi tiết phiếu lương | GIỮ NGUYÊN | CHƯA CÓ → HTTP test (scope + không lộ điều chỉnh ở chi tiết) |
| MP-051 | Chi tiết phiếu lương | "Đang tải chi tiết phiếu lương..." | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương › trạng thái tải | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-052 | Chi tiết phiếu lương | Lỗi + "Thử lại" | FE: mọi vai trò / BE: 404/429/500 | M-PAY › Chi tiết phiếu lương › trạng thái lỗi | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-053 | Chi tiết phiếu lương | Kéo để làm mới (làm mới URL ký) | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương (kéo xuống) | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-054 | Chi tiết phiếu lương | Thẻ chính: kỳ, `periodName`, "Đã phát hành" | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương › thẻ chính | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-055 | Chi tiết phiếu lương | "Thực lĩnh" cỡ lớn | FE: mọi vai trò / BE: của mình | M-PAY › Chi tiết phiếu lương › thẻ chính › số nổi bật | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-056 | Chi tiết phiếu lương | Họ tên, "Mã NV", phòng ban | FE: mọi vai trò / BE: của mình | M-PAY › Chi tiết phiếu lương › thẻ chính › dòng nhân viên | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-057 | Chi tiết phiếu lương | "Phát hành: {ngày}" | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương › thẻ chính › ngày phát hành | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-058 | Chi tiết phiếu lương | Hộp "Công chuẩn" / "Công thực tế" | FE: mọi vai trò / BE: số lưu thô | M-PAY › Chi tiết phiếu lương › khối khoản lương › hộp công | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-059 | Chi tiết phiếu lương | Rỗng "Phiếu lương chi tiết đang được kế toán cập nhật" | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương › khối khoản lương › trạng thái rỗng | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-060 | Chi tiết phiếu lương | Nhóm "Các khoản thu nhập" | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương › khối khoản lương › nhóm thu nhập | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-061 | Chi tiết phiếu lương | Nhóm "Các khoản khác" | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương › khối khoản lương › nhóm khác | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-062 | Chi tiết phiếu lương | Nhóm "Các khoản khấu trừ" (tiền tố "-") | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương › khối khoản lương › nhóm khấu trừ | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-063 | Chi tiết phiếu lương | Ghi chú dưới từng khoản | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương › dòng khoản mục › ghi chú | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-064 | Chi tiết phiếu lương | Tổng kết "Tổng thu nhập", "Tổng khoản khác", "Tổng khấu trừ", "Thực lĩnh" | FE: mọi vai trò / BE: số server | M-PAY › Chi tiết phiếu lương › khối khoản lương › tổng kết | GIỮ NGUYÊN | CHƯA CÓ → unit (tổng, ẩn khi 0) |
| MP-065 | Chi tiết phiếu lương | Thẻ "Phiếu lương bản gốc" + nhãn "PDF"/"ẢNH" | FE: mọi vai trò / BE: URL ký | M-PAY › Chi tiết phiếu lương › khối tệp gốc | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-066 | Chi tiết phiếu lương | "Xem file PDF" (mở ứng dụng ngoài) | FE: mọi vai trò / BE: URL ký | M-PAY › Chi tiết phiếu lương › khối tệp gốc › nút chính | GIỮ NGUYÊN | CHƯA CÓ → unit (Linking) |
| MP-067 | Chi tiết phiếu lương | "Xem file ảnh" / "Thu gọn ảnh" | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương › khối tệp gốc › nút bật/tắt ảnh | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-068 | Chi tiết phiếu lương | "Mở ảnh gốc" | FE: mọi vai trò / BE: URL ký | M-PAY › Chi tiết phiếu lương › khối tệp gốc › nút phụ | GIỮ NGUYÊN | CHƯA CÓ → unit (Linking) |
| MP-069 | Chi tiết phiếu lương | Xem ảnh trong app + gợi ý thu phóng 2 ngón (Android không thu phóng được) | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương › khối tệp gốc › khung xem ảnh | ĐANG HỎNG | CHƯA CÓ → thử thiết bị Android/iOS |
| MP-070 | Chi tiết phiếu lương | "Thông tin bảo mật" | FE: mọi vai trò / BE: — | M-PAY › Chi tiết phiếu lương › chân trang › ghi chú bảo mật | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MP-071 | (dùng chung) | `formatVND` "1.234.567 ₫" | FE: — / BE: — | M-INFRA (không vẽ) — quy tắc hiển thị tiền | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MP-072 | (không dùng) | `formatAccountingAmount`, `formatSalaryCurrency` (" đ") | FE: — / BE: — | M-INFRA (không vẽ) | CẦN LÀM RÕ | CHƯA CÓ → unit (nếu giữ) |
| MP-073 | (dùng chung) | Helper thông báo `getMyNotifications` / `markNotificationRead` | FE: mọi vai trò / BE: thông báo của mình | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MP-074 | (nền) | Giới hạn 60 yêu cầu/15 phút/người, chung 4 endpoint | FE: — / BE: `routes/payroll.ts:92-100` | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → HTTP test (429) |
| MP-075 | (nền) | No-store, không cache cục bộ, audit mỗi lần xem | FE: — / BE: `controllers/payroll.ts:42-46` | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → HTTP test (header + audit) |
| MP-076 | (nền) | URL tệp ký 600 s, chỉ khóa thuộc org | FE: — / BE: `PayrollService.ts:3180-3188,3264-3271` | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MP-077 | (nền) | 401/`ACCOUNT_DISABLED` → đăng xuất toàn cục | FE: mọi vai trò / BE: `requireAuthSession` | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit (interceptor với call lương) |
| MP-078 | (chưa hiển thị) | `remainingAdvance` (tạm ứng còn lại) có trong API | FE: — / BE: của mình | M-PAY › Chi tiết phiếu lương › khối khoản lương (nếu chủ sản phẩm duyệt) | CHƯA CÓ UI | CHƯA CÓ → render test |
| MP-079 | (chưa hiển thị) | Ghi chú/nghỉ/tăng ca/chức vụ/avatar trong phiếu lương | FE: — / BE: của mình | M-PAY › Chi tiết phiếu lương (nếu chủ sản phẩm duyệt) | CHƯA CÓ UI | CHƯA CÓ → render test |
| MP-080 | (ẩn) | Điều chỉnh lương không lộ cho nhân viên; duyệt không đổi phiếu nhân viên thấy | FE: không có UI / BE: chỉ ACCOUNTANT/SUPER_ADMIN, duyệt chỉ SUPER_ADMIN | M-PAY — không hiển thị (giữ ẩn) | ẨN THEO QUYỀN | payroll-adjustments-http.test.ts:194-202 (chỉ danh sách); CHƯA CÓ → HTTP test chi tiết |
| MP-081 | (quy tắc) | Công chuẩn trên Bảng công: số lưu, null → ngày − 2 (lệch quyết định #8 ngày − 4); mobile đọc API, không có 28 cứng | FE: mọi vai trò / BE: `PayrollService.ts:42-77` | M-PAY › Bảng công / Chi tiết bảng công › "Công chuẩn" | CẦN LÀM RÕ | payroll-run.test.ts (chỉ `standardWorkDays()`); CHƯA CÓ → unit `calculateEffectiveWorkDays` |
| MP-082 | (ẩn) | Bảng công không trả tiền | FE: — / BE: `PayrollService.ts:1180-1266` | M-PAY › Bảng công — không hiển thị tiền | ẨN THEO QUYỀN | payroll-system.test.ts:446-450 |
