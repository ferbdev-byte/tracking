# MOBILE + DASHBOARD UPGRADE REPORT

## 1. DISCOVERY

### Current Architecture
Hệ thống hiện tại gồm monorepo:
- `apps/api-server`: Node.js / Express / TypeScript / Prisma ORM / PostgreSQL / Socket.IO.
- `apps/web-admin`: Next.js 16 (Turbopack, App Router) / Tailwind CSS / React-Leaflet / Socket.IO Client.
- `apps/mobile`: React Native 0.86 / Expo SDK 57 / SQLite (`expo-sqlite`) / `@react-navigation`.
- `packages/shared-types`: Thư viện dùng chung chứa types và status threshold calculations.

### Existing Role Model
- Bảng `User`: Lưu `role` dạng `String` (legacy default `"USER"`, hỗ trợ `"ADMIN"`, `"MANAGER"`, `"USER"`/`"STAFF"`).
- Bảng `Role` & `RolePermission`: Mô hình RBAC quan hệ thực tế gồm các role `ADMIN`, `MANAGER`, `EMPLOYEE`.
- Phân quyền động qua `AuthorizationService` và middleware `loadAuthContext`, `requirePermission`.
- Quản lý phạm vi (Scope):
  - `ADMIN`: Toàn bộ organization (`organizationId`).
  - `MANAGER`: Phạm vi phân công qua bảng `ManagerAssignment` (`departmentId` hoặc `teamId`).
  - `STAFF`: Phạm vi cá nhân (`userId: user.id`).

### Existing Location Model
- Bảng `Location`: `id`, `userId`, `organizationId`, `taskId`, `latitude`, `longitude`, `accuracy`, `speed`, `heading`, `deviceTime`, `serverTime`. Có index `[userId, deviceTime]` và `[organizationId]`.
- Lưu trữ lịch sử toàn bộ điểm GPS gửi từ thiết bị (không chỉ điểm hiện tại).

### Existing Attendance Model
- Bảng `Attendance`: `userId`, `organizationId`, `startTime`, `startLatitude`, `startLongitude`, `startAccuracy`, `endTime`, `endLatitude`, `endLongitude`, `endAccuracy`, `serverTimestamp`.
- Bảng `Checkin`: `userId`, `organizationId`, `latitude`, `longitude`, `accuracy`, `deviceTime`, `imageUrl`, `syncStatus`.

---

## 2. ROOT CAUSE — DASHBOARD SHRINK

### Reproduction
Khi khởi động ứng dụng Web Dashboard, container bản đồ Leaflet có kích thước bị co rút, diện tích hiển thị bị thu nhỏ lại hoặc bị ép layout trong flex container trên một số viewport desktop.

### Root Cause
1. **Trì hoãn tải CSS Leaflet (Late CSS Evaluation)**: File `leaflet.css` trước đây chỉ được import động bên trong component `Map.tsx`. Khi component này mount trễ (dynamic import), class `.leaflet-container` nhận chiều cao/rộng mặc định của trình duyệt trước khi CSS được áp dụng, gây reflow layout đột ngột.
2. **Co rút Flexbox (CSS Flex Item Collapsing)**: Layout chính sử dụng `flex flex-col md:flex-row` mà thẻ cha `<main>` trong `AppShell.tsx` và container trong `page.tsx` thiếu thuộc tính `min-w-0 min-h-0`. Trong chuẩn CSS Flexbox, mặc định `min-width: auto; min-height: auto;` làm flex child bị co lại kích thước nội dung tối thiểu (intrinsic content) khi map khởi tạo với kích thước 0x0.
3. **Gọi `fitBounds` khi container chưa hoàn tất kích thước**: Khi khởi tạo, Leaflet tính toán bounding box ngay trên container 0x0, dẫn đến map viewport bị khóa vào mức zoom sai lệch.

