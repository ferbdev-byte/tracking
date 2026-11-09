# 05 — Lương & phiếu lương (M-PAY, prefix `MP`)

Ngày: 2026-11-03 · Nhánh `feat/calm-enterprise-redesign` · không commit. Phạm vi file: `src/screens/{PayrollListScreen,PayrollDetailScreen,SalaryListScreen,SalaryDetailScreen}.tsx`, `src/api/payroll.ts`, test mới `tests/mobile-pay.test.cjs`. Artboard `MobilePay`, `MobilePayDetail`. Không cài gói, không đổi route/API/khóa lưu trữ.

Cấu trúc mới (không thêm file):
- `PayrollListScreen.tsx`: khối dùng chung của M-PAY — `SlipList` (tải khi focus, "MỚI", deep link), `SlipListView` (thuần hiển thị), `payErrorState`, `PayrollCard`, `PayrollSection`, `Kv`, `StatusChip`, `CardFooter`, `PayIconButton`; default = route `PayrollList` ("Bảng công của tôi" + quay lại).
- `SalaryListScreen.tsx`: màn "Lương" = tab `PayTab` (nhân viên) và route `SalaryList`; 2 tab con Phiếu lương · Bảng công (cùng mount để mỗi tab có "MỚI"); `SalaryCard`.
- `PayrollDetailScreen.tsx` / `SalaryDetailScreen.tsx`: route chi tiết + `PayrollDetailBody` / `SalaryDetailBody` thuần hiển thị; `SalaryDetailScreen` có trình xem ảnh toàn màn (`ImageViewer`).
- `api/payroll.ts`: thêm `LAST_SEEN_*_KEY` (giá trị cũ), `rememberSeenSlip`, `salaryFileKind` + `SALARY_FILE_LABEL`, `periodLine`, `serverErrorText`. 6 hàm gọi API giữ nguyên.

## 1. Bảng ID

| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MP-001 | GIỮ (ngoài phạm vi file) | Ô lối tắt ở `HomeDashboard` (nhóm Hôm nay); chấm trên tab Lương/Tôi (nhóm Nền) | — | Đích `SalaryList` vẫn hoạt động |
| MP-002 | GIỮ (ngoài phạm vi file) | như MP-001, đích `PayrollList` | — | |
| MP-003 | GIỮ | `HomeScreen.checkPayrollAlerts` không đổi; dùng cùng 3 hàm API | — | |
| MP-004 | GIỮ + sẵn sàng | Đích nhận param: `SalaryDetail {slipId, notificationId}` hoặc `SalaryList {slipId \| month+year, notificationId}` → tự mở đúng phiếu (`SlipList` + `findSlip`) | `mobile-pay` (findSlip) | Phối hợp nhóm Hôm nay: thông báo DB không có `slipId`; truyền `month`/`year` (từ tiêu đề) là mở đúng phiếu |
| MP-005 | GIỮ + sẵn sàng | Như MP-004 với `PayrollDetail` / `PayrollList`, hoặc `SalaryList {tab:'payroll', …}` | `mobile-pay` | |
| MP-006 | GIỮ | Đích `SalaryList` (route stack, có nút quay lại) | `mobile-pay` (route SalaryList có "Quay lại") | Hàng ở Tôi do nhóm Tôi |
| MP-007 | GIỮ | Đích `PayrollList` ("Bảng công của tôi" + quay lại) | `mobile-pay` | |
| MP-008 | GIỮ | Khóa `last_seen_payroll_slip_id` / `last_seen_salary_slip_id` không đổi (`LAST_SEEN_*_KEY`) | `mobile-pay` | |
| MP-009 | GIỮ | `SalaryDetail {slipId}` từ đẩy; không có `latest` → tra phiếu mới nhất rồi mới ghi "đã xem" | `push-notifications`, `mobile-pay` | |
| MP-010 | GIỮ | `PayrollDetail {slipId}` từ đẩy, cùng quy tắc | `push-notifications`, `mobile-pay` | |
| MP-011 | GIỮ | Không đụng `PushNotificationsBridge` | — | |
| MP-012 | GIỮ | 4 route giữ tên; `PayTab` dùng `SalaryListScreen` | `mobile-foundation` | |
| MP-013 | GIỮ | `PayrollListScreen` (route) tiêu đề "Bảng công của tôi" + "Quay lại"; trong màn Lương là tiêu đề mục của tab con Bảng công | `mobile-pay` | |
| MP-014 | GIỮ | `SlipList` gọi `getMyPayrollSlips` khi focus | `mobile-pay` (render) | |
| MP-015 | GIỮ + mở rộng | `RefreshControl` ở mọi trạng thái + nút icon "Làm mới danh sách bảng công" + "Kéo xuống để làm mới · Cập nhật lúc HH:MM" | `mobile-pay` | Trước: không kéo được khi rỗng |
| MP-016 | GIỮ | `StateView loading` "Đang tải bảng công..." (skeleton) | `mobile-pay` | |
| MP-017 | SỬA §5.4 | Rỗng "Chưa có bảng công" + "Làm mới" chỉ khi API trả rỗng; lỗi mạng / 429 / máy chủ = `StateView` lỗi + "Thử lại"; mất mạng = trạng thái Offline riêng (`payErrorState`) | `mobile-pay` (error ≠ empty, 4 loại) | |
| MP-018 | GIỮ | `PayrollCard`: "Bảng công tháng M/Y" + `periodLine` | `mobile-pay` | |
| MP-019 | GIỮ | `StatusChip` "MỚI" (viền navy) / "Đã phát hành"; thẻ đầu chưa xem | `mobile-pay` | |
| MP-020 | GIỮ | "CÔNG TÍNH" + "min(thực tế, chuẩn)" + số + "công" | `mobile-pay` | |
| MP-021 | GIỮ | 4 ô `Kv`: Công chuẩn / Công thực tế ("… công") / Nghỉ "d ngày (hh)" / Tăng ca "xh" | `mobile-pay` | Đơn vị thống nhất "công" (coverage QĐ 4) |
| MP-022 | GIỮ | `CardFooter` "Phát hành: …" / "Đã hoàn tất" + "Xem chi tiết" | `mobile-pay` | |
| MP-023 | GIỮ | `SlipList.open`: thẻ đầu ghi đã xem rồi `navigate('PayrollDetail', {slipId, latest})` | tsc; logic `mobile-pay` | |
| MP-024 | GIỮ | `ScreenHeader` "Chi tiết bảng công" + "Quay lại" + nút "Làm mới chi tiết bảng công" | `mobile-pay` (render loading) | Vẫn là route (không sheet) vì deep link MP-010 cần route |
| MP-025 | GIỮ | `getMyPayrollSlipDetail` không đổi | `mobile-pay` | |
| MP-026 | SỬA §5.4 | `rememberSeenSlip`: chỉ ghi khi phiếu mở là phiếu mới nhất (`latest` từ danh sách; deep link tra danh sách 1 lần) | `mobile-pay` (mở phiếu cũ không đổi khóa; source không còn `setItem` trực tiếp) | |
| MP-027 | GIỮ (CẦN LÀM RÕ còn) | `markNotificationRead(notificationId)` một lần khi tải xong, ở cả 2 màn chi tiết | `mobile-pay` (source) | Nay chạy được khi Hôm nay truyền `notificationId` |
| MP-028 | GIỮ | `StateView loading` "Đang tải chi tiết bảng công..." | `mobile-pay` | |
| MP-029 | GIỮ | `payErrorState`: 404 → thông điệp server ("Không tìm thấy phiếu lương") + "Về danh sách bảng công"; 429 → thông điệp server; 5xx/mạng/offline; "Thử lại" | `mobile-pay` | Thiếu `slipId` → "Thiếu mã bảng công" |
| MP-030 | GIỮ | `RefreshControl` + nút làm mới | tsc | |
| MP-031 | GIỮ | `PayrollDetailBody` thẻ chính | `mobile-pay` | |
| MP-032 | GIỮ | "Thông tin công & Giờ làm" 4 ô ("… công", "… giờ") | `mobile-pay` | |
| MP-033 | GIỮ | Ghi chú vượt chuẩn khi `isOverStandard` | `mobile-pay` | |
| MP-034 | GIỮ | "Thời gian nghỉ trong tháng" + giải thích | `mobile-pay` | |
| MP-035 | GIỮ | "Ghi chú từ quản trị", ẩn khi rỗng | `mobile-pay` | |
| MP-036 | GIỮ + SỬA nút Back | Màn "Lương" (`SalaryListScreen`): tab con "Phiếu lương"; **ẩn nút quay lại khi là tab gốc `PayTab`**, có "Quay lại" khi là route `SalaryList` | `mobile-pay` (2 ca) | |
| MP-037 | GIỮ | `SlipList` gọi `getMySalarySlips` khi focus | `mobile-pay` | |
| MP-038 | GIỮ + mở rộng | như MP-015 ("Làm mới danh sách phiếu lương") | `mobile-pay` | |
| MP-039 | GIỮ | "Đang tải danh sách phiếu lương..." | `mobile-pay` | |
| MP-040 | SỬA §5.4 | như MP-017 | `mobile-pay` | |
| MP-041 | GIỮ | `SalaryCard` tiêu đề + `periodLine` | `mobile-pay` | |
| MP-042 | GIỮ | `StatusChip`; "MỚI" cả trên nhãn tab con | `mobile-pay` | Nhãn tab con đọc "…, có phiếu mới chưa xem" |
| MP-043 | SỬA §5.4 | `salaryFileKind`: `application/pdf` (hoặc "pdf", đường dẫn `.pdf`) → "TÀI LIỆU PDF"; còn tệp → "ẢNH GỐC"; không tệp → "ĐIỆN TỬ"; chip có icon | `mobile-pay` (8 ca MIME) | |
| MP-044 | GIỮ | "Thực lĩnh" + `formatVND` (mono, tabular) | `mobile-pay` | |
| MP-045 | GIỮ | "{thực tế}/{chuẩn} công"; chuẩn null → bỏ "/x" | `mobile-pay` | |
| MP-046 | GIỮ | "Phát hành: …" / "Tháng M/Y" + "Xem chi tiết" | `mobile-pay` | |
| MP-047 | GIỮ | như MP-023 với `SalaryDetail` | tsc | |
| MP-048 | GIỮ | `ScreenHeader` "Chi tiết phiếu lương" + phụ đề kỳ + "Quay lại" | `mobile-pay` | |
| MP-049 | GIỮ + a11y | Nút icon mở tệp (44) `accessibilityLabel` "Mở tệp phiếu lương gốc (PDF) bằng ứng dụng ngoài" / "Mở ảnh … "; ẩn khi không có liên kết | `mobile-pay` | |
| MP-050 | GIỮ | `getMySalarySlipDetail` không đổi | `mobile-pay` | |
| MP-051 | GIỮ | "Đang tải chi tiết phiếu lương..." | `mobile-pay` | |
| MP-052 | GIỮ | `payErrorState` (mạng · 429 · máy chủ · offline) + "Thử lại"; 404 + "Về danh sách phiếu lương" | `mobile-pay` | |
| MP-053 | GIỮ | Kéo làm mới (lấy lại URL ký) + chú thích hiệu lực 10 phút | tsc | |
| MP-054 | GIỮ | `SalaryDetailBody` thẻ chính | `mobile-pay` | |
| MP-055 | GIỮ | "Thực lĩnh" 32 px mono; `netSalary` server ưu tiên | `mobile-pay` | |
| MP-056 | GIỮ | Họ tên / "Mã NV: … • phòng ban" | `mobile-pay` | |
| MP-057 | GIỮ | "Phát hành: …" | `mobile-pay` | |
| MP-058 | GIỮ | 2 ô Công chuẩn / Công thực tế ("… công" / "-") | `mobile-pay` | |
| MP-059 | GIỮ | "Phiếu lương chi tiết đang được kế toán cập nhật", không có khối tổng | `mobile-pay` | |
| MP-060 | GIỮ | Nhóm "Các khoản thu nhập" | `mobile-pay` | |
| MP-061 | GIỮ | Nhóm "Các khoản khác" | `mobile-pay` | |
| MP-062 | GIỮ | Nhóm "Các khoản khấu trừ", "-…" màu `dangerText` | `mobile-pay` | |
| MP-063 | GIỮ | Ghi chú dưới khoản (2 dòng) | `mobile-pay` | |
| MP-064 | GIỮ | `salaryBreakdown`: tổng server ưu tiên; "Tổng khoản khác"/"Tổng khấu trừ" chỉ khi > 0 | `mobile-pay` | |
| MP-065 | GIỮ | Thẻ "Phiếu lương bản gốc" + phụ đề + chip PDF/ẢNH | `mobile-pay` | Không tệp: dòng "Phiếu điện tử — …" |
| MP-066 | GIỮ | Nút "Xem file PDF" → `Linking.openURL` (trình xem PDF của máy, phóng to được Android/iOS) | `mobile-pay` | Không có `expo-web-browser` trong package.json → giữ Linking |
| MP-067 | GIỮ | "Xem file ảnh"/"Thu gọn ảnh" (`aria-expanded`) | `mobile-pay` | |
| MP-068 | GIỮ | "Mở ảnh gốc" (thẻ + trình xem) | `mobile-pay` | |
| MP-069 | SỬA §5.4 | Ảnh xem trước 320 px + "Phóng to" → `ImageViewer` toàn màn (Modal): pinch / kéo / chạm đúp bằng `react-native-gesture-handler` (đã có), nút −, "Vừa màn hình", +, mức %, "Mở ảnh gốc"; Android back đóng (`onRequestClose`) | `mobile-pay` (bậc zoom, không còn `maximumZoomScale`) | Cần thử thiết bị |
| MP-070 | GIỮ | Thẻ "Thông tin bảo mật" | `mobile-pay` | |
| MP-071 | GIỮ | `formatVND` "1.234.567 ₫" không đổi | `mobile-pay` | |
| MP-072 | GIỮ (CẦN LÀM RÕ) | `formatAccountingAmount`/`formatSalaryCurrency` giữ, không dùng | — | |
| MP-073 | GIỮ | `getMyNotifications`/`markNotificationRead` không đổi | — | |
| MP-074 | GIỮ | 429 hiện thông điệp server "…thử lại sau 15 phút" (rateLimited) | `mobile-pay` | Xem rủi ro số lượt gọi |
| MP-075 | GIỮ | Không cache; Offline nói rõ "không được lưu trên máy (bảo mật)" | `mobile-pay` | |
| MP-076 | SỬA (mới theo prototype) | Liên kết ký > 9 phút được lấy lại trước khi mở; không có URL / mở lỗi / ảnh lỗi → cảnh báo + "Lấy liên kết mới" | `mobile-pay` | Trước: mở thất bại im lặng / ẩn thẻ |
| MP-077 | GIỮ | Interceptor 401/ACCOUNT_DISABLED không đổi | — | |
| MP-078 | THÊM (ĐỀ XUẤT đã duyệt) | Thẻ "Thông tin thêm từ phiếu" › "Tạm ứng còn lại" (khi ≠ 0) | `mobile-pay` | Dữ liệu API có sẵn của chính mình |
| MP-079 | THÊM (ĐỀ XUẤT đã duyệt) | Cùng thẻ: Nghỉ trong kỳ, Tăng ca, "Ghi chú kế toán"; thẻ chính: "Chức vụ", ảnh (URL http) hoặc chữ cái đầu | `mobile-pay` | |
| MP-080 | GIỮ ẩn | Không UI điều chỉnh; payload nhân viên không đổi | `mobile-pay` (không chữ "điều chỉnh"/adjust ở 4 màn) | API server không đụng |
| MP-081 | GIỮ | Công chuẩn hiển thị đúng số API trả, không fallback/không số cứng | `mobile-pay` (source: không `?? 28`, không `standardWorkDays ??`) | |
| MP-082 | GIỮ ẩn | Thẻ/chi tiết bảng công không có tiền | `mobile-pay` (không "₫") | |

