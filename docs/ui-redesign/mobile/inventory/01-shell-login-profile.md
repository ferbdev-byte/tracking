# 01 — Khung app, đăng nhập, điều khoản, hồ sơ, hệ thống, developer (Kiểm kê mobile, prefix `MS`)

Quy ước đường dẫn: mọi đường dẫn tương đối với `apps/mobile/` trừ khi có tiền tố `api:` (= `apps/api-server/`). Số dòng lấy từ working tree tại 2026-11-03 (≈77 file mobile đang sửa chưa commit; `api:src/controllers/terms.ts` untracked, chưa mount).

Chú giải guard backend:
- **CHAIN** = `router.use(authenticate)` → `loadAuthContext` → `requireAuthSession` (`api:src/routes/index.ts:74-76`); `requireAuthSession` trả 401 `SESSION_REVOKED` khi phiên bị thu hồi, 503 khi không xác minh được (`api:src/middleware/authSession.ts:6-18`). Không có permission riêng = "tự thân" (chỉ dữ liệu của chính mình).
- **PUBLIC+loginLimiter** = trước `authenticate`, giới hạn `RATE_LIMIT_LOGIN` (mặc định 10) / 15 phút (`api:src/routes/index.ts:58-68`).
- **DEV** = `devToolsEnabled` + `authenticate` + `requireDeveloper` + `requireAuthSession` + 120 req/phút (`api:src/routes/dev.ts:10-12`). `requireDeveloper` đọc DB mới (không cache): user active, không bị `sessionsRevokedAt`, `isDeveloper()` = `DEV_TOOLS_ENABLED=true` + role `IT` + username `vongoccuong` + id nằm trong `DEV_USER_IDS` (`api:src/middleware/requireDeveloper.ts:21-41`, `api:src/utils/developerAccess.ts`).
- `{P}` = `/api/v1`. Base URL mobile = `EXPO_PUBLIC_API_URL`, fallback `https://tracking-ih70.onrender.com` ở hầu hết service (riêng `App.tsx:20` **không** có fallback).

Vai trò thực tế mà mobile nhận: `user.role` = tên vai trò RBAC (`EMPLOYEE`, `MANAGER`, `ADMIN`, `SUPER_ADMIN`, `ACCOUNTANT`, `IT`) do `issueAuthSession` trả (`api:src/controllers/auth.ts:21,36`). Mobile **không chặn vai trò nào** khi đăng nhập.

---

## 1. Scope

**Đọc toàn bộ**
- Entry/config: `App.tsx`, `index.ts`, `app.config.js`, `plugins/withGpsPrivacyDeadline.js`, `eas.json` (chỉ để biết channel/biến env; không chép giá trị), `package.json` (phiên bản), `config.json` (file sinh tự động UTF-16, cấu hình cũ).
- Legacy: `App.backup.tsx`, `index.backup.ts`, `src/navigation/AppNavigator.backup.tsx`.
- Navigation: `src/navigation/AppNavigator.tsx`.
- Màn/modal: `src/screens/LoginScreen.tsx`, `ProfileScreen.tsx`, `EditProfileModal.tsx`, `SupportModal.tsx`, `ExemptDaysModal.tsx`.
- Component: `src/components/login/{LoginCard,LoginHeader,ParticleNetwork,RegistrationPanel}.tsx`, `src/components/{TermsGate,AccountSessionsSheet,AppUpdateNotice,AppReleaseInfo,BatteryOptimizationGuard,PushNotificationsBridge,ShiftPrivacyBridge,DeveloperLab,DiagnosticModal,VietnamClock,FieldHeader,FieldButton,FieldCard,FieldEmptyState,FieldStatusBadge,FieldPulseLogo,AnimatedButton,DatePickerModal}.tsx`, `src/components/ui/{AppBackground,Button,Card,PulseOrbit,ScreenReveal,Sheet,Skeleton,Toast,index}.ts(x)`.
- Theme/hooks: `src/theme/{index,colors,designTokens,motion,radius,shadows,spacing,typography}.ts`, `src/theme.ts`, `src/hooks/{useDeveloperAccess,useVisualMotion}.ts`, `src/utils/haptics.ts`.
- Service: `src/services/{MobileIdentity,TermsService,UpdateService,PushNotifications,AccountSessions,TokenStorage,SecurityService,SafeStorage,StorageMigration,DeveloperAccessState,DeveloperDeviceProbe,DeveloperGpsPrivacy,DeveloperGpsPrivacyState,DeveloperSnapshots,DeveloperTools,DiagnosticHelper}.ts`.
- Theo import (đọc phần liên quan): `src/services/ShiftPrivacy.ts` (toàn bộ, 46 dòng), `src/utils/trackingPolicy.ts` (toàn bộ), `src/services/SyncService.ts:34-56,150-215` (interceptor, `logout`, `handleUnauthorized`), `src/services/SocketClient.ts:50-95` (`force_logout`), `src/api/payroll.ts` (chữ ký hàm), `src/screens/HomeScreen.tsx:205-290` và `src/components/home/HomeDashboard.tsx:17-65` (lối tắt/route), `src/screens/TrackingScreen.tsx:130-200,1775-1790,2180-2188` (lối vào chẩn đoán, `BatteryOptimizationGuard`), `ManagerDashboardScreen.tsx` (grep: 0 lệnh điều hướng).
- Backend: `api:src/routes/index.ts`, `api:src/routes/dev.ts`, `api:src/middleware/{requireDeveloper,authSession}.ts`, `api:src/utils/developerAccess.ts`, `api:src/controllers/{auth (15-60,60-300),mobileIdentity,mySessions,terms,exemptDays (11-80)}.ts`, `api:src/controllers/pushTokens.ts` (grep), `api:src/controllers/developerGpsPrivacy.ts` (grep), `api:src/controllers/systemOverview.ts` (grep), `api:src/services/notification.ts`, `api:src/services/PayrollService.ts:960-995,2490-2520`, `api:src/controllers/admin/accounts.controller.ts:470-495`, `api:src/utils/validation.ts:74-86`.
- Test: xem §13.

**Bỏ qua / chỉ lướt và lý do**
- Nội dung Home, Ca làm, Công việc, Nghỉ phép, Báo cáo, Lương, Quản lý: thuộc mảng khác; ở đây chỉ ghi **lối vào** và tab.
- `src/components/ui/{Button,Card,Skeleton,Toast}.tsx`: chỉ đọc API/props và nhánh reduce-motion (primitive dùng chung, không có hành vi nghiệp vụ).
- `SyncService.ts`, `BackgroundTasks.ts`, `HeartbeatService.ts`, `Database.ts`, `TaskQueue.ts`: thuộc mảng hạ tầng ca làm; chỉ ghi điểm khung app gọi tới.
- `scratch/`, `dist/`, `graphify-out/`, `traceDir/`: không phải mã sản phẩm.

---

## 2. Routes / màn hình & lối vào (kể cả deep link từ thông báo đẩy)

| Route (stack/tab) | Màn | Cách vào | Ghi chú |
|---|---|---|---|
| (boot) | Splash → `ActivityIndicator` / màn lỗi khởi tạo | Mở app (`App.tsx:151-169`) | Chặn đến khi migration xong (`App.tsx:39`) |
| `Login` (stack) | `LoginScreen` | Route đầu khi không có token (`App.tsx:64-66`); 401 lúc boot/foreground (`App.tsx:68-71,102-109`); sự kiện `authEvents 'unauthorized'` (logout, interceptor 401, socket `force_logout`) (`App.tsx:132-142`); Profile › Đăng xuất (`ProfileScreen.tsx:143-148`) | `navigation.replace('MainTabs')` khi đã có token + user (`LoginScreen.tsx:60-61`) |
| `MainTabs` (stack) | `ConsentedTabs` = `TermsGate` › bridges › tab | Route đầu khi có token (`App.tsx:175`); sau đăng nhập (`LoginScreen.tsx:72,101`); deep link `PRIVACY_RESUME` | Toàn bộ tab nằm sau cổng điều khoản (`AppNavigator.tsx:239-241`) |
| `MainTabs › HomeTab` "Trang chủ" | `HomeScreen` | Tab dưới, vai trò ≠ MANAGER/ADMIN | |
| `MainTabs › ManagerDashboardTab` "Giám sát" | `ManagerDashboardScreen` | Tab dưới, chỉ `MANAGER`/`ADMIN` | Thay thế Trang chủ |
| `MainTabs › TrackingTab` "Ca làm" | `TrackingScreen` | Tab dưới; Home `onNavigate('TrackingTab')` (`HomeDashboard.tsx:65`, `HomeScreen.tsx:217,242`); push `PRIVACY_RESUME` (`PushNotifications.ts:66`) | |
| `MainTabs › TasksTab` "Công việc" | `TasksScreen` | Tab dưới | |
| `MainTabs › ProfileTab` "Cá nhân" | `ProfileScreen` | Tab dưới; avatar ở Home (`HomeDashboard.tsx:31`) | |
| `CheckinHistory` | `CheckinHistoryScreen` | **Không có lệnh `navigate` nào** (grep toàn `src`) | Route mồ côi (`AppNavigator.tsx:270`) |
| `TaskDetail` | `TaskDetailScreen` | `TasksScreen.tsx:92` | |
| `LeaveScreen` | `LeaveScreen` | Home lối tắt "Xin phép" (`HomeDashboard.tsx:25`) | Không có lối vào cho MANAGER/ADMIN (không có Home) |
| `ReportScreen` | `ReportScreen` | Home lối tắt "Báo cáo" (`HomeDashboard.tsx:26`) | Như trên |
| `StaffScreen` | `StaffScreen` | Home lối tắt "Nhân sự" khi `profile.role !== 'EMPLOYEE'` (`HomeDashboard.tsx:27`, `HomeScreen.tsx:288`) | Hiện cho IT/ACCOUNTANT/SUPER_ADMIN (có Home), **không** cho MANAGER/ADMIN |
| `PayrollList` | `PayrollListScreen` | Home "Bảng công" (`HomeDashboard.tsx:24`); Profile "Bảng công của tôi" (`ProfileScreen.tsx:271`); thông báo Home (`HomeScreen.tsx:277`); push `PAYROLL` không có `slipId` hợp lệ | |
| `PayrollDetail {slipId}` | `PayrollDetailScreen` | `PayrollListScreen.tsx:76`; thông báo Home (`HomeScreen.tsx:276`); push `PAYROLL` có `slipId` UUID (`PushNotifications.ts:69`) | |
| `SalaryList` | `SalaryListScreen` | Home "Phiếu lương"; Profile "Phiếu lương của tôi" (`ProfileScreen.tsx:261`); push `SALARY_SLIP` không `slipId` | |
| `SalaryDetail {slipId}` | `SalaryDetailScreen` | `SalaryListScreen.tsx:76`; push `SALARY_SLIP` có UUID (`PushNotifications.ts:68`) | |
| Modal `EditProfileModal` | Cập nhật hồ sơ | Profile › "Chỉnh sửa hồ sơ" | |
| Sheet "Đổi mật khẩu" | trong `ProfileScreen` | Profile › "Đổi mật khẩu" | |
| Modal `ExemptDaysModal` | Ngày nghỉ (chỉ xem) | Profile › "Ngày nghỉ" (chỉ `attendanceMode === 'EXEMPT'`) | |
| Sheet `AccountSessionsSheet` | Thiết bị & phiên đăng nhập | Profile › "Thiết bị & phiên đăng nhập" | |
| Sheet `AppUpdateNotice` | Cập nhật ứng dụng | Profile › `AppUpdateAction`; tự bật khi có bản cập nhật đã tải (`AppUpdateNotice.tsx:76-84`) | Mount toàn cục (`App.tsx:176`) |
| Modal `DiagnosticModal` (+ `DeveloperLab`) | Thông số & kiểm tra kỹ thuật | Profile › "Phòng kỹ thuật" (developer); Ca làm › huy hiệu chẩn đoán chạm 5 lần (`TrackingScreen.tsx:1777-1780`, mảng 02) | |
| Modal `RegistrationPanel` | Đăng ký | Login › "Chưa có tài khoản? Đăng ký" | |
| Modal `BatteryOptimizationGuard` | Cần tắt tiết kiệm pin | Tự bật trên Android khi ca `ACTIVE` (`TrackingScreen.tsx:2183`) | |
| Modal `SupportModal` | Hỗ trợ & Báo lỗi | **Không được import ở đâu** | Mã chết |

**Deep link thông báo đẩy** (`PushNotifications.ts:64-71`, mở qua `PushNotificationsBridge.tsx:19-26`): chỉ khi `data.userId === user.id` hiện tại và token chưa đổi.
| `data.type` | Đích | Nguồn backend |
|---|---|---|
| `PRIVACY_RESUME` | `MainTabs` › `TrackingTab` | Thông báo **cục bộ** do `ShiftPrivacyBridge.tsx:36-40` lên lịch |
| `SALARY_SLIP` + `slipId` UUID | `SalaryDetail {slipId}` | `api:src/services/PayrollService.ts:2514` (+ `userId` do `api:src/services/notification.ts:11` gắn) |
| `SALARY_SLIP` (slipId thiếu/sai) | `SalaryList` | như trên |
| `PAYROLL` + `slipId` UUID | `PayrollDetail {slipId}` | `api:src/services/PayrollService.ts:990` |
| `PAYROLL` (slipId thiếu/sai) | `PayrollList` | như trên |
| khác / không có type (vd. "Thay đổi chức vụ", "Thay đổi phòng ban") | không điều hướng, chỉ mở app | `api:src/controllers/admin/accounts.controller.ts:482-492` |

