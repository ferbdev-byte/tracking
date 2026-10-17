# BÁO CÁO PHÂN TÍCH HIỆN TRẠNG & KHÁM PHÁ HỆ THỐNG
## (MOBILE + DASHBOARD PRODUCT UPGRADE — DISCOVERY REPORT)

> **Dự án:** Tracking System — Nâng cấp Sản phẩm Mobile + Web Admin Dashboard  
> **Thời điểm thẩm định:** 2026-09-28  
> **Phạm vi khảo sát:** `apps/api-server`, `apps/web-admin`, `apps/mobile`, `packages/shared-types`  
> **Mục tiêu:** Khảo sát kiến trúc hiện tại, xác định năng lực sẵn có, thiếu sót, phân tích nguyên nhân gốc rễ và lập kế hoạch nâng cấp sản phẩm theo chuẩn phân quyền ADMIN / MANAGER / STAFF.

---

## 1. TRẢ LỜI CÁC CÂU HỎI KIẾN TRÚC TRỌNG TÂM (A — K)

### A. Hiện tại GPS location được lưu ở đâu?
- Được lưu trong bảng `Location` của cơ sở dữ liệu PostgreSQL (qua Prisma ORM):
  - Model `Location`: `id, eventId, userId, taskId, latitude, longitude, accuracy, speed, heading, deviceTime, serverTime, organizationId`.
  - Chỉ mục (Indexes): `@@index([userId, deviceTime])`, `@@index([organizationId])`.
  - Phía Mobile Client: lưu tạm trong SQLite cục bộ qua `LocationQueue` (`services/LocationQueue.ts`) trước khi sync về server.

### B. Có location history hay chỉ location hiện tại?
- **Có đầy đủ Location History!** Mỗi lần mobile gửi batch GPS hoặc emit tọa độ, server tạo bản ghi `Location` mới với định danh `eventId` (UUID) và `deviceTime`.
- Toàn bộ lịch sử tọa độ di chuyển theo ngày được truy vấn qua API `GET /api/v1/admin/employees/:id/history?date=YYYY-MM-DD`.

### C. Có timestamp cho location không?
- **Có 2 mốc thời gian rõ ràng:**
  1. `deviceTime` (DateTime): Thời điểm thiết bị ghi nhận tọa độ GPS thực tế từ cảm biến phần cứng (kể cả khi offline).
  2. `serverTime` (DateTime, default `now()`): Thời điểm máy chủ backend nhận và lưu bản ghi vào database.

### D. Có accuracy không?
- **Có!** Trường `accuracy Float?` (bán kính sai số tính bằng mét) được hỗ trợ ở cả 3 tầng:
  - Mobile Expo Location: trích xuất `loc.coords.accuracy`.
  - Mobile SQLite & Sync Payload: gửi `accuracy`.
  - Database Prisma Model: lưu `Location.accuracy`, `Checkin.accuracy`, `Attendance.startAccuracy`, `Attendance.endAccuracy`.

### E. Có check-in location riêng không?
- **Có! Tách biệt hoàn toàn với GPS location thông thường qua 2 mô hình:**
  1. **Bảng `Checkin`:** Điểm kiểm tra nhiệm vụ trong ca (có chụp ảnh, `latitude, longitude, accuracy, deviceTime, imageUrl`).
  2. **Bảng `Attendance` (Start Shift):** Tọa độ lúc bấm "Vào ca" (`startLatitude, startLongitude, startAccuracy, startTime`).

### F. Có check-out location riêng không?
- **Có!** Nằm trong bảng `Attendance` (End Shift):
  - `endLatitude, endLongitude, endAccuracy, endTime`.
  - Được cập nhật khi nhân viên bấm "Tan ca" (`POST /api/v1/attendance/end`).

### G. Dashboard hiện tại lấy location từ đâu?
- **Từ 2 nguồn kết hợp (Hybrid):**
  1. **Khởi tạo ban đầu (REST):** Gọi `GET /api/v1/admin/employees` và `GET /api/v1/admin/dashboard`.
     - *Hạn chế hiện tại:* Trong `controllers/admin.ts:getEmployees`, backend chỉ truy vấn `prisma.location.findMany` với điều kiện `deviceTime >= start` (chỉ trong ngày hôm nay). Nếu nhân viên không có GPS hôm nay, `lastLocation` bị trả về `null` thay vì lấy Last Known Location thực sự gần nhất.
  2. **Thời gian thực (Socket.IO):** Lắng nghe sự kiện `user_location_update` phát từ server khi có batch GPS sync lên, sau đó cập nhật marker trên bản đồ `Map.tsx`.

