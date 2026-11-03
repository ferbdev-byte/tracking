# Mobile inventory 03 — Công việc, nghỉ phép, báo cáo ngày, quản lý (MANAGER), nhân sự

Prefix `MW`. Kiểm kê trên working tree hiện tại (có thay đổi chưa commit), chỉ đọc source. Đường dẫn mobile tính từ `apps/mobile/`, backend từ `apps/api-server/`.

## 1. Scope

**Đã đọc (mobile)**
- `src/screens/TasksScreen.tsx`, `TaskDetailScreen.tsx`, `LeaveScreen.tsx`, `ReportScreen.tsx`, `ManagerDashboardScreen.tsx`, `StaffScreen.tsx`
- `src/services/TaskQueue.ts`; `src/services/SyncService.ts` (interceptor 40-58, `startSyncInterval` 123-141, `logout` 173-201, `syncAll` 948-1000); `src/services/TokenStorage.ts` (chỉ `getAuthToken`); `src/services/PushNotifications.ts` (`notificationDestination` 64-71); `src/services/SocketClient.ts` (danh sách event)
- `src/components/DatePickerModal.tsx`, `FieldHeader.tsx`, `FieldStatusBadge.tsx`, `FieldEmptyState.tsx`, `AnimatedButton.tsx`, `ui/Sheet.tsx`, `ui/Button.tsx`, `ui/Skeleton.tsx`, `ui/ScreenReveal.tsx`, `home/HomeDashboard.tsx` (lối tắt)
- `src/utils/haptics.ts`; `src/navigation/AppNavigator.tsx`; `src/screens/HomeScreen.tsx` (`showStaff`, hàng chờ đồng bộ); `App.tsx:115` (`initTaskQueue`)
- `AGENTS.md`, `DESIGN.md`, `docs/ui-redesign/DECISIONS-2026-11-03.md`, cả hai `_FORMAT.md`

**Đã đọc (backend)**
- `src/routes/index.ts` (tasks 92-94, leaves 108-112, reports 115-116, interceptor auth 74-76), `src/routes/admin.ts:59-63`
- `src/controllers/tasks.ts`, `leave.ts`, `report.ts`, `admin/tracking-history.controller.ts` (`getEmployees` 14-294), `admin/timesheet-reports.controller.ts` (`getDashboard` 27-~240)
- `src/services/AuthorizationService.ts` (`hasPermission`, `resolveScope`, `canAccessResource`), `src/middleware/authorization.ts`, `src/utils/validation.ts:96-106`, `src/utils/sanitizeUser.ts`, `src/utils/liveTrackingPrivacy.ts`, `src/services/DeveloperGpsProjection.ts`, `src/controllers/auth.ts` (role trả về khi đăng nhập), `prisma/schema.prisma` (Task, TaskPoint, LeaveType, LeaveStatus), `packages/shared-types/src/status.ts` (`TrackingStatus`)
- Seed quyền: `scripts/assign-leave-report-permissions.sql`, `scripts/seed-and-backfill.js:22-94`

**Bỏ qua**: `Button.tsx` / `Skeleton.tsx` / `FieldStatusBadge.tsx` chỉ đọc phần props (thuần trình bày); `SyncService` các phase khác ngoài task (thuộc mảng ca làm/đồng bộ); `HomeScreen.backup.tsx` (không import màn nào của mảng này).

## 2. Routes / screens & entry points

| Route (React Navigation) | Màn | Cách vào | Ghi chú |
|---|---|---|---|
| `MainTabs › TasksTab` | `TasksScreen` | Tab dưới "Công việc" (`src/navigation/AppNavigator.tsx:225-229`) | Mọi vai trò |
| Stack `TaskDetail` (params `{ task, userId }`) | `TaskDetailScreen` | Bấm thẻ nhiệm vụ (`src/screens/TasksScreen.tsx:92`) | Dữ liệu task truyền qua params, không tải lại |
| `MainTabs › ManagerDashboardTab` | `ManagerDashboardScreen` | Tab đầu "Giám sát" thay cho "Trang chủ" khi `role` là `MANAGER` hoặc `ADMIN` (`AppNavigator.tsx:197,207-219`) | |
| Stack `LeaveScreen` | `LeaveScreen` | Lối tắt "Xin phép" trên Trang chủ (`src/components/home/HomeDashboard.tsx:25`) | Chỉ có trên Home → MANAGER/ADMIN không vào được |
| Stack `ReportScreen` | `ReportScreen` | Lối tắt "Báo cáo" trên Trang chủ (`HomeDashboard.tsx:26`) | Như trên |
| Stack `StaffScreen` | `StaffScreen` | Lối tắt "Nhân sự" khi `showStaff` (`HomeDashboard.tsx:27`; `HomeScreen.tsx:288` `profile?.role !== 'EMPLOYEE'`) | Chỉ vai trò có Home và khác EMPLOYEE |

- **Push deep link**: không có. `notificationDestination` chỉ xử lý `PRIVACY_RESUME`, `SALARY_SLIP`, `PAYROLL` (`src/services/PushNotifications.ts:64-71`). Không có thông báo cho đơn nghỉ được duyệt/từ chối, nhiệm vụ mới hay báo cáo.
- **Socket**: không có event cho task/đơn nghỉ/báo cáo (`src/services/SocketClient.ts:43-93` chỉ có connect/disconnect/connect_error/force_logout).
- Không có route nào khác (Profile chỉ điều hướng tới `SalaryList`/`PayrollList`: `src/screens/ProfileScreen.tsx:261,271`).

## 3. Navigation & tabs per role

`role` = `user.role` lưu khi đăng nhập, viết hoa (`AppNavigator.tsx:163-166`). Backend trả `role = rbacRole.name || user.role` (`apps/api-server/src/controllers/auth.ts:21,36`).

| Vai trò (mobile) | Tab 1 | Tab 2 | Tab 3 | Tab 4 | Vào Leave/Report | Vào Staff |
|---|---|---|---|---|---|---|
| EMPLOYEE | Trang chủ | Ca làm | **Công việc** | Cá nhân | Có (lối tắt Home) | Không (`showStaff=false`) |
| MANAGER | **Giám sát** | Ca làm | **Công việc** | Cá nhân | **Không có lối vào** | **Không có lối vào** |
| ADMIN | **Giám sát** | Ca làm | **Công việc** | Cá nhân | Không có lối vào | Không có lối vào |
| SUPER_ADMIN, IT, ACCOUNTANT, USER(legacy), khác | Trang chủ | Ca làm | **Công việc** | Cá nhân | Có | Có |

- Trước khi đọc xong AsyncStorage, `role` mặc định `'USER'` nên MANAGER thấy thoáng tab "Trang chủ" rồi đổi sang "Giám sát" (`AppNavigator.tsx:150,166`). Kiểm tra lại vai trò khi app trở về `active` (`AppNavigator.tsx:191-193`).
- Trong mảng này không có tab con, segmented control hay menu.

## 4. Feature table

