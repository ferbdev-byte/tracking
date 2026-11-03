# Mobile inventory 04 — Lương & phiếu lương (prefix `MP`)

Nguồn: cây làm việc hiện tại (có thay đổi chưa commit), đọc ngày 2026-11-03. Chỉ đọc source, không chạy app/test.
Hai luồng **khác nhau** dùng chung một bản ghi `PayrollSlip` ở backend:
- **Bảng công** (`PayrollList` / `PayrollDetail`, API `/payroll/my-slips`) — chỉ công, nghỉ, tăng ca, ghi chú; **không có tiền**.
- **Phiếu lương** (`SalaryList` / `SalaryDetail`, API `/payroll/my-salary-slips`) — tiền, khoản mục, tệp gốc PDF/ảnh.

## 1. Scope

| Đọc | Ghi chú |
|---|---|
| `apps/mobile/src/screens/PayrollListScreen.tsx`, `PayrollDetailScreen.tsx`, `SalaryListScreen.tsx`, `SalaryDetailScreen.tsx` | 4 màn chính |
| `apps/mobile/src/api/payroll.ts` | toàn bộ helper API + định dạng tiền |
| `apps/mobile/src/components/FieldEmptyState.tsx`, `components/ui/ScreenReveal.tsx`, `utils/haptics.ts`, `services/TokenStorage.ts` | component/service được 4 màn import |
| `apps/mobile/src/navigation/AppNavigator.tsx` | đăng ký stack, tab theo vai trò |
| `apps/mobile/src/screens/HomeScreen.tsx`, `components/home/HomeDashboard.tsx` | lối tắt + chấm "chưa đọc" + thẻ thông báo |
| `apps/mobile/src/screens/ProfileScreen.tsx` (dòng 1–300) | 2 dòng vào khu lương + nhãn "MỚI" |
| `apps/mobile/src/services/PushNotifications.ts`, `components/PushNotificationsBridge.tsx` | deep link đẩy `SALARY_SLIP` / `PAYROLL`, sự kiện `payroll-data-changed` |
| `apps/mobile/src/services/SyncService.ts:33-58` | interceptor axios toàn cục (401 → đăng xuất) áp dụng cho mọi call lương |
| `apps/mobile/src/screens/ExemptDaysModal.tsx:100-103` | chỗ khác hiển thị "Công chuẩn" (thuộc khu Hồ sơ, chỉ đối chiếu) |
| Backend: `apps/api-server/src/routes/index.ts`, `routes/payroll.ts`, `controllers/payroll.ts`, `controllers/notifications.ts`, `services/PayrollService.ts` (hàm nhân viên, `calculateEffectiveWorkDays`, điều chỉnh, phát hành), `services/notification.ts`, `utils/payrollRun.ts`, `utils/workMetrics.ts`, `utils/storage.ts`, `prisma/schema.prisma` (model `Notification`) | guard + dạng dữ liệu trả về |
| Tests: `apps/mobile/tests/push-notifications.test.cjs`, `mobile-presentation.test.cjs`; `apps/api-server/tests/payroll-adjustments-http.test.ts`, `payroll-system.test.ts`, `payroll-publication-notification.test.ts`, `payroll-run.test.ts` | §13 |

Bỏ qua: `controllers/payrollRun.ts` và các route `/admin/payroll/*` (chỉ dùng trên web-admin, mobile không gọi) — chỉ trích để giải thích công chuẩn. `apps/mobile/src/hooks` không có hook nào liên quan lương (grep `payroll|salary` = 0).

## 2. Routes / screens & entry points

| Route (stack) | Đăng ký | Cách vào | Tham số |
|---|---|---|---|
| `SalaryList` | `AppNavigator.tsx:277` | Home › "Lối tắt của bạn" › ô "Phiếu lương" (`HomeDashboard.tsx:23`); Hồ sơ › "Phiếu lương của tôi" (`ProfileScreen.tsx:254-263`); thẻ thông báo Home (`HomeScreen.tsx:277`); đẩy `SALARY_SLIP` không có `slipId` hợp lệ (`PushNotifications.ts:68`) | — |
| `SalaryDetail` | `AppNavigator.tsx:278` | chạm thẻ trong `SalaryList` (`SalaryListScreen.tsx:76`); đẩy `SALARY_SLIP` có `slipId` UUID (`PushNotifications.ts:67-68`); thẻ thông báo Home nếu có `slipId` (`HomeScreen.tsx:276`, thực tế không bao giờ có — xem MP-004) | `slipId`, `notificationId` (bị bỏ qua) |
| `PayrollList` | `AppNavigator.tsx:275` | Home › ô "Bảng công" (`HomeDashboard.tsx:24`); Hồ sơ › "Bảng công của tôi" (`ProfileScreen.tsx:264-273`); thẻ thông báo Home; đẩy `PAYROLL` không có `slipId` hợp lệ (`PushNotifications.ts:69`) | — |
| `PayrollDetail` | `AppNavigator.tsx:276` | chạm thẻ trong `PayrollList` (`PayrollListScreen.tsx:76`); đẩy `PAYROLL` có `slipId` UUID | `slipId`, `notificationId` |

Deep link đẩy: `PushNotificationsBridge.tsx:19-26` mở đích chỉ khi `data.userId` trùng người đang đăng nhập (`PushNotifications.ts:65`) và token vẫn là token lúc nhận (`PushNotificationsBridge.tsx:24`); xử lý cả thông báo làm mở app nguội (`getLastNotificationResponseAsync`, `:28`). `slipId` phải là UUID (`PushNotifications.ts:67`), sai thì về danh sách. Không có URL scheme/universal link riêng cho lương.
Payload đẩy từ backend: `{ type: 'PAYROLL'|'SALARY_SLIP', periodId, slipId, month, year, userId }` (`PayrollService.ts:989-994`, `:2513-2518`, `services/notification.ts:11`).

## 3. Navigation & tabs per role

| Vai trò (role trong `AsyncStorage.user`, viết hoa ở `AppNavigator.tsx:166`) | Tab đầu | Lối vào khu lương |
|---|---|---|
| EMPLOYEE / USER (mặc định `'USER'`, `AppNavigator.tsx:150`) | "Trang chủ" (`HomeTab`) | ô Home + 2 dòng Hồ sơ + thông báo Home + đẩy |
| IT, ACCOUNTANT, SUPER_ADMIN (nếu đăng nhập mobile) | "Trang chủ" (không phải MANAGER/ADMIN) | như trên; Home còn hiện ô "Nhân sự" vì `role !== 'EMPLOYEE'` (`HomeScreen.tsx:288`) |
| MANAGER, ADMIN | "Giám sát" (`ManagerDashboardTab`, `AppNavigator.tsx:197-213`) — **không có HomeTab** | chỉ 2 dòng ở tab "Cá nhân" + đẩy. Không có ô Home, không có thẻ thông báo lương trên Home, không có chấm chưa đọc ngoài nhãn "MỚI" ở Hồ sơ |