### H. Realtime location hiện tại hoạt động bằng REST, Socket hoặc cả hai?
- **Cả hai (Hybrid Mode):**
  - REST tải snapshot trạng thái tại thời điểm nạp trang hoặc khi Socket reconnect (`useRealtimeTracking.ts`).
  - Socket.IO cập nhật tức thời khi nhân viên di chuyển và server xử lý vị trí (`SocketService.emitLocationUpdate`).

### I. Role hiện tại là enum, string hay Role model?
- **Mô hình Hybrid 2 tầng:**
  1. Cột chuỗi legacy trên `User`: `role String @default("USER")` (chứa các giá trị chuỗi `'ADMIN'`, `'MANAGER'`, `'USER'`).
  2. Mô hình Role động (RBAC): `User.roleId` trỏ sang model `Role`:
     - Model `Role`: `id, organizationId?, name, description, isSystem, permissions (RolePermission -> Permission)`.
     - Khi xác thực middleware (`loadAuthContext`), hệ thống nạp `req.authUser.role = user.rbacRole.name` (ví dụ: `'ADMIN'`, `'MANAGER'`, `'EMPLOYEE'`).

### J. Manager scope hiện tại dựa vào Department / Team như thế nào?
- Dựa vào bảng quan hệ **`ManagerAssignment`**:
  - Các trường: `id, userId, organizationId, departmentId?, teamId?`.
  - Áp dụng ngữ nghĩa **Strict XOR**: Mỗi bản ghi chỉ gán quyền quản lý cho 1 `departmentId` HOẶC 1 `teamId`.
  - Cơ chế giải quyết phạm vi (`AuthorizationService.resolveScope`):
    - Khi Manager gọi API, hệ thống truy vấn tất cả assignments của Manager trong Organization để lấy danh sách `departmentIds` và `teamIds`.
    - Lọc dữ liệu: `User` thuộc `departmentId` hoặc `teamId` được phân công. Các tài nguyên con (`Location`, `Checkin`, `Attendance`) được lọc theo quyền sở hữu của các User thuộc scope đó.

### K. Mobile hiện tại đang phân biệt role ở đâu?
- **HIỆN TẠI CHƯA PHÂN BIỆT TRÊN MOBILE!**
  - `AppNavigator.tsx` chỉ có 1 `TabNavigator` cố định gồm `HomeTab` (`HomeScreen`) và `TrackingTab` (`TrackingScreen`).
  - Bất kể Admin, Manager hay Staff đăng nhập, giao diện và luồng điều hướng đều giống hệt nhau (chỉ có chức năng vào ca / theo dõi GPS của Staff).
  - Chưa có màn hình dành riêng cho Manager (xem danh sách đội ngũ, xem vị trí nhân viên cấp dưới) hay Admin trên mobile.

---

## 2. NGUYÊN NHÂN GỐC RỄ: DASHBOARD TỰ THU NHỎ (ISSUE A)

Qua rà soát chi tiết mã nguồn giữa `apps/web-admin/src/app/layout.tsx`, `AppShell.tsx`, `page.tsx` và `components/Map.tsx`, xác định **3 nguyên nhân gốc rễ kỹ thuật kết hợp** gây ra hiện tượng tự thu nhỏ / giật layout:

1. **Thiếu Leaflet Stylesheet toàn cục (Unstyled Map Container Reflow):**
   - File `leaflet/dist/leaflet.css` hiện chỉ được import bên trong `components/Map.tsx` và `components/HistoryMap.tsx`.
   - Do `Map.tsx` được nạp động qua `next/dynamic` (`ssr: false`), khi trang Dashboard tải lần đầu, DOM container của Map được vẽ trước khi CSS của Leaflet kịp nạp vào `<head>`.
   - Khi CSS nạp xong (vài trăm mili-giây sau), container `.leaflet-container` bị reflow kích thước đột ngột từ 0px / unconstrained thành kích thước mới.
