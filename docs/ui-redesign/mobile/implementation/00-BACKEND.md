# 00 — Backend cho redesign mobile

Ngày 2026-11-03 · nhánh `feat/calm-enterprise-redesign` · chỉ sửa `apps/api-server/**`, **không** migration, không thêm bảng.
Căn cứ: `MOBILE-TARGET-IA.md` §5.3–5.4, `MOBILE-PARITY-MATRIX.md` §3 (#1, #4, #5, #13), `_RULES.md`.

## 1. Route mới / được mount

Mọi route dưới đây nằm sau `authenticate → loadAuthContext → requireAuthSession` (`src/routes/index.ts`), tức là cần `Authorization: Bearer <JWT>` của tài khoản đang hoạt động. Không cần quyền RBAC riêng.

| Method | Path (`/api/v1`) | Body | Response | Lỗi |
|---|---|---|---|---|
| GET | `/auth/terms` | — | `200 { userId, version: "2026-10-25.1", sections: [{title, body}]×6, acceptedAt: ISO \| null }` | 401 chưa đăng nhập; 503 `{error}` lỗi DB |
| POST | `/auth/terms/accept` | `{ accepted: true, version: "2026-10-25.1" }` (không được có khóa khác) | `200 { userId, version, acceptedAt: ISO }` — idempotent, mỗi tài khoản 1 biên nhận (AuditLog `MOBILE_TERMS_ACCEPTED`) | 400 `{error, code: "TERMS_CONFIRMATION_REQUIRED"}`; 401; 503 |
| POST | `/support/report` | `{ category: "BUG"\|"FEEDBACK"\|"ACCOUNT"\|"OTHER", message: string (trim, 1–2000), appVersion?: string ≤100, platform?: string ≤50 }` | `201 { success: true, receivedAt: ISO }` | 400 `{error: "Invalid input data", details}` (zod); 401; 429 `{error, code: "SUPPORT_RATE_LIMITED"}` (5 lần / 10 phút / tài khoản); 503 `{error: "Chưa gửi được báo cáo. Vui lòng thử lại."}` |

- Terms: controller `src/controllers/terms.ts` có sẵn, chỉ mount. Shape khớp `apps/mobile/src/services/TermsService.ts` (`loadTerms` kiểm `userId`, `version`, `sections`; `acceptTerms` gửi `{accepted:true, version}`). 404 → hết (RB-299).
- Support (`src/controllers/support.ts`): không thêm bảng. Gửi thành công =
  1. `Notification` (`type: "SUPPORT_REPORT"`, title `"<Nhãn loại> từ @username"`, body = toàn văn + `"platform · appVersion"`) cho mọi user **đang hoạt động** cùng tổ chức có vai trò `SUPER_ADMIN` hoặc `IT` (theo `role` cũ hoặc `rbacRole.name`), trừ chính người gửi;
  2. push qua `deliverPushNotification` (`src/services/notification.ts`) với nội dung chung "Có báo cáo hỗ trợ mới…" — **không** đưa nội dung báo cáo qua kênh push bên thứ ba;
  3. `logAuditEvent` action `SUPPORT_REPORT`, resourceType `SupportReport`, metadata `{category, message (≤400 ký tự, vì metadata giới hạn 2 KB), appVersion, platform, recipients}`.
  Nhãn: `controllers/audit.ts` (`SUPPORT_CATEGORY_LABELS`, tóm tắt "Gửi báo cáo hỗ trợ (Báo lỗi)"); SUPER_ADMIN thấy action này trong nhật ký (IT vốn thấy mọi action không tài chính).
  Nhãn loại: BUG "Báo lỗi", FEEDBACK "Góp ý", ACCOUNT "Tài khoản", OTHER "Hỗ trợ khác". Mobile cần gửi `category` (prototype chưa có ô chọn → mặc định `BUG`).

## 2. Thay đổi quy tắc tracking (trước → sau)

| Quy tắc | Trước | Sau | Chỗ |
|---|---|---|---|
| Điểm GPS sau 17:30 | Luôn bỏ (báo accepted, không lưu), kể cả ca OVERTIME | Ca **đã đăng ký tăng ca** (`overtimeStart`, đăng ký 17:00–17:29 qua `/attendance/overtime/start`) được lưu điểm trong `[overtimeStart, 22:00)`, trừ khoảng tạm rời ca; vẫn cần đã xác nhận làm buổi chiều như trước. Ca thường: không đổi | `utils/shiftPrivacy.ts` (`privacyDay().overtimeEnd`, `canTrackShiftAt`), `controllers/locations.ts` |
| Tự đóng ca | 17:30 cho mọi ca (kể cả OVERTIME) | 17:30; **22:00** nếu ca có `overtimeStart` (env `OVERTIME_MAX_CUTOFF_HOUR`, mặc định 22). Áp cho cron mỗi phút, `/attendance/current`, start/break/overtime, location batch | `utils/shiftExpiry.ts` (`closeExpiredShift`, `isShiftExpired`, `getShiftOvertimeCutoff`) |
| Heartbeat | Cần ca mở → ca OVERTIME bị đóng 17:30 nên heartbeat 400 | Ca OVERTIME còn mở tới 22:00 → heartbeat 200 (controller không đổi) | `controllers/tracking.ts` (không sửa) |
| Tiếp tục sau tạm rời ca | 422 `PRIVACY_WINDOW` nếu giờ tiếp tục ≥ 17:30 | Cho phép ≥ 17:30 khi ca có `overtimeStart` và < 22:00 → trạng thái `OVERTIME`; ca thường vẫn 422 | `controllers/attendance.ts:endBreak` |
| Vị trí kết thúc ca | Không ghi sau 17:30 | Ghi nếu kết thúc trong cửa sổ tăng ca (dùng `canTrackShiftAt`) | `controllers/attendance.ts:endShift` (không sửa mã, hệ quả của `canTrackShiftAt`) |
| Check-in ảnh sau 17:30 | 403 "Ngoài giờ check-in" | **Giữ nguyên** (câu hỏi còn mở) — có test | `controllers/checkins.ts` (không sửa) |
| `allowTrackingWithoutShift` | Không có ca → 409 `NO_ACTIVE_SHIFT` (retry), ca đã đóng → bỏ | User có cờ: điểm trong khung riêng tư 07:30–11:30 / 13:00–17:30 được lưu dù không có ca; vẫn bỏ giờ nghỉ trưa, trước 07:30, sau 17:30, khoảng tạm rời ca, tạm dừng GPS developer. User không cờ: không đổi (409 retry) | `utils/liveTrackingPrivacy.ts:canTrackLiveAt` gọi từ `controllers/locations.ts` (đọc `authUser.allowTrackingWithoutShift` đã có trong auth context, cache bị xoá khi SUPER_ADMIN đổi cờ) |

### 2b. Hiển thị trực tiếp — một quy tắc dùng chung (`canTrackLiveAt`, `src/utils/liveTrackingPrivacy.ts`)

Cùng một hàm quyết định **lưu điểm** (`locations.ts`) và **hiển thị trực tiếp** (socket + REST):
(a) trong thời gian theo dõi của một ca — sáng 07:30–11:30, chiều sau khi xác nhận tới 17:30, ca đã bắt đầu tăng ca tới 22:00;
(b) user có `allowTrackingWithoutShift`: 07:30–11:30, 13:00–17:30 dù không có ca;
(c) còn lại ẩn như trước: nghỉ trưa, tạm rời ca (break đang mở hoặc đã đóng), developer tạm dừng GPS, ngoài giờ.
`loadLiveSubject(org, user, from)` nạp đầu vào (cờ, các ca từ ngày của `from` + ca đang mở kèm break, sự kiện tạm dừng GPS).

| Đường | Trước | Sau |
|---|---|---|
| Socket `user_location_update` (từ `/location/batch` và từ `client_location_update`) | Ẩn mọi người ngoài 07:30–17:30 (giờ toàn tổ chức); socket trực tiếp cần ca mở | Phát khi quy tắc đúng **cả lúc này và tại thời điểm điểm**: tăng ca tới 22:00, user không ca có cờ trong giờ. Developer tạm dừng vẫn chặn (giữ `rejectLiveGpsPoint` cũ) |
| Socket `user_locations_batch` | **Không lọc gì** (lộ điểm ngoài giờ) | Lọc từng điểm theo quy tắc, và chỉ phát khi quy tắc đúng lúc này; lô rỗng thì không phát |
| `emitToAuthorizedScope(...)` | — | Thêm tham số cuối tùy chọn `liveSubject`; thiếu thì tự nạp cho chủ sở hữu điểm. Sự kiện vị trí phát mà không có subject → quy tắc giờ toàn tổ chức cũ (an toàn) |
| REST `GET /admin/employees` | `lastKnownLocation…` chỉ hiện khi có ca + `canTrackShiftAt`; sau 17:30 ẩn hết | Hiện khi quy tắc đúng lúc này và tại điểm GPS mới nhất (trong đoạn hiện tại 07:30/13:00). User không ca có cờ được tính trạng thái `LIVE/RECENT/…` từ đầu đoạn hiện tại; shape không đổi (`shift.attendanceStartTimeMs` vẫn `null`) |
| REST `GET /admin/dashboard` | `liveCount/recentCount/staleCount` = 0 ngoài giờ cho mọi người | Đếm theo từng user bằng quy tắc (tăng ca sau 17:30, không ca có cờ trong giờ); user không được theo dõi lúc này không vào các ô live/recent/stale. Bộ đệm 5 s lưu kèm thời điểm tính và bị xoá số đếm nếu đã qua ranh giới đoạn (07:30, 11:30, 13:00, 22:00). Toạ độ check-in gần đây vẫn ẩn ngoài 07:30–17:30 như cũ |

`locations.ts` được rút gọn: điểm hợp lệ ⇔ `canTrackLiveAt`; phân loại điểm không hợp lệ (bỏ hẳn hay 409 thử lại) giữ nguyên tiêu chí cũ.

## 3. Danh bạ nhân sự (không đổi API)
`GET /api/v1/admin/employees` (`requirePermission('users.view')`, phạm vi theo quyền) trả **mảng trực tiếp** (`res.json(array)`), không bọc `{data}`. Mỗi phần tử có `id, username, fullName, employeeCode, phone, email, position, department, departmentId, teamId, avatarUrl, role` (vai trò **cũ**: `USER/STAFF/ADMIN/SUPER_ADMIN/IT`), `rbacRole: {id, name}` (vai trò thật: `EMPLOYEE/MANAGER/ADMIN/…` — dùng cái này cho nhãn), `attendanceMode`, `shift.status`, `trackingStatus`, `lastLocation…` (null ngoài giờ riêng tư). Mobile sửa `StaffScreen` đọc `response.data` (mảng). Trường có thể bị `sanitizeUserForViewer` ẩn theo người xem.

## 4. Test

| Test | Kiểu | Kết quả |
|---|---|---|
| `tests/mobile-backend-routes.test.ts` (**mới**) — HTTP qua router `/api/v1` thật: terms 401 khi chưa đăng nhập, GET đúng shape mobile, POST lưu biên nhận theo tài khoản, sai phiên bản 400; support 401, 5 body sai → 400, gửi đúng người nhận + audit ≤ 2 KB + push không chứa nội dung, DB lỗi → 503, rate-limit 429 theo user | jest | 12/12 |
| `tests/overtime-shiftless-tracking.test.ts` (**mới**) — `canTrackShiftAt` tăng ca, tự đóng 22:00 / 17:30, location batch lưu 17:30–22:00 chỉ với ca tăng ca, heartbeat 21:30, tiếp tục sau tạm rời ca 19:00, check-in 18:30 vẫn 403, shiftless: lưu trong khung, bỏ giờ riêng tư/tạm rời ca/tạm dừng dev, user không cờ vẫn 409 | jest | 11/11 |
| `tests/live-tracking-rule.test.ts` (**mới**) — `canTrackLiveAt` (a)/(b)/(c); không subject → `user_locations_batch` không còn lộ sau giờ; socket: tăng ca 18:30 phát cả `user_location_update` và `user_locations_batch`, user không ca có cờ 10:00 phát / 12:00 không, tự nạp subject + lọc từng điểm của lô, ca thường sau 17:30 không phát, developer tạm dừng chặn; REST: `/admin/employees` 18:30 thấy user tăng ca, ẩn ca thường; 10:00 thấy user không ca (LIVE), 12:00 ẩn; `/admin/dashboard` 18:30 `liveCount` = 1 (chỉ user tăng ca), 22:00 = 0 | jest | 9/9 |
| `tests/live-tracking-privacy.test.ts` | jest | Bản chụp dashboard giờ lấy thời điểm tính từ giờ làm (10:00) → vẫn kiểm không lộ ở 07:29:59/11:30/12:59:59/17:30/23:00. Pass |
| `tests/account-security-regression.test.ts` (định tuyến phòng GPS) | jest | Truyền `liveSubject` (ca 08:00) vì sự kiện vị trí nay theo quy tắc; tiêu chí phòng/payload giữ nguyên. Pass |
| `tests/shift-close-privacy.test.ts`, `tests/shift-lifecycle-statemachine.test.ts` (2.7, 2.8) | jest / tsx | Sửa kỳ vọng "OVERTIME hết hạn 17:30" → "22:00" theo quyết định §5.3 (cùng mức chặt: kiểm cả biên 21:59:59/22:00 và ca thường 17:30). Pass |
| `terms`, `privacy-window`, `live-tracking-privacy`, `live-tracking-rule`, `attendance-end-privacy`, `attendance-break-api`, `developer-gps-*`, `audit-metadata`, `notification-delivery`, `dashboard-heartbeat-bucket`, `tracking-it-roster`, `account-security-regression`, `dev-routes`, `mobile-backend-routes`, `overtime-shiftless-tracking` | jest | 17 suite, 133/133 pass. Toàn bộ `jest tests`: chỉ `leave-report` (trùng đơn nghỉ, không liên quan) hỏng như trước |
| `tracking-status-location`, `work-metrics-overtime`, `shift-lifecycle-statemachine`; `node tests/socket-presence.test.cjs` | tsx / node | pass |
| `location-batch-no-shift-retry` | tsx | pass khi đồng hồ ở 10:00 VN; **hỏng theo giờ chạy** sau 20:01 VN (điểm "08:01 hôm qua" thành > 36 h → nhánh "quá cũ", không đổi so với trước) |
| `src/utils/trackingPolicy.test.ts` (kỳ vọng cũ 08:00 thay vì 07:30), `src/utils/shiftExpiry.test.ts` (gọi `$transaction` không mock → cần DB) | tsx | **hỏng sẵn** trước khi sửa, không đổi |

`npx tsc --noEmit -p .` → 0 lỗi. Mọi test chạy với `DATABASE_URL` trỏ cổng chết; **không** dùng `.env`, không cần DB thật (không đổi schema; truy vấn Prisma được tsc kiểm kiểu) nên không dựng `p0test`.

## 5. Rủi ro / việc còn lại
- **Mobile phải đổi tương ứng** (ngoài phạm vi backend): `trackingPolicy`/`ShiftPrivacy.canCollectLocation`/native deadline vẫn dừng 17:30 và đòi ca ACTIVE/OVERTIME; nút "Bắt đầu tăng ca" gọi `POST /attendance/overtime/start` (17:00–17:29); thu thập không ca cho user có cờ. Server chỉ còn là điều kiện cần.
- Hiển thị trực tiếp đã theo cùng quy tắc (§2b). Còn lại: `new_checkin`/`new_activity`/`geofence_violation` vẫn xoá toạ độ ngoài 07:30–17:30 theo giờ toàn tổ chức (không có check-in sau 17:30; cảnh báo vùng của người tăng ca sau 17:30 không kèm toạ độ). Mỗi lần phát sự kiện vị trí không kèm subject tốn thêm 3 truy vấn nhỏ (cờ, ca trong ngày, sự kiện tạm dừng); `/location/batch` và socket truyền subject sẵn.
- Đếm dashboard: user đang tạm rời ca/nghỉ trưa có GPS gần đây trước đây được tính `LIVE/RECENT` trong giờ, nay không vào ô nào (giống cách ẩn ngoài giờ trước đây) → tổng các ô có thể nhỏ hơn số nhân viên.
- Cờ `allowTrackingWithoutShift` được xét theo giá trị **hiện tại** khi điểm tới (điểm offline cũ gửi sau khi bật cờ cũng được nhận nếu trong khung giờ, tối đa 30 ngày theo validator).
- Push cho báo cáo hỗ trợ gửi tuần tự từng người nhận, retry trong bộ nhớ (giới hạn sẵn có của `notification.ts`). Thông báo `type: SUPPORT_REPORT` không có deep link trên mobile.
- Rate-limit báo cáo dùng bộ nhớ tiến trình (giống `webReadLimiter`); nhiều instance → mỗi instance đếm riêng.