Không có URL scheme / universal link (không khai báo `scheme` trong `app.config.js`); `linking` không cấu hình trong `NavigationContainer` (`App.tsx:174`).

---

## 3. Navigation & tabs theo vai trò

Vai trò đọc từ `AsyncStorage['user'].role` (viết hoa), mặc định `'USER'` khi chưa đọc (`AppNavigator.tsx:150-166`); đọc lại mỗi khi app về foreground (`AppNavigator.tsx:191-193`). `isManagerOrAdmin = role === 'MANAGER' || role === 'ADMIN'` (`AppNavigator.tsx:197`).

| Vai trò (role RBAC) | Tab 1 | Tab 2 | Tab 3 | Tab 4 | Ghi chú |
|---|---|---|---|---|---|
| EMPLOYEE (hiển thị web: USER; tài khoản tự đăng ký) | "Trang chủ" (Home, icon `Home`) | "Ca làm" (`MapPin`) | "Công việc" (`ClipboardList`) | "Cá nhân" (`User`) | Không có lối tắt "Nhân sự" |
| MANAGER | **"Giám sát"** (`LayoutDashboard`) | "Ca làm" | "Công việc" | "Cá nhân" | Mất Home → không vào được Xin phép / Báo cáo / Nhân sự |
| ADMIN | "Giám sát" | "Ca làm" | "Công việc" | "Cá nhân" | như MANAGER |
| SUPER_ADMIN | "Trang chủ" | "Ca làm" | "Công việc" | "Cá nhân" | Không được coi là quản lý ở mobile (CLARIFY) |
| ACCOUNTANT | "Trang chủ" | "Ca làm" | "Công việc" | "Cá nhân" | Có lối tắt "Nhân sự" |
| IT | "Trang chủ" | "Ca làm" | "Công việc" | "Cá nhân" | Có "Nhân sự"; bắt đầu ca ngoài 07:30-08:15 (`trackingPolicy.ts:4-5`) |
| developer (IT + `vongoccuong` + cờ server) | như IT | | | | Thêm "DÀNH RIÊNG CHO IT › Phòng kỹ thuật" trong Cá nhân, huy hiệu chẩn đoán ở Ca làm |

Thanh tab tuỳ biến (`AppNavigator.tsx:62-147`): `accessibilityRole="tablist"`/`"tab"`, `accessibilityState.selected`, nhãn = `options.title`; haptic `selection` khi đổi tab; vệt chọn trượt (spring speed 18 / bounciness 4); nội dung tab nhích −2 px trong 260 ms; tắt hết khi Reduce Motion. Không có badge số trên tab. Không có segmented control/menu khác trong mảng này.

---

## 4. Feature table

Cột: `ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes`

### 4A. Khởi động & khung app

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-001 | (process) | Đăng ký task nền trước mọi component | `index.ts:1-5` | — | — | — | — | Import `BackgroundTasks` ở module scope (yêu cầu của `expo-task-manager`) |
| MS-002 | (process) | Header axios toàn cục bỏ trang cảnh báo ngrok/localtunnel | `App.tsx:22-24` | — | mọi axios | — | — | `ngrok-skip-browser-warning`, `Bypass-Tunnel-Reminder` |
| MS-003 | Boot | Giữ splash, spinner dự phòng màu `#fa5d19` | `App.tsx:27,151-157` | — | — | — | loading | Ẩn splash ở `App.tsx:45,77` |
| MS-004 | Boot | Cổng migration AsyncStorage (`APP_DATA_VERSION`=1) + SQLite (`PRAGMA user_version`=2, WAL, transaction độc quyền) | `App.tsx:39`; `src/services/StorageMigration.ts:22-110` | — | — | — | error → MS-005 | Singleton, dùng chung với task nền; lỗi thì cho thử lại (`StorageMigration.ts:103-107`) |
| MS-005 | Boot | Màn lỗi "Khởi tạo ứng dụng thất bại" + "Lỗi: {message}" + nút "Thử lại" | `App.tsx:159-169` | — | — | — | error | Nút native `Button` (không theo theme) |
| MS-006 | Boot | Dọn dữ liệu cũ (không chặn) | `App.tsx:40` | — | — | — | — | `Database.cleanOldData` |
| MS-007 | Boot | Alert "Lưu ý hệ thống" — "Một số điểm vị trí trong lúc chạy nền ({count} lần) có thể đã bị bỏ lỡ…" | `App.tsx:50-57` | — | — | — | — | Đọc rồi xoá `background_migration_error` |
| MS-008 | Boot | Xác thực token lúc mở app | `App.tsx:59-72` | có token | `GET {P}/auth/me` | CHAIN (`api:src/routes/index.ts:83`) | offline → vẫn vào `MainTabs`; 401 → xoá token, route `Login` | Bỏ qua nếu `EXPO_PUBLIC_API_URL` rỗng (không fallback) |
| MS-009 | Boot (+500 ms) | Alert "Cảnh báo bảo mật" — thiết bị Root/Jailbreak | `App.tsx:80-89`; `src/services/SecurityService.ts:94-137` | — | — | — | — | Chỉ cảnh báo, không chặn. Android: dò 12 đường dẫn `su`; iOS: 14 đường dẫn + ghi thử `/private`; timeout 1,5 s; lỗi kiểm tra → mặc định "không an toàn" |
| MS-010 | Boot | Khởi tạo hàng đợi nhiệm vụ | `App.tsx:115` | — | — | — | — | `TaskQueue.initTaskQueue` (mảng Công việc) |
| MS-011 | Boot/foreground | Tải trước bản OTA (ép khi mount; tối đa 1 lần/giờ khi về foreground) | `App.tsx:117,128`; `src/services/UpdateService.ts:7-32` | — | Expo Updates | — | lỗi → cho thử lại | Bỏ qua khi `__DEV__` hoặc `!Updates.isEnabled`; tải xong **không** tự khởi động lại |
| MS-012 | Boot | Ping đánh thức server (Render cold start) | `App.tsx:120-122` | — | `GET <API_URL>` timeout 60 s | công khai (RB-269-a) | im lặng | |
| MS-013 | Foreground | Kiểm token mỗi lần app active | `App.tsx:93-112,125-130` | có token | `GET {P}/auth/me` | CHAIN | 401 → reset stack về `Login` | |
| MS-014 | toàn app | Nghe `authEvents 'unauthorized'` → reset về `Login`, **giữ hàng đợi SQLite** | `App.tsx:132-145` | — | — | — | — | Phát bởi `logout()` (`src/services/SyncService.ts:193`) |
| MS-015 | toàn app | Interceptor axios: 401 hoặc 403 `ACCOUNT_DISABLED` (trừ `/auth/login`) → `logout()`; bỏ qua 401 không phải JSON (Wi-Fi captive portal) | `src/services/SyncService.ts:39-56,207-215` | — | mọi axios | — | — | `fetch` (push token, `ShiftRestore`) không đi qua interceptor |
| MS-016 | toàn app | Socket `force_logout` cho đúng userId → `logout()` | `src/services/SocketClient.ts:59-70` | — | socket | phát ở `api:src/controllers/mySessions.ts:31` và khoá/đổi vai trò (RB-320) | — | |
| MS-017 | toàn app | Bọc gốc: GestureHandler › SafeArea › NavigationContainer › `AppNavigator` + `AppUpdateNotice` + `StatusBar style="auto"` | `App.tsx:171-181` | — | — | — | — | `app.config.js:9` `userInterfaceStyle: "light"` trong khi UI tối (CLARIFY) |

### 4B. Điều hướng & tab

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-018 | Stack | 11 route stack: `Login`, `MainTabs`, `CheckinHistory`, `TaskDetail`, `LeaveScreen`, `ReportScreen`, `StaffScreen`, `PayrollList`, `PayrollDetail`, `SalaryList`, `SalaryDetail` | `src/navigation/AppNavigator.tsx:255-279` | — | — | — | — | `headerShown:false`, nền trong suốt; `initialRouteName` từ App |
| MS-019 | Stack | Chuyển màn: Reduce Motion → `none`; iOS `slide_from_right`; Android `fade_from_bottom`; 220 ms | `AppNavigator.tsx:257-266` | — | — | — | — | Khác biệt Android/iOS |
| MS-020 | toàn app | Nền dùng chung (2 quầng tĩnh cam/xanh, không vòng lặp render, ẩn khỏi a11y) | `AppNavigator.tsx:251-253`; `src/components/ui/AppBackground.tsx:6-16` | — | — | — | — | |
| MS-021 | Tab | Tab "Trang chủ" (`HomeTab`) | `AppNavigator.tsx:213-219` | role ∉ {MANAGER, ADMIN} | — | — | — | |
| MS-022 | Tab | Tab "Giám sát" (`ManagerDashboardTab`) | `AppNavigator.tsx:207-212` | role ∈ {MANAGER, ADMIN} | (mảng Quản lý) | — | — | Chỉ đổi tab đầu, 3 tab còn lại giữ |
| MS-023 | Tab | Tab "Ca làm" (`TrackingTab`) | `AppNavigator.tsx:220-224` | mọi vai trò | — | — | — | |
| MS-024 | Tab | Tab "Công việc" (`TasksTab`) | `AppNavigator.tsx:225-229` | mọi vai trò | — | — | — | |
| MS-025 | Tab | Tab "Cá nhân" (`ProfileTab`) | `AppNavigator.tsx:230-234` | mọi vai trò | — | — | — | |
| MS-026 | Tab | Xác định vai trò từ bộ nhớ máy (`user.role.toUpperCase()`, mặc định `USER`), đọc lại khi foreground | `AppNavigator.tsx:150-166,191-197` | — | — | — | trước khi đọc xong luôn hiện "Trang chủ" | SUPER_ADMIN không được tab "Giám sát" |
| MS-027 | Tab bar | Thanh tab tuỳ biến: `tabPress` có thể chặn, haptic chọn, vệt chọn trượt, nhãn 11 px, a11y tablist/tab/selected | `AppNavigator.tsx:62-147,284-334` | — | — | — | — | Bo 22, viền `borderStrong`, cách lề 16 |
| MS-028 | Tab bar | Nội dung tab được chọn nhích lên 2 px trong `motionSpec.tabDuration` (260 ms) | `AppNavigator.tsx:51-60`; `src/theme/designTokens.ts:20` | — | — | — | — | Tắt khi Reduce Motion |
| MS-029 | Tab bar | Hằng số chiều cao thanh tab cho padding màn: `CUSTOM_TAB_BAR_HEIGHT` iOS 88 / Android 72 | `AppNavigator.tsx:49` | — | — | — | — | Trùng với `TAB_BAR_HEIGHT` iOS 88 / Android **76** (`src/theme/index.ts:9`) |
| MS-030 | Tab (mount/foreground) | Đồng bộ ca từ server rồi khôi phục runtime ca (`ACTIVE`/`OVERTIME`, chỉ khi app active, token không đổi) | `AppNavigator.tsx:149-195` | có token + user | `GET {P}/attendance/current` (`src/services/ShiftRestore.ts:36`) | CHAIN (`api:src/routes/index.ts:99`) | lỗi → log cảnh báo | Chống chạy chồng (`restoring`) |
| MS-031 | Tab (mount) | Kết nối socket khi vào tab | `AppNavigator.tsx:190` | — | socket | — | — | |
| MS-032 | MainTabs | Cổng điều khoản bọc `PushNotificationsBridge` + `ShiftPrivacyBridge` + tab | `AppNavigator.tsx:239-241` | — | — | — | — | Push / nhắc riêng tư chỉ chạy sau khi đồng ý |
| MS-033 | Stack | Route `CheckinHistory` (Lịch sử check-in) **không có lối vào** | `AppNavigator.tsx:33,270` | — | — | — | — | grep `navigate('CheckinHistory'` = 0 |
| MS-034 | Tab | MANAGER/ADMIN không có Home → không có lối vào `LeaveScreen`, `ReportScreen`, `StaffScreen` | `AppNavigator.tsx:207-219`; `ManagerDashboardScreen.tsx` (0 lệnh `navigation.`) | MANAGER, ADMIN | — | backend cho MANAGER gọi `leave.create`/`report.create` nếu có quyền | — | Quyết định #1: MANAGER chỉ dùng mobile |
| MS-035 | (legacy) | `App.backup.tsx`, `index.backup.ts`, `AppNavigator.backup.tsx` (tab "Tổng quan" / "Làm việc", màu `#2563EB`) | `App.backup.tsx:1-36`; `src/navigation/AppNavigator.backup.tsx:14-50` | — | — | — | — | Không được import |