### Fix
1. Thêm import toàn cục `import 'leaflet/dist/leaflet.css';` cùng style cưỡng bức `.leaflet-container { width: 100% !important; height: 100% !important; z-index: 1; }` vào [globals.css](file:///c:/Users/CUONG/Desktop/tracking/apps/web-admin/src/app/globals.css).
2. Thêm `min-w-0 min-h-0` vào `<main>` trong [AppShell.tsx](file:///c:/Users/CUONG/Desktop/tracking/apps/web-admin/src/components/AppShell.tsx) và layout container trong [page.tsx](file:///c:/Users/CUONG/Desktop/tracking/apps/web-admin/src/app/page.tsx).
3. Triển khai `ResizeObserver` trực tiếp trên DOM container của Map trong [Map.tsx](file:///c:/Users/CUONG/Desktop/tracking/apps/web-admin/src/components/Map.tsx), thay thế bộ hẹn giờ 200ms bằng observer tự động kích hoạt `map.invalidateSize()`, đồng thời thêm guard kiểm tra `size.x > 0 && size.y > 0` trước khi thực hiện `fitBounds`.

### Verification
- `apps/web-admin` TypeScript: PASS (`npx tsc --noEmit` exit code 0).
- `apps/web-admin` Next.js Production Build: PASS (`next build` thành công 100%, 8/8 static/dynamic routes).

---

## 3. LAST KNOWN LOCATION

### Existing Capability
- Bảng `Location` lưu trữ đầy đủ `latitude`, `longitude`, `accuracy`, `speed`, `heading`, `deviceTime`.
- Bảng `Attendance` lưu trữ `startLatitude`, `startLongitude`, `startAccuracy`, `startTime` (vị trí check-in).

### Missing Capability
- API `getEmployees` trước đây lọc `{ deviceTime: { gte: start } }`, dẫn đến nếu nhân viên chưa có GPS mới trong ngày hôm nay thì trả về `lastLocation: null`, xóa mất vị trí đã biết gần nhất của họ.
- Dashboard chưa tách biệt rõ giữa Check-in Location và Last Known Location.
- Thiếu phân loại trạng thái GPS chi tiết (LIVE, RECENT, STALE, OFFLINE, NOT_TRACKING, NOT_STARTED).

### Data Source & API
- API `GET /api/v1/admin/employees`:
  - Lấy vị trí GPS gần nhất của mỗi nhân viên trên toàn hệ thống bằng truy vấn PostgreSQL tối ưu: `distinct: ['userId']`, `orderBy: { deviceTime: 'desc' }`.
  - Lấy thông tin điểm danh của ngày hôm nay / ca đang diễn ra từ bảng `Attendance`.
  - Phản hồi trả về đầy đủ:
    - `lastKnownLocation`: `{ latitude, longitude, accuracy, speed, heading, timestamp, isStale }`
    - `checkinLocation`: `{ latitude, longitude, accuracy, timestamp }`
    - `checkoutLocation`: `{ latitude, longitude, accuracy, timestamp }` (nếu đã kết thúc ca)
    - `shift`: `{ status: 'WORKING' | 'ENDED' | 'NOT_STARTED', startTime, endTime }`
    - `trackingStatus`: `'LIVE' | 'RECENT' | 'STALE' | 'OFFLINE' | 'NOT_TRACKING' | 'NOT_STARTED'`
    - `isLocationStale`: boolean
- Khả năng tương thích ngược (Backward Compatibility): Giữ nguyên các field `lastLocation`, `lastSeen`, `status`, `statusReason` để không làm đứt gãy client cũ.

### UI & Timestamp & Stale Logic
- Triển khai hàm `calculateDetailedTrackingStatus`:
  - `NOT_STARTED`: Nhân viên chưa bắt đầu ca làm việc (`startTime == null`).
  - `OFFLINE`: Đã kết thúc ca làm việc (`endTime != null`) HOẶC không có tín hiệu GPS > 15 phút.
  - `NOT_TRACKING`: Đang trong ca nhưng chưa có bất kỳ tọa độ GPS nào (`isStale = true`).
  - `LIVE`: Tín hiệu GPS trong vòng <= 60 giây (`isStale = false`).
  - `RECENT`: Tín hiệu GPS trong khoảng 61s - 300s (5 phút) (`isStale = false`).
  - `STALE`: Tín hiệu GPS trong khoảng 301s - 900s (5 - 15 phút) (`isStale = true`).
- Giao diện:
  - Trên Map: Popup hiển thị rõ nhãn `"Vị trí ghi nhận lần cuối (Last Known Location)"` kèm thời gian chính xác và độ chính xác (±...m). Nếu trực tuyến hiển thị `"Trực tuyến (Realtime)"`.
  - Marker: Viền màu hổ phách/cam (amber) khi vị trí cũ/stale, hiệu ứng radar xung nhịp (pulse animation) chỉ kích hoạt khi thực sự LIVE.
  - Detail Modal: Phân biệt 2 card riêng biệt: **Vị trí điểm danh (Check-in)** và **Vị trí ghi nhận lần cuối (Last Known Location)**.

---

## 4. RBAC

### ADMIN
- Phạm vi: Toàn bộ Organization (`organizationId`).
- Quyền hạn:
  - Quản lý tổ chức, phòng ban, nhóm (`/organization`).
  - Phân công phạm vi quản lý (`ManagerAssignment`).
  - Quản lý tài khoản nhân viên và gán quyền (`/accounts`).
  - Giám sát toàn bộ nhân viên, vị trí GPS và lịch sử trên Dashboard.

### MANAGER
- Phạm vi: Được giới hạn nghiêm ngặt theo các bản ghi trong `ManagerAssignment` (thuộc Department hoặc Team được phân công).
- Backend Enforcement:
  - `AuthorizationService.resolveScope` tự động build mệnh đề Prisma: `{ AND: [baseScope, { OR: [{ departmentId: { in: deptIds } }, { teamId: { in: teamIds } }, { id: user.id }] }] }`.
  - Endpoint `GET /api/v1/admin/employees` và `GET /api/v1/admin/dashboard` chỉ trả về dữ liệu nhân sự thuộc phạm vi quản lý.
  - Truy cập tài nguyên ngoài phạm vi bị chặn 403 Forbidden.

### STAFF
- Phạm vi: Cá nhân (`userId: user.id`).
- Backend Enforcement:
  - Mọi API quản trị (`/admin/*`, `/organization/*`) đều yêu cầu permission và chặn Staff với mã HTTP 403 Forbidden.
  - Staff chỉ được xem ca làm việc của mình, check-in, check-out, và gửi vị trí GPS của bản thân (`userId` được đối soát với token, ngăn chặn giả mạo IDOR).

---

## 5. MOBILE

### Staff UX
- Màn hình **Tổng quan (HomeScreen)**:
  - Lời chào cá nhân hóa, hiển thị phòng ban, ngày hiện tại.
  - Card ca làm việc hôm nay: Nhận biết rõ trạng thái ca làm (`CHƯA VÀO CA` / `ĐANG LÀM VIỆC` / `ĐÃ KẾT THÚC CA`).
  - Nút hành động nhanh: Chuyển trực tiếp sang màn hình làm việc / Check-in.
  - Chẩn đoán hệ thống: Hiển thị trạng thái cấp quyền GPS (Đã cấp / Chưa cấp), trạng thái mạng (Online / Offline), trạng thái đồng bộ SQLite hàng đợi (Đã đồng bộ / Lưu tạm).
  - Khuyến cáo bảo mật quyền riêng tư vị trí.

### Manager UX
- Màn hình **Giám sát (ManagerDashboardScreen)**:
  - Thống kê đội ngũ: Tổng nhân sự, Đã vào ca, Tín hiệu cũ, Chưa vào ca.
  - Danh sách nhân sự kèm nhãn trạng thái GPS (LIVE, RECENT, TÍN HIỆU CŨ, OFFLINE).
  - Thời gian cập nhật GPS cuối cùng và số lần check-in trong ngày.
  - Hỗ trợ kéo để làm mới (Pull-to-refresh).
  - Thông báo lỗi thân thiện khi mất kết nối hoặc không có quyền.

### Admin UX
- Được cấp quyền truy cập tab Giám sát trên Mobile tương tự Manager với scope toàn công ty, hoặc điều hướng đến Web Admin để thực hiện các nghiệp vụ quản trị phức tạp.

### Navigation
- Triển khai điều hướng theo vai trò (Role-based Navigation) trong [AppNavigator.tsx](file:///c:/Users/CUONG/Desktop/tracking/apps/mobile/src/navigation/AppNavigator.tsx):
  - **Manager / Admin**: `Giám sát (ManagerDashboardTab)` -> `Hiện trường (TrackingTab)` -> `Tài khoản (ProfileTab)`.
  - **Staff / User**: `Tổng quan (HomeTab)` -> `Làm việc (TrackingTab)` -> `Tài khoản (ProfileTab)`.

### Screens
- `LoginScreen.tsx`: Đăng nhập, lưu token và profile người dùng vào AsyncStorage.
- `HomeScreen.tsx`: Màn hình tổng quan cho nhân viên hiện trường.
- `TrackingScreen.tsx`: Điểm danh, chụp ảnh check-in nén ảnh, theo dõi GPS ngầm và lưu hàng đợi SQLite ngoại tuyến.
- `ManagerDashboardScreen.tsx`: Màn hình giám sát dành cho cấp quản lý.
- `ProfileScreen.tsx`: Màn hình thông tin tài khoản, đơn vị công tác, chức danh, trạng thái và đăng xuất an toàn có xác nhận.

---

## 6. DASHBOARD

### Overview
- Thiết kế dashboard mang tính vận hành trực quan:
  - 4 Thẻ chỉ số chính: **Đã vào ca**, **Trực tuyến (LIVE)**, **Tín hiệu cũ (STALE)**, **Chưa vào ca**.
  - Badge kết nối Socket.IO: Live (xanh lục), Đang kết nối (vàng), Ngắt kết nối (đỏ).
  - Danh sách Cần chú ý (nhân viên đang làm nhưng mất GPS > 15 phút hoặc vị trí cũ).

### Employee Detail
- Modal chi tiết [EmployeeDetailModal.tsx](file:///c:/Users/CUONG/Desktop/tracking/apps/web-admin/src/components/EmployeeDetailModal.tsx):
  - Thông tin nhân viên, chức danh, mã nhân viên, vai trò (Role).
  - Phòng ban và Đội nhóm phụ trách.
  - Chi tiết ca làm việc hôm nay: giờ Check-in, giờ Check-out.
  - Phân định rõ ràng:
    - **Vị trí điểm danh (Check-in)**: Tọa độ, thời điểm check-in, độ chính xác GPS (±...m).
    - **Vị trí ghi nhận lần cuối (Last Known Location)**: Tọa độ GPS gần nhất, thời điểm ghi nhận, độ chính xác, tốc độ di chuyển, trạng thái tín hiệu (LIVE / RECENT / STALE / OFFLINE).
  - Liên kết xem lịch sử di chuyển chi tiết của nhân viên trong ngày.

### Map
- Hiển thị vị trí công ty (trụ sở).
- Hiển thị các điểm Check-in với icon riêng.
- Hiển thị vị trí nhân viên với marker động (smooth animation di chuyển giữa các tọa độ GPS mới nhận qua Socket.IO).
- Marker popup thể hiện rõ nhãn `"Vị trí ghi nhận lần cuối"` nếu tín hiệu cũ, cùng độ chính xác và timestamp.
- Nút điều khiển: Về trụ sở công ty, Fit xem toàn bộ nhân viên.

### Filters
- Lọc theo **Phòng ban (Department)**: Tự động trích xuất danh sách phòng ban thực tế từ dữ liệu nhân viên.
- Lọc theo **Đội nhóm (Team)**: Lọc động các nhóm trực thuộc phòng ban đã chọn.
- Lọc theo **Trạng thái theo dõi (Tracking Status)**: Tất cả, Trực tuyến (LIVE), Gần đây (RECENT), Tín hiệu cũ (STALE), Mất tín hiệu (OFFLINE), Chưa bắt đầu (NOT_STARTED).

### Footer
- Điều hướng 3 cột rõ ràng: **Bảng kê (/reconciliation)**, **Tổ chức (/organization)**, **Tài khoản (/accounts)**.

---

## 7. FILES CHANGED

1. `packages/shared-types/src/status.ts` — Thêm type `TrackingStatus` và hàm tính toán trạng thái `calculateDetailedTrackingStatus`.
2. `apps/api-server/src/controllers/admin.ts` — Cập nhật `getDashboard` và `getEmployees` trả về `lastKnownLocation`, `checkinLocation`, `checkoutLocation`, `shift`, `trackingStatus` và các metrics vận hành.
3. `apps/api-server/src/controllers/auth.ts` — Bổ sung thông tin phân cấp tổ chức (`organization`, `department`, `team`, `role`) vào API `login` và `getMe`.
4. `apps/api-server/tests/tracking-status-location.test.ts` — Tạo mới bài test kiểm chứng 17 trường hợp tính toán trạng thái và vị trí.
5. `apps/api-server/run-targeted-tests.ts` — Tích hợp bài test mới vào pipeline kiểm thử hồi quy.
6. `apps/web-admin/src/app/globals.css` — Sửa lỗi thu nhỏ bản đồ (nhúng `leaflet.css` và style container).
7. `apps/web-admin/src/components/AppShell.tsx` — Bổ sung `min-w-0 min-h-0` chống co rút layout flex.
8. `apps/web-admin/src/components/Map.tsx` — Bổ sung `ResizeObserver` và logic kiểm tra bounds.
9. `apps/web-admin/src/components/AnimatedEmployeeMarker.tsx` — Hiển thị rõ Last Known Location vs Realtime, độ chính xác và thời gian.
10. `apps/web-admin/src/components/EmployeeDetailModal.tsx` — Tạo mới modal chi tiết nhân viên với đầy đủ dữ liệu vận hành.
11. `apps/web-admin/src/hooks/useRealtimeTracking.ts` — Bổ sung types, state `employees`, cập nhật Socket realtime cho cả marker và danh sách nhân viên.
12. `apps/web-admin/src/app/page.tsx` — Giao diện Dashboard nâng cấp với bộ lọc, chỉ số vận hành, EmployeeDetailModal và link `/organization`.
13. `apps/mobile/src/screens/ProfileScreen.tsx` — Tạo mới màn hình hồ sơ nhân viên và đăng xuất an toàn.
14. `apps/mobile/src/screens/ManagerDashboardScreen.tsx` — Tạo mới màn hình giám sát đội ngũ dành cho cấp quản lý.
15. `apps/mobile/src/screens/HomeScreen.tsx` — Nâng cấp màn hình chính của nhân viên với chẩn đoán hệ thống, ca làm và trạng thái mạng.
16. `apps/mobile/src/navigation/AppNavigator.tsx` — Triển khai điều hướng phân quyền theo Role (Manager vs Staff) và bổ sung tab Tài khoản.
17. `mobile-dashboard-upgrade-discovery.md` — Báo cáo phân tích kiến trúc Phase 0.

---

## 8. DATABASE CHANGES

**NONE** (Không có thay đổi Schema Prisma, không yêu cầu migration, tái sử dụng hoàn toàn dữ liệu có sẵn trong database).

---

## 9. API CHANGES

- `POST /api/v1/auth/login`:
  - Thêm vào payload `user`: `role` (effective RBAC name), `position`, `employeeCode`, `organizationId`, `organizationName`, `departmentId`, `departmentName`, `teamId`, `teamName`.
- `GET /api/v1/auth/me`:
  - Trả về thông tin đầy đủ về vai trò và tổ chức như login.
- `GET /api/v1/admin/dashboard`:
  - Thêm các trường số liệu vận hành: `checkedIn`, `notCheckedIn`, `activeShifts`, `liveCount`, `recentCount`, `staleCount`, `offlineTrackingCount`, `notTrackingCount`, `notStartedCount`.
- `GET /api/v1/admin/employees`:
  - Mỗi đối tượng nhân viên được bổ sung: `lastKnownLocation`, `checkinLocation`, `checkoutLocation`, `shift`, `trackingStatus`, `trackingStatusLabel`, `isLocationStale`, `secondsSinceLastGps`, `departmentId`, `team`, `teamId`, `roleName`.
  - Vẫn giữ nguyên 100% các trường cũ (`lastLocation`, `lastSeen`, `status`, `statusReason`, `attendanceStartTimeMs`, `checkinCountToday`, `lastCheckinTime`) để tương thích ngược.

---

## 10. TESTS

| Test Suite / Test Item | Status | Ghi chú bằng chứng thực tế |
|---|---|---|
| `apps/api-server` Type check (`npx tsc --noEmit`) | **PASS** | Exit code 0, không có lỗi kiểu |
| `apps/api-server` `gap004-org-crud.test.ts` | **PASS** | 12/12 assertions passed (Org, Dept, Team, Delete 409) |
| `apps/api-server` `gap004-manager-assignment.test.ts` | **PASS** | 8/8 assertions passed (XOR semantics, cross-org isolation) |
| `apps/api-server` `gap004-user-hierarchy.test.ts` | **PASS** | 6/6 assertions passed (Department/Team assignment, scope update) |
| `apps/api-server` `gap004-delete-safety.test.ts` | **PASS** | 16/16 assertions passed (409 Conflict với User, Team, ManagerAssignment) |
| `apps/api-server` `authorization-review.test.ts` | **PASS** | 18/18 assertions passed (Multi-manager, scope cascade, IDOR) |
| `apps/api-server` `api-idor-regression.test.ts` | **PASS** | 15/15 assertions passed (Self vs other user, spoofing prevention) |
| `apps/api-server` `socket-authorization.test.ts` | **PASS** | 3/3 real-time socket delivery tests passed |
| `apps/api-server` `tracking-status-location.test.ts` | **PASS** | 17/17 tracking threshold & status assertions passed |
| `apps/web-admin` Type check (`npx tsc --noEmit`) | **PASS** | Exit code 0, không có lỗi kiểu |
| `apps/web-admin` Unit tests (`npm test`) | **PASS** | 5 test groups (Status, XOR, Hierarchy, 409 Safety, Account Mapping) |
| `apps/web-admin` Production build (`npm run build`) | **PASS** | Turbopack build thành công 8/8 routes tĩnh và động |
| `apps/mobile` Type check (`npx tsc --noEmit`) | **PASS** | Exit code 0, không có lỗi kiểu |
| Browser manual UAT | **NOT RUN** | Cần người dùng kiểm thử trực tiếp trên trình duyệt |
| E2E browser automation | **BLOCKED** | Môi trường browser tự động gặp giới hạn tài nguyên 503 capacity |

---

## 11. BUILD

- **TypeScript Compilation**:
  - `packages/shared-types`: PASS
  - `apps/api-server`: PASS
  - `apps/web-admin`: PASS
  - `apps/mobile`: PASS
- **Frontend Unit Tests**: PASS (`organization-ui-logic.test.ts` passed 100%)
- **Backend Targeted Regression**: PASS (Tất cả 9 bộ test passed 100%)
- **Production Build**: PASS (`apps/web-admin` build production thành công bằng Next.js Turbopack)

---

## 12. REGRESSION

- **GPS Tracking**: Giữ nguyên cơ chế `watchPositionAsync` và thuật toán nền trong `BackgroundTasks.ts`.
- **SQLite Queue**: Giữ nguyên `LocationQueue.ts`, `AttendanceQueue.ts`, `CheckinQueue.ts`.
- **Sync Service**: Giữ nguyên `syncAll` với cơ chế retry và giải nén hàng đợi.
- **Socket Realtime**: Giữ nguyên hạ tầng `SocketService.ts` và logic emit theo authorized scope.
- **Attendance & Check-in Flow**: Giữ nguyên máy trạng thái điểm danh và nén ảnh qua `ImageManipulator`.
- **Authentication & RBAC**: Hoạt động ổn định, bảo toàn quy tắc bảo mật GAP-004-A và giao diện GAP-004-B.

---

## 13. REMAINING RISKS

1. **Kiểm thử thiết bị thực tế di động (Physical Device Testing)**: Các tính năng mới của mobile (Manager Dashboard, Profile screen, Role-based navigation) đã vượt qua kiểm tra static type và component contracts nhưng cần chạy thực tế trên thiết bị iOS/Android hoặc emulator để trải nghiệm cảm ứng trực tiếp.
2. **Kiểm thử UAT trình duyệt (Browser UAT)**: Cần người dùng mở giao diện `http://localhost:3000` để trực quan hóa thao tác đóng mở `EmployeeDetailModal` và bộ lọc phòng ban.

---

## 14. FINAL STATUS

**IMPLEMENTED — READY FOR UAT**