Không có tab/segment riêng cho lương; 4 màn là stack đẩy chồng lên `MainTabs`, có nút quay lại riêng mỗi màn. Không có màn lương nào cho MANAGER xem lương đội (không có API tương ứng cho MANAGER).

## 4. Feature table

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MP-001 | Home | Ô lối tắt "Phiếu lương" (phụ đề trong mảng: "Phiếu lương của bạn", không hiển thị) + chấm cam chưa đọc | `HomeDashboard.tsx:23,57-60`; chấm `:58` | Chỉ người có `HomeTab` (không phải MANAGER/ADMIN, `AppNavigator.tsx:207-219`) | — (điều hướng `SalaryList`) | — | — | haptic `touch` (`HomeScreen.tsx:289`); `accessibilityLabel="Phiếu lương"` |
| MP-002 | Home | Ô lối tắt "Bảng công" ("Ngày công & tăng ca") + chấm chưa đọc | `HomeDashboard.tsx:24,57-60` | như MP-001 | — (→ `PayrollList`) | — | — | Màu ô theo vị trí index (`:58`) |
| MP-003 | Home | Tính trạng thái chưa đọc + tìm thông báo lương chưa đọc | `HomeScreen.tsx:164-200`; chạy khi focus `:202-207`, khi sự kiện `payroll-data-changed` `:209-212` | như MP-001 | `GET /api/v1/payroll/my-slips`, `GET /api/v1/payroll/my-salary-slips`, `GET /api/v1/notifications/my` (`api/payroll.ts:61-86`) | `routes/index.ts:74-76` (authenticate + loadAuthContext + requireAuthSession); lương: `routes/payroll.ts:159,163` + limiter `:92-100`; thông báo `routes/index.ts:126` → `controllers/notifications.ts:55-75` (chỉ của chính mình, 50 mới nhất) | lỗi nuốt (`.catch(() => [])`) | "Chưa đọc" = phần tử đầu danh sách khác `last_seen_*` trong AsyncStorage; thông báo = phần tử đầu `type==='SALARY_SLIP'`/`'PAYROLL'` với `isRead=false` |
| MP-004 | Home › "Nhịp hoạt động" | Thẻ thông báo phiếu lương (title/body từ server: "Lương đã về" / "Lương tháng M/YYYY đã về") | `HomeScreen.tsx:269-281`; render `HomeDashboard.tsx:62` | như MP-001 | `PUT /api/v1/notifications/:id/read` (`api/payroll.ts:88-98`) | `routes/index.ts:130` → `controllers/notifications.ts:77-105` (chỉ thông báo của chính mình, 404 nếu không) | lỗi mark-read nuốt | Ẩn thẻ ngay (`:275`). Tìm `notice.data?.slipId || notice.slipId` (`:274`) nhưng model `Notification` không có cột data/slipId (`schema.prisma:385-399`) ⇒ **luôn** đi `SalaryList`, không bao giờ vào chi tiết |
| MP-005 | Home › "Nhịp hoạt động" | Thẻ thông báo bảng công ("Bảng công đã có" / "Bảng công tháng M/YYYY đã có") | `HomeScreen.tsx:269-281`; `HomeDashboard.tsx:62` | như MP-001 | như MP-004 | như MP-004 | như MP-004 | luôn đi `PayrollList` (cùng lý do). Thứ tự: phiếu lương trước, bảng công sau (`:280-281`) |
| MP-006 | Hồ sơ › "THÔNG TIN CÔNG VIỆC" | "Phiếu lương của tôi" — "Xem chi tiết phiếu lương hàng tháng từ kế toán" + giá trị "MỚI" | `ProfileScreen.tsx:254-263` | mọi vai trò vào được tab "Cá nhân" | — (→ `SalaryList`) | — | — | haptic `touch` gọi 2 lần (`:172` và `:260`) |
| MP-007 | Hồ sơ › "THÔNG TIN CÔNG VIỆC" | "Bảng công của tôi" — "Xem chi tiết ngày công, nghỉ & tăng ca" + "MỚI" | `ProfileScreen.tsx:264-273` | mọi vai trò | — (→ `PayrollList`) | — | — | như MP-006 |
| MP-008 | Hồ sơ | Kiểm tra "MỚI" cho 2 dòng trên | `ProfileScreen.tsx:47-58`; gọi khi focus `:80-84` và sau `reloadProfile` `:77` | mọi vai trò | `GET /payroll/my-slips`, `GET /payroll/my-salary-slips` | như MP-003 | lỗi nuốt | cùng khóa `last_seen_payroll_slip_id` / `last_seen_salary_slip_id` |
| MP-009 | (đẩy) | Chạm thông báo đẩy `SALARY_SLIP` → "Chi tiết phiếu lương" hoặc danh sách | `PushNotifications.ts:64-68`; `PushNotificationsBridge.tsx:19-30` | mọi vai trò; đích chỉ mở khi `data.userId` = người dùng hiện tại | — | đẩy gửi bởi `PayrollService.ts:2506-2518` khi `publishSalaryPeriod` (`routes/payroll.ts:117`, ACCOUNTANT/SUPER_ADMIN) | quyền thông báo xin 1 lần (`registerPushNotifications(true)`, `Bridge:27`) | Không truyền `notificationId` ⇒ thông báo in-app vẫn chưa đọc; `SalaryDetail` không ghi `last_seen` ⇒ chấm/"MỚI" vẫn còn |
| MP-010 | (đẩy) | Chạm đẩy `PAYROLL` → "Chi tiết bảng công" hoặc danh sách | `PushNotifications.ts:69`; `Bridge:19-30` | như MP-009 | — | đẩy gửi bởi `PayrollService.ts:983-994` khi phát hành bảng công (`routes/payroll.ts:135`, SUPER_ADMIN) | như MP-009 | `PayrollDetail` có ghi `last_seen` (MP-026) nhưng không đánh dấu đọc thông báo |
| MP-011 | (nền) | Nhận đẩy bất kỳ / app trở lại `active` → phát `payroll-data-changed` | `PushNotificationsBridge.tsx:29,32-34` | mọi vai trò (chỉ trong `MainTabs`, sau TermsGate `AppNavigator.tsx:239-241`) | gián tiếp: MP-003 gọi lại 3 API | — | — | Không lọc theo loại thông báo; mỗi lần mở app lại = 2 call lương (giới hạn MP-074). Không có trên web (`Platform.OS==='web'` thoát `:10`) |
| MP-012 | Stack | 4 route lương đăng ký ngoài TermsGate | `AppNavigator.tsx:275-278` | không có gate vai trò ở FE | — | — | — | Route nằm ngoài `ConsentedTabs` nên deep link/điều hướng không đi qua `TermsGate` (chỉ bọc `MainTabs`) |
| MP-013 | Bảng công (danh sách) | Tiêu đề "Bảng công của tôi" + nút quay lại (mũi tên) | `PayrollListScreen.tsx:189-202` | mọi vai trò | — | — | — | haptic `touch`; hitSlop 10 |
| MP-014 | Bảng công (danh sách) | Tải danh sách khi focus | `PayrollListScreen.tsx:41-61` | mọi vai trò | `GET /api/v1/payroll/my-slips` (`api/payroll.ts:61-68`, timeout 15 s) | `routes/payroll.ts:159` (limiter) → `controllers/payroll.ts:361-380` → `PayrollService.ts:1149-1199`: chỉ phiếu của chính `authUser.id` + cùng org, `status='PUBLISHED'` và kỳ `PUBLISHED`; sắp năm/tháng giảm dần; `Cache-Control: no-store`; ghi audit `PAYROLL_MY_SLIPS_VIEW` | loading/empty; lỗi → nuốt | Không có tiền trong payload |
| MP-015 | Bảng công (danh sách) | Kéo để làm mới | `PayrollListScreen.tsx:63-67,224-231` | mọi vai trò | như MP-014 | như MP-014 | refreshing | chỉ có khi danh sách không rỗng (RefreshControl gắn vào FlatList) — trạng thái rỗng **không kéo làm mới được** |
| MP-016 | Bảng công (danh sách) | "Đang tải bảng công..." | `PayrollListScreen.tsx:205-209` | — | — | — | loading | spinner |
| MP-017 | Bảng công (danh sách) | Rỗng: "Chưa có bảng công" — "Khi kỳ công được phát hành, bảng công của bạn sẽ xuất hiện tại đây kèm thông báo chi tiết." | `PayrollListScreen.tsx:210-216` | — | — | — | empty; **lỗi mạng/429/500 cũng rơi vào đây** (catch chỉ log, `:49-51`) | Không có trạng thái lỗi/ngoại tuyến riêng, không nút thử lại |
| MP-018 | Bảng công (danh sách) | Thẻ: "Bảng công tháng {month}/{year}" + dòng phụ `periodName` (thay "bảng lương"/"bang luong" → "Bảng công") | `PayrollListScreen.tsx:97-102` | — | — | — | — | Regex `/bảng lương|bang luong/gi` |
| MP-019 | Bảng công (danh sách) | Huy hiệu "MỚI" (thẻ đầu, chưa xem) hoặc "Đã phát hành" | `PayrollListScreen.tsx:80,106-116`; viền nổi bật `:88` | — | — | — | — | "Đã phát hành" là chữ cố định, không đọc `status` |
| MP-020 | Bảng công (danh sách) | "CÔNG TÍNH" — "min(thực tế, chuẩn)" — giá trị + "công" | `PayrollListScreen.tsx:120-131` | — | — | giá trị do server tính (`PayrollService.ts:1174-1188`) | `--` khi null | |
| MP-021 | Bảng công (danh sách) | Chip "Công chuẩn" / "Công thực tế" / "Nghỉ" ("{d} ngày ({h}h)") / "Tăng ca" ("{x}h") | `PayrollListScreen.tsx:134-168` | — | — | công chuẩn từ server (MP-081) | `--` / `0` / `0h` khi null | Mobile **không** có số 28 cứng |
| MP-022 | Bảng công (danh sách) | Chân thẻ "Phát hành: {dd/mm/yyyy}" hoặc "Đã hoàn tất" + "Xem chi tiết" | `PayrollListScreen.tsx:172-181` | — | — | — | — | `toLocaleDateString('vi-VN')` theo múi giờ máy |
| MP-023 | Bảng công (danh sách) | Chạm thẻ → ghi đã xem (chỉ khi là thẻ đầu) → "Chi tiết bảng công" | `PayrollListScreen.tsx:69-77` | — | — | — | — | haptic `action`; AsyncStorage `last_seen_payroll_slip_id` |
| MP-024 | Chi tiết bảng công | Tiêu đề "Chi tiết bảng công" + quay lại | `PayrollDetailScreen.tsx:83-96` | — | — | — | — | |
| MP-025 | Chi tiết bảng công | Tải chi tiết | `PayrollDetailScreen.tsx:40-72` | mọi vai trò | `GET /api/v1/payroll/my-slips/:id` (`api/payroll.ts:70-77`) | `routes/payroll.ts:160` → `controllers/payroll.ts:387-413` → `PayrollService.ts:1206-1267`: chỉ phiếu của mình + org, `PUBLISHED`; khác/nháp/thu hồi → **404** "Không tìm thấy phiếu lương"; audit `PAYROLL_MY_SLIP_DETAIL_VIEW` | thiếu `slipId` → "Thiếu mã bảng công" (`:41-45`) | Không trả trường tiền, không trả `user` |
| MP-026 | Chi tiết bảng công | Ghi "đã xem" sau khi tải xong | `PayrollDetailScreen.tsx:53` | — | — | — | — | Ghi **mọi** `slipId` (kể cả phiếu cũ) vào `last_seen_payroll_slip_id` ⇒ mở phiếu cũ làm "MỚI" của phiếu mới nhất hiện lại |
| MP-027 | Chi tiết bảng công | Đánh dấu thông báo đã đọc khi có `notificationId` | `PayrollDetailScreen.tsx:55-58` | — | `PUT /notifications/:id/read` | như MP-004 | lỗi nuốt | Chỉ `HomeScreen.openNotice` truyền `notificationId`, mà nhánh đó không bao giờ có `slipId` (MP-004) và đã tự đánh dấu đọc ⇒ đường này thực tế không chạy |
| MP-028 | Chi tiết bảng công | "Đang tải chi tiết bảng công..." | `PayrollDetailScreen.tsx:98-102` | — | — | — | loading | |
| MP-029 | Chi tiết bảng công | Lỗi: thông điệp server (`response.data.error`) hoặc "Không thể tải chi tiết bảng công" / "Không tìm thấy bảng công" + nút "Thử lại" | `PayrollDetailScreen.tsx:59-63,103-116` | — | như MP-025 | 404/429/500 | error | 404 hiện "Không tìm thấy phiếu lương" (chữ server dùng "phiếu lương" cho cả bảng công); 429 hiện "Bạn đã xem phiếu lương quá nhiều lần. Vui lòng thử lại sau 15 phút." |
| MP-030 | Chi tiết bảng công | Kéo để làm mới | `PayrollDetailScreen.tsx:74-78,122-129` | — | như MP-025 | — | refreshing | |
| MP-031 | Chi tiết bảng công | Thẻ chính: "Bảng công tháng M/Y", `periodName`, "Đã phát hành", "CÔNG TÍNH TRONG THÁNG" + số + "công", "min(công thực tế, công chuẩn)", "Ngày phát hành: {date}" | `PayrollDetailScreen.tsx:132-166` | — | — | — | `--` khi null; ẩn ngày nếu null | |
| MP-032 | Chi tiết bảng công | "Thông tin công & Giờ làm": "Công chuẩn" ("{n} ngày"), "Công thực tế", "Công tính", "Tăng ca" ("{x} giờ") | `PayrollDetailScreen.tsx:169-203` | — | — | — | `--` / "0 giờ" | Đơn vị ở đây là "ngày", ở danh sách là số trơn, ở phiếu lương là "công" |
| MP-033 | Chi tiết bảng công | Ghi chú vượt chuẩn: "Bạn đã hoàn thành đủ công chuẩn. Phần vượt ({overDays} ngày) được ghi nhận vào giờ tăng ca." | `PayrollDetailScreen.tsx:205-212` | — | — | `isOverStandard`, `overDays` do server (`PayrollService.ts:66-68`) | chỉ khi `isOverStandard` | Câu khẳng định quy tắc nghiệp vụ |
| MP-034 | Chi tiết bảng công | "Thời gian nghỉ trong tháng": "Số ngày nghỉ", "Số giờ nghỉ" + "Số ngày và giờ nghỉ theo ghi nhận bảng chấm công trong tháng." | `PayrollDetailScreen.tsx:216-243` | — | — | — | "0 ngày"/"0 giờ" | |
| MP-035 | Chi tiết bảng công | "Ghi chú từ quản trị" + nội dung `note` | `PayrollDetailScreen.tsx:246-254` | — | — | — | ẩn nếu rỗng | |
| MP-036 | Phiếu lương (danh sách) | Tiêu đề "Phiếu lương" + quay lại | `SalaryListScreen.tsx:173-186` | — | — | — | — | |
| MP-037 | Phiếu lương (danh sách) | Tải danh sách khi focus | `SalaryListScreen.tsx:42-62` | mọi vai trò | `GET /api/v1/payroll/my-salary-slips` (`api/payroll.ts:167-174`) | `routes/payroll.ts:163` (limiter) → `controllers/payroll.ts:629-648` → `PayrollService.ts:3154-3216`: chỉ của mình + org, `salaryStatus='PUBLISHED'` cả phiếu và kỳ; ký URL tệp 600 s; audit `PAYROLL_MY_SALARY_SLIPS_VIEW`; no-store | loading/empty; lỗi nuốt | Payload có cả `remainingAdvance`, `note`, nghỉ, tăng ca (không hiển thị — MP-078/079) |
| MP-038 | Phiếu lương (danh sách) | Kéo để làm mới | `SalaryListScreen.tsx:64-68,209-216` | — | như MP-037 | — | refreshing | như MP-015, không có khi rỗng |
| MP-039 | Phiếu lương (danh sách) | "Đang tải danh sách phiếu lương..." | `SalaryListScreen.tsx:189-193` | — | — | — | loading | |
| MP-040 | Phiếu lương (danh sách) | Rỗng: "Chưa có phiếu lương" — "Phiếu lương hàng tháng sẽ xuất hiện tại đây ngay khi kế toán phát hành." (icon biên lai) | `SalaryListScreen.tsx:194-201` | — | — | — | empty; **lỗi cũng hiện là rỗng** (`:50-52`) | như MP-017 |
| MP-041 | Phiếu lương (danh sách) | Thẻ: "Phiếu lương tháng {month}/{year}" + `periodName` (thay "bảng lương" → "Bảng công") | `SalaryListScreen.tsx:106-111` | — | — | — | — | Thay chữ thành "Bảng công" ngay trong phiếu lương |
| MP-042 | Phiếu lương (danh sách) | "MỚI" / "Đã phát hành" | `SalaryListScreen.tsx:80,115-125` | — | — | — | — | như MP-019 |
| MP-043 | Phiếu lương (danh sách) | Biểu tượng + nhãn loại tệp: "TÀI LIỆU PDF" / "ẢNH GỐC" / "ĐIỆN TỬ" | `SalaryListScreen.tsx:81-82,96-104,135-145` | — | — | server lưu `salaryFileType` = **MIME** (`'application/pdf'`, `'image/jpeg'`; `PayrollService.ts:2883,2937,3009,3086,3100`) | — | So sánh `=== 'pdf'` (`:81`) không bao giờ đúng ⇒ tệp PDF hiện là "ẢNH GỐC" + biểu tượng ảnh |
| MP-044 | Phiếu lương (danh sách) | "Thực lĩnh" + số tiền | `SalaryListScreen.tsx:129-133` | — | — | — | `0 ₫` khi null | `formatVND` (MP-071); số tiền hiện thẳng trên danh sách, không che |
| MP-045 | Phiếu lương (danh sách) | "{actual}/{standard} công" | `SalaryListScreen.tsx:146-150` | — | — | công chuẩn = giá trị lưu thô (không có fallback, `PayrollService.ts:3206`) | ẩn khi `actualWorkDays` null; bỏ "/x" khi chuẩn null/0 | |
| MP-046 | Phiếu lương (danh sách) | Chân thẻ "Phát hành: {date}" hoặc "Tháng M/Y" + "Xem chi tiết" | `SalaryListScreen.tsx:155-165` | — | — | — | — | |
| MP-047 | Phiếu lương (danh sách) | Chạm thẻ → ghi đã xem (thẻ đầu) → "Chi tiết phiếu lương" | `SalaryListScreen.tsx:70-77` | — | — | — | — | khóa `last_seen_salary_slip_id` (export `LAST_SEEN_SALARY_SLIP_KEY`, `:34`) |
| MP-048 | Chi tiết phiếu lương | Tiêu đề "Chi tiết phiếu lương" + quay lại | `SalaryDetailScreen.tsx:152-163` | — | — | — | — | |
| MP-049 | Chi tiết phiếu lương | Nút mở tệp ở góc tiêu đề (icon ExternalLink, không nhãn chữ) | `SalaryDetailScreen.tsx:164-174`; handler `:86-94` | — | mở URL ký (Supabase/mock) bằng `Linking.openURL` | URL ký 600 s (`PayrollService.ts:3264-3271`, `utils/storage.ts:171-176`) | ẩn khi không có URL; lỗi mở nuốt (chỉ log dev) | Không có `accessibilityLabel`. URL hết hạn sau 10 phút trên màn ⇒ mở thất bại im lặng cho tới khi kéo làm mới |
| MP-050 | Chi tiết phiếu lương | Tải chi tiết | `SalaryDetailScreen.tsx:52-78` | mọi vai trò | `GET /api/v1/payroll/my-salary-slips/:id` (`api/payroll.ts:176-183`) | `routes/payroll.ts:164` → `controllers/payroll.ts:655-680` → `PayrollService.ts:3224-3307`: của mình + org + `salaryStatus PUBLISHED`; 404 nếu không; trả `user` (họ tên, mã NV, phòng ban, chức vụ, avatar) + `items` theo `order`; audit `PAYROLL_MY_SALARY_SLIP_DETAIL_VIEW` | "Thiếu mã phiếu lương"; data rỗng → "Phiếu lương không tồn tại hoặc chưa được phát hành" | Không đánh dấu đã xem, bỏ qua `notificationId` |
| MP-051 | Chi tiết phiếu lương | "Đang tải chi tiết phiếu lương..." | `SalaryDetailScreen.tsx:177-181` | — | — | — | loading | |
| MP-052 | Chi tiết phiếu lương | Lỗi: thông điệp server hoặc "Không thể tải chi tiết phiếu lương. Vui lòng thử lại sau." / "Không tìm thấy phiếu lương" + "Thử lại" | `SalaryDetailScreen.tsx:67-70,182-195` | — | — | 404/429/500 | error | |
| MP-053 | Chi tiết phiếu lương | Kéo để làm mới (cũng làm mới URL ký) | `SalaryDetailScreen.tsx:80-84,201-208` | — | như MP-050 | — | refreshing | |
| MP-054 | Chi tiết phiếu lương | Thẻ chính: "Phiếu lương tháng M/Y", `periodName`, "Đã phát hành" | `SalaryDetailScreen.tsx:211-226` | — | — | — | — | |
| MP-055 | Chi tiết phiếu lương | "Thực lĩnh" cỡ lớn | `SalaryDetailScreen.tsx:229-234`; giá trị `:118-121` | — | — | — | — | `adjustsFontSizeToFit`; ưu tiên `netSalary` server |
| MP-056 | Chi tiết phiếu lương | Dòng nhân viên: họ tên (mặc định "Nhân viên"), "Mã NV: {code}", " • {phòng ban}" | `SalaryDetailScreen.tsx:238-251` | — | — | dữ liệu từ `include user` (`PayrollService.ts:3236-3244`) | — | `position`, `avatarUrl` có trong payload nhưng không hiển thị |
| MP-057 | Chi tiết phiếu lương | "Phát hành: {date}" | `SalaryDetailScreen.tsx:253-260` | — | — | — | ẩn nếu null | |
| MP-058 | Chi tiết phiếu lương | "Chi tiết các khoản lương" › hộp "Công chuẩn" / "Công thực tế" ("{n} công") | `SalaryDetailScreen.tsx:264-289` | — | — | công chuẩn thô, không fallback (`PayrollService.ts:3298`) | ẩn cả hộp khi cả hai null; "-" khi một null | |
| MP-059 | Chi tiết phiếu lương | Rỗng khoản mục: "Phiếu lương chi tiết đang được kế toán cập nhật" | `SalaryDetailScreen.tsx:291-298` | — | — | — | empty | Khi rỗng thì **không** hiện khối tổng kết (chỉ còn "Thực lĩnh" ở thẻ chính) |
| MP-060 | Chi tiết phiếu lương | Nhóm "Các khoản thu nhập" (INCOME) | `SalaryDetailScreen.tsx:101,302-307` | — | — | — | ẩn nếu rỗng | `textTransform: uppercase` (`:790`) |
| MP-061 | Chi tiết phiếu lương | Nhóm "Các khoản khác" (OTHER) | `SalaryDetailScreen.tsx:102,310-315` | — | — | — | ẩn nếu rỗng | |
| MP-062 | Chi tiết phiếu lương | Nhóm "Các khoản khấu trừ" (DEDUCTION), số tiền có tiền tố "-" màu đỏ | `SalaryDetailScreen.tsx:103,144,318-323` | — | — | — | ẩn nếu rỗng | |
| MP-063 | Chi tiết phiếu lương | Ghi chú dưới tên từng khoản (tối đa 2 dòng) | `SalaryDetailScreen.tsx:126-147` | — | — | — | ẩn nếu null | tên khoản cũng cắt 2 dòng |
| MP-064 | Chi tiết phiếu lương | Tổng kết: "Tổng thu nhập", "Tổng khoản khác" (chỉ khi > 0), "Tổng khấu trừ" (chỉ khi > 0, có "-"), "Thực lĩnh" | `SalaryDetailScreen.tsx:106-121,326-351` | — | — | server luôn trả số (null → 0, `PayrollService.ts:3293-3296`) ⇒ nhánh tự cộng phía client không bao giờ chạy | — | |
| MP-065 | Chi tiết phiếu lương | Thẻ "Phiếu lương bản gốc" + phụ đề "Tài liệu PDF chính thức từ kế toán" / "Bản chụp phiếu lương đã ký duyệt" + nhãn "PDF"/"ẢNH" | `SalaryDetailScreen.tsx:358-398` | — | — | — | ẩn hoàn toàn khi không có URL ký (kể cả khi `hasSalaryFile=true` nhưng ký URL lỗi) | PDF nhận diện bằng `=== 'pdf'` **hoặc** URL chứa ".pdf" (`:96-98`) ⇒ ở chi tiết thường đúng nhờ đuôi tệp |
| MP-066 | Chi tiết phiếu lương | Nút "Xem file PDF" + gợi ý "Tài liệu sẽ được mở trong ứng dụng xem PDF hoặc trình duyệt trên máy" | `SalaryDetailScreen.tsx:400-414` | — | `Linking.openURL(signedUrl)` | như MP-049 | lỗi nuốt | Không tải/lưu/chia sẻ trong app |
| MP-067 | Chi tiết phiếu lương | Nút bật/tắt "Xem file ảnh" / "Thu gọn ảnh" | `SalaryDetailScreen.tsx:419-438` | — | — | — | — | haptic `touch`; mặc định thu gọn (`:50`) |
| MP-068 | Chi tiết phiếu lương | Nút "Mở ảnh gốc" | `SalaryDetailScreen.tsx:440-447` | — | `Linking.openURL` | như MP-049 | lỗi nuốt | |
| MP-069 | Chi tiết phiếu lương | Khung xem ảnh trong app + gợi ý "Dùng 2 ngón tay để thu phóng ảnh hoặc cuộn để xem" + spinner tải ảnh | `SalaryDetailScreen.tsx:450-484` | — | tải ảnh trực tiếp từ URL ký | — | loading ảnh (`onLoadStart/End`); không có trạng thái lỗi ảnh | Thu phóng dùng `ScrollView maximumZoomScale` — chỉ hoạt động trên iOS; Android không thu phóng được dù có gợi ý |
| MP-070 | Chi tiết phiếu lương | "Thông tin bảo mật" — "Phiếu lương là tài liệu bảo mật riêng cho từng nhân viên. Vui lòng không chia sẻ thông tin thu nhập cho người khác để đảm bảo tính an toàn dữ liệu." | `SalaryDetailScreen.tsx:491-499` | — | — | — | luôn hiện | |
| MP-071 | (dùng chung) | Định dạng tiền `formatVND` → "1.234.567 ₫" | `api/payroll.ts:56-59` | — | — | — | null/NaN → "0 ₫" | `Math.round` + `toLocaleString('vi-VN')` |
| MP-072 | (không dùng) | `formatAccountingAmount` ("-" khi 0, hậu tố " đ"), `formatSalaryCurrency` (" đ") | `api/payroll.ts:149-165` | — | — | — | — | Không được import ở đâu (grep) |
| MP-073 | (dùng chung) | Helper thông báo `getMyNotifications`, `markNotificationRead`; kiểu `AppNotification` | `api/payroll.ts:45-54,79-98` | — | `GET /notifications/my`, `PUT /notifications/:id/read` | `routes/index.ts:126,130`; `controllers/notifications.ts:55-105` | — | Chỉ Home + PayrollDetail dùng |
| MP-074 | (nền) | Giới hạn tần suất xem lương: 60 yêu cầu / 15 phút / người dùng, **dùng chung** cho cả 4 endpoint | — | — | 4 endpoint `/payroll/my-*` | `routes/payroll.ts:92-100,159-164` | 429 + "Bạn đã xem phiếu lương quá nhiều lần. Vui lòng thử lại sau 15 phút." | Mỗi focus Home = 2 call, mỗi focus Hồ sơ = 2, mỗi lần app `active` hoặc nhận đẩy = 2 (MP-011) ⇒ có thể chạm trần; danh sách khi đó hiện "Chưa có …" |
| MP-075 | (nền) | Không lưu đệm: server `no-store`, mobile không cache cục bộ; server ghi audit mỗi lần xem | — | — | — | `controllers/payroll.ts:42-46`; audit `:367-373,400-406,635-641,667-673` | ngoại tuyến = lỗi (danh sách thành "rỗng", chi tiết thành lỗi + "Thử lại") | Audit là bản ghi "đã xem" duy nhất ở server; nhân viên không thấy |
| MP-076 | (nền) | URL tệp phiếu lương ký 600 s, chỉ khi khóa tệp thuộc org | — | — | — | `PayrollService.ts:3180-3188,3264-3271` | ký lỗi → `salaryFileUrl=null` nhưng `hasSalaryFile=true` | Danh sách khi đó hiện nhãn "ẢNH GỐC" (theo `hasSalaryFile`) nhưng chi tiết ẩn thẻ tệp |
| MP-077 | (nền) | 401 / `ACCOUNT_DISABLED` → đăng xuất toàn cục | `SyncService.ts:40-58` | — | mọi call axios | `requireAuthSession` (`middleware/authSession.ts:6-18`, phiên bị thu hồi → 401 `SESSION_REVOKED`) | — | Token null (đã khóa phiên) gửi "Bearer null" ⇒ 401 ⇒ đăng xuất |
| MP-078 | (dữ liệu chưa hiển thị) | `remainingAdvance` (tạm ứng còn lại) | `api/payroll.ts:128` (kiểu có) | — | có trong payload my-salary-slips | `PayrollService.ts:3205,3297` | — | Không màn nào hiển thị |
| MP-079 | (dữ liệu chưa hiển thị) | `note`, `leaveDays`, `leaveHours`, `overtimeHours` của phiếu lương; `user.position`, `user.avatarUrl` | `api/payroll.ts:131-134,142-145` | — | có trong payload | `PayrollService.ts:3208-3211,3300-3304` | — | Màn phiếu lương không hiện; màn bảng công hiện nghỉ/tăng ca/ghi chú từ endpoint khác |
| MP-080 | (ẩn với nhân viên) | Điều chỉnh phiếu lương (yêu cầu, duyệt, từ chối, hủy, chênh lệch thực lĩnh) | — | không có UI mobile | API điều chỉnh chỉ ở `/payroll/admin/*` / `/admin/payroll/*` | `routes/payroll.ts:108` (ACCOUNTANT/SUPER_ADMIN), `:140-145`; duyệt chỉ SUPER_ADMIN, không phải người lập (`PayrollService.ts:2319,2329`) | — | Endpoint nhân viên không trả gì về điều chỉnh (test `payroll-adjustments-http.test.ts:194-202`). Duyệt chỉ đổi trạng thái `PayrollAdjustment`, **không** sửa khoản mục/thực lĩnh của phiếu (`PayrollService.ts:2331-2344`) ⇒ nhân viên luôn thấy bản gốc |
| MP-081 | (quy tắc hiển thị) | Giá trị "Công chuẩn" trên Bảng công | MP-021, MP-032 | — | `/payroll/my-slips[/:id]` | `calculateEffectiveWorkDays` (`PayrollService.ts:42-77`): dùng số lưu trên phiếu; nếu null → **số ngày trong tháng − 2** (hoặc 26) | — | Mâu thuẫn quyết định #8 (ngày − 4, `DECISIONS-2026-11-03.md:14,22`; `utils/payrollRun.ts:1-6`). Phiếu lương cùng bản ghi trả null (không fallback) ⇒ cùng tháng có thể hiện 2 số khác nhau |
| MP-082 | (ẩn với nhân viên) | Bảng công không chứa tiền | — | — | `/payroll/my-slips[/:id]` | `PayrollService.ts:1180-1197,1239-1266` (không chọn `netSalary`/items) | — | Test `payroll-system.test.ts:446-450` khẳng định `!('netSalary' in …)` |