### 4C. Thông báo đẩy & deep link

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-036 | MainTabs | Đăng ký thông báo đẩy: tạo kênh Android `default` "Thông báo FieldPulse" (HIGH, màn khoá PRIVATE); **hỏi quyền 1 lần** khi `undetermined`; lấy Expo push token; lưu `fieldpulse_push_registration` | `src/components/PushNotificationsBridge.tsx:13-27`; `src/services/PushNotifications.ts:30-49` | đã đồng ý điều khoản | `POST {P}/auth/me/push-token` (fetch, 8 s) | CHAIN (`api:src/routes/index.ts:86`; `api:src/controllers/pushTokens.ts:12`) | permission denied → im lặng | Bỏ qua trên web. Server giữ **một** `pushToken`/user (máy sau thắng). Đổi tài khoản giữa chừng → `DELETE` lại |
| MS-037 | MainTabs | Đăng ký lại khi Expo đổi token và mỗi lần foreground (không hỏi quyền lại) | `PushNotificationsBridge.tsx:31-34` | | như MS-036 | | | |
| MS-038 | toàn app | Thông báo khi app mở: hiện banner + danh sách + âm thanh, không đặt badge | `src/services/PushNotifications.ts:11` | | | | | |
| MS-039 | Push → Ca làm | Deep link `PRIVACY_RESUME` → `MainTabs › TrackingTab` | `PushNotifications.ts:66` | đúng userId | — | — | — | |
| MS-040 | Push → Lương | Deep link `SALARY_SLIP` → `SalaryDetail {slipId}` (UUID) hoặc `SalaryList` | `PushNotifications.ts:67-68` | đúng userId | (mảng Lương) | — | — | Backend gửi ở `api:src/services/PayrollService.ts:2514` |
| MS-041 | Push → Bảng công | Deep link `PAYROLL` → `PayrollDetail {slipId}` hoặc `PayrollList` | `PushNotifications.ts:69` | đúng userId | (mảng Lương) | — | — | `api:src/services/PayrollService.ts:990` |
| MS-042 | Push | Mở app từ thông báo khi app đã tắt (`getLastNotificationResponseAsync`) + xoá response sau khi xử lý; kiểm userId + token hiện tại | `PushNotificationsBridge.tsx:19-28` | | | | | Chặn mở dữ liệu của tài khoản trước |
| MS-043 | Push/foreground | Nhận thông báo hoặc về foreground → phát `payroll-data-changed` (Home làm mới cảnh báo lương) | `PushNotificationsBridge.tsx:29,33`; `src/screens/HomeScreen.tsx:210` | | | | | |
| MS-044 | Push | Thông báo không có `type` (đổi chức vụ/phòng ban) chỉ mở app | `PushNotifications.ts:70`; `api:src/controllers/admin/accounts.controller.ts:482-492` | | | | | Nội dung "Vui lòng đăng nhập lại để cập nhật quyền." |
| MS-045 | Đăng xuất | Huỷ đăng ký push: `DELETE` token (2 s), xoá thông báo đang hiện, huỷ lịch `PRIVACY_RESUME`, xoá last response | `PushNotifications.ts:51-62` | | `DELETE {P}/auth/me/push-token` | CHAIN (`api:src/routes/index.ts:87`; `pushTokens.ts:30`) | offline → vẫn dọn cục bộ | |

### 4D. Cầu nối riêng tư ca làm (nền, không vẽ)

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-046 | MainTabs (nền) | Mỗi 10 s + khi foreground: `enforceLocalPrivacy()` — ≥ 17:30 VN → ca `ENDED`; ≥ 11:30 không được ghi → `ON_BREAK`; dừng task GPS nền; phát `shift_restored` | `src/components/ShiftPrivacyBridge.tsx:13-28,45-47`; `src/services/ShiftPrivacy.ts:32-46` | user có ca `ACTIVE/ON_BREAK/OVERTIME` | — | — | — | Không bao giờ bật dịch vụ vị trí |
| MS-047 | MainTabs (nền) | Lên lịch thông báo cục bộ "Tiếp tục làm việc chiều" — "Mở mục Ca làm và bấm Tiếp tục làm việc để bật lại GPS. Chưa xác nhận sẽ không được theo dõi." lúc 13:00, 13:05, 13:10 | `ShiftPrivacyBridge.tsx:29-41` | có ca; quyền thông báo đã cấp | — | — | thiếu quyền → không lên lịch | Một lần / user / ngày; huỷ khi xác nhận chiều (`ShiftPrivacy.ts:21-31`) hoặc logout |
| MS-048 | MainTabs (nền) | Developer: làm mới trạng thái tạm dừng GPS mỗi 30 s | `ShiftPrivacyBridge.tsx:17-20` | developer | `GET {P}/dev/gps-privacy` | DEV + username (`api:src/controllers/developerGpsPrivacy.ts:11`) | lỗi → giữ trạng thái dừng cục bộ | |

### 4E. Cổng điều khoản (`TermsGate`)

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-049 | MainTabs | Tải điều khoản + biên nhận theo tài khoản (kiểm `userId`, `version === '2026-10-25.1'`, sections hợp lệ) | `src/components/TermsGate.tsx:28-49`; `src/services/TermsService.ts:14-30` | mọi người dùng đã đăng nhập | `GET {P}/auth/terms` (20 s) | **Chưa mount** (`api:src/controllers/terms.ts:19` tồn tại, không có trong `api:src/routes/index.ts`) → 404 | 404 → lỗi "Chưa tải được điều khoản. Hãy kết nối mạng và thử lại." → **khoá toàn bộ** | RB-299. Không có user/token → `NO_ACCOUNT` cũng khoá |
| MS-050 | Cổng điều khoản | Nội dung: icon khiên, "FIELDPULSE / QUYỀN RIÊNG TƯ", tiêu đề "Minh bạch trước.\nĐồng hành sau.", "Điều khoản sử dụng & thông báo xử lý dữ liệu cá nhân. Vui lòng đọc trước khi tiếp tục.", các mục từ server, "Phiên bản {version} · Xác nhận được lưu theo tài khoản trên máy chủ." | `TermsGate.tsx:63-70` | | | | | 6 mục nội dung nằm ở `api:src/controllers/terms.ts:8-15` |
| MS-051 | Cổng điều khoản | Ô chọn "Tôi đã đọc, hiểu và đồng ý với điều khoản cùng phạm vi xử lý dữ liệu nêu trên." | `TermsGate.tsx:72` | | | | disabled khi busy | a11y `checkbox` |
| MS-052 | Cổng điều khoản | Nút "Đồng ý và tiếp tục" / "Đang lưu xác nhận…" | `TermsGate.tsx:50-61,73`; `TermsService.ts:31-36` | | `POST {P}/auth/terms/accept` `{accepted:true, version}` | **Chưa mount** (`api:src/controllers/terms.ts:28-46`) | lỗi → "Chưa lưu được xác nhận. Bạn chưa được mở khóa; vui lòng thử lại." | Disabled khi chưa tích; huỷ nếu token đổi giữa chừng |
| MS-053 | Cổng điều khoản | Nút "Thử tải lại điều khoản" (khi chưa có tài liệu) | `TermsGate.tsx:73` | | lại MS-049 | | spinner | |
| MS-054 | Cổng điều khoản | Nút "Không đồng ý · Đăng xuất" | `TermsGate.tsx:74` | | `logout()` (MS-097) | | | |
| MS-055 | Cổng điều khoản (nền) | Khi chưa đồng ý/lỗi: dừng heartbeat, vòng sync, socket, task GPS nền | `TermsGate.tsx:13-16,41,44` | | | | | Ảnh hưởng chấm công/GPS của mọi người khi MS-049 hỏng |
| MS-056 | Cổng điều khoản (offline) | Dùng lại biên nhận cache `terms_receipt:<userId>` **chỉ khi** lỗi mạng hoặc ≥ 500 | `TermsService.ts:18-27` | | | | offline → mở khoá nếu đã từng đồng ý | 404/403 không dùng cache |

### 4F. Đăng nhập & đăng ký

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-057 | Login | Khi mở màn: `remember_me === 'false'` → xoá token + user, ngắt socket; có token + user → `replace('MainTabs')` | `src/screens/LoginScreen.tsx:47-68` | — | — | — | — | |
| MS-058 | Login | Đầu trang: logo + "FieldPulse", "KHÔNG GIAN LÀM VIỆC CỦA BẠN", "Chào ngày mới." (dấu chấm cam), "Một không gian cho mỗi ngày làm việc." | `src/components/login/LoginHeader.tsx:6-11` | — | — | — | — | Không có minh hoạ vị trí (DESIGN.md) |
| MS-059 | Login | Ô "Tài khoản" — placeholder "Tên đăng nhập hoặc email" | `src/components/login/LoginCard.tsx:119-151` | — | — | — | disabled khi loading/success | Có `@` → đi luồng email Firebase |
| MS-060 | Login | Ô "Mật khẩu" — "Nhập mật khẩu..." + nút mắt "Hiện mật khẩu"/"Ẩn mật khẩu" | `LoginCard.tsx:153-197` | — | — | — | | |
| MS-061 | Login | Ô chọn "Duy trì đăng nhập" (mặc định bật) | `LoginCard.tsx:199-214`; lưu `remember_me` ở `LoginScreen.tsx:85` | — | — | — | | Chỉ có tác dụng khi màn Login được mount; mở lại app có token thì `App.tsx` vào thẳng `MainTabs` → bỏ chọn **không** đăng xuất |
| MS-062 | Login | Nút "Đăng nhập" (→ "ĐANG XÁC THỰC...", thành công "ĐĂNG NHẬP THÀNH CÔNG") | `LoginCard.tsx:216-255`; `LoginScreen.tsx:119-157` | — | `POST {P}/auth/login` `{username.trim(), password}`, header `X-Device-Label`, 60 s | PUBLIC+loginLimiter (`api:src/routes/index.ts:67`; `api:src/controllers/auth.ts:60-110`) | loading + shimmer | Đăng nhập bằng username **hoặc** mã nhân viên, không phân biệt hoa thường; mật khẩu plaintext cũ được nâng bcrypt; JWT 365 ngày |
| MS-063 | Login | Thiếu thông tin → rung lắc + haptic lỗi + Alert "Lỗi" / "Vui lòng nhập đầy đủ thông tin." | `LoginScreen.tsx:120-124` | | | | | |
| MS-064 | Login | Alert "Đăng nhập thất bại": 401 "Tên đăng nhập hoặc mật khẩu không chính xác."; 403 "Tài khoản của bạn đã bị vô hiệu hóa."; khác "Đã có lỗi xảy ra từ hệ thống. Vui lòng thử lại sau."; timeout "Kết nối quá hạn. Vui lòng kiểm tra mạng (Wi-Fi/5G)."; mạng "Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại mạng." | `LoginScreen.tsx:140-151` | | | | error | Luồng email dùng `identityError` |
| MS-065 | Login | Cảnh báo sau 5 s: "Máy chủ đang khởi động, vui lòng đợi (có thể mất tới 1 phút)" | `LoginCard.tsx:257-264`; `LoginScreen.tsx:109,130` | | | | loading chậm | |
| MS-066 | Login | Chấp nhận phiên: lưu token **chỉ SecureStore** (lỗi → "Không thể lưu phiên đăng nhập an toàn. Vui lòng thử lại; bản cài thiếu SecureStore cần nâng cấp APK."), xoá log chẩn đoán, lưu `user` (+`isDeveloper` boolean), `applyDeveloperUser`, nối socket, haptic thành công, chuyển `MainTabs` sau 550 ms (0 khi Reduce Motion) / dự phòng 700 ms | `LoginScreen.tsx:75-103`; `src/components/login/ParticleNetwork.tsx:5-14` | | | | | Huỷ điều hướng nếu token/thế hệ phiên đổi |
| MS-067 | Login | Đăng nhập email (khi Tài khoản có `@`): Firebase `signInWithEmailAndPassword` → bắt buộc `emailVerified` → đổi idToken | `LoginScreen.tsx:135-136`; `src/services/MobileIdentity.ts:38-51` | | `POST {P}/auth/mobile-identity` `{idToken}` (90 s, `X-Device-Label`) | PUBLIC+loginLimiter + env gate `SELF_REGISTRATION_ENABLED`/`ORGANIZATION_ID`/`ROLE_ID`/`FIREBASE_AUTH_PROJECT_ID` (`api:src/routes/index.ts:68`; `api:src/controllers/mobileIdentity.ts:12-64`) | 503 chưa bật; 409 email đã có tài khoản cũ; 403 vô hiệu/sai tổ chức | Lần đầu tự tạo user EMPLOYEE, mã `NV` + 6 số. RB-274 |
| MS-068 | Login | Nút "Tiếp tục bằng Google" | `LoginScreen.tsx:105-117,195-198`; `MobileIdentity.ts:52-66` | | Google Sign-In → Firebase → `POST {P}/auth/mobile-identity` | như MS-067 | Alert "Đăng nhập Google" + thông báo lỗi; huỷ chọn tài khoản → không làm gì | Thiếu `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` → "Đăng nhập Google chưa được cấu hình trên bản cài này." |
| MS-069 | Login | Liên kết "Chưa có tài khoản? Đăng ký" | `LoginScreen.tsx:199-201` | | | | disabled khi loading | Mở `RegistrationPanel` |
| MS-070 | Login | Liên kết "Gửi lại email xác minh" (chỉ hiện khi Tài khoản có `@`) | `LoginScreen.tsx:203-210` | | Firebase `sendEmailVerification` | — | Alert "Đã gửi email" / "Xác minh email" | Chỉ chạy được nếu phiên Firebase còn (sau một lần đăng nhập email chưa xác minh); nếu không → "Vui lòng đăng nhập bằng email để gửi lại xác minh." |
| MS-071 | Đăng ký | Form "Họ và tên", "Email", "Mật khẩu · ít nhất 8 ký tự", "Nhập lại mật khẩu"; nút "Tạo tài khoản"/"Đang tạo tài khoản…" | `src/components/login/RegistrationPanel.tsx:16-52`; `MobileIdentity.ts:28-32` | — | Firebase `createUserWithEmailAndPassword` + `updateProfile(displayName)` + `sendEmailVerification` | — (backend chỉ gặp khi đăng nhập lần đầu) | Alert "Chưa đăng ký được" | Văn bản: "Tạo tài khoản nhân viên. Mã nhân viên được hệ thống cấp; quyền quản lý do quản trị viên phân công." |
| MS-072 | Đăng ký (đã gửi) | "Kiểm tra email của bạn" + "Mở email xác minh gửi tới {email}…", nút "Đã xác minh · Về đăng nhập" (điền sẵn email), "Gửi lại email xác minh"/"Đang gửi…" | `RegistrationPanel.tsx:37-63` | | Firebase | | Alert "Đã gửi lại" / "Chưa gửi được" | |
| MS-073 | Đăng ký | Nút "Đóng ✕" (a11y "Đóng đăng ký"); xoá mật khẩu khi đóng; disabled khi busy; nút back Android | `RegistrationPanel.tsx:15,29,33-35` | | | | | |
| MS-074 | Login | Chạm ngoài để ẩn bàn phím; iOS `KeyboardAvoidingView` padding; cuộn `keyboardShouldPersistTaps="handled"` | `LoginScreen.tsx:167-178` | | | | | Khác biệt iOS/Android |
| MS-075 | Login | Chuyển động: các ô xuất hiện lệch 160/240/320/400 ms, rung lắc khi lỗi, vệt sáng khi loading — tắt khi Reduce Motion; haptic gọi trực tiếp `expo-haptics` (không qua `hapticFeedback`) | `LoginCard.tsx:58-114,122,155,200,217`; `LoginScreen.tsx:96` | | | | | Haptic ở Login **không** bị tắt theo Reduce Motion, khác phần còn lại |