2. **Kẹt cơ chế invalidateSize và fitBounds của Leaflet:**
   - Trong `Map.tsx:89`, code gọi `setTimeout(() => map.invalidateSize(), 200)`.
   - Tuy nhiên, `DashboardMapController` chạy `map.fitBounds(bounds)` ngay khi có `markers` (trước hoặc cùng lúc với resize). Do kích thước flex container chưa ổn định, Leaflet tính toán bounding box trên viewport thu nhỏ, khiến bản đồ bị co cụm lại một góc trên bên trái kèm khoảng trống xám xung quanh.
3. **Thiếu `min-h-0` / `min-w-0` trong CSS Flexbox lồng nhau:**
   - Cấu trúc DOM: `html (h-full) -> body (h-full flex) -> main (flex-1 flex flex-col h-full) -> dashboard div (flex flex-col md:flex-row h-full) -> map container (flex-1 h-1/2 md:h-full)`.
   - Theo tiêu chuẩn CSS Flexbox, phần tử con flex có mặc định `min-height: auto` và `min-width: auto`. Khi không khai báo `min-h-0` / `min-w-0`, các phần tử con bên trong flex layout lồng nhau có thể tự động co nhỏ (shrink to content) khi nội dung bên cạnh (như danh sách nhân viên hoặc card summary) thay đổi kích thước.

---

## 3. NĂNG LỰC HIỆN TẠI VS THIẾU SÓT (CAPABILITY AUDIT)

### 3.1 Năng lực sẵn có (Existing Capabilities)
- [x] Cơ sở dữ liệu lưu trữ đầy đủ `Location` (GPS có timestamp, accuracy), `Checkin` (ảnh + tọa độ), `Attendance` (giờ vào/tan ca + tọa độ).
- [x] Backend RBAC với `AuthorizationService` đã hỗ trợ phân giải phạm vi đa cấp (Admin toàn org, Manager theo Department/Team, Staff tự thân).
- [x] Socket.IO realtime đẩy vị trí nhân viên khi có bản ghi mới.
- [x] Web Admin có sẵn trang Bảng kê đối soát (`/reconciliation`), Quản lý tài khoản (`/accounts`), Quản trị cơ cấu (`/organization`).

### 3.2 Năng lực còn thiếu (Missing Capabilities)
- [ ] **Phân biệt Check-in Location vs Last Known Location:** Dashboard hiện tại chỉ có 1 marker vị trí lấy từ GPS hôm nay, không phân biệt rõ ràng vị trí điểm danh ca sáng với vị trí GPS gần nhất.
- [ ] **Truy vấn Last Known Location lịch sử:** Khi nhân viên chưa phát sinh GPS hôm nay, backend trả về `lastLocation: null` khiến nhân viên biến mất khỏi bản đồ thay vì hiển thị vị trí được ghi nhận gần nhất kèm nhãn "Vị trí gần nhất ghi nhận lúc...".
- [ ] **Trạng thái Tracking phân cấp chi tiết:** Chưa có đủ 6 trạng thái: `LIVE`, `RECENT`, `STALE`, `OFFLINE`, `NOT_TRACKING`, `NOT_STARTED`.
- [ ] **Bảng điều khiển chi tiết nhân viên (Employee Detail Panel):** Thiếu modal/drawer hiển thị tức thì thông tin nhân viên, vai trò, phòng ban, ca làm việc, vị trí điểm danh, vị trí cuối cùng và độ chính xác GPS.
- [ ] **Bộ lọc Dashboard theo Cơ cấu:** Dashboard hiện chưa có dropdown lọc theo Department, Team và Tracking Status.
- [ ] **Mobile Phân quyền Điều hướng (Role-based Navigation):** Mobile chưa phân biệt luồng cho Manager (giám sát nhân viên, xem bản đồ đội ngũ) và Staff (chỉ xem việc của mình).

---

## 4. CÁC THAY ĐỔI CẦN THIẾT (REQUIRED CHANGES)

### 4.1 Backend (`apps/api-server`)
- Cập nhật controller `getEmployees`:
  - Trả về `lastKnownLocation`: Truy vấn bản ghi `Location` mới nhất của từng nhân viên (không giới hạn chỉ trong ngày hôm nay).
  - Trả về `checkinLocation`: Tọa độ lúc vào ca (`attendance.startLatitude/startLongitude/startAccuracy/startTime`) hoặc check-in mới nhất.
  - Phân loại chuẩn xác tracking status: `LIVE` (< 2 phút), `RECENT` (< 5 phút), `STALE` (< 15 phút), `OFFLINE` (> 15 phút), `NOT_STARTED` (chưa vào ca), `NOT_TRACKING` (vào ca nhưng chưa có GPS).
  - Đảm bảo Manager khi gọi `getEmployees` chỉ nhận nhân sự trong phạm vi Department/Team của mình.