## 2. Thay đổi hành vi (chỉ mục đã quyết định)
- §5.4 MP-017/040: lỗi tải danh sách không còn hiện "Chưa có …"; có Lỗi (mạng/429/máy chủ, thông điệp server nguyên văn) và Offline riêng, đều có "Thử lại"; kéo làm mới ở mọi trạng thái.
- §5.4 MP-043: nhãn tệp theo MIME.
- §5.4 MP-026: chỉ mở phiếu mới nhất mới ghi "đã xem" (cả bảng công và phiếu lương; khóa không đổi). Mở từ đẩy/thông báo (không có `latest`) → thêm 1 GET danh sách để biết phiếu mới nhất.
- §5.4 MP-069: thu phóng ảnh chạy cả Android (trình xem toàn màn + nút).
- §5.1: tab Lương là tab gốc → không có nút quay lại; có 2 tab con Phiếu lương · Bảng công. Màn Lương tải **cả 2 danh sách** khi focus (2 GET thay vì 1) để mỗi tab con có "MỚI".
- Prototype (đã duyệt): MP-076 lấy liên kết mới; MP-078/079 thông tin thêm; MP-049 nhãn trợ năng; "Về danh sách …" khi 404.
- Deep link (phối hợp nhóm Hôm nay, chỉ sửa màn đích): `SalaryList`/`PayrollList` nhận `{ slipId | month + year, notificationId }`, `SalaryList` nhận thêm `{ tab: 'payroll' }`; khi tải xong mở đúng phiếu (một lần, rồi xoá param). `SalaryDetail` nay cũng đánh dấu đọc `notificationId`.