### 4G. Hồ sơ cá nhân (`ProfileTab`)

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-076 | Cá nhân | Tiêu đề "Hồ sơ cá nhân"; thẻ hồ sơ: ảnh đại diện (thêm `v=avatarVersion` chống cache, trừ URL có `token=`) hoặc chữ cái đầu; họ tên / username / "Chưa cập nhật"; "MÃ: {employeeCode \|\| id}" | `src/screens/ProfileScreen.tsx:202-229` | mọi vai trò | — | — | | |
| MS-077 | Cá nhân | Nhãn vai trò: `'admin'` → "Quản trị viên", `'manager'` → "Quản lý", còn lại "Nhân viên" | `ProfileScreen.tsx:221` | | | | | So chữ thường trong khi role là chữ hoa (`MANAGER`, `ADMIN`, `IT`…) → **luôn "Nhân viên"** |
| MS-078 | Cá nhân | Nạp hồ sơ: đọc bộ nhớ máy rồi `GET /auth/me`, gộp và ghi lại `user` | `ProfileScreen.tsx:60-78,86-93` | | `GET {P}/auth/me` | CHAIN (`api:src/routes/index.ts:83`; `auth.ts:112-166`) | lỗi im lặng (giữ dữ liệu cũ) | Huỷ nếu thế hệ phiên đổi |
| MS-079 | Cá nhân | Nhãn "MỚI" cạnh phiếu lương / bảng công (so id mới nhất với `last_seen_*_slip_id`), kiểm lại mỗi lần focus | `ProfileScreen.tsx:47-58,80-84` | | `GET {P}/payroll/my-slips`, `GET {P}/payroll/my-salary-slips` (`src/api/payroll.ts:61,167`) | CHAIN, tự thân, audit + rate limit (RB-280-a/c) | lỗi → không hiện | |
| MS-080 | Cá nhân › TÀI KHOẢN & BẢO MẬT | "Chỉnh sửa hồ sơ" — "Cập nhật thông tin cá nhân" | `ProfileScreen.tsx:233-235` | | | | | Mở `EditProfileModal` |
| MS-081 | Cá nhân › TÀI KHOẢN & BẢO MẬT | "Đổi mật khẩu" — "Tăng cường bảo mật" | `ProfileScreen.tsx:236` | | | | | Mở sheet MS-082 |
| MS-082 | Sheet "Đổi mật khẩu" | "Mật khẩu hiện tại", "Mật khẩu mới" ("Nhập mật khẩu mới (tối thiểu 8 ký tự)"), "Nhập lại mật khẩu mới"; nút "CẬP NHẬT MẬT KHẨU" | `ProfileScreen.tsx:95-133,339-386` | | `POST {P}/auth/password/change` `{currentPassword,newPassword}` (15 s) | CHAIN (`api:src/routes/index.ts:88`; `auth.ts:245-300`): 5 lần/10 phút/user, ≥ 8 ký tự, khác mật khẩu cũ | loading trên nút; Alert "Thành công" "Đổi mật khẩu thành công" / "Lỗi" + lỗi server | **Không** thu hồi phiên khác (RB-304) |
| MS-083 | Cá nhân › THÔNG TIN LIÊN HỆ | "Email", "Số điện thoại", "Mã nhân viên" (chỉ đọc, "Chưa cập nhật") | `ProfileScreen.tsx:240-248` | | | | | |
| MS-084 | Cá nhân › THÔNG TIN CÔNG VIỆC | "Phiếu lương của tôi" — "Xem chi tiết phiếu lương hàng tháng từ kế toán" (+ "MỚI") | `ProfileScreen.tsx:254-263` | | | | | → `SalaryList` (mảng Lương) |
| MS-085 | Cá nhân › THÔNG TIN CÔNG VIỆC | "Bảng công của tôi" — "Xem chi tiết ngày công, nghỉ & tăng ca" (+ "MỚI") | `ProfileScreen.tsx:264-273` | | | | | → `PayrollList` |
| MS-086 | Cá nhân › THÔNG TIN CÔNG VIỆC | "Phòng ban", "Chức vụ" ("Chưa thiết lập"), "Đội nhóm" ("Không có") — chỉ đọc | `ProfileScreen.tsx:274-276` | | | | | |
| MS-087 | Cá nhân › THÔNG TIN CÔNG VIỆC | "Giờ làm việc" — "Linh hoạt, không giới hạn khung giờ" | `ProfileScreen.tsx:277-279` | `attendanceMode === 'EXEMPT'` và `!hideAttendanceMode` | | | | |
| MS-088 | Cá nhân › THÔNG TIN CÔNG VIỆC | "Ngày nghỉ" — "Nghỉ 4 Chủ nhật đầu tháng (chạm để xem)" | `ProfileScreen.tsx:280` | như MS-087 | | | | Mở `ExemptDaysModal` (chỉ xem, quyết định #12) |
| MS-089 | Cá nhân › THÔNG TIN CÔNG VIỆC | Chế độ thường: "Khu vực hoạt động" — "Rạch Giá - An Giang"; "Lịch làm việc" — "Thứ 2 - Thứ 6"; "Giờ tiêu chuẩn" — "08:00 - 17:30" | `ProfileScreen.tsx:282-287` | `attendanceMode` ≠ EXEMPT, có giá trị, `!hideAttendanceMode` | | | | **Chuỗi cứng**, không từ server |
| MS-090 | Cá nhân › CÀI ĐẶT ỨNG DỤNG | "Thiết bị & phiên đăng nhập" — "Xem và đăng xuất riêng từng phiên" | `ProfileScreen.tsx:296` | | | | | Mở MS-112 |
| MS-091 | Cá nhân › CÀI ĐẶT ỨNG DỤNG | "Thông báo đẩy" — giá trị "Bật" (không bấm được) | `ProfileScreen.tsx:297` | | | | | Chuỗi cứng, không phản ánh quyền OS thật |
| MS-092 | Cá nhân › CÀI ĐẶT ỨNG DỤNG | "Quyền riêng tư" — "Bảo vệ vị trí sau giờ làm" (không bấm được) | `ProfileScreen.tsx:298` | | | | | Không mở điều khoản/giải thích |
| MS-093 | Cá nhân › CÀI ĐẶT ỨNG DỤNG | "Phiên bản ứng dụng" — `Constants.expoConfig.version` (hiện "1.0.5") / "Không xác định" | `ProfileScreen.tsx:299` | | | | | |
| MS-094 | Cá nhân › CÀI ĐẶT ỨNG DỤNG | Nút "Kiểm tra cập nhật ứng dụng" / "Đang kiểm tra…" / "Đang tải bản cập nhật…" / "Bản mới đã tải · Xem cập nhật" | `ProfileScreen.tsx:300`; `src/components/AppUpdateNotice.tsx:23-29` | | phát `fieldpulse:check-update` | — | disabled + `busy` khi đang kiểm/tải/khởi động lại | Mở MS-117 |
| MS-095 | Cá nhân › DÀNH RIÊNG CHO IT | "Phòng kỹ thuật" — "Thông số hệ thống · kiểm tra API, DB và JS" | `ProfileScreen.tsx:304,323` | developer | | | | Mở `DiagnosticModal`; đóng ngay khi mất quyền (`ProfileScreen.tsx:31`) |
| MS-096 | Cá nhân | "Đăng xuất khỏi thiết bị" — "Dữ liệu chưa đồng bộ sẽ được giữ lại"; xác nhận "Đăng xuất" / "Bạn có chắc chắn muốn đăng xuất?" ["Hủy", "Đăng xuất" (destructive)] | `ProfileScreen.tsx:135-151,306-311` | | `logout()` | | | Xoá `remember_me`, reset về `Login` |
| MS-097 | Đăng xuất (dùng chung) | Chặn phiên đồng bộ trước I/O; dừng heartbeat/sync/socket/GPS nền; xoá token SecureStore; thu hồi phiên server; huỷ push; xoá `user`, `attendance_shift_status`, log chẩn đoán; **giữ hàng đợi SQLite**; Alert "Phiên hiện tại đã bị khóa" (xoá token thất bại) hoặc "Đã đăng xuất trên máy" (chưa thu hồi được trên server) | `src/services/SyncService.ts:173-201` | | `POST {P}/auth/logout` (5 s, `AccountSessions.ts:20-25`), `DELETE {P}/auth/me/push-token` | CHAIN (`api:src/routes/index.ts:81` → `revokeMySession`, 503 khi `AUTH_SESSIONS_ENABLED` ≠ `true`) | 401 coi như đã thu hồi | Gọi từ Profile, TermsGate, AccountSessionsSheet, interceptor, socket |
| MS-098 | Cá nhân (cuối trang) | Dòng gỡ lỗi "OTA: {updateId 8 ký tự \| embedded} \| Runtime: {runtimeVersion}" | `ProfileScreen.tsx:313-318` | developer | | | | |
| MS-099 | Cá nhân | Hiệu ứng vào màn: mờ + trượt 20 px trong 600 ms | `ProfileScreen.tsx:44-45,86-91,200` | | | | | **Không** xét Reduce Motion (trái hợp đồng chuyển động DESIGN.md) |

### 4H. Cập nhật hồ sơ (`EditProfileModal`)

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-100 | Cập nhật hồ sơ | Tiêu đề "Cập nhật hồ sơ"; nhóm "THÔNG TIN CÁ NHÂN": ô "Họ và tên", "Email" (bàn phím email), "Số điện thoại" (bàn phím số) | `src/screens/EditProfileModal.tsx:141-189` | mọi vai trò | — | — | | Nạp lại từ `profile` mỗi lần mở (`:33-41`); không kiểm tra phía client |
| MS-101 | Cập nhật hồ sơ | "Ảnh đại diện" — chạm ảnh/ô "Tải ảnh lên" mở thư viện ảnh (cắt vuông, chất lượng 0.8) | `EditProfileModal.tsx:43-54,191-205` | | | | huỷ chọn → giữ ảnh cũ | Quyền thư viện ảnh (`app.config.js:65-69`); không có chụp camera |
| MS-102 | Cập nhật hồ sơ | Nút "LƯU THAY ĐỔI" (a11y "Lưu thay đổi hồ sơ"): B1 `PUT /auth/me`; B2 ghi `user`; B3 tải ảnh multipart | `EditProfileModal.tsx:56-139,211-228` | | `PUT {P}/auth/me` `{fullName,email,phone,(avatarUrl)}`; `POST {P}/auth/me/avatar` (field `avatar`, `image/jpeg`) | CHAIN (`api:src/routes/index.ts:84-85`; `auth.ts:168-243`): fullName/phone ≤ 100; email **không kiểm**; multer đĩa 5 MB, `image/*` | spinner; Alert "Thành công" ("Đã cập nhật hồ sơ thành công" / "…và ảnh đại diện thành công"), "Lỗi tải ảnh" ("Lưu thông tin thành công nhưng lỗi tải ảnh: … File: …"), "Lỗi" | RB-271-a/b. `avatarUrl` gửi lại nguyên giá trị cũ khi không đổi ảnh |
| MS-103 | Cập nhật hồ sơ | Nút đóng X | `EditProfileModal.tsx:146-148` | | | | | Icon màu `#000000` trên nền tối `surface` (gần như vô hình); `Modal` không có `onRequestClose` (nút back Android) |
| MS-104 | Cập nhật hồ sơ | Ghi đè `user` cục bộ bằng phản hồi PUT (có `role` **thô** từ cột `User.role`) và `isDeveloper:false` | `EditProfileModal.tsx:76-80`; `api:src/controllers/auth.ts:196-209` | | | | | Được sửa lại khi `reloadProfile` gọi `/auth/me` thành công (MS-078); offline thì role tab có thể sai |

### 4I. Ngày nghỉ (`ExemptDaysModal`, chỉ xem)

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-105 | Ngày nghỉ | Đầu trang "Ngày nghỉ" / "Nghỉ 4 Chủ nhật đầu tháng" + nút đóng X; `pageSheet`, back Android đóng | `src/screens/ExemptDaysModal.tsx:75-91` | EXEMPT (lối vào MS-088) | | | | |
| MS-106 | Ngày nghỉ | Chọn tháng ‹ › "Tháng {M} / {YYYY}" + "Công chuẩn: {standardWorkDays} công"; tháng mặc định theo giờ VN | `ExemptDaysModal.tsx:19-27,31-69,94-108` | | `GET {P}/exempt-days/my?month=YYYY-MM` (10 s) | CHAIN (`api:src/routes/index.ts:120`; `api:src/controllers/exemptDays.ts:11-80`): 400 nếu không EXEMPT / tháng sai định dạng | | Không giới hạn tháng xa |
| MS-107 | Ngày nghỉ | Băng "Quy tắc tháng này:" — "Nghỉ 4 Chủ nhật đầu tháng" (`FIRST_4_SUNDAYS`) hoặc "Theo ngày đã chọn (tháng cũ)" (`LEGACY_DECLARED`) | `ExemptDaysModal.tsx:110-118` | | | | | |
| MS-108 | Ngày nghỉ | Danh sách "NGÀY NGHỈ ĐÃ CHỌN ({n})": ngày dd/mm/yyyy, ghi chú, "Đặt bởi: {tên \| Hệ thống} • {ngày tạo}" (chỉ tháng cũ) | `ExemptDaysModal.tsx:127-145` | | | | | Server trả rỗng từ 11/2026 |
| MS-109 | Ngày nghỉ | Danh sách "CHỦ NHẬT NGHỈ ({n})" / "NGÀY NGHỈ BÙ TỰ ĐỘNG ({n})" + mô tả "Từ tháng 11/2026 nghỉ cố định 4 Chủ nhật đầu tháng; không chọn ngày nghỉ." / "Do chưa chọn đủ 2 ngày, hệ thống tự động bù bằng Chủ nhật đầu tháng"; nhãn "Chủ nhật" | `ExemptDaysModal.tsx:147-166` | | | | | |
| MS-110 | Ngày nghỉ | Đang tải "Đang tải dữ liệu ngày nghỉ..."; lỗi Alert "Lỗi" / "Không thể tải danh sách ngày nghỉ" (hoặc lỗi server) | `ExemptDaysModal.tsx:42-47,120-124` | | | | loading, error; **không có trạng thái rỗng** | |
| MS-111 | Ngày nghỉ | Chọn / xoá ngày nghỉ (đã đóng theo quyết định #12) | style còn sót `ExemptDaysModal.tsx:402-488` | — | (không gọi) `POST {P}/exempt-days/my`, `DELETE {P}/exempt-days/my/:date` | CHAIN → 403 `EXEMPT_SELECTION_CLOSED` (`api:src/routes/index.ts:121-122`; `exemptDays.ts:184-198`) | | RB-278-b/c |

### 4J. Thiết bị & phiên đăng nhập (`AccountSessionsSheet`)

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-112 | Sheet phiên | Tải danh sách phiên khi mở; giới thiệu "Chỉ hiển thị phiên của bạn, tối đa 50 phiên còn hạn. Thiết bị cũ xuất hiện sau khi kết nối lại; tên thiết bị chỉ để nhận biết, không phải xác minh danh tính." | `src/components/AccountSessionsSheet.tsx:14-26,44-46`; `src/services/AccountSessions.ts:8-14` | mọi vai trò | `GET {P}/auth/me/sessions` (10 s, `X-Device-Label`) | CHAIN (`api:src/routes/index.ts:79`; `api:src/controllers/mySessions.ts:8-18`): 503 `SESSION_FEATURE_DISABLED` khi `AUTH_SESSIONS_ENABLED` ≠ true | spinner; lỗi "Chưa tải được phiên. Kiểm tra mạng hoặc cập nhật server rồi thử lại."; rỗng "Chưa có phiên được ghi nhận." | Bỏ kết quả nếu token đổi |
| MS-113 | Sheet phiên | Liên kết "Tải lại danh sách" | `AccountSessionsSheet.tsx:47` | | như MS-112 | | disabled khi busy | |
| MS-114 | Sheet phiên | Mỗi dòng: "{deviceLabel}" + " · Máy này"; "Ghi nhận: {ngày giờ}", "Hoạt động gần nhất: {ngày giờ}" (vi-VN) | `AccountSessionsSheet.tsx:51-53` | | | | | |
| MS-115 | Sheet phiên | "Đăng xuất phiên này" → xác nhận "Đăng xuất phiên này?" / "{deviceLabel}. Những thiết bị khác vẫn giữ đăng nhập." ["Hủy", "Đăng xuất"]; phiên hiện tại → đóng sheet + `logout()` | `AccountSessionsSheet.tsx:27-43,54` | | `DELETE {P}/auth/me/sessions/:id` (id được encode) | CHAIN (`api:src/routes/index.ts:80`; `mySessions.ts:20-37`): chỉ phiên của mình, audit `AUTH_SESSION_REVOKE`, socket `force_logout` | lỗi "Chưa xác nhận thu hồi. Hãy tải lại trước khi thử tiếp." | |
| MS-116 | (mạng) | Nhãn thiết bị gửi server: "FieldPulse {version} · {android\|ios}" | `src/services/AccountSessions.ts:5` | | header `X-Device-Label` ở login, mobile-identity, sessions | lưu vào `AuthSession.deviceLabel` | | |

### 4K. Cập nhật ứng dụng (`AppUpdateNotice`, toàn cục)

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-117 | Sheet "Cập nhật ứng dụng" | Trạng thái: "Đang kiểm tra bản mới", "Đang tải bản cập nhật", "Bản mới đã sẵn sàng", "Đã kiểm tra xong" ("Chưa có bản cập nhật mới cho phiên bản bạn đang dùng."), "Chưa cập nhật được", "Chưa thể cập nhật tại đây" (bản không hỗ trợ OTA), "Đang mở phiên bản mới"; ghi chú "Giữ đăng nhập và dữ liệu chờ đồng bộ." | `src/components/AppUpdateNotice.tsx:13-21,31-74,99-117` | mọi vai trò | Expo Updates `checkForUpdateAsync`/`fetchUpdateAsync` | — | checking/downloading/ready/current/error/unavailable/installing | Một lần kiểm chung khi bấm liên tục |
| MS-118 | Sheet cập nhật | Tự mở khi có bản đã tải và app active (chỉ 1 lần/lượt); cảnh báo "Bạn đang có ca làm. Cập nhật sẽ khởi động lại giao diện và có thể gián đoạn ngắn; bạn có thể để sau." khi ca `ACTIVE/ON_BREAK/OVERTIME` | `AppUpdateNotice.tsx:41-48,76-84,113` | | | | | Đọc trạng thái ca cục bộ |
| MS-119 | Sheet cập nhật | Nút "Cập nhật ngay" (`Updates.reloadAsync`) / "Để sau" | `AppUpdateNotice.tsx:86-93,114-115` | | | | lỗi → "Chưa cập nhật được" | Không bao giờ tự khởi động lại |
| MS-120 | Sheet cập nhật | Tiến độ "Đã tải {n}%" + thanh progress (a11y `progressbar`) | `AppUpdateNotice.tsx:96-97,105-110` | | | | downloading | |
| MS-121 | Sheet cập nhật | Nút "Thử lại" (lỗi), "Đã hiểu" (xong), "Tiếp tục sử dụng" (đang chạy) | `AppUpdateNotice.tsx:114-115` | | | | | |
| MS-122 | Sheet cập nhật | Khối "Phiên bản đang sử dụng": "Bản cài: …", "Bản cập nhật: … / Bản đi kèm APK", "Ngày bản cập nhật: … / Theo bản cài" (chọn được để sao chép) + 2 đoạn ghi chú phát hành cứng | `src/components/AppReleaseInfo.tsx:7-13` | | | | | Ghi chú phát hành viết cứng trong mã |

### 4L. Cảnh báo hệ thống (pin)

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-123 | Modal (trên Ca làm) | "Cần tắt tiết kiệm pin" — "Để GPS hoạt động liên tục khi tắt màn hình…"; 3 bước; cảnh báo "Nếu bỏ qua, trạng thái có thể hiển thị OFFLINE khi bạn vẫn đang làm việc."; nút "Mở cài đặt Pin" (intent `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` → `IGNORE_BATTERY_OPTIMIZATION_SETTINGS` → cài đặt app), "Bỏ qua, không nhắc lại"; X/nền/back = đóng không nhớ | `src/components/BatteryOptimizationGuard.tsx:15-121`; mount `src/screens/TrackingScreen.tsx:2183` | **chỉ Android**, ca `ACTIVE`, chưa có `battery_opt_prompt_dismissed` | — | — | — | Hoạt ảnh trượt không xét Reduce Motion; không kiểm trạng thái tối ưu pin thật |

### 4M. Developer / chẩn đoán

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-124 | (quyền) | Quyền developer: client chỉ bật khi `isDeveloper === true` **và** username `vongoccuong` **và** role `IT`; làm mới khi mount + foreground; reset đồng bộ khi đăng xuất/đổi token; huỷ mọi request dev | `src/services/DeveloperAccessState.ts:1-23`; `src/hooks/useDeveloperAccess.ts:7-25`; `src/services/TokenStorage.ts:23-30` | developer | `GET {P}/auth/me` (5 s) | CHAIN; cờ `isDeveloper` tính ở `api:src/utils/developerAccess.ts` | lỗi → tắt quyền | RB-379 (danh tính cứng) |
| MS-125 | Modal chẩn đoán | "Thông số & kiểm tra kỹ thuật" / "Dev · Realtime Inspection"; nút làm mới, nút đóng; tự làm mới 60 s; "Đang đọc dữ liệu chẩn đoán..." | `src/components/DiagnosticModal.tsx:39-87,151-175` | developer | đọc cục bộ | — | loading | Trả `null` khi không có quyền |
| MS-126 | Modal chẩn đoán | "1. TRẠNG THÁI HỆ THỐNG HIỆN TẠI": AppState, Policy hiện tại, isSyncing ("TRUE (Đang gửi)"/"FALSE (Rảnh)"), Background Task ("ĐÃ ĐĂNG KÝ"/"CHƯA ĐĂNG KÝ"), "Cũ nhất chờ gửi" | `DiagnosticModal.tsx:180-217` | developer | — | — | | |
| MS-127 | Modal chẩn đoán | "2. SỐ LƯỢNG ĐIỂM TRONG SQLITE": "Chờ gửi (0)", "Đã gửi (1)", "Cách ly (-1)" | `DiagnosticModal.tsx:220-236`; `src/services/DiagnosticHelper.ts:96-112` | developer | — | — | | |
| MS-128 | Modal chẩn đoán | "3. BACKGROUND TASK GẦN NHẤT": thời gian, Nhận/Hợp lệ/Đã ghi, "Điểm bị bỏ gần nhất ({n})" (lý do, giờ, acc) | `DiagnosticModal.tsx:239-259` | developer | — | — | | Tối đa 20 điểm bỏ |
| MS-129 | Modal chẩn đoán | "4. ĐỒNG BỘ GẦN NHẤT (SyncService)": thời gian, Kết quả, "Lỗi: {json}" | `DiagnosticModal.tsx:262-277` | developer | — | — | | |
| MS-130 | Modal chẩn đoán | "5. NHẬT KÝ GẦN NHẤT" — 50 dòng cuối / bộ đệm 200; rỗng "Chưa có log nào được ghi nhận." | `DiagnosticModal.tsx:280-298`; `DiagnosticHelper.ts:6,58-82` | developer | — | — | empty | Chữ chọn được |
| MS-131 | Modal chẩn đoán | Nút "Sao chép / Chia sẻ" → Share báo cáo "=== FIELD PULSE GPS DIAGNOSTIC REPORT ===" (không tọa độ, không log thô) | `DiagnosticModal.tsx:89-133,304-307` | developer | đọc cục bộ + probe thiết bị | — | Alert "Lỗi" "Không thể sao chép: …" | Chặn chia sẻ nếu mất quyền giữa chừng |
| MS-132 | Modal chẩn đoán | Nút "Xóa log" → xác nhận "Xóa nhật ký chẩn đoán" / "Bạn có chắc chắn muốn xóa toàn bộ log chẩn đoán?" ["Hủy","Xóa"] | `DiagnosticModal.tsx:135-149,308-311` | developer | — | — | | Log còn tự xoá khi đăng nhập/đăng xuất |
| MS-133 | Phòng kỹ thuật | "GPS riêng tư: Đang xác minh / Đã dừng trên máy / Theo lịch làm việc"; nút "Dừng GPS và ẩn trên bản đồ" / "Bật lại GPS" / "Đang xác nhận…"; thông điệp kết quả (đã ẩn / đã khởi động lại / bị chặn bởi ca / lỗi GPS / chờ xác nhận server) | `src/components/DeveloperLab.tsx:13-38,58-63`; `src/services/DeveloperGpsPrivacy.ts:15-73` | developer | `GET`/`POST {P}/dev/gps-privacy` `{paused, pausedSince}` | DEV + username (`api:src/routes/dev.ts:14,16`; `developerGpsPrivacy.ts:9-27`): audit `DEV_GPS_PAUSE/RESUME`, phát `user_tracking_privacy` | offline: dừng cục bộ trước, gửi sau | Bật lại có thể khởi động GPS/socket/heartbeat/sync. RB-282-b/c |
| MS-134 | Phòng kỹ thuật | Nút "Xác nhận lại trạng thái GPS" (retryRecovery) | `DeveloperLab.tsx:62` | developer | như MS-133 | | | |
| MS-135 | Phòng kỹ thuật | Thông tin: "Chỉ dành cho vongoccuong · IT…", "Thiết bị: {os} {version}", "Phiên bản cấu hình … · Build Android cấu hình …", "Runtime … · Kênh …", "OTA: …" | `DeveloperLab.tsx:64-69` | developer | | | | |
| MS-136 | Phòng kỹ thuật | Nút "Kiểm tra GPS và quyền chạy nền" | `DeveloperLab.tsx:70`; `src/services/DeveloperTools.ts:35-48`; `src/services/DeveloperDeviceProbe.ts:33-44` | developer | `GET {P}/dev/overview` (kiểm quyền trước) | DEV (`api:src/routes/dev.ts:13`) + role IT (`api:src/controllers/systemOverview.ts:84`) | "Đang kiểm tra…"; lỗi "Không đọc được thông số. Kiểm tra mạng hoặc quyền Dev ở server." | Chỉ đọc quyền, không xin thêm quyền; hàng kết quả "Đo lúc …" |
| MS-137 | Phòng kỹ thuật | Nút "Kiểm tra mạng và Socket" | `DeveloperLab.tsx:70`; `DeveloperDeviceProbe.ts:21-32` | developer | như MS-136 | như MS-136 | | NetInfo + chẩn đoán socket |
| MS-138 | Phòng kỹ thuật | Nút "Kiểm tra hàng đợi và đồng bộ" | `DeveloperLab.tsx:70`; `DeveloperDeviceProbe.ts:45-54` | developer | như MS-136 | | | "Chỉ đọc; không gửi lại, xóa, giải cách ly…" |
| MS-139 | Phòng kỹ thuật | Nút "Đọc thông số server" (uptime, RAM, heap, socket, 5xx, p95 điểm, cron đóng ca) | `DeveloperLab.tsx:70`; `DeveloperTools.ts:49-57` | developer | `GET {P}/dev/overview` (8 s) | như MS-136 | | RB-282-a |
| MS-140 | Phòng kỹ thuật | Nút "Kiểm tra kết nối DB" | `DeveloperLab.tsx:70`; `DeveloperTools.ts:38,56` | developer | `GET {P}/dev/overview?probe=1` | như MS-136 | | 3 lần `SELECT 1` |
| MS-141 | Phòng kỹ thuật | Nút "Đo độ trễ lịch JS" (mẫu timer 100 ms, không mạng) | `DeveloperLab.tsx:70`; `DeveloperTools.ts:25-34` | developer | — | — | | |
| MS-142 | (quyền) | 401/403/404 từ `/dev/*` → tắt quyền developer ngay (ẩn UI) | `DeveloperTools.ts:58-60`; `src/services/DeveloperSnapshots.ts:45-46` | developer | | | | |
| MS-143 | (nền) | Gửi ảnh chụp chẩn đoán thiết bị (`sendDeveloperSnapshot`, tối đa 1 lần/phút) | `src/services/DeveloperSnapshots.ts:14-49` | developer | `POST {P}/dev/snapshots` (5 s) | DEV + `DEV_SNAPSHOTS_ENABLED` + 2 req/phút (`api:src/routes/dev.ts:18-23`) | | **Không có nơi gọi** trong `src` (chỉ test) |
| MS-144 | (backend) | Lịch sử bật/tắt GPS riêng tư của developer | — | developer | (không gọi) `GET {P}/dev/gps-privacy/audit` | DEV + username (`api:src/routes/dev.ts:15`; `developerGpsPrivacy.ts:29-31`) | | RB-266: chưa có UI ở web lẫn mobile |
| MS-145 | (nền) | Sổ tạm dừng GPS cục bộ `dev_gps_privacy_<id>` (cửa sổ dừng, lưu 37 h, cờ `gpsCollectionPaused` trong `user`) chặn thu vị trí | `src/services/DeveloperGpsPrivacyState.ts:1-29`; `src/services/ShiftPrivacy.ts:12,40` | developer | | | | |

### 4N. Lưu trữ & bảo mật phiên (nền)

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-146 | (nền) | Token chỉ ở SecureStore (`AFTER_FIRST_UNLOCK`), di trú token plaintext cũ có xác minh, cờ `auth_session_blocked` giữ qua khởi động lại, tuần tự hoá ghi/xoá, thế hệ phiên | `src/services/TokenStorage.ts:1-103` | | | | thiết bị thiếu SecureStore → không đăng nhập được | |
| MS-147 | (nền) | `safeGetItem` (đọc JSON an toàn, xoá khoá hỏng) | `src/services/SafeStorage.ts:6-24` | | | | | Không được import ở đâu (chỉ nhắc trong comment `StorageMigration.ts:31-33`) |
| MS-148 | (nền) | Bộ đệm log chẩn đoán 200 dòng + tóm tắt task/sync, ghi tuần tự | `src/services/DiagnosticHelper.ts:4-217` | | | | | Nguồn dữ liệu MS-125…MS-131 |

### 4O. Chuyển động, theme & component dùng chung

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-149 | toàn app | Chế độ giảm chuyển động: một truy vấn OS + một listener; **mặc định "giảm" cho tới khi OS trả lời**; cập nhật khi người dùng đổi trong lúc app mở | `src/theme/motion.ts:29-70` | | | | | `useReduceMotion`, `isReduceMotionEnabled`, `getMotionDuration` |
| MS-150 | toàn app | Haptic tập trung (`touch`, `selection`, `action`, `success`, `error`, `warning`, `sheet`) — **tắt khi Reduce Motion** | `src/utils/haptics.ts:8-77` | | | | | Login bỏ qua helper (MS-075) |
| MS-151 | toàn app | `AnimatedButton`: nhấn co 0.96 (spring), tắt khi Reduce Motion/disabled; disabled mờ 0.7 | `src/components/AnimatedButton.tsx:25-78` | | | | | |
| MS-152 | toàn app | `ScreenReveal`: hiện 10 px / 380 ms mỗi lần focus, trễ tuỳ chọn; dừng khi blur | `src/components/ui/ScreenReveal.tsx:7-18` | | | | | |
| MS-153 | Home/Ca làm | `PulseOrbit`: ghim vị trí nổi 3 px (chu kỳ 14 s), dừng khi mất focus/nền/Reduce Motion/muted; ẩn a11y | `src/components/ui/PulseOrbit.tsx:8-36` | | | | | Không phản ánh GPS thật |
| MS-154 | Ca làm | Hook `useVisualMotion` = focused && active && !reduceMotion | `src/hooks/useVisualMotion.ts:7-15` | | | | | |
| MS-155 | toàn app | `Sheet`: kéo xuống > 120 px hoặc vy > 0.6 để đóng, chạm nền đóng, nút "Đóng bảng chi tiết", cao tối đa 88 %, thời lượng 0 khi Reduce Motion | `src/components/ui/Sheet.tsx:32-163` | | | | | Dùng cho đổi mật khẩu, phiên, cập nhật |
| MS-156 | — | `Toast` (success/warning/danger/info, tự ẩn 3 s) | `src/components/ui/Toast.tsx:25-…` | | | | | Không được import ở đâu |
| MS-157 | Danh sách khác | `Skeleton` (rect/circle/text, shimmer lặp; tĩnh khi Reduce Motion) | `src/components/ui/Skeleton.tsx:14-88` | | | | loading | |
| MS-158 | toàn app | Token thiết kế (bảng màu tối, layout, `motionSpec`), theme `typography/spacing/radius/shadows`; bảng màu sáng giữ để tương thích; `useAppTheme`/`getTheme` không dùng | `src/theme/designTokens.ts:1-20`; `src/theme/index.ts:1-47`; `src/theme/colors.ts:4-68`; `src/theme.ts:1-3` | | | | | |
| MS-159 | Màn stack | `FieldHeader`: nút "Quay lại" 48 px, tiêu đề + phụ đề 1 dòng, hành động phải | `src/components/FieldHeader.tsx:13-53` | | | | | Dùng ở CheckinHistory/Report/Staff/TaskDetail |
| MS-160 | toàn app | `FieldButton` (primary/secondary/success/danger/warning/outline/ghost; md/lg/xl; loading + `loadingText`) | `src/components/FieldButton.tsx:33-…` | | | | loading/disabled | |
| MS-161 | toàn app | `FieldEmptyState` (icon, tiêu đề, mô tả, hành động), `FieldStatusBadge` (success/warning/danger/info/neutral, prop `pulse` không dùng) | `src/components/FieldEmptyState.tsx:12-26`; `src/components/FieldStatusBadge.tsx:14-71` | | | | empty | |
| MS-162 | Login/Home | `FieldPulseLogo` (chữ F trong ghim vị trí, ẩn a11y) | `src/components/FieldPulseLogo.tsx:5-10` | | | | | |
| MS-163 | Nghỉ phép | `DatePickerModal` "Chọn ngày": ‹ › "Tháng {M}, {YYYY}", hàng "T2…CN", khoá ngày trước `minDate` | `src/components/DatePickerModal.tsx:15-113` | | | | | Tính ngày theo **múi giờ máy**, không cố định VN |
| MS-164 | — | `VietnamClock` (đồng hồ giờ VN cập nhật mỗi giây) | `src/components/VietnamClock.tsx:6-52` | | | | | Không được import ở đâu |
| MS-165 | — | `FieldCard`, barrel `src/components/ui/index.ts`; `ui/Card`, `ui/Button` (variant, haptic, co 0.96) | `src/components/FieldCard.tsx:12-42`; `src/components/ui/index.ts:1-5`; `src/components/ui/Card.tsx:26-…`; `src/components/ui/Button.tsx:38-…` | | | | | `FieldCard` và barrel không được import; `ui/Button` dùng ở Login/Profile/Leave/Report |
| MS-166 | (không có lối vào) | `SupportModal` "Hỗ trợ & Báo lỗi": "THÔNG TIN HỆ THỐNG GỬI KÈM" (Người báo cáo, Hệ điều hành, Kênh cập nhật, Mã phiên bản (OTA)), ô "Mô tả chi tiết vấn đề / Góp ý", nút "GỬI BÁO CÁO" | `src/screens/SupportModal.tsx:15-115` | | **không gọi API** — `setTimeout` 1,2 s giả lập rồi Alert "Thành công 🎉" | — | lỗi rỗng "Vui lòng mô tả lỗi hoặc góp ý của bạn trước khi gửi." | Không được import ở đâu; nếu bật lại sẽ báo gửi thành công giả |

### 4P. Cấu hình native & quyền hệ điều hành

| ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States | Notes |
|---|---|---|---|---|---|---|---|---|
| MS-167 | (OS) | Quyền Android: `ACCESS_COARSE/FINE/BACKGROUND_LOCATION`, `FOREGROUND_SERVICE(_LOCATION)`, `CAMERA`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`; iOS `UIBackgroundModes: location, fetch` | `app.config.js:12-17,30-39` | | | | | |
| MS-168 | (OS) | Lời xin quyền: vị trí khi dùng "Cho phép ứng dụng sử dụng vị trí của bạn khi đang mở app.", luôn "…vị trí nền để ghi nhận lộ trình khi màn hình khóa.", cả hai "…để chấm công và ghi nhận lộ trình di chuyển."; camera "…chụp ảnh xác thực khi check-in."; ảnh "Cho phép ứng dụng truy cập thư viện ảnh." | `app.config.js:48-69` | | | | | Bật background location + foreground service Android |
| MS-169 | (native Android) | Plugin hạn riêng tư GPS: yêu cầu vị trí tự hết hạn ở 11:30 / 17:30 giờ VN (khung 07:30-11:30, 13:00-17:30); task khôi phục sau hạn → dừng cập nhật + foreground service; build lỗi nếu mã expo-location đổi | `plugins/withGpsPrivacyDeadline.js:5-55`; `app.config.js:46` | | | | | Chỉ Android; iOS không có hạn native |
| MS-170 | (OTA) | Cập nhật OTA `updates.url`, `runtimeVersion.policy: appVersion`; version "1.0.5", `versionCode` 9; channel `preview`/`development`/`production` (`eas.json`) | `app.config.js:5,21,72-77` | | | | | `package.json` 1.0.0; DESIGN.md ghi 1.0.2 |
| MS-171 | (cấu hình) | Google Sign-In plugin + `google-services.json`; Firebase env `EXPO_PUBLIC_FIREBASE_API_KEY/PROJECT_ID/APP_ID`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`; thiếu → "Đăng nhập mới chưa được cấu hình trên bản cài này." | `app.config.js:22,45`; `MobileIdentity.ts:14-26,53-54` | | | | | Firebase dùng `inMemoryPersistence` (phiên app nằm ở SecureStore) |
| MS-172 | (cấu hình) | Plugin `expo-notifications`: icon thông báo, màu `#FF986A`, kênh mặc định `default` | `app.config.js:47` | | | | | |
| MS-173 | (cấu hình) | Khoá dọc, hỗ trợ tablet iOS, tắt predictive back Android, `userInterfaceStyle: "light"`, icon thích ứng nền `#0E1119` | `app.config.js:6,9-11,23-29` | | | | | |

---

## 5. Forms & validation

| Form | Trường | Bắt buộc / định dạng (client) | Thông báo client | Lỗi server hiển thị | Tác dụng khi gửi |
|---|---|---|---|---|---|
| Đăng nhập (`LoginScreen` + `LoginCard`) | Tài khoản, Mật khẩu, Duy trì đăng nhập | cả hai bắt buộc; `@` → luồng email | "Vui lòng nhập đầy đủ thông tin." | ánh xạ theo mã (MS-064) hoặc `identityError` (MS-067) | lưu token SecureStore, `user`, `remember_me`; socket; chuyển `MainTabs` |
| Đăng ký (`RegistrationPanel`) | Họ và tên (≤ 100, maxLength 100), Email (maxLength 254), Mật khẩu (≥ 8), Nhập lại | họ tên + email bắt buộc; mật khẩu ≥ 8 và khớp | "Kiểm tra thông tin" / "Nhập họ tên (tối đa 100 ký tự) và email."; "Kiểm tra mật khẩu" / "Dùng ít nhất 8 ký tự và nhập lại mật khẩu giống nhau." | Firebase: "Email đã đăng ký…", "Email chưa đúng định dạng.", "Mật khẩu chưa đủ mạnh…", "Bạn thao tác quá nhiều lần…", "Không có kết nối…", "Phương thức đăng nhập này chưa được bật. Vui lòng liên hệ IT." (`MobileIdentity.ts:67-79`) | tạo tài khoản Firebase + gửi email xác minh; **chưa** tạo user backend |
| Đồng ý điều khoản (`TermsGate`) | ô chọn đồng ý | bắt buộc tích | nút disabled | "Chưa lưu được xác nhận…" | ghi biên nhận server (audit `MOBILE_TERMS_ACCEPTED`) + cache máy |
| Đổi mật khẩu (sheet Profile) | Mật khẩu hiện tại, mới, nhập lại | đủ 3; mới = nhập lại; mới ≥ 8 | "Vui lòng nhập đầy đủ thông tin"; "Mật khẩu mới không khớp"; "Mật khẩu mới phải có ít nhất 8 ký tự" (haptic cảnh báo) | `error` server: "Mật khẩu hiện tại không đúng", "Mật khẩu mới phải khác mật khẩu hiện tại", "Vượt quá số lần thử. Vui lòng thử lại sau 10 phút." hoặc "Không thể đổi mật khẩu" | đổi mật khẩu; xoá ô; không đăng xuất phiên khác |
| Cập nhật hồ sơ (`EditProfileModal`) | Họ và tên, Email, Số điện thoại, Ảnh đại diện | không kiểm | — | "fullName tối đa 100 ký tự", "phone tối đa 100 ký tự", lỗi tải ảnh ("No image provided", "Invalid file type", mã lỗi) | PUT hồ sơ → ghi `user` → upload ảnh → `reloadProfile` |
| Hỗ trợ (`SupportModal`, mã chết) | Mô tả | bắt buộc | "Vui lòng mô tả lỗi hoặc góp ý của bạn trước khi gửi." | — | giả lập, không gửi |

---

## 6. Lists

| Danh sách | Cột / nội dung | Sắp xếp | Lọc/tìm | Phân trang | Hành động dòng | Rỗng |
|---|---|---|---|---|---|---|
| Phiên đăng nhập (MS-112…115) | deviceLabel (+ "· Máy này"), Ghi nhận, Hoạt động gần nhất | `createdAt` giảm dần (server) | — | tối đa 50 (server) | "Đăng xuất phiên này" | "Chưa có phiên được ghi nhận." |
| Ngày nghỉ đã chọn (MS-108) | ngày, ghi chú, người đặt, ngày tạo | ngày tăng dần (server) | theo tháng | — | — (chỉ xem) | ẩn khối |
| Chủ nhật nghỉ / bù tự động (MS-109) | ngày, nhãn "Chủ nhật" | ngày tăng | theo tháng | — | — | ẩn khối (không có câu rỗng) |
| Mục điều khoản (MS-050) | tiêu đề, nội dung | thứ tự server | — | — | — | — |
| Nhật ký chẩn đoán (MS-130) | dòng `[giờ] nội dung` | thời gian | — | 50 dòng cuối | chọn chữ | "Chưa có log nào được ghi nhận." |
| Kết quả probe developer (MS-136…141) | nhãn / giá trị | cố định | — | — | — | — |
| Điểm bị bỏ (MS-128) | lý do, giờ, độ chính xác | thứ tự ghi | — | ≤ 20 | — | ẩn |

---

## 7. Sheets / modals / alerts / toasts

| Loại | Trigger | Nội dung / hành động | Xác nhận phá huỷ |
|---|---|---|---|
| Alert "Lưu ý hệ thống" | boot có `background_migration_error` | thông báo bỏ lỡ điểm nền | — |
| Alert "Cảnh báo bảo mật" | boot + 500 ms, phát hiện root/jailbreak | khuyến nghị dùng thiết bị nguyên bản | — |
| Màn "Khởi tạo ứng dụng thất bại" | migration lỗi | "Thử lại" | — |
| Cổng điều khoản (toàn màn) | vào `MainTabs` chưa có biên nhận | đồng ý / thử tải lại / đăng xuất | "Không đồng ý · Đăng xuất" không hỏi lại |
| Modal Đăng ký | Login | form → trạng thái đã gửi | — |
| Alert đăng nhập | lỗi: "Lỗi", "Đăng nhập thất bại", "Đăng nhập Google", "Đã gửi email", "Xác minh email" | | — |
| Sheet "Đổi mật khẩu" | Profile | 3 ô + "CẬP NHẬT MẬT KHẨU" | — |
| Modal "Cập nhật hồ sơ" | Profile | form + ảnh + "LƯU THAY ĐỔI" | — |
| Modal "Ngày nghỉ" (pageSheet) | Profile (EXEMPT) | chỉ xem | — |
| Sheet "Thiết bị & phiên đăng nhập" | Profile | danh sách + thu hồi | Alert "Đăng xuất phiên này?" |
| Alert "Đăng xuất" | Profile | "Bạn có chắc chắn muốn đăng xuất?" | có |
| Alert "Phiên hiện tại đã bị khóa" / "Đã đăng xuất trên máy" | sau logout | cảnh báo xoá token / thu hồi server chưa xác nhận | — |
| Sheet "Cập nhật ứng dụng" | Profile hoặc tự bật | trạng thái + "Cập nhật ngay"/"Để sau"/"Thử lại"/"Đã hiểu"/"Tiếp tục sử dụng" | "Cập nhật ngay" cảnh báo khi đang có ca |
| Modal "Cần tắt tiết kiệm pin" | Ca làm Android, ca ACTIVE | "Mở cài đặt Pin" / "Bỏ qua, không nhắc lại" | — |
| Modal chẩn đoán (+ Phòng kỹ thuật) | Profile / Ca làm (developer) | thẻ 1–5, probe, GPS riêng tư, Chia sẻ, Xóa log | Alert "Xóa nhật ký chẩn đoán" |
| Thông báo cục bộ "Tiếp tục làm việc chiều" | 13:00/13:05/13:10 | chạm → Ca làm | — |
| Toast | — | component có, không dùng | — |
| Modal "Hỗ trợ & Báo lỗi" | không có lối vào | giả lập gửi | — |
| `DatePickerModal` "Chọn ngày" | Nghỉ phép | chọn ngày | — |

---

## 8. Camera / ảnh / upload / download / share

| Hành động | Nguồn | Định dạng / giới hạn | Đích |
|---|---|---|---|
| Chọn ảnh đại diện (MS-101/102) | Thư viện ảnh (`expo-image-picker`, cắt 1:1, quality 0.8) | multipart field `avatar`, gửi `image/jpeg`; server ≤ 5 MB, `image/*`, đuôi `.jpg/.jpeg/.png/.webp` (khác → `.jpg`), tên `<userId>-avatar.<ext>` | `POST {P}/auth/me/avatar` → storage (`api:src/routes/index.ts:35-56`) |
| Chia sẻ báo cáo chẩn đoán (MS-131) | đọc cục bộ | văn bản thuần, tiêu đề "FieldPulse GPS Diagnostic"; loại bỏ toạ độ, log thô, thông tin đăng nhập, Wi-Fi | `Share.share` của OS |
| Sao chép thông tin phiên bản (MS-122) | `AppReleaseInfo` | chữ `selectable` | clipboard OS |
| Không có download / in / export khác trong mảng này. Camera check-in thuộc mảng Ca làm. | | | |

---

## 9. Role view

| Vai trò | Thấy / làm được (FE) | Backend cho phép | Lệch FE ↔ BE |
|---|---|---|---|
| EMPLOYEE (USER, gồm tài khoản tự đăng ký) | Login (username/mã NV/email/Google), điều khoản, 4 tab (Trang chủ, Ca làm, Công việc, Cá nhân), toàn bộ Profile trừ "Phòng kỹ thuật"; EXEMPT thấy "Giờ làm việc" + "Ngày nghỉ" | CHAIN cho `/auth/*`, `/exempt-days/my`, `/payroll/my-*` | — |
| MANAGER | Tab "Giám sát" thay "Trang chủ"; Profile đầy đủ; **không** có lối vào Xin phép / Báo cáo / Nhân sự (MS-034); nhãn vai trò hiện "Nhân viên" (MS-077) | đầy đủ endpoint tự thân + endpoint quản lý theo phạm vi | FE ẩn luồng nghỉ phép/báo cáo mà BE cho phép |
| ADMIN | như MANAGER | như MANAGER + rộng hơn | như MANAGER |
| SUPER_ADMIN | như EMPLOYEE + lối tắt "Nhân sự"; **không** có "Giám sát" | mọi quyền | FE không coi là quản lý |
| ACCOUNTANT | như EMPLOYEE + lối tắt "Nhân sự" | theo RBAC | mobile không chặn đăng nhập |
| IT | như EMPLOYEE + "Nhân sự"; được bắt đầu ca ngoài 07:30-08:15 | IT vượt `requirePermission` (`api:src/services/AuthorizationService.ts:44`) | — |
| developer (IT + `vongoccuong` + `DEV_TOOLS_ENABLED` + `DEV_USER_IDS`) | + "DÀNH RIÊNG CHO IT › Phòng kỹ thuật", dòng OTA, modal chẩn đoán, GPS riêng tư, probe | DEV routes | client kiểm username/role cứng giống server |
| Chưa đăng nhập | Login, Đăng ký, Google | `/auth/login`, `/auth/mobile-identity` | — |

---

## 10. Hidden / conditional / legacy

| Mục | Vị trí | Trạng thái |
|---|---|---|
| `App.backup.tsx`, `index.backup.ts`, `AppNavigator.backup.tsx` | gốc, `src/navigation` | legacy, không import (MS-035) |
| `SupportModal` | `src/screens/SupportModal.tsx` | không import; gửi giả lập (MS-166) |
| `VietnamClock`, `FieldCard`, `ui/Toast`, `ui/index.ts`, `SafeStorage`, `useAppTheme`, `getTheme` | xem MS-147, 156, 158, 164, 165 | không dùng |
| `ParticleNetwork` | `src/components/login/ParticleNetwork.tsx` | không vẽ gì, chỉ hẹn giờ điều hướng sau thành công |
| `LoginHeader` style `brandGlyph`, `edition` | `LoginHeader.tsx:15-16` | style thừa |
| `ExemptDaysModal` style lưới ngày/form/xoá | `ExemptDaysModal.tsx:402-488` | còn sót sau khi đóng chọn ngày |
| `ProfileScreen` style `modalOverlay`, `saveBtn`… và import `Modal`, `LinearGradient`, `X`, `Save` | `ProfileScreen.tsx:7-12,425-434` | thừa |
| `sendDeveloperSnapshot` | `DeveloperSnapshots.ts:14` | không có nơi gọi (MS-143) |
| Route `CheckinHistory` | `AppNavigator.tsx:270` | không có lối vào (MS-033) |
| `FieldStatusBadge.pulse` | `FieldStatusBadge.tsx:11` | prop không dùng |
| `config.json` | gốc mobile | cấu hình sinh cũ (UTF-16, version 1.0.0, projectId khác) |
| Điều kiện env: `EXPO_PUBLIC_API_URL` (App không fallback), Firebase/Google env, `DEV_TOOLS_ENABLED`, `DEV_USER_IDS`, `DEV_SNAPSHOTS_ENABLED`, `AUTH_SESSIONS_ENABLED`, `SELF_REGISTRATION_*` | | bật/tắt tính năng theo môi trường |
| Platform: `BatteryOptimizationGuard`, kênh thông báo, plugin hạn riêng tư = Android; jailbreak/sandbox = iOS; push bỏ qua web | | |
| `__DEV__`: log PERF, `prefetchUpdate` không chạy | `App`, `AppNavigator`, `LoginScreen`, `UpdateService` | |

---

## 11. Business-logic touchpoints (không đổi khi redesign)

1. **Khung riêng tư GPS giờ VN (UTC+7)**: được thu 07:30–11:30 và 13:00–17:30 (`src/utils/trackingPolicy.ts:12-31`); native Android tự hết hạn 11:30/17:30 (`plugins/withGpsPrivacyDeadline.js:14-24`); ≥ 11:30 → `ON_BREAK`, ≥ 17:30 → `ENDED` (`ShiftPrivacy.ts:32-46`); buổi chiều phải xác nhận lại (`ShiftPrivacy.ts:15-18,21-31`); nhắc 13:00/13:05/13:10 (MS-047).
2. **Cổng điều khoản**: phiên bản `2026-10-25.1` phải trùng client/server; chỉ biên nhận server mở khoá; cache chỉ dùng khi lỗi mạng/≥ 500; khi khoá thì dừng GPS/sync/socket/heartbeat.
3. **Deep link**: chỉ mở khi `data.userId` = user hiện tại và token chưa đổi; `slipId` phải là UUID.
4. **Phiên**: token chỉ ở SecureStore; chặn phiên đồng bộ trước mọi I/O khi đăng xuất; đăng xuất **giữ** hàng đợi SQLite; interceptor bỏ qua 401 không phải JSON (captive portal); `remember_me`.
5. **Developer**: 3 điều kiện client (`isDeveloper===true`, `vongoccuong`, `IT`) + server đọc DB mới; mọi lỗi 401/403/404 tắt quyền.
6. **Cập nhật**: không bao giờ tự reload; cảnh báo khi đang có ca; kiểm nền tối đa 1 lần/giờ.
7. **Nhãn "MỚI"**: id phiếu mới nhất ≠ `last_seen_payroll_slip_id` / `last_seen_salary_slip_id`.
8. **Ngày nghỉ EXEMPT**: quy tắc + công chuẩn + danh sách Chủ nhật lấy từ server (`rule`, `standardWorkDays`, `fallbackDays`); client không tự tính. Tháng mặc định tính theo UTC+7 (`ExemptDaysModal.tsx:19-25`).
9. **Thời gian chờ mạng**: login 60 s + cảnh báo 5 s; mobile-identity 90 s; terms 20 s; mật khẩu 15 s; phiên 10 s; logout server 5 s; push 8 s/2 s; ping 60 s.
10. **Mật khẩu / đăng ký**: ≥ 8 ký tự; họ tên ≤ 100.
11. **Chọn vai trò tab**: chỉ `MANAGER`/`ADMIN` → "Giám sát".
12. **Chuyển động**: mặc định giảm chuyển động khi chưa biết; haptic gắn với Reduce Motion; không animation nào chặn chấm công/GPS/sync.

---

## 12. CLARIFY list

| # | Câu hỏi | Liên quan |
|---|---|---|
| C1 | RB-299/RB-368: mount `GET/POST /auth/terms*` ở backend **trước** khi phát hành bản mobile có `TermsGate`, hay để mobile coi 404 là "chưa có điều khoản" (fail-open)? Hiện tại mọi người dùng chưa có cache bị khoá và GPS bị dừng. | MS-049, MS-052, MS-055 |
| C2 | "Duy trì đăng nhập" bỏ chọn có phải đăng xuất khi mở lại app không? Hiện `App.tsx` vào thẳng `MainTabs` khi còn token. | MS-057, MS-061 |
| C3 | MANAGER/ADMIN (chỉ dùng mobile theo quyết định #1) có cần Xin phép / Báo cáo / Nhân sự / Lịch sử check-in không? SUPER_ADMIN có cần tab "Giám sát"? | MS-022, MS-026, MS-034 |
| C4 | Nhãn vai trò Profile: hiển thị theo bảng nào cho EMPLOYEE/MANAGER/ADMIN/SUPER_ADMIN/ACCOUNTANT/IT? | MS-077 |
| C5 | Lịch sử check-in (`CheckinHistory`) đặt lối vào ở đâu (M-HIST từ Ca làm, Home hay Profile)? | MS-033 |
| C6 | "Thông báo đẩy: Bật" và "Quyền riêng tư" nên phản ánh trạng thái thật/mở cài đặt, hay giữ thông tin tĩnh? | MS-091, MS-092 |
| C7 | Chế độ thường hiển thị cứng "Rạch Giá - An Giang", "Thứ 2 - Thứ 6", "08:00 - 17:30" trong khi chính sách GPS là 07:30–17:30 và có làm thứ 7 (công chuẩn = ngày − 4): nguồn đúng là gì? | MS-089 |
| C8 | `SupportModal` có được đưa vào sản phẩm không? Nếu có cần endpoint thật (hiện giả lập). | MS-166 |
| C9 | `sendDeveloperSnapshot` không có nơi gọi: bỏ cố ý hay quên nối? | MS-143 |
| C10 | Lịch sử GPS riêng tư developer (`/dev/gps-privacy/audit`) có cần hiển thị trong Phòng kỹ thuật? (RB-266/RB-379) | MS-144 |
| C11 | Haptic bị tắt theo Reduce Motion (OS không coi rung là chuyển động) — có đúng ý? Login gọi haptic trực tiếp không theo quy tắc này. | MS-075, MS-150 |
| C12 | `userInterfaceStyle: "light"` + `StatusBar style="auto"` trong khi giao diện tối: thanh trạng thái có thể chữ tối trên nền tối. Có đổi sang `dark`/`light` cố định không? | MS-017, MS-173 |
| C13 | Khi `AUTH_SESSIONS_ENABLED` ≠ true, mỗi lần đăng xuất đều hiện "Đã đăng xuất trên máy" và sheet phiên báo lỗi. Biến này đã bật ở production chưa? | MS-097, MS-112 |
| C14 | Kiểm tra root dùng `require('expo-file-system').getInfoAsync` (API cũ). Trên SDK 57 có còn phát hiện được không, hay luôn trả "an toàn"? | MS-009 |
| C15 | iOS không có hạn riêng tư native (plugin chỉ Android). Có chấp nhận chỉ dựa vào JS trên iOS? | MS-169 |
| C16 | Phiên bản: `app.config.js` 1.0.5 / versionCode 9, `package.json` 1.0.0, DESIGN.md 1.0.2; ghi chú phát hành trong `AppReleaseInfo` viết cứng — ai cập nhật? | MS-093, MS-122, MS-170 |
| C17 | `PUT /auth/me` cho đổi email không kiểm định dạng/trùng và cho ghi `avatarUrl` tuỳ ý: có cần chặn? (bảo mật, ngoài redesign) | MS-100, MS-102 |
| C18 | `EditProfileModal` ghi đè `role` bằng cột thô `User.role` và `isDeveloper:false` — có nên chỉ gộp các trường hồ sơ? | MS-104 |
| C19 | Server chỉ giữ 1 push token/user: nhân viên dùng 2 máy chỉ máy cuối nhận thông báo — có đúng ý? | MS-036 |
| C20 | `App.tsx` dùng `EXPO_PUBLIC_API_URL` không fallback (service khác có fallback) — nếu thiếu env thì bỏ qua kiểm token/ping. Cố ý? | MS-008, MS-012 |
| C21 | Modal Ngày nghỉ: không giới hạn tháng, không có câu rỗng khi tháng không có ngày nghỉ — có cần? | MS-106, MS-110 |
| C22 | Hai hằng số chiều cao tab (72 vs 76 trên Android) — lấy cái nào? | MS-029 |
| C23 | "Gửi lại email xác minh" ở Login chỉ hoạt động sau một lần đăng nhập email chưa xác minh trong cùng phiên app — có cần luồng nhập email riêng? | MS-070 |
| C24 | RB-304: đổi mật khẩu không thu hồi phiên khác — có thu hồi không? | MS-082 |

---

## 13. Test coverage (`apps/mobile/tests`, `apps/api-server/tests`)

| File | Khẳng định chính | Dòng liên quan |
|---|---|---|
| `terms-consent.test.cjs` | `hasTermsReceipt` từ chối sai user/ngày; `loadTerms` không ghi cache khi chưa đồng ý, từ chối 403; `acceptTerms` từ chối biên nhận sai user; render `TermsGate`: chưa tích không POST, đổi tài khoản giữa chừng không mở khoá | MS-049…056 |
| `push-notifications.test.cjs` | không hỏi quyền khi denied/không yêu cầu; hỏi 1 lần; DELETE khi logout dùng token cũ; đổi token giữa chừng → POST rồi DELETE; `notificationDestination` (sai user, type lạ, SALARY_SLIP detail, PAYROLL slipId sai → list) | MS-036…045 |
| `token-session-hardening.test.cjs` | SecureStore only, chặn đồng bộ, xoá lỗi giữ cờ chặn, di trú legacy, ghi chồng; Login yêu cầu `setAuthToken === true`; `blockAuthSession` trước `removeAuthToken`; không log toạ độ/lỗi HTTP thô | MS-062, MS-066, MS-097, MS-146 |
| `account-sessions.test.cjs` | header Authorization + X-Device-Label; đổi token → từ chối; id được encode; `revokeCurrentServerSession` 401 = ok, 503 = false; SyncService có thông báo | MS-097, MS-112…116 |
| `developer-access.test.ts` | logout huỷ request + ẩn UI đồng bộ; phản hồi muộn không khôi phục quyền; chỉ `true` boolean và đúng tài khoản IT | MS-124 |
| `developer-tools.test.ts` | người thường không gọi mạng; trường tổng hợp; `?probe=1`; JS probe không mạng; kiểm quyền server trước probe cục bộ; từ chối → đóng quyền | MS-136…142 |
| `developer-device-probe.test.cjs` | các hàng GPS/mạng/sync (quyền, ON_BREAK, lỗi 409…) | MS-136…138 |
| `developer-gps-privacy.test.cjs` | dừng offline phải ghi trước khi bật lại; bật lại khởi động GPS + sync không cần màn Ca làm; poll không đổi không khởi động lại | MS-133, MS-134, MS-145 |
| `developer-snapshots.test.ts` | người thường không gửi; throttle 1/phút; logout chặn gửi; server từ chối ẩn quyền | MS-143 (hàm chưa được gọi) |
| `diagnostic-report.test.cjs` | logout khi đang lập báo cáo chặn chia sẻ | MS-131 |
| `diagnostic-concurrency.test.cjs` | ghi đồng thời không mất dữ liệu | MS-148 |
| `diagnostic-counts.test.ts` | giữ bộ đệm chi tiết; đếm đủ lý do bỏ | MS-127, MS-128 |
| `update-notice-ui.test.cjs` | bấm 2 lần dùng chung 1 lần kiểm; câu "Chưa có bản cập nhật mới…"; không lộ chữ native/APK/runtime; cảnh báo có ca; "Để sau" không mở lại khi foreground; reload lỗi → "Chưa cập nhật được"; tiến độ 50 %; tải xong không tự reload; offline → "Thử lại" | MS-094, MS-117…122 |
| `update-service.test.cjs` | throttle tự động; lỗi cho thử lại; gọi chồng dùng chung | MS-011 |
| `mobile-identity.test.ts` (mobile) + `api:tests/mobile-identity.test.ts` | huỷ Google không đổi token; email chưa xác minh không tới backend; lỗi server hiển thị, lỗi SDK ẩn; (BE) cổng env, 409, tạo EMPLOYEE | MS-067, MS-068, MS-071 |
| `mobile-presentation.test.cjs` | render `LoginHeader` (và Home/Tracking) không có chữ chẩn đoán | MS-058 |
| `motion-preference.test.cjs` | 1 truy vấn + 1 listener cho 50 consumer; mặc định giảm; cập nhật realtime; `getMotionDuration` | MS-149 |
| `mobile-motion.test.cjs` | `ScreenReveal`, `PulseOrbit` dừng khi blur/unmount, Reduce Motion bỏ stagger | MS-152, MS-153 |
| `mobile-design.test.ts` | DESIGN.md = `palette`; 9 cặp tương phản ≥ 4.5 | MS-158 |
| `shift-privacy.test.cjs` | IT cũng không thu trước khung; dừng dev không đổi công; 13:00 không tự bật GPS; cờ ACTIVE cũ không đủ | MS-046, MS-145 |
| `native-privacy-deadline.test.cjs` | patch idempotent; lỗi khi upstream đổi | MS-169 |
| `socket-lifecycle.test.cjs` | khởi động đồng thời dùng chung; logout huỷ đọc credential | MS-016, MS-031 |
| `background-gps-reliability.test.cjs`, `background-service-lifecycle.test.cjs` | dùng `ensureMigrated` trong task nền | MS-001, MS-004 |
| `tracking-foreground-recovery.test.cjs`, `shift-lifecycle-mobile.test.ts` | khôi phục ca khi foreground | MS-030 |
| `gap004-retention-and-retry.test.ts` | dọn dữ liệu cũ | MS-006 |
| `api:tests/terms.test.ts` | controller điều khoản (route chưa mount) | MS-049, MS-052 |
| `api:tests/auth-sessions.test.cjs`, `push-token-ownership.test.ts`, `dev-routes.test.ts`, `dev-access.test.ts`, `dev-auth-payload.test.ts`, `developer-gps-privacy.test.ts`, `dev-snapshot-schema.test.ts` | phiên, quyền sở hữu push token, route/payload developer | MS-036, MS-112…115, MS-124…143 |

**Chưa có test**: `App.tsx` (boot, lỗi migration, kiểm token, cảnh báo root, ping); `AppNavigator` (chọn tab theo vai trò, khôi phục ca, route mồ côi); `LoginScreen`/`LoginCard` (validation, ánh xạ lỗi, remember-me, cảnh báo chậm); `RegistrationPanel` UI; `ProfileScreen` (nhãn vai trò, MỚI, đổi mật khẩu, đăng xuất); `EditProfileModal`; `ExemptDaysModal`; `AccountSessionsSheet` UI; `BatteryOptimizationGuard`; `SecurityService`; `StorageMigration` (đơn vị); `ShiftPrivacyBridge` (lịch thông báo); `PushNotificationsBridge` (cold start); `DiagnosticModal`/`DeveloperLab` render; `Sheet`, `AnimatedButton`, `haptics`; interceptor 401/captive portal; HTTP test cho `/auth/me`, `/auth/password/change`, `/auth/me/avatar`, `/exempt-days/my`, `/auth/terms*` (chưa mount).