## 5. Forms & validation
Không có biểu mẫu, ô nhập, bộ lọc hay thao tác ghi nào trong khu lương mobile. Chỉ đọc. Không có "xác nhận đã nhận/đã xem" gửi lên server; "đã xem" chỉ là khóa AsyncStorage cục bộ (MP-023/026/047) và đánh dấu đọc thông báo (MP-004/005/027).

## 6. Lists

| Danh sách | Nguồn | Sắp xếp | Lọc/tìm/phân trang | Hành động dòng | Rỗng |
|---|---|---|---|---|---|
| Bảng công (`FlatList`, `PayrollListScreen.tsx:218-232`) | `/payroll/my-slips` | server: năm giảm, tháng giảm (`PayrollService.ts:1170`) | không; tải toàn bộ | chạm thẻ → chi tiết | "Chưa có bảng công" |
| Phiếu lương (`FlatList`, `SalaryListScreen.tsx:203-217`) | `/payroll/my-salary-slips` | như trên (`PayrollService.ts:3176`) | không | chạm thẻ → chi tiết | "Chưa có phiếu lương" |
| Khoản mục trong chi tiết (`SalaryDetailScreen.tsx:300-353`) | `items` | `order` tăng dần (server `:3257`), nhóm INCOME → OTHER → DEDUCTION | không | không | "Phiếu lương chi tiết đang được kế toán cập nhật" |
| Thông báo Home (`HomeDashboard.tsx:62-63`) | `/notifications/my` (50 mới nhất) | tối đa 1 thẻ phiếu lương + 1 thẻ bảng công | — | chạm → đánh dấu đọc + mở danh sách | khi không có: thẻ trạng thái ca (thuộc khu Home) |