## 3. Kiểm bằng mắt (bản web Expo)
- [ ] USER › tab Lương: tiêu đề "Lương", không có nút quay lại; 2 tab con, gạch chân navy; "MỚI" trên tab con có phiếu mới.
- [ ] MANAGER › Tôi › Phiếu lương: có "Quay lại".
- [ ] Thẻ phiếu lương: chip "TÀI LIỆU PDF" (tệp PDF thật), "ẢNH GỐC", "ĐIỆN TỬ"; số tiền dạng 11.000.000 ₫; thẻ mới viền navy.
- [ ] Tắt mạng rồi kéo làm mới: thấy "Cần mạng để xem lương", không thấy "Chưa có phiếu lương".
- [ ] Mở phiếu cũ rồi quay lại: "MỚI" của phiếu mới nhất không hiện lại (và ngược lại mở phiếu mới nhất thì mất).
- [ ] Chi tiết PDF: "Xem file PDF" mở trình xem/ trình duyệt. Ảnh: "Xem file ảnh" → "Phóng to" → pinch/±/chạm đúp, Android back đóng.
- [ ] Để màn chi tiết > 10 phút rồi mở tệp: tự lấy liên kết mới.
- [ ] Bảng công: không có số tiền; công chuẩn = số API.

## 4. Kết quả
- `npx tsc --noEmit`: 0 lỗi.
- `node tests/*.cjs`: 20/23 pass. `mobile-pay` (mới) pass; `mobile-foundation`, `push-notifications` pass. 3 fail **không thuộc file của mảng này**, do thay đổi đang làm của nhóm khác: `mobile-presentation` (`HomeDashboard` nay import `ui/Card` → `expo-blur` chưa được mock trong test), `background-gps-reliability`, `background-service-lifecycle` (`services/BackgroundTasks.ts` đang sửa). Ở mốc trước khi tôi sửa, cả 22 file đều pass.
- `npx tsx tests/*.ts`: 8 pass; 7 hỏng sẵn như mốc. Không thêm fail.

## 5. Bỏ qua & rủi ro
- Chi tiết bảng công vẫn là màn route (không thành sheet như artboard) để giữ deep link `PayrollDetail`. Pinch/kéo trong trình xem ảnh chưa thử trên thiết bị (chỉ test logic + markup); nút ± là đường dự phòng chắc chắn.
- Số lượt gọi lương tăng (màn Lương 2 GET/focus; deep link chi tiết +1) trong giới hạn chung 60/15 phút — nếu chạm trần, người dùng thấy trạng thái 429 rõ ràng thay vì "rỗng".