| ID | Screen | Feature (exact label) | UI location | Role gate (FE) | API call(s) | Backend guard | States (loading/empty/error/permission/offline) | Notes |
|---|---|---|---|---|---|---|---|---|
| MW-001 | Tab bar | Tab "Công việc" | `src/navigation/AppNavigator.tsx:225-229`, icon `ClipboardList` :105 | Mọi vai trò | — | — | — | Haptic `selection` khi đổi tab (:98) |
| MW-002 | Tab bar | Tab "Giám sát" (thay "Trang chủ") | `AppNavigator.tsx:197,207-219`, icon `LayoutDashboard` :104 | `MANAGER`, `ADMIN` | — | — | Thoáng hiện "Trang chủ" trước khi đọc xong vai trò | SUPER_ADMIN/IT không có tab này |
| MW-003 | Home | Lối tắt "Xin phép" (phụ đề "Sắp xếp thời gian") → `LeaveScreen` | `src/components/home/HomeDashboard.tsx:25,57-60` | Vai trò có Home (không phải MANAGER/ADMIN) | — | — | — | Lối vào duy nhất của Nghỉ phép; trùng với inventory Home |
| MW-004 | Home | Lối tắt "Báo cáo" (phụ đề "Ghi nhận công việc") → `ReportScreen` | `HomeDashboard.tsx:26` | Như MW-003 | — | — | — | Lối vào duy nhất của Báo cáo ngày |
| MW-005 | Home | Lối tắt "Nhân sự" (phụ đề "Kết nối đồng đội") → `StaffScreen` | `HomeDashboard.tsx:27`; `src/screens/HomeScreen.tsx:288` | `role !== 'EMPLOYEE'` (so sánh không viết hoa) và có Home | — | — | — | Hiện cho SUPER_ADMIN/IT/ACCOUNTANT; MANAGER/ADMIN không thấy |
| MW-006 | (thiếu) | MANAGER/ADMIN không vào được Nghỉ phép / Báo cáo ngày / Danh bạ nhân sự | `AppNavigator.tsx:207-219` + `HomeDashboard.tsx:22-28` | — | — | MANAGER có `leave.create/view/approve`, `report.create/view` (`scripts/assign-leave-report-permissions.sql:32-45`), `users.view` | — | Theo DECISIONS #1, MANAGER chỉ dùng mobile → MANAGER không có cách nào tạo đơn nghỉ hay báo cáo ngày |
| MW-007 | Công việc | Tải danh sách nhiệm vụ khi focus | `src/screens/TasksScreen.tsx:22-49`; `src/services/TaskQueue.ts:29-44` | Mọi vai trò; cần `user.id` trong AsyncStorage | `GET /api/v1/tasks/:userId` | `routes/index.ts:92`; `controllers/tasks.ts:7-36`: `canAccessResource(authUser,'tracking.view','User',userId)` → 403 nếu ngoài phạm vi; lọc `assignedTo=userId`, `organizationId`, `take 100`, `createdAt desc` | Không có loading/skeleton; lỗi bị nuốt (console.warn) | Không dùng `resolveScope` theo Task, dùng scope `User`: EMPLOYEE chỉ tự xem; MANAGER xem được task của người trong phòng/đội (nhưng app chỉ gọi với id của mình) |
| MW-008 | Công việc | Đọc cache khi offline hoặc API lỗi | `TaskQueue.ts:30-50` | — | — | — | Offline: NetInfo `isConnected=false` → cache; lỗi API (cả 403/500) → cache; không có cache → `[]` | Khóa AsyncStorage `@tasks_cache_<userId>`; không báo cho người dùng là đang xem dữ liệu cũ |
| MW-009 | Công việc | Nút icon làm mới (a11y "Làm mới danh sách nhiệm vụ") | `TasksScreen.tsx:141-148,51-59` | — | `syncAll(userId)` (toàn bộ hàng đợi) rồi `GET /tasks/:userId` | như MW-007 + guard của từng phase đồng bộ | Hiện spinner của RefreshControl | Icon là `ClipboardList`, không phải icon làm mới; bỏ qua lỗi syncAll |
| MW-010 | Công việc | Kéo để làm mới | `TasksScreen.tsx:153` | — | như MW-009 | như MW-009 | RefreshControl | |
| MW-011 | Công việc | Thẻ nhiệm vụ: tên, nhãn trạng thái "Hoàn thành" / "Đang xử lý" / "Chờ xử lý", mô tả 2 dòng, thanh tiến độ, "x/y điểm hẹn", ngày tạo `vi-VN` | `TasksScreen.tsx:61-131` | — | — | — | — | Tiến độ = điểm `COMPLETED`/tổng điểm; thanh xanh khi task COMPLETED |
| MW-012 | Công việc | Bấm thẻ → chi tiết (a11y "Nhiệm vụ: {tên}") | `TasksScreen.tsx:89-95` | — | — | — | — | Truyền object task qua params |
| MW-013 | Công việc | Trạng thái rỗng "Chưa có nhiệm vụ" — "Bạn hiện tại chưa có nhiệm vụ nào được phân công. Hãy kiểm tra lại sau hoặc kéo xuống để làm mới." | `TasksScreen.tsx:156-161` | — | — | — | Empty (cũng hiện khi lỗi/403 mà không có cache) | |
| MW-014 | Chi tiết công việc | Header "Chi tiết công việc", phụ đề = tên task, nút "Quay lại" | `src/screens/TaskDetailScreen.tsx:103-107`; `src/components/FieldHeader.tsx:21-30` | — | — | — | — | |
| MW-015 | Chi tiết công việc | Thẻ thông tin: nhãn "Chờ xử lý" / "Đang thực hiện" / "Hoàn thành", tên, mô tả | `TaskDetailScreen.tsx:91-116` | — | — | — | — | Nhãn khác màn danh sách ("Đang xử lý" ở danh sách, "Đang thực hiện" ở chi tiết) |
| MW-016 | Chi tiết công việc | Nút "BẮT ĐẦU LÀM" (a11y "Bắt đầu làm nhiệm vụ") — PENDING → IN_PROGRESS | `TaskDetailScreen.tsx:119-135,31-39` | Hiện khi `status==='PENDING'` | Ghi SQLite rồi `PUT /api/v1/tasks/:taskId/status` `{status}` | `routes/index.ts:93`; `controllers/tasks.ts:38-69`: Zod `PENDING/IN_PROGRESS/COMPLETED` (`utils/validation.ts:96-100`), 404 nếu không có, 403 nếu khác org hoặc `assignedTo !== authUser.id`; **không kiểm tra permission** | Offline: vào hàng đợi, UI đổi ngay | Chỉ người được giao mới cập nhật được |
| MW-017 | Chi tiết công việc | Nút "HOÀN THÀNH VIỆC" (a11y "Hoàn thành nhiệm vụ") — IN_PROGRESS → COMPLETED | `TaskDetailScreen.tsx:136-152` | Hiện khi `status==='IN_PROGRESS'` | như MW-016 | như MW-016 | như MW-016 | Không hỏi xác nhận; không kiểm tra các điểm đã đến chưa; không có cách quay lại trạng thái trước |
| MW-018 | Chi tiết công việc | Danh sách "Các điểm cần đến ({n})": dòng thời gian theo `order`, tên điểm, tọa độ `toFixed(5)`, icon hoàn thành / chưa | `TaskDetailScreen.tsx:52-72,156-159` | — | — | — | Không có trạng thái rỗng khi 0 điểm | Tọa độ chỉ là chữ, không có liên kết bản đồ hay chỉ đường; `sort` sửa mảng tại chỗ |
| MW-019 | Chi tiết công việc | Nút "Đánh dấu đã đến" (a11y "Đánh dấu đã đến điểm {tên}") → điểm COMPLETED | `TaskDetailScreen.tsx:73-85,41-50` | Hiện khi điểm chưa COMPLETED | SQLite rồi `PUT /api/v1/tasks/points/:pointId/status` `{status:'COMPLETED'}` | `routes/index.ts:94`; `controllers/tasks.ts:71-105`: Zod `PENDING/ARRIVED/COMPLETED` (`validation.ts:102-106`), 403 nếu task khác org hoặc không giao cho mình | Offline: vào hàng đợi | Không bao giờ gửi `ARRIVED`; không kiểm tra GPS gần điểm |
| MW-020 | Chi tiết công việc | Alert 'Lỗi' — 'Không thể cập nhật trạng thái' / 'Không thể cập nhật điểm đến' | `TaskDetailScreen.tsx:36-38,47-49` | — | — | — | Chỉ khi ghi SQLite lỗi; lỗi server khi đồng bộ không hiện cho người dùng | |
| MW-021 | Chi tiết công việc | Lấy `userId` từ params, nếu thiếu thì đọc AsyncStorage `user` | `TaskDetailScreen.tsx:16-29` | — | — | — | — | |
| MW-022 | Hạ tầng | Khởi tạo hàng đợi task khi mở app: SQLite `fieldpulse.db`, bảng `task_updates`, tự thêm cột `userId` | `App.tsx:115`; `TaskQueue.ts:54-76` | — | — | — | Lỗi migration chỉ console.warn | DB riêng, khác `tracking.db` của các hàng đợi khác |
| MW-023 | Hạ tầng | Ghi một cập nhật vào hàng đợi (`type` TASK/POINT, `targetId`, `status`, `timestamp`, `userId`) | `TaskQueue.ts:78-104` | — | — | — | — | `userId` có thể NULL nếu không tìm được người dùng |
| MW-024 | Hạ tầng | Đồng bộ hàng đợi task: FIFO theo `id`, chỉ dòng của `userId` hiện tại; timeout 10s; lỗi mạng/5xx/401 → giữ và dừng; 400/403/404/409 → xóa và đi tiếp; mã khác → giữ và dừng | `TaskQueue.ts:106-166` | — | `PUT /tasks/:id/status`, `PUT /tasks/points/:id/status` | như MW-016/019 | Không có token → bỏ qua | Lỗi vĩnh viễn bị xóa im lặng, UI vẫn giữ trạng thái lạc quan |
| MW-025 | Hạ tầng | Đồng bộ ngay sau mỗi thao tác (không chờ) | `TaskDetailScreen.tsx:35,46` | — | như MW-024 | — | — | |
| MW-026 | Hạ tầng | Đồng bộ task là phase 3 của `syncAll` (sau check-in, trước attendance END); vòng lặp 5s có backoff | `src/services/SyncService.ts:976-978,948-1000,123-141` | — | như MW-024 | — | Có backoff và watchdog | Chạy cả khi kéo làm mới danh sách nhiệm vụ |
| MW-027 | Hạ tầng | Cô lập theo chủ sở hữu: dòng `userId` NULL hoặc của người khác không bao giờ được gửi | `TaskQueue.ts:118-127` | — | — | — | — | Có test `gap001` |
| MW-028 | Home (liên quan) | Số "mục đang chờ đồng bộ" không tính cập nhật task đang chờ | `HomeScreen.tsx:142-149` | — | — | — | — | Chỉ tính vị trí + check-in + chấm công |
| MW-029 | Nghỉ phép | Nút "Quay lại" (haptic touch) | `src/screens/LeaveScreen.tsx:251-262` | — | — | — | — | Header tự vẽ, không dùng `FieldHeader`; tiêu đề "Nghỉ phép" :263 |
| MW-030 | Nghỉ phép | Nút "+" mở/đóng biểu mẫu (a11y "Tạo đơn xin nghỉ mới" / "Đóng form tạo đơn") | `LeaveScreen.tsx:264-279` | — | — | — | — | Haptic touch; icon đổi thành X khi đang mở |
| MW-031 | Nghỉ phép | Sheet "Tạo đơn xin nghỉ phép": đóng bằng X (a11y "Đóng bảng chi tiết"), chạm nền, vuốt xuống, nút Back Android | `LeaveScreen.tsx:282-286`; `src/components/ui/Sheet.tsx:65-106,111-158` | — | — | — | — | Đóng không xóa dữ liệu đã nhập; giảm chuyển động → không animation |
| MW-032 | Nghỉ phép | "Loại nghỉ phép": "Nghỉ ốm" / "Nghỉ phép năm" / "Nghỉ không lương" / "Khác" (mặc định Nghỉ phép năm) | `LeaveScreen.tsx:24-29,54,288-301` | — | — | Zod enum `SICK/ANNUAL/UNPAID/OTHER` (`controllers/leave.ts:14-19`) | — | Sau khi gửi thành công, loại không được đặt lại |
| MW-033 | Nghỉ phép | "Từ ngày" — "Chọn ngày bắt đầu" | `LeaveScreen.tsx:303-314,329-333` | — | — | — | — | Chọn ngày bắt đầu sau ngày kết thúc thì xóa ngày kết thúc |
| MW-034 | Nghỉ phép | "Đến ngày" — "Chọn ngày kết thúc" (`minDate` = ngày bắt đầu) | `LeaveScreen.tsx:316-327,335-340` | — | — | Backend 400 nếu `end < start` (`leave.ts:35-37`) | — | |
| MW-035 | Nghỉ phép | Lịch chọn ngày "Chọn ngày": tháng trước/sau, "Tháng {m}, {yyyy}", hàng T2…CN, ngày trước `minDate` bị mờ/khóa, nút X | `src/components/DatePickerModal.tsx:15-112` | — | — | — | — | Không chặn ngày quá khứ; không có "hôm nay"; Modal lồng trong Modal của Sheet |
| MW-036 | Nghỉ phép | "Lý do xin nghỉ" — ô nhiều dòng "Nêu rõ lý do nghỉ phép..." | `LeaveScreen.tsx:342-350` | — | — | Zod `reason.min(1)` | — | Không giới hạn độ dài |
| MW-037 | Nghỉ phép | Nút "GỬI ĐƠN XIN NGHỈ" → tạo đơn | `LeaveScreen.tsx:113-136,352-357` | — | `POST /api/v1/leaves` `{type,startDate,endDate,reason}`, timeout 90s | `routes/index.ts:108` `requirePermission('leave.create')`; `leave.ts:21-72`: 400 Zod / end<start, 409 nếu trùng đơn PENDING/APPROVED của chính mình, tạo `PENDING` cho `authUser.id` | Nút loading (`Button loading`); thành công: đóng sheet, xóa ngày + lý do, tải lại, Alert 'Thành công' 'Đã tạo đơn xin phép' | Không có hàng đợi offline |
| MW-038 | Nghỉ phép | Tự gửi lại tối đa 2 lần (2s, 4s) khi lỗi mạng/timeout/502/503/504; nếu lần gửi lại nhận 409 thì coi là thành công: 'Đã tạo đơn xin phép (từ lần gửi trước)' | `LeaveScreen.tsx:139-153` | — | như MW-037 | — | — | 409 ở lần gửi lại có thể là trùng thật với đơn khác, không chỉ do lần gửi trước |
| MW-039 | Nghỉ phép | Alert 'Lỗi gửi đơn': 409 → thông báo của server hoặc 'Trùng lịch nghỉ phép'; 400 → thông báo server hoặc 'Dữ liệu không hợp lệ'; 401/403 → 'Phiên đăng nhập hết hạn hoặc không có quyền'; mạng → 'Server đang khởi động hoặc mạng yếu, vui lòng thử lại.'; khác → 'Không thể gửi đơn, vui lòng thử lại sau.'; nút 'Đóng' / 'Thử lại' | `LeaveScreen.tsx:154-175` | — | — | — | Lỗi + thử lại | Thông báo server là tiếng Anh (vd. 'Leave request overlaps with an existing pending or approved request', `leave.ts:52`) |
| MW-040 | Nghỉ phép | Kiểm tra phía app: 'Vui lòng nhập đầy đủ từ ngày, đến ngày và lý do' | `LeaveScreen.tsx:114-117` | — | — | — | — | Lý do chỉ có khoảng trắng vẫn qua được |
| MW-041 | Nghỉ phép | Tải danh sách đơn khi focus; 3 skeleton khi đang tải | `LeaveScreen.tsx:62-66,87-96,361-366` | — | `GET /api/v1/leaves`, timeout 60s | `routes/index.ts:109` `requirePermission('leave.view')`; `leave.ts:74-106`: `resolveScope(authUser,'leave.view','LeaveRequest')` — EMPLOYEE/USER: chỉ của mình; MANAGER: của mình + người thuộc phòng/đội được gán (`AuthorizationService.ts:76-135`); ADMIN/SUPER_ADMIN/IT: cả tổ chức; vai trò khác: không có gì | Loading skeleton | Đọc `response.data.data` (đúng định dạng `{data}`) |
| MW-042 | Nghỉ phép | Tự làm mới mỗi 20s khi app active + khi app trở về active | `LeaveScreen.tsx:68-85` | — | như MW-041 | như MW-041 | Mỗi lần lỗi sau 1 lần thử lại sẽ hiện Alert | Mất mạng khi đang mở màn → Alert lặp khoảng 22s một lần |
| MW-043 | Nghỉ phép | Kéo để làm mới | `LeaveScreen.tsx:373,108-111` | — | như MW-041 | — | RefreshControl | |
| MW-044 | Nghỉ phép | Thẻ đơn: loại, nhãn trạng thái "Chờ duyệt" / "Đã duyệt" / "Từ chối" / "Đã hủy", "Từ: … — Đến: …" (cắt `T`), lý do 3 dòng | `LeaveScreen.tsx:41-46,198-225` | — | — | — | — | Không hiện tên người gửi, ngày tạo, người duyệt, số ngày nghỉ |
| MW-045 | Nghỉ phép | "Từ chối: {rejectReason}" khi bị từ chối | `LeaveScreen.tsx:227-231` | `status==='REJECTED' && rejectReason` | — | — | — | |
| MW-046 | Nghỉ phép | Nút "Hủy đơn xin nghỉ" (a11y "Hủy đơn xin nghỉ phép") → xác nhận 'Xác nhận' 'Bạn có chắc chắn muốn hủy đơn này?' ['Hủy', 'Đồng ý' (destructive)] | `LeaveScreen.tsx:179-196,233-242` | Hiện với mọi đơn `PENDING` trong danh sách | `POST /api/v1/leaves/:id/cancel` | `routes/index.ts:112` `requirePermission('leave.create')`; `leave.ts:171-201`: 404; 403 nếu không phải đơn của mình; 400 nếu không còn PENDING; đặt `CANCELLED` | Thành công: tải lại + 'Đã hủy đơn xin phép'; lỗi: 'Lỗi' + câu chung "Không thể tải dữ liệu, vui lòng thử lại sau." | Thông báo lỗi khi hủy dùng câu của lỗi tải dữ liệu |
| MW-047 | Nghỉ phép | Trạng thái rỗng "Chưa có đơn xin phép" — "Bấm vào nút dấu cộng (+) ở góc phải trên để tạo đơn xin nghỉ mới." | `LeaveScreen.tsx:374-379` | — | — | — | Empty | |
| MW-048 | Nghỉ phép | Lỗi tải: tự thử lại 1 lần sau 2s khi lỗi mạng; sau đó Alert 'Lỗi' 'Server đang khởi động, vui lòng đợi và thử lại sau ít phút.' hoặc 'Không thể tải dữ liệu, vui lòng thử lại sau.' | `LeaveScreen.tsx:31-39,97-105` | — | — | 403 nếu thiếu `leave.view` | Error | 403 không có thông báo riêng |
| MW-049 | (thiếu) | Duyệt / từ chối một đơn nghỉ (cần lý do khi từ chối) | — | Không có UI mobile | `PUT /api/v1/leaves/:id/status` `{status, rejectReason}` | `routes/index.ts:111` `requirePermission('leave.approve')`; `leave.ts:108-169`: `canAccessResource(…'leave.approve','LeaveRequest',id)` (scope phòng/đội cho MANAGER), không tự duyệt đơn mình, chỉ PENDING, ghi audit `LEAVE_APPROVE/REJECT` | — | MANAGER có quyền nhưng chỉ dùng mobile (DECISIONS #1) → không ai ở vai trò MANAGER duyệt được |
| MW-050 | (thiếu) | Duyệt / từ chối hàng loạt (≤50 đơn) | — | Không có UI mobile | `POST /api/v1/leaves/bulk-decision` `{ids,status,rejectReason}` | `routes/index.ts:110`; `leave.ts:203-344`: `leave.approve`, scope `resolveScope`, bỏ qua đơn của mình/không PENDING, audit `LEAVE_BULK_*` | — | |
| MW-051 | Nghỉ phép | Danh sách lẫn đơn của người khác khi vai trò có phạm vi rộng | `LeaveScreen.tsx:94,198-245` | — | `GET /leaves` | Scope: MANAGER (phòng/đội), ADMIN/SUPER_ADMIN/IT (cả tổ chức) | Bấm "Hủy đơn xin nghỉ" trên đơn người khác → 403 → câu lỗi chung | Ở mobile hiện chỉ SUPER_ADMIN/IT vào được (MW-006); thẻ không có tên nên không phân biệt được đơn của ai |
| MW-052 | Báo cáo ngày | Header "Báo cáo ngày" + "Quay lại" (haptic touch) | `src/screens/ReportScreen.tsx:161-167` | — | — | — | — | |
| MW-053 | Báo cáo ngày | Khung "BÁO CÁO HÔM NAY", ô nhiều dòng "Nhập nội dung công việc và kết quả hôm nay..." | `ReportScreen.tsx:169-187` | — | — | Zod `content.min(1)` (`controllers/report.ts:12-14`) | — | Không giới hạn độ dài |
| MW-054 | Báo cáo ngày | Nhãn "Đã gửi (có thể sửa)" + điền sẵn nội dung khi đã có báo cáo hôm nay | `ReportScreen.tsx:76-82,172-177` | — | — | — | — | "Hôm nay" tính theo UTC (`toISOString`), server tính theo giờ Việt Nam (`report.ts:27-32`) → 00:00–06:59 giờ VN lấy nhầm báo cáo hôm qua; với vai trò thấy cả tổ chức có thể lấy báo cáo của người khác |
| MW-055 | Báo cáo ngày | Nút "LƯU BÁO CÁO HÔM NAY" → tạo hoặc cập nhật báo cáo hôm nay | `ReportScreen.tsx:101-120,189-194` | — | `POST /api/v1/reports` `{content}`, timeout 90s | `routes/index.ts:115` `requirePermission('report.create')`; `report.ts:16-58`: upsert theo `(userId, ngày VN)` cho `authUser.id` | Nút loading; haptic action → success | Một báo cáo mỗi ngày, có thể sửa trong ngày; không có hàng đợi offline |
| MW-056 | Báo cáo ngày | Kiểm tra 'Vui lòng nhập nội dung báo cáo' (haptic warning) | `ReportScreen.tsx:102-106` | — | — | — | — | Kiểm tra bằng `trim`, gửi nội dung chưa trim |
| MW-057 | Báo cáo ngày | Tự gửi lại 2 lần (2s, 4s) khi lỗi mạng/502-504; Alert 'Lỗi gửi báo cáo' — 'Server đang khởi động hoặc mạng yếu, vui lòng thử lại.' / 'Không thể gửi báo cáo, vui lòng thử lại sau.' ['Đóng','Thử lại'] (haptic error) | `ReportScreen.tsx:121-142` | — | — | — | Error + thử lại | 400/403 dùng chung câu lỗi |
| MW-058 | Báo cáo ngày | Alert 'Thành công' 'Đã lưu báo cáo ngày hôm nay' | `ReportScreen.tsx:117-119` | — | — | — | — | |
| MW-059 | Báo cáo ngày | "LỊCH SỬ BÁO CÁO": danh sách ngày + toàn bộ nội dung; 3 skeleton khi tải | `ReportScreen.tsx:66-84,145-157,197-219` | — | `GET /api/v1/reports` (mặc định limit 100, page 1) | `routes/index.ts:116` `requirePermission('report.view')`; `report.ts:60-97`: `resolveScope(…'report.view','DailyReport')` (như MW-041) | Loading skeleton | Không phân trang; không có tên người viết |
| MW-060 | Báo cáo ngày | Tự làm mới mỗi 20s khi active + khi app trở về active + khi focus | `ReportScreen.tsx:41-64` | — | như MW-059 | — | Alert lặp khi mất mạng | Mỗi lần làm mới lại `setContent(found.content)` → **xóa phần đang gõ dở** nếu hôm nay đã gửi |
| MW-061 | Báo cáo ngày | Kéo để làm mới (lịch sử) | `ReportScreen.tsx:211,96-99` | — | như MW-059 | — | RefreshControl | |
| MW-062 | Báo cáo ngày | Trạng thái rỗng "Chưa có báo cáo nào" — "Nội dung báo cáo công việc hằng ngày của bạn sẽ được lưu trữ và thống kê tại đây." | `ReportScreen.tsx:212-217` | — | — | — | Empty | |
| MW-063 | Báo cáo ngày | Lỗi tải: thử lại 1 lần sau 2s; Alert 'Lỗi' (câu như MW-048) | `ReportScreen.tsx:22-30,85-93` | — | — | — | Error | |
| MW-064 | (thiếu) | MANAGER xem báo cáo ngày của đội | — | Không có UI | `GET /reports` đã trả theo scope | `report.view` + scope phòng/đội | — | Backend đã có, mobile không có màn cho MANAGER |
| MW-065 | Giám sát | Header "Giám sát đội ngũ" | `src/screens/ManagerDashboardScreen.tsx:83-84` | MANAGER/ADMIN (qua tab) | — | — | — | Không có nút quay lại (là tab) |
| MW-066 | Giám sát | Nút làm mới (a11y "Làm mới dữ liệu giám sát") | `ManagerDashboardScreen.tsx:85-93,68-71` | — | như MW-068 | — | RefreshControl bật | |
| MW-067 | Giám sát | Kéo để làm mới | `ManagerDashboardScreen.tsx:99` | — | như MW-068 | — | — | |
| MW-068 | Giám sát | Tải dữ liệu khi mount (song song) | `ManagerDashboardScreen.tsx:43-66` | — | `GET /api/v1/admin/employees`; `GET /api/v1/admin/dashboard` (không đặt timeout) | `routes/admin.ts:60` `requirePermission('users.view')` → `getEmployees` scope `resolveScope(…'users.view','User')` + lọc `role` cũ ∈ `USER/STAFF/ADMIN/SUPER_ADMIN/IT` (`tracking-history.controller.ts:26-38`); `routes/admin.ts:59` `requirePermission('reports.view')` → `getDashboard` scope `reports.view` + lọc `role` ∈ `USER/STAFF/ADMIN/SUPER_ADMIN` (không có IT) (`timesheet-reports.controller.ts:44-56`) | Không token → im lặng; spinner nhỏ cạnh tiêu đề | Không tự làm mới (không focus, không polling, không socket) |
| MW-069 | Giám sát | Hộp lỗi: 'Không có quyền truy cập dữ liệu quản lý.' (403) / 'Không thể kết nối đến máy chủ.' (không phản hồi) / 'Đã xảy ra sự cố khi tải dữ liệu đội ngũ.' | `ManagerDashboardScreen.tsx:56-59,101-106` | — | — | — | Error, permission | Một trong hai API lỗi thì cả hai đều không hiện |
| MW-070 | Giám sát | Ô chỉ số "Tổng nhân sự" = `stats.totalEmployees` hoặc độ dài danh sách | `ManagerDashboardScreen.tsx:109-113` | — | — | — | — | Hai API lọc vai trò khác nhau (có/không IT) → số ô và "Danh sách nhân viên (n)" có thể lệch |
| MW-071 | Giám sát | Ô "Đã vào ca" = `checkedIn` hoặc `working` | `ManagerDashboardScreen.tsx:115-119` | — | — | — | — | |
| MW-072 | Giám sát | Ô "Tín hiệu cũ" = `staleCount` hoặc `idle` | `ManagerDashboardScreen.tsx:121-125` | — | — | Ngoài giờ được theo dõi backend đặt `staleCount=0` (`utils/liveTrackingPrivacy.ts:10-14`) | — | Khi `staleCount=0` app lấy `idle` → ngoài giờ con số mang nghĩa khác |
| MW-073 | Giám sát | Ô "Chưa vào ca" = `notCheckedIn` hoặc `offline` | `ManagerDashboardScreen.tsx:127-131` | — | — | — | — | |
| MW-074 | Giám sát | Tiêu đề "Danh sách nhân viên ({n})" + spinner khi tải | `ManagerDashboardScreen.tsx:134-137` | — | — | — | Loading | |
| MW-075 | Giám sát | Trạng thái rỗng "Chưa có nhân viên" — "Dữ liệu danh sách nhân sự hiện chưa có hoặc chưa được gán vào chi nhánh của bạn." | `ManagerDashboardScreen.tsx:139-144` | — | — | MANAGER chưa có `ManagerAssignment` → chỉ thấy chính mình (nếu `role` cũ hợp lệ) | Empty | |
| MW-076 | Giám sát | Thẻ nhân viên: ảnh đại diện hoặc chữ cái đầu, tên, "{phòng ban} • {đội}" (mặc định 'Chưa phân ban') | `ManagerDashboardScreen.tsx:150-174` | — | — | — | — | Thẻ không bấm được |
| MW-077 | Giám sát | Nhãn theo dõi: "LIVE" / "GẦN ĐÂY" / "TÍN HIỆU CŨ" / "OFFLINE" / "CHƯA CA" | `ManagerDashboardScreen.tsx:73-79,175-178` | — | — | Backend có thêm `GPS_STALE_HEARTBEAT_RECENT`, `NOT_TRACKING`, `NOT_STARTED` (`packages/shared-types/src/status.ts:56-63`) và `PRIVACY_PAUSED`, `GPS_PENDING`, `AFTERNOON_PENDING` (`tracking-history.controller.ts:275-279`) | — | Mọi trạng thái khác bị gộp thành "CHƯA CA"; bỏ qua `trackingStatusLabel` tiếng Việt của server |
| MW-078 | Giám sát | Chân thẻ "Check-in hôm nay" (số lượng) và "Gần nhất" (`lastCheckinTime` hoặc 'Chưa có') | `ManagerDashboardScreen.tsx:181-190` | — | — | — | — | "Gần nhất" in nguyên chuỗi ISO, không định dạng |
| MW-079 | Giám sát | Che dữ liệu vị trí theo khung riêng tư / tạm dừng GPS của developer (phía server) | `tracking-history.controller.ts:272-289`; `services/DeveloperGpsProjection.ts:10-20` | — | (trong MW-068) | — | — | Mobile không hiện vị trí nhưng response vẫn có `phone`, `email`, `lastKnownLocation` khi được phép |
| MW-080 | (thiếu) | Xem chi tiết / lịch sử / lộ trình nhân viên, tìm kiếm trong Giám sát | — | Không có UI | `GET /admin/employees/:id/history|route|locations` | `routes/admin.ts:61-63` `tracking.history` | — | Backend có, mobile không có |
| MW-081 | Danh bạ nhân sự | Header "Danh bạ nhân sự" + "Quay lại" (haptic touch) | `src/screens/StaffScreen.tsx:144-150` | — | — | — | — | |
| MW-082 | Danh bạ nhân sự | Tải danh bạ khi mount; 4 skeleton dạng thẻ | `StaffScreen.tsx:37-52,165-176` | Lối vào MW-005 | `GET /api/v1/admin/employees`, timeout 60s | `routes/admin.ts:60` `users.view` + scope như MW-068 | Loading skeleton | **Hỏng**: backend trả mảng trực tiếp (`res.json(array)`, `tracking-history.controller.ts:289`; test `api-idor-regression.test.ts:145` dùng `r.data.some`) nhưng màn đọc `response.data.data || []` → luôn rỗng |
| MW-083 | Danh bạ nhân sự | 403 → Alert 'Không có quyền' 'Bạn không có quyền xem mục này' rồi quay lại | `StaffScreen.tsx:54-58` | — | — | thiếu `users.view` (vd. ACCOUNTANT nếu chưa được gán) | Permission | |
| MW-084 | Danh bạ nhân sự | Lỗi mạng: thử lại 1 lần sau 2s; Alert 'Lỗi' (câu như MW-048) | `StaffScreen.tsx:20-28,59-65` | — | — | — | Error | |
| MW-085 | Danh bạ nhân sự | Ô tìm "Tìm theo tên, mã NV, SĐT..." (lọc trong máy theo `fullName`, `employeeCode`, `phone`) | `StaffScreen.tsx:74-86,152-163` | — | — | — | — | Không tìm theo `username` |
| MW-086 | Danh bạ nhân sự | Kéo để làm mới | `StaffScreen.tsx:183,69-72` | — | như MW-082 | — | — | Sau khi làm mới, danh sách bỏ qua từ khóa đang nhập (`setFilteredUsers(data)`) |
| MW-087 | Danh bạ nhân sự | Thẻ: ảnh (đường dẫn tương đối được nối `API_URL`) hoặc icon, tên hoặc 'Chưa cập nhật', 'Mã NV: {MÃ}' hoặc 'Chưa có mã', vai trò 'Quản trị viên' / 'Quản lý' / 'Nhân viên' | `StaffScreen.tsx:96-125` | — | — | — | — | So sánh vai trò với `'admin'`/`'manager'` viết thường, trong khi `role` cũ là chữ hoa → luôn hiện "Nhân viên" |
| MW-088 | Danh bạ nhân sự | Nút gọi (a11y "Gọi điện thoại cho {tên}") → `tel:`; lỗi 'Không thể thực hiện cuộc gọi' | `StaffScreen.tsx:88-94,127-137` | Có `phone` | — | — | — | Haptic action |
| MW-089 | Danh bạ nhân sự | Trạng thái rỗng "Không tìm thấy nhân viên" — "Hãy kiểm tra lại từ khóa tìm kiếm theo tên, mã nhân viên hoặc số điện thoại." | `StaffScreen.tsx:184-189` | — | — | — | Empty (hiện cả khi không tìm) | Do MW-082 nên đây là thứ người dùng luôn thấy |
| MW-090 | Chung | Chuyển động: `ScreenReveal` khi focus, danh sách `FadeInDown` lệch tối đa 300ms, nút nhấn thu nhỏ, sheet trượt; tắt khi bật Giảm chuyển động | `src/components/ui/ScreenReveal.tsx:7-16`; `AnimatedButton.tsx:36-59`; `LeaveScreen.tsx:205`; `ReportScreen.tsx:146`; `StaffScreen.tsx:103`; `Sheet.tsx:43-82` | — | — | — | — | `FadeInDown` dùng cấu hình mặc định của reanimated, không qua `isReduceMotionEnabled` của app |
| MW-091 | Chung | Rung phản hồi: touch (quay lại, "+"), action/success/error/warning (báo cáo), action (gọi điện); bỏ qua khi Giảm chuyển động | `src/utils/haptics.ts:8-78` | — | — | — | — | Màn Công việc / Chi tiết / Giám sát không có haptic |
| MW-092 | Chung | 401 hoặc 403 `ACCOUNT_DISABLED` trên mọi lời gọi → đăng xuất | `SyncService.ts:40-58,208-217` | — | — | `middleware/authorization.ts:20-93` | — | Bỏ qua 401 không phải JSON (captive portal) |
| MW-093 | Chung | Vai trò lấy từ AsyncStorage `user.role`, kiểm tra lại khi app active; mặc định `'USER'` | `AppNavigator.tsx:150-195` | — | — | — | — | Quyết định tab Giám sát và các lối tắt |
| MW-094 | Chung | Đăng xuất không xóa cache nhiệm vụ `@tasks_cache_<userId>` và hàng đợi `fieldpulse.db` | `SyncService.ts:173-188` | — | — | — | — | Hàng đợi được giữ có chủ ý ("Preserves SQLite queues"); cache nhiệm vụ còn trên máy |
| MW-095 | Chi tiết công việc | Cập nhật lạc quan chỉ trong màn; cache danh sách không được sửa | `TaskDetailScreen.tsx:34,44-45`; `TasksScreen.tsx:45-49` | — | — | — | — | Quay lại danh sách khi chưa đồng bộ → server trả trạng thái cũ, task "lùi" trạng thái; lỗi 4xx bị xóa khỏi hàng đợi mà không báo |
| MW-096 | Chung | Địa chỉ API: `EXPO_PUBLIC_API_URL` hoặc `https://tracking-ih70.onrender.com` | `TaskQueue.ts:9`; `ManagerDashboardScreen.tsx:16`; `LeaveScreen.tsx:22`; `ReportScreen.tsx:20`; `StaffScreen.tsx:18` | — | — | — | — | Leave/Report/Staff xử lý chuỗi `'undefined'`, Tasks/Giám sát thì không |
| MW-097 | (thiếu) | Tạo / giao nhiệm vụ | — | — | Không có API tạo task trong `apps/api-server/src` | — | — | Chỉ có GET + 2 PUT; task chỉ xuất hiện nếu được ghi thẳng vào DB |

## 5. Forms & validation

| Form | Trường | Bắt buộc | Định dạng | Kiểm tra phía app | Lỗi server hiển thị | Tác dụng khi gửi |
|---|---|---|---|---|---|---|
| Tạo đơn xin nghỉ phép (`LeaveScreen.tsx:282-359`) | `type` | Có (mặc định `ANNUAL`) | `SICK/ANNUAL/UNPAID/OTHER` | — | 400 → `error` của server (tiếng Anh) | Đóng sheet, xóa ngày + lý do (giữ loại), tải lại, Alert 'Thành công' |
| | `startDate` | Có | `YYYY-MM-DD` (giờ máy) | 'Vui lòng nhập đầy đủ từ ngày, đến ngày và lý do' | 400 'Invalid start date format…' | |
| | `endDate` | Có | `YYYY-MM-DD`, ≥ startDate (khóa trong lịch) | như trên | 400 'endDate must be greater than or equal to startDate'; 409 trùng | |
| | `reason` | Có | chuỗi, không giới hạn | như trên (không trim) | 400 'Reason is required' | |
| Báo cáo hôm nay (`ReportScreen.tsx:169-195`) | `content` | Có | chuỗi, không giới hạn | 'Vui lòng nhập nội dung báo cáo' (có trim) | Không hiện câu của server | Upsert báo cáo ngày VN, tải lại, Alert 'Thành công' |
| Tìm nhân sự (`StaffScreen.tsx:152-163`) | `search` | Không | chuỗi | — | — | Lọc trong máy |

Không có form ở Công việc/Chi tiết/Giám sát (chỉ nút trạng thái).

## 6. Lists

| Danh sách | Cột / trường | Sắp xếp | Lọc / tìm | Phân trang | Thao tác trên dòng | Rỗng |
|---|---|---|---|---|---|---|
| Nhiệm vụ (`TasksScreen.tsx:163`) | tên, trạng thái, mô tả, tiến độ, x/y điểm hẹn, ngày tạo | server `createdAt desc` | — | server giới hạn 100 | Bấm → chi tiết | "Chưa có nhiệm vụ" |
| Điểm cần đến (`TaskDetailScreen.tsx:158`) | tên, tọa độ, trạng thái | `order` tăng dần | — | — | "Đánh dấu đã đến" | Không có câu rỗng |
| Đơn nghỉ (`LeaveScreen.tsx:368-380`) | loại, trạng thái, từ/đến, lý do, lý do từ chối | server `createdAt desc` | — | Không (lấy hết theo scope) | "Hủy đơn xin nghỉ" (PENDING) | "Chưa có đơn xin phép" |
| Lịch sử báo cáo (`ReportScreen.tsx:206-218`) | ngày, nội dung | server `date desc` | — | server mặc định 100, app không phân trang | — | "Chưa có báo cáo nào" |
| Nhân viên — Giám sát (`ManagerDashboardScreen.tsx:146-194`) | avatar, tên, phòng ban • đội, nhãn theo dõi, check-in hôm nay, gần nhất | thứ tự server (không `orderBy`) | — | — | — | "Chưa có nhân viên" |
| Danh bạ (`StaffScreen.tsx:178-190`) | avatar, tên, mã NV, vai trò, nút gọi | thứ tự server | tìm tên/mã/SĐT | — | Gọi điện | "Không tìm thấy nhân viên" |

Không có chọn nhiều hay thao tác hàng loạt trên mobile.

## 7. Sheets / modals / alerts / toasts

| Loại | Kích hoạt | Nội dung | Thao tác | Huỷ được? |
|---|---|---|---|---|
| Sheet "Tạo đơn xin nghỉ phép" | Nút "+" | form MW-032…037 | X, chạm nền, vuốt xuống, Back | — |
| Modal "Chọn ngày" | Ô Từ ngày / Đến ngày | lịch tháng | chọn ngày, ‹ ›, X, Back | — |
| Alert xác nhận hủy đơn | "Hủy đơn xin nghỉ" | 'Xác nhận' / 'Bạn có chắc chắn muốn hủy đơn này?' | 'Hủy' / 'Đồng ý' (destructive) | Không hoàn tác sau khi hủy |
| Alert 'Lỗi gửi đơn' | Gửi đơn lỗi | MW-039 | 'Đóng' / 'Thử lại' | — |
| Alert 'Lỗi gửi báo cáo' | Gửi báo cáo lỗi | MW-057 | 'Đóng' / 'Thử lại' | — |
| Alert 'Thành công' | Gửi đơn / hủy đơn / lưu báo cáo | 'Đã tạo đơn xin phép', 'Đã tạo đơn xin phép (từ lần gửi trước)', 'Đã hủy đơn xin phép', 'Đã lưu báo cáo ngày hôm nay' | OK | — |
| Alert 'Lỗi' (tải) | Tải Leave/Report/Staff lỗi | MW-048 | OK | Lặp lại theo polling |
| Alert 'Không có quyền' | Staff 403 | 'Bạn không có quyền xem mục này' | OK, tự quay lại | — |
| Alert 'Lỗi' (task) | Ghi SQLite lỗi | MW-020 | OK | — |
| Alert 'Lỗi' (gọi) | `tel:` lỗi | 'Không thể thực hiện cuộc gọi' | OK | — |
| Hộp lỗi trong trang | Giám sát lỗi | MW-069 | — | — |

Không dùng `Toast` trong mảng này. "BẮT ĐẦU LÀM" / "HOÀN THÀNH VIỆC" / "Đánh dấu đã đến" không hỏi xác nhận và không hoàn tác được trên UI.

## 8. Camera / photo / upload / download / share

- **Không có** chụp ảnh, tải tệp, đính kèm, tải xuống, chia sẻ hay sao chép trong mảng này. Đơn nghỉ và báo cáo ngày chỉ có chữ; nhiệm vụ không có ảnh minh chứng.
- Ảnh hiển thị: avatar từ URL (`ManagerDashboardScreen.tsx:153-158`, `StaffScreen.tsx:106-107` có nối `API_URL` nếu đường dẫn tương đối).
- Liên kết hệ thống: `Linking.openURL('tel:…')` (`StaffScreen.tsx:91`).

## 9. Role view

Quyền backend theo seed (`scripts/assign-leave-report-permissions.sql`, `scripts/seed-and-backfill.js:67-70`); SUPER_ADMIN và IT vượt mọi `hasPermission` (`AuthorizationService.ts:44`). Quyền thật trong DB có thể khác (sửa được ở trang Vai trò web).

| Vai trò | Công việc (FE / BE) | Nghỉ phép (FE / BE) | Báo cáo ngày (FE / BE) | Duyệt nghỉ (FE / BE) | Giám sát (FE / BE) | Danh bạ (FE / BE) |
|---|---|---|---|---|---|---|
| EMPLOYEE | Tab / `tracking.view`, chỉ task giao cho mình, chỉ mình cập nhật | Lối tắt Home / tạo, xem của mình, hủy của mình khi PENDING | Lối tắt Home / tạo/sửa của mình, xem của mình | Không / không có `leave.approve` | Không / không `users.view` | Ẩn / 403 |
| MANAGER | Tab / `tracking.view` (scope `User` gồm cả người trong phòng/đội, nhưng app chỉ gọi id mình) | **Không có lối vào** / có quyền; GET trả đơn của mình + phòng/đội | **Không có lối vào** / có quyền; GET trả của mình + phòng/đội | **Không có UI** / có `leave.approve` trong phòng/đội, không tự duyệt | Tab Giám sát / `users.view`, `reports.view`, scope phòng/đội + bản thân | **Không có lối vào** / có `users.view` |
| ADMIN | Tab / như trên | Không có lối vào / cả tổ chức | Không có lối vào / cả tổ chức | Không có UI / có | Tab Giám sát / cả tổ chức | Không có lối vào / có |
| SUPER_ADMIN, IT | Tab / bỏ qua permission | Lối tắt / cả tổ chức (lẫn đơn người khác, hủy đơn người khác → 403) | Lối tắt / cả tổ chức (có thể điền sẵn báo cáo của người khác) | Không có UI / có | **Không có tab** / có | Lối tắt / có (nhưng danh sách luôn rỗng, MW-082) |
| ACCOUNTANT | Tab / nếu thiếu `tracking.view` → 403 → rỗng im lặng | Lối tắt / scope mặc định từ chối, không có trong seed `leave.*` → 403 | Lối tắt / như trên | — | Không | Lối tắt / tùy `users.view` |
| developer (cờ) | Không có khác biệt trong mảng này | | | | | |

Lệch FE/BE chính: MANAGER có quyền backend cho nghỉ phép, báo cáo, duyệt nghỉ, danh bạ nhưng mobile không có lối vào; SUPER_ADMIN/IT có quyền Giám sát nhưng không có tab.

## 10. Hidden / conditional / legacy

- `isManagerOrAdmin` đổi tab đầu (`AppNavigator.tsx:197`). `showStaff` theo vai trò (`HomeScreen.tsx:288`).
- Import không dùng: `Alert`, `LinearGradient`, `CheckCircle`, `PlayCircle`, `useEffect` (`TasksScreen.tsx`); `LinearGradient` (`TaskDetailScreen.tsx`); `Card`, `ActivityIndicator`, `AsyncStorage` (`LeaveScreen.tsx`); `TouchableOpacity`, `ActivityIndicator`, `AsyncStorage` (`ReportScreen.tsx`); `AsyncStorage`, `AnimatedButton`, `ActivityIndicator` (`StaffScreen.tsx`); `AsyncStorage` (`ManagerDashboardScreen.tsx`).
- Style không dùng: `form`, `formTitle`, `submitButton*`, `center` (`LeaveScreen.tsx:415-476,515`); `submitButton*`, `center` (`ReportScreen.tsx:255-265,287`); `center` (`StaffScreen.tsx:266`) — dấu vết form cũ trước khi đổi sang `Sheet`/`Button`.
- `EmployeeItem.status`, `trackingStatusLabel`, `secondsSinceLastGps`, `lastSeen` khai báo nhưng không hiển thị (`ManagerDashboardScreen.tsx:18-34`).
- Trạng thái điểm `ARRIVED` được backend chấp nhận nhưng app không dùng.
- Phân trang `?page=&limit=` của `/reports` có sẵn nhưng app không dùng.

## 11. Business-logic touchpoints

| Quy tắc | Vị trí | Ghi chú cho thiết kế mới |
|---|---|---|
| Tiến độ task = số điểm COMPLETED / tổng điểm | `TasksScreen.tsx:80-82` | |
| Chuyển trạng thái task chỉ tiến: PENDING → IN_PROGRESS → COMPLETED; điểm → COMPLETED | `TaskDetailScreen.tsx:119-152,73-85` | Không thêm nút lùi nếu không có quyết định |
| Hàng đợi task: thứ tự FIFO, phân loại lỗi giữ/xóa, cô lập theo `userId`, phase 3 của `syncAll` | `TaskQueue.ts:106-166`; `SyncService.ts:968-986` | Không đổi khi làm UI |
| Đơn nghỉ: end ≥ start (lịch + server); xóa ngày kết thúc khi ngày bắt đầu vượt qua | `LeaveScreen.tsx:332,339`; `leave.ts:35-37` | |
| Trùng lịch với đơn PENDING/APPROVED → 409 | `leave.ts:39-53` | |
| Chỉ hủy được đơn PENDING của chính mình | `leave.ts:183-189`; `LeaveScreen.tsx:233` | |
| Gửi lại 2 lần + coi 409 sau khi gửi lại là thành công | `LeaveScreen.tsx:139-153` | |
| Một báo cáo / người / ngày VN, có thể sửa trong ngày | `report.ts:27-51` | App tính "hôm nay" theo UTC (`ReportScreen.tsx:77`) |
| Ánh xạ nhãn theo dõi và fallback chỉ số (`checkedIn||working`, `staleCount||idle`, `notCheckedIn||offline`) | `ManagerDashboardScreen.tsx:73-79,111-129` | |
| Che vị trí theo giờ riêng tư / tạm dừng GPS developer (server) | `liveTrackingPrivacy.ts`; `DeveloperGpsProjection.ts` | UI mới không được hiện vị trí ngoài các trường server trả |
| Ngày hiển thị đơn/báo cáo = cắt chuỗi ISO tại `T` | `LeaveScreen.tsx:218`; `ReportScreen.tsx:152` | |

## 12. CLARIFY list (CẦN LÀM RÕ)

1. MW-006: MANAGER (chỉ dùng mobile) cần vào Nghỉ phép / Báo cáo ngày / Danh bạ ở đâu? Có giữ thay tab Trang chủ bằng Giám sát không?
2. MW-049/050: MANAGER có cần duyệt/từ chối đơn nghỉ trên mobile không? Nếu không, ai duyệt đơn của đội?
3. MW-064: MANAGER có cần xem báo cáo ngày của đội trên mobile không?
4. MW-097: Nhiệm vụ được tạo/giao ở đâu? Không có API tạo trong repo — tính năng còn dùng không?
5. MW-038: Coi 409 khi gửi lại là "thành công" có chấp nhận được không (có thể che lỗi trùng lịch thật)?
6. MW-095: Có cần hiện trạng thái "đang chờ đồng bộ" / báo lỗi khi cập nhật task bị server từ chối và bị xóa khỏi hàng đợi?
7. MW-028: Số "mục đang chờ đồng bộ" trên Trang chủ có nên tính cả cập nhật task?
8. MW-070: Danh sách nhân viên (gồm IT) và tổng số (không gồm IT) lọc khác nhau — chuẩn nào đúng?
9. MW-072: Khi ngoài giờ theo dõi, ô "Tín hiệu cũ" nên hiện gì (hiện đang lấy `idle`)?
10. MW-068: Lọc theo `role` cũ (`USER/STAFF/ADMIN/SUPER_ADMIN/IT`) bỏ qua người có `role` cũ khác (vd. MANAGER) — có chủ ý?
11. MW-094: Có cần xóa cache nhiệm vụ khi đăng xuất (máy dùng chung)?
12. MW-051/MW-054: SUPER_ADMIN/IT vào Nghỉ phép/Báo cáo trên mobile nên chỉ thấy của mình hay cả tổ chức (có tên người)?
13. ACCOUNTANT: có quyền `tracking.view` / `leave.*` / `report.*` / `users.view` trong DB thật không? (seed không gán)

## 13. Test coverage (`apps/mobile/tests` + backend)

| Test | Phủ | ID |
|---|---|---|
| `apps/mobile/tests/gap001-mobile-sqlite-ownership.test.ts:245-293` | `initTaskQueue`, `queueTaskUpdate`, `syncTaskUpdates`: người B không gửi dòng của A; dòng `userId` NULL không gửi, không xóa; A gửi rồi xóa dòng của mình | MW-022…027 |
| `apps/mobile/tests/mobile-presentation.test.cjs:39,45` | `HomeDashboard` không có "Nhân sự" khi `showStaff=false`, có khi `true`; có "Lối tắt của bạn" | MW-003…005 |
| `apps/api-server/tests/leave-report.test.ts` | end<start, trùng lịch, tạo đơn; upsert báo cáo theo giờ VN; `getLeaves` dùng `resolveScope` cho EMPLOYEE/MANAGER/ADMIN; không tự duyệt, chỉ PENDING, từ chối cần lý do; hủy: chỉ người tạo, chỉ PENDING | MW-037, 041, 046, 049, 055 |
| `apps/api-server/tests/api-idor-regression.test.ts:135-160` | `GET /tasks/:self` 200, `/tasks/:other` 403; MANAGER thấy nhân viên trong phạm vi, không thấy ngoài; ADMIN thấy cả tổ chức (xác nhận `/admin/employees` trả mảng) | MW-007, 068, 082 |
| `apps/api-server/tests/tracking-it-roster.test.ts` | danh sách `/admin/employees` có IT | MW-068 |

**Chưa có test**: render/hành vi của 6 màn (TasksScreen, TaskDetailScreen, LeaveScreen, ReportScreen, ManagerDashboardScreen, StaffScreen); phân loại lỗi 400/403/404/409/5xx của `syncTaskUpdates`; `fetchTasks` dùng cache khi offline; gửi lại + 409 của đơn nghỉ; polling 20s; tính "hôm nay" của báo cáo; ánh xạ nhãn theo dõi; đọc `response.data.data` của Danh bạ (lỗi MW-082 lọt qua); `PUT /tasks/.../status` (chỉ người được giao) ở backend; `bulk-decision`; `DatePickerModal`.