## 7. Sheets / modals / alerts / toasts
Không có `Alert`, toast, sheet hay modal trong 4 màn. Lỗi hiển thị nội tuyến (MP-029, MP-052). Ảnh phiếu lương mở nội tuyến (không modal, MP-069).

## 8. Camera / photo / upload / download / share

| Việc | Có? | Chi tiết |
|---|---|---|
| Tải lên | Không | — |
| Tải xuống / lưu vào máy | **Không trong app** | Chỉ `Linking.openURL(URL ký 600 s)` → hệ điều hành mở trình xem PDF/trình duyệt (MP-049, MP-066, MP-068); việc lưu phụ thuộc ứng dụng ngoài |
| Xem ảnh trong app | Có | `Image` + `ScrollView` thu phóng (iOS) cao 420 (MP-069) |
| Chia sẻ / in / sao chép | Không | Có lời nhắc "Thông tin bảo mật" không chia sẻ (MP-070) |
| Định dạng tệp | PDF, JPG/PNG (do kế toán tải lên ≤ 5 MB, `routes/payroll.ts:43-46`) | MIME lưu ở `salaryFileType` |

## 9. Role view

| Vai trò | Thấy gì ở mobile (FE) | Backend cho phép | Lệch |
|---|---|---|---|
| EMPLOYEE / USER | Ô Home "Phiếu lương", "Bảng công" + chấm; thẻ thông báo; 2 dòng Hồ sơ; 4 màn; đẩy | 4 endpoint `/payroll/my-*` cho **chính mình**; không vào được `/admin/payroll/*` (403 `PAYROLL_ACCOUNTANT_REQUIRED`) | — |
| MANAGER | Không có HomeTab ⇒ không ô, không thẻ thông báo; vào qua Hồ sơ + đẩy; chỉ thấy phiếu **của chính mình** | như EMPLOYEE (không xem lương đội) | Mất lối tắt/nhắc chưa đọc trên tab đầu |
| ADMIN | như MANAGER | như EMPLOYEE (admin payroll chỉ ACCOUNTANT/SUPER_ADMIN) | như MANAGER |
| IT | Có HomeTab + ô "Nhân sự"; khu lương như EMPLOYEE | như EMPLOYEE | — |
| ACCOUNTANT, SUPER_ADMIN | Nếu đăng nhập mobile: như IT; **không** có chức năng quản trị lương trên mobile | có quyền admin payroll (web) nhưng mobile không gọi | Không có gate FE theo vai trò cho 4 màn (`AppNavigator.tsx:275-278`); không tìm thấy chặn vai trò khi đăng nhập mobile |
| Developer flag | Không ảnh hưởng khu lương | — | — |