### 4.2 Web Admin Dashboard (`apps/web-admin`)
- Sửa triệt để bug Dashboard Auto-shrink:
  - Đưa `import 'leaflet/dist/leaflet.css';` vào file layout hoặc globals để stylesheet sẵn sàng trước khi map render.
  - Thêm `min-h-0` và `min-w-0` vào các container flex của Dashboard.
  - Cải tiến `DashboardMapController`: chỉ fitBounds khi container đã hoàn tất kích thước (`ResizeObserver` hoặc `isMapReady`).
- Tích hợp Employee Detail Panel khi click vào nhân viên trên danh sách hoặc marker bản đồ.
- Hiển thị marker Check-in và marker Last Known Location rõ ràng, kèm nhãn Stale/Offline và timestamp cụ thể.
- Thêm bộ lọc Department / Team / Tracking Status trên Dashboard.

### 4.3 Mobile App (`apps/mobile`)
- Thiết kế lại điều hướng Role-based trong `AppNavigator.tsx`:
  - **STAFF:** Giữ luồng Home (Tổng quan ca, trạng thái điểm danh, trạng thái GPS) + Làm việc (`TrackingScreen`). Thêm Profile cá nhân.
  - **MANAGER / ADMIN:** Bổ sung giao diện Giám sát Đội ngũ (Team Overview, danh sách nhân viên trong scope, trạng thái làm việc/vị trí gần nhất).
- Nâng cấp UX: Hiển thị rõ ràng trạng thái GPS (Active / Permission / Accuracy), trạng thái Sync (Đã đồng bộ / Đang chờ), thông báo lỗi thân thiện thay vì raw error.

---

## 5. ĐÁNH GIÁ RỦI RO & BIỆN PHÁP PHÒNG NGỪA

1. **Rủi ro hồi quy Database & Migrations:**
   - *Đánh giá:* Các bảng `User`, `Location`, `Checkin`, `Attendance`, `ManagerAssignment` đã có đủ trường cần thiết.
   - *Giải pháp:* **KHÔNG CẦN CHẠY MIGRATION MỚI.** Tận dụng 100% schema hiện có để đảm bảo an toàn dữ liệu tuyệt đối.
2. **Rủi ro ảnh hưởng luồng GPS / SQLite Queue nền trên Mobile:**
   - *Đánh giá:* Logic ghi nhận SQLite cục bộ (`LocationQueue.ts`) và dịch vụ đồng bộ nền (`BackgroundTasks.ts`, `SyncService.ts`) đang hoạt động ổn định.
   - *Giải pháp:* Giữ nguyên toàn bộ lõi thuật toán GPS background và sync queue, chỉ nâng cấp giao diện hiển thị và navigation.
3. **Rủi ro hiệu năng truy vấn Last Location:**
   - *Giải pháp:* Sử dụng chỉ mục sẵn có `@@index([userId, deviceTime])` trên bảng `Location` để lấy bản ghi mới nhất cho từng nhân viên nhanh chóng.

---

## 6. KẾ HOẠCH TRIỂN KHAI THEO CÁC GIAI ĐOẠN

- **Giai đoạn 1:** Khắc phục triệt để lỗi Dashboard Auto-shrink layout (CSS + Leaflet container).
- **Giai đoạn 2:** Nâng cấp API Backend: Bổ sung Last Known Location (kèm timestamp, accuracy, stale logic), Check-in location và Tracking Status 6 mức độ.
- **Giai đoạn 3:** Nâng cấp Web Admin Dashboard: Employee Detail Panel, phân biệt marker Check-in vs Last Known Location, bộ lọc Department/Team.
- **Giai đoạn 4:** Nâng cấp Mobile App: Điều hướng phân quyền (Staff vs Manager), giao diện quản lý đội ngũ cho Manager, cải thiện UX trạng thái GPS/Sync.
- **Giai đoạn 5:** Kiểm thử hồi quy, Type check, Build và lập báo cáo nghiệm thu hoàn chỉnh.