Dữ liệu ẩn với nhân viên: tiền trên Bảng công (MP-082); toàn bộ điều chỉnh lương (MP-080); phiếu nháp/thu hồi/của người khác/khác org → 404 (`payroll-system.test.ts:437-468`).

## 10. Hidden / conditional / legacy
- `formatAccountingAmount`, `formatSalaryCurrency` không dùng (MP-072).
- Nhánh `markNotificationRead` trong `PayrollDetailScreen` thực tế không chạy (MP-027); `notificationId` truyền vào `SalaryDetail` bị bỏ qua.
- Nhánh tự cộng tổng khoản mục ở `SalaryDetailScreen.tsx:106-121` không chạy vì server luôn trả số.
- `HomeScreen.openNotice` tìm `slipId` trong thông báo nhưng thông báo DB không có trường này ⇒ chỉ đi danh sách (MP-004/005).
- Import không dùng (không ảnh hưởng hành vi): `useEffect`, `Calendar`, `Clock`, `AlertCircle`, `theme` (`PayrollListScreen.tsx:2,15,17,21,29`); `Calendar`, `theme` (`PayrollDetailScreen.tsx:15,28`); `useEffect`, `Calendar`, `theme` (`SalaryListScreen.tsx:2,15,30`).
- Thu phóng ảnh chỉ iOS (MP-069).
- `HomeDashboard` có trường `sub` cho mỗi ô ("Phiếu lương của bạn", "Ngày công & tăng ca") nhưng không render.
- Điều kiện hiển thị: thẻ tệp gốc (có URL), ghi chú vượt chuẩn (`isOverStandard`), "Ghi chú từ quản trị" (`note`), "Tổng khoản khác"/"Tổng khấu trừ" (> 0), hộp công (một trong hai khác null).

## 11. Business-logic touchpoints (thiết kế mới không được đổi)
- **Công tính** = `min(công thực tế, công chuẩn)`, `overDays = thực tế − chuẩn` (2 chữ số), tính ở server (`PayrollService.ts:42-77`); mobile chỉ hiển thị + nhãn "min(thực tế, chuẩn)".
- **Công chuẩn**: mobile **đọc từ API**, không có số 28 cứng (grep `apps/mobile`). Bảng công: số lưu trên phiếu, null → ngày trong tháng − 2 (lệch quyết định #8). Phiếu lương: số lưu thô, null → ẩn "/x" hoặc "-". Số lưu đến từ Excel chấm công (`PayrollService.ts:1388-1424`) hoặc lập phiếu (`controllers/payrollRun.ts:27,100` = ngày − 4). Phiếu đã phát hành trước 03/11 có thể vẫn mang 28.
- **Thực lĩnh** = `netSalary` server; chỉ khi null mới tính `thu nhập + khác − khấu trừ` phía client.
- **Định dạng tiền**: `Math.round`, phân tách nghìn theo `vi-VN` (dấu chấm), hậu tố " ₫"; khấu trừ thêm "-" phía trước; null → "0 ₫". Hàm không dùng dùng " đ" và "-" cho 0 — không trộn.
- **Ngày**: `toLocaleDateString('vi-VN')` theo múi giờ thiết bị.
- **"MỚI"/chấm chưa đọc**: chỉ xét phiếu đầu danh sách so với `last_seen_*` trong AsyncStorage (theo thiết bị, không theo tài khoản — khóa không gắn `userId`; đổi tài khoản trên cùng máy dùng chung khóa).
- **Phạm vi dữ liệu**: chỉ phiếu của chính người dùng, cùng org, đã phát hành (bảng công: `status` phiếu + kỳ; phiếu lương: `salaryStatus` phiếu + kỳ — hai trạng thái phát hành độc lập).
- **Thay chữ** `periodName`: "bảng lương" → "Bảng công" ở cả 4 màn.
- **Bảo mật**: no-store, audit mỗi lần xem, URL ký 10 phút, 404 thay vì 403 để không lộ tồn tại phiếu, giới hạn 60/15 phút.

## 12. CLARIFY list (`CẦN LÀM RÕ`)
1. Fallback công chuẩn ở `calculateEffectiveWorkDays` vẫn là "ngày − 2" (`PayrollService.ts:50`) — quyết định #8 nói thay cả "28 và ngày − 2" bằng "ngày − 4". Có sửa backend không? Mobile không cần đổi vì đọc API.
2. Cùng một phiếu, Bảng công trả công chuẩn có fallback còn Phiếu lương trả null — thiết kế mới hiển thị nguồn nào?
3. Điều chỉnh lương đã duyệt không đổi phiếu nhân viên thấy. Đó là chủ ý (nhân viên chỉ thấy bản gốc) hay cần màn/ghi chú "đã điều chỉnh" cho nhân viên?
4. `remainingAdvance` (tạm ứng còn lại), ghi chú/nghỉ/tăng ca của phiếu lương được API trả nhưng không hiển thị — có cần hiển thị không?
5. Có cần chức năng "xác nhận đã nhận phiếu lương" gửi server không? Hiện chỉ có "đã xem" cục bộ + audit server.
6. Nhãn loại tệp ở danh sách sai do so sánh `'pdf'` với MIME — xác nhận sửa thành so khớp MIME khi làm lại.
7. Thông báo in-app không mang `slipId` — có muốn thẻ thông báo Home mở thẳng chi tiết không (cần đổi schema)?
8. MANAGER/ADMIN không có lối tắt/nhắc chưa đọc lương trên tab "Giám sát" — giữ hay thêm?
9. Lỗi mạng/429 đang hiện như "Chưa có …" — thiết kế mới có cần trạng thái lỗi/ngoại tuyến riêng không (đề xuất có; không đổi API).
10. Khóa `last_seen_*` không theo tài khoản — chấp nhận hay tách theo `userId`?
11. Đăng nhập mobile không chặn ACCOUNTANT/SUPER_ADMIN/IT — đúng ý không (ảnh hưởng ai thấy khu lương)?

## 13. Test coverage

| Test | Khẳng định | Hàng |
|---|---|---|
| `apps/mobile/tests/push-notifications.test.cjs:37-41` | đích đẩy: sai `userId` → null; `SALARY_SLIP` + UUID → `SalaryDetail`; `PAYROLL` + slipId sai → `PayrollList` | MP-009, MP-010 |
| `apps/mobile/tests/mobile-presentation.test.cjs:32-41` | render `HomeDashboard` với `salaryUnread/payrollUnread=false`; **không** assert ô "Phiếu lương"/"Bảng công" hay chấm | (một phần) MP-001/002 |
| `apps/api-server/tests/payroll-adjustments-http.test.ts:107-111,194-202` | EMPLOYEE/IT 403 ở mọi API điều chỉnh; `GET /payroll/my-salary-slips` không chứa chữ adjust/"Điều chỉnh"/"Bổ sung thưởng" | MP-080 |
| `apps/api-server/tests/payroll-system.test.ts:432-468` | `getMySlipDetail` (service, không HTTP): người khác/khác org/thu hồi/nháp → null; của mình → có, không có `netSalary` | MP-025, MP-082 |
| `apps/api-server/tests/payroll-publication-notification.test.ts:15-48` | thông báo in-app ghi trong transaction phát hành; push chỉ sau khi ghi; không push lặp | MP-004, MP-005, MP-009, MP-010 (nguồn) |
| `apps/api-server/tests/payroll-run.test.ts:4-6` | `standardWorkDays()` = ngày − 4 | MP-081 (chỉ phần lập phiếu, không phần fallback) |

**Chưa có test**: 4 màn mobile (render, trạng thái loading/empty/error, định dạng tiền, nhóm khoản mục, nhãn loại tệp, mở tệp, thu phóng); `formatVND`; logic "MỚI"/`last_seen`; `HomeScreen.checkPayrollAlerts`/`openNotice`; HTTP cho `/payroll/my-slips`, `/payroll/my-slips/:id`, `/payroll/my-salary-slips/:id` (phạm vi + 404); giới hạn tần suất 60/15 phút; URL ký hết hạn; fallback công chuẩn `calculateEffectiveWorkDays`; phiếu lương chi tiết không lộ điều chỉnh (chỉ danh sách được test).
