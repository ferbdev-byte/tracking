# 🗺️ TỔNG QUAN HỆ THỐNG (SYSTEM OVERVIEW)
> **Dự án**: FieldPulse Tracking System (Monorepo)  
> **Cập nhật lần cuối**: 18/10/2026 (Phiên bản đồng bộ v1.0.2 / Production-Ready)  
> **Ngôn ngữ chuẩn hóa**: Tiếng Việt (Tài liệu kiến trúc) / Tiếng Anh (Mã nguồn & Types)

---

## 1. Tổng quan Kiến trúc

FieldPulse là hệ thống quản lý & giám sát nhân sự hiện trường đa nền tảng (Enterprise Monorepo), phục vụ các nghiệp vụ:
- **Chấm công thông minh**: Điểm danh vào/ra ca (Check-in/out), chụp ảnh hiện trường có gắn tọa độ GPS, chế độ miễn trừ chấm công (`attendanceMode = 'EXEMPT'`).
- **Theo dõi GPS thời gian thực & chạy ngầm**: Thu thập lộ trình di chuyển ngay cả khi tắt ứng dụng hoặc mất kết nối mạng.
- **Bảng điều khiển quản lý trực quan (Web Admin)**: Giám sát bản đồ trực tuyến (Socket.IO + Leaflet), phân tích bảng công, quản trị tổ chức đa cấp bậc.

```mermaid
graph TB
    subgraph Client Apps
        Mobile["📱 Mobile App (Expo SDK 57)<br/>React Native 0.86 / SQLite / Background Tasks"]
        WebAdmin["💻 Web Admin (Next.js 16.3)<br/>Turbopack / Tailwind v4 / GSAP / Lucian UI"]
    end

    subgraph Backend & Infrastructure
        APIServer["⚡ API Server (Express.js)<br/>Prisma ORM / Socket.IO / node-cron"]
        Postgres[("🐘 PostgreSQL Database<br/>Prisma Schema / Multi-Tenant")]
        SupabaseStorage[("☁️ Supabase Object Storage<br/>Buckets: avatars, checkins")]
    end

    Mobile -->|REST API / HTTPS| APIServer
    Mobile <-->|Socket.IO Events| APIServer
    WebAdmin -->|REST API (authFetch)| APIServer
    WebAdmin <-->|Socket.IO Realtime| APIServer
    APIServer --> Postgres
    APIServer --> SupabaseStorage
```

### Cấu trúc Monorepo (`workspaces: ["apps/*", "packages/*"]`)
- `apps/mobile`: Ứng dụng di động (React Native / Expo SDK 57, Hermes Engine).
- `apps/api-server`: Máy chủ API cốt lõi (Node.js 22.x, Express, Prisma ORM, Socket.IO).
- `apps/web-admin`: Cổng thông tin quản trị và phân tích dữ liệu (Next.js 16.3.6 App Router).
- `packages/shared-types`: Bộ định nghĩa kiểu dữ liệu dùng chung (TypeScript interfaces & contracts).

---

## 2. Mô hình Dữ liệu (Prisma Schema Models)

Các thực thể cốt lõi trong `apps/api-server/prisma/schema.prisma`:
- **`Organization`**: Cội nguồn định danh tổ chức (Multi-Tenant). Mọi dữ liệu nhân sự, phòng ban, ca làm việc đều cô lập theo `organizationId`.
- **`User`**: Tài khoản người dùng (`username`, `role`, `attendanceMode`: `NORMAL` | `EXEMPT`, `departmentId`, `teamId`).
- **`Role` & `Permission`**: Hệ thống phân quyền RBAC (Role-Based Access Control) đa tầng (`SUPER_ADMIN`, `ADMIN`, `MANAGER`, `EMPLOYEE`).
- **`Department` & `Team`**: Cấu trúc phòng ban và đội nhóm trong tổ chức.
- **`ManagerAssignment`**: Quản lý phạm vi giám sát của Manager theo nguyên tắc độc quyền **XOR Semantics** (hoặc quản lý toàn bộ Phòng ban, hoặc quản lý Đội nhóm cụ thể).
- **`Attendance`**: Bản ghi ca làm việc (`startTime`, `endTime`, `startLatitude/Longitude`, `endLatitude/Longitude`, `workMinutes`).
- **`Checkin`**: Điểm danh hiện trường định kỳ hoặc đột xuất (`type`: `REGULAR` | `OVERTIME`, `latitude`, `longitude`, `imageUrl`).
- **`Location`**: Lộ trình GPS nền (`latitude`, `longitude`, `speed`, `accuracy`, `deviceTime`, `serverTime`).
- **`ExemptDay`**: Ngày đăng ký nghỉ lễ/miễn trừ ca làm việc cho nhân sự diện `EXEMPT`.
- **`Geofence`**: Vùng địa lý ranh giới làm việc (Polygon / Circle).
- **`Task` & `TaskPoint`**: Nhiệm vụ giao việc hiện trường.

---

## 3. Các Luồng Nghiệp Vụ Cốt Lõi (Core Workflows)

### a) Điểm danh Check-in có ảnh (Hiện trường)
```mermaid
sequenceDiagram
    participant M as 📱 Mobile App
    participant A as ⚡ API Server
    participant S as ☁️ Supabase Storage
    participant DB as 🐘 PostgreSQL
    participant W as 💻 Web Admin

    M->>M: Chụp ảnh bằng camera gốc, nén ảnh JPEG
    M->>A: POST /api/v1/checkins (Multipart Form-Data: lat, lng, type, photo)
    A->>S: Upload ảnh lên bucket 'checkins'
    A->>DB: Ghi bản ghi Checkin kèm imageUrl
    A-->>M: Phản hồi 200 OK + checkin record
    A->>W: Socket.IO emit 'new_checkin'
    W->>W: Cập nhật vị trí & ảnh thẻ trực tiếp trên Dashboard
```

### b) Bắt đầu / Kết thúc Ca làm việc & Khôi phục Ca (Shift Recovery)
- **Khởi động ca (`POST /attendance/start`)**: Mang tính lũy đẳng (Idempotent). Nếu đã có ca mở, server trả về thông tin ca hiện hành mà không tạo mới.
- **Khôi phục ca sau sự cố crash app**: Ứng dụng mobile gọi `GET /attendance/current` khi khởi động, kết hợp sự kiện socket `shift_restored`.
- **Đóng ca tự động (Auto-Checkout Cron)**: 17:30 hàng ngày (GMT+7), Cron quét các ca chưa kết thúc và tự động đóng (`endLatitude/endLongitude = 0` đánh dấu Force Checkout).

### c) Đồng bộ Dữ liệu Ngoại tuyến Thích ứng (Adaptive Sync & Exponential Backoff)
```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Syncing : Chu kỳ 5 giây
    Syncing --> Success : 200 OK
    Success --> Idle : Reset Backoff về 5s
    
    Syncing --> RateLimited : HTTP 429
    RateLimited --> BackingOff : Đọc header Retry-After (hoặc tăng 15s -> 60s)
    
    Syncing --> NetworkError : Mất mạng / 5xx
    NetworkError --> BackingOff : Tăng delay lên 15s -> tối đa 60s
    BackingOff --> Syncing : Hết thời gian chờ
    
    Syncing --> Quarantine : HTTP 400 / 403 / 413
    Quarantine --> Idle : Cách ly bản ghi lỗi (chống lặp vô hạn)
```

### d) An ninh Thiết bị Không Chặn (Non-Blocking Advisory Security)
- [SecurityService.ts](file:///apps/mobile/src/services/SecurityService.ts) kiểm tra can thiệp hệ thống ngầm sau khi mở ứng dụng:
  - **Android**: Quét danh sách các tệp nhị phân Superuser/SU quen thuộc (`/system/bin/su`, `/sbin/su`...).
  - **iOS**: Quét các đường dẫn Jailbreak (`/Applications/Cydia.app`...) kết hợp thử nghiệm ghi Sandbox (`/private/jailbreak_probe.txt`).
- **Nguyên tắc An toàn**: Hoàn toàn **Non-Blocking** (không chặn màn hình, không khóa tài khoản). Nếu phát hiện dấu hiệu can thiệp hoặc gặp ngoại lệ runtime, ứng dụng hiển thị hộp thoại cảnh báo tư vấn (Advisory Alert) và vẫn cho phép nhân viên tiếp tục ca làm việc bình thường.

### e) Lưu trữ & Thu dọn Dữ liệu Tự động (Data Retention & Cleanup)
1. **Dưới máy chủ (Server Cron)**: Chạy lúc **03:00 hàng ngày (GMT+7)**, tự động xóa các bản ghi `Location` cũ hơn số ngày quy định (`LOCATION_RETENTION_DAYS`, mặc định 90 ngày) theo từng đợt 5.000 dòng kèm khoảng nghỉ 500ms chống nghẽn khóa bảng. Không bao giờ xóa bản ghi `Checkin` hay `Attendance`.
2. **Dưới thiết bị di động (Mobile SQLite)**: Tự động dọn dẹp các tọa độ và ca làm việc đã đồng bộ thành công cũ hơn **7 ngày**, đồng thời xóa tệp ảnh tạm trên `FileSystem` sau khi upload thành công lên máy chủ để giải phóng bộ nhớ máy.

---

## 4. Tương tác Thời Gian Thực (Socket.IO Channels)

| Sự kiện (Event) | Hướng gửi | Mô tả |
| :--- | :---: | :--- |
| `connection` | Client -> Server | Xác thực bắt buộc qua JWT token trong `auth.token`. |
| `location_update` | Mobile -> Server | Tọa độ GPS trực tiếp khi nhân viên đang trong ca làm việc. |
| `employee_location` | Server -> Web Admin | Phát vị trí thời gian thực của nhân viên lên bản đồ Web Admin. |
| `new_checkin` | Server -> Web Admin | Thông báo điểm danh mới kèm ảnh hiện trường. |
| `shift_started` / `shift_ended` | Server -> All | Cập nhật trạng thái ca làm việc tức thì. |
| `attendance_updated` | Server -> Web Admin | Cập nhật số liệu KPI nhân sự vào ca/ra ca. |

---

## 5. Bảng Tra Cứu API Đầy Đủ (API Cheatsheet)

### 5.1. Nhóm API Người dùng & Thiết bị di động (`/api/v1/...`)

| Method | Đường dẫn | Chức năng | Quyền yêu cầu |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Đăng nhập tài khoản & nhận JWT token | Công khai (Rate-limited) |
| `GET` | `/auth/me` | Lấy hồ sơ tài khoản hiện hành | Đã xác thực |
| `PUT` | `/auth/me` | Cập nhật thông tin cá nhân | Đã xác thực |
| `POST` | `/auth/me/avatar` | Cập nhật ảnh đại diện | Đã xác thực |
| `POST` | `/auth/me/push-token` | Đăng ký Expo Push Notification token | Đã xác thực |
| `POST` | `/auth/password/change`| Đổi mật khẩu cá nhân | Đã xác thực |
| `GET` | `/attendance/current` | Lấy trạng thái ca làm việc hiện hành | Đã xác thực |
| `POST` | `/attendance/start` | Bắt đầu ca làm việc (Check-in ca) | Đã xác thực |
| `POST` | `/attendance/end` | Kết thúc ca làm việc (Check-out ca) | Đã xác thực |
| `POST` | `/location/batch` | Gửi gói tọa độ GPS ngoại tuyến | Đã xác thực |
| `POST` | `/tracking/heartbeat` | Gửi nhịp tim định kỳ kiểm tra kết nối | Đã xác thực |
| `POST` | `/checkins` | Chấm công hiện trường kèm ảnh chụp | `checkin.create` |
| `POST` | `/checkins/batch` | Đồng bộ hàng loạt check-in ngoại tuyến | `checkin.create` |
| `GET` | `/files/checkins/:id/url`| Lấy URL ký (Signed URL) xem ảnh checkin | Đã xác thực |
| `GET` | `/tasks/:userId` | Danh sách nhiệm vụ được giao | Đã xác thực |
| `PUT` | `/tasks/:id/status` | Cập nhật tiến độ nhiệm vụ | Đã xác thực |
| `GET` | `/leaves` | Danh sách đơn xin nghỉ phép | `leave.view` |
| `POST` | `/leaves` | Tạo đơn xin nghỉ phép mới | `leave.create` |
| `POST` | `/leaves/:id/cancel` | Hủy đơn xin nghỉ phép | `leave.create` |
| `GET` | `/reports` | Danh sách báo cáo công việc hàng ngày | `report.view` |
| `POST` | `/reports` | Nộp báo cáo công việc hàng ngày | `report.create` |
| `GET` | `/exempt-days/my` | Xem danh sách ngày miễn trừ của tôi | Đã xác thực (EXEMPT) |
| `POST` | `/exempt-days/my` | Đăng ký ngày miễn trừ chấm công | Đã xác thực (EXEMPT) |
| `DELETE`| `/exempt-days/my/:date`| Hủy đăng ký ngày miễn trừ | Đã xác thực (EXEMPT) |

### 5.2. Nhóm API Quản trị & Bảng điều khiển (`/api/v1/admin/...`)

| Method | Đường dẫn | Chức năng | Quyền yêu cầu |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin/dashboard` | Thống kê tổng hợp số liệu thời gian thực | `reports.view` |
| `GET` | `/admin/employees` | Danh sách toàn bộ nhân sự theo quyền hạn | `users.view` |
| `GET` | `/admin/employees/:id/history` | Lịch sử ca làm việc & checkin của nhân viên | `tracking.history` |
| `GET` | `/admin/employees/:id/route` | Lộ trình di chuyển GPS theo ngày | `tracking.history` |
| `GET` | `/admin/employees/:id/locations` | Danh sách tọa độ GPS phân trang | `tracking.history` |
| `GET` | `/admin/reconciliation` | Đối soát chấm công hàng ngày | `reports.view` |
| `GET` | `/admin/timesheet-range` | Xuất bảng chấm công theo khoảng thời gian | `reports.view` |
| `GET` | `/admin/reports/summary` | Báo cáo tổng hợp chu kỳ | `reports.view` |
| `GET` | `/admin/accounts` | Quản lý danh sách tài khoản | `users.manage` |
| `POST` | `/admin/accounts` | Khởi tạo tài khoản nhân viên mới | `users.manage` |
| `PUT` | `/admin/accounts/:id/status` | Kích hoạt / vô hiệu hóa tài khoản | `users.manage` |
| `PUT` | `/admin/accounts/:id/reset-password` | Đặt lại mật khẩu nhân viên | `users.manage` |
| `DELETE`| `/admin/accounts/:id` | Xóa tài khoản (Bảo vệ ràng buộc 409) | `users.manage` |
| `GET` | `/admin/organization` | Thông tin tổ chức & cấu hình chung | `system.manage` |
| `PUT` | `/admin/organization` | Cập nhật thông tin tổ chức | `system.manage` |
| `GET` | `/admin/departments` | Danh sách phòng ban | `system.manage` |
| `POST` | `/admin/departments` | Tạo phòng ban mới | `system.manage` |
| `GET` | `/admin/teams` | Danh sách đội nhóm | `system.manage` |
| `POST` | `/admin/teams` | Tạo đội nhóm mới | `system.manage` |
| `GET` | `/admin/manager-assignments` | Danh sách phân quyền quản lý (XOR scope) | `system.manage` |
| `POST` | `/admin/manager-assignments` | Phân công phạm vi quản lý cho Manager | `system.manage` |
| `GET` | `/admin/geofences` | Danh sách khu vực hàng rào địa lý | `system.manage` |
| `POST` | `/admin/geofences` | Thiết lập hàng rào địa lý mới | `system.manage` |
| `DELETE`| `/admin/data/retention` | Kích hoạt thu dọn dữ liệu vị trí cũ | `users.manage` |
| `GET` | `/admin/system/health` | Kiểm tra tình trạng sức khỏe hệ thống | `system.manage` |
| `GET` | `/admin/audit-logs` | Xem nhật ký kiểm toán hệ thống | IT / SUPER_ADMIN |
| `GET` | `/admin/sessions/active` | Giám sát các phiên làm việc đang chạy | IT Role |
| `POST` | `/admin/sessions/:userId/revoke` | Thu hồi cưỡng chế phiên đăng nhập | IT Role |

---

## 6. Bảng Biến Môi Trường (Environment Variables)

| Tên biến (Key) | Thuộc dự án | Mục đích sử dụng | Bắt buộc |
| :--- | :--- | :--- | :---: |
| `DATABASE_URL` | api-server, web-admin | Chuỗi kết nối PostgreSQL (Session pooling) | ✅ |
| `DIRECT_URL` | api-server | Chuỗi kết nối trực tiếp PostgreSQL (Prisma migrations) | ✅ |
| `JWT_SECRET` | api-server | Khóa bí mật ký JWT token (tối thiểu 32 ký tự) | ✅ |
| `SUPABASE_URL` | api-server | Địa chỉ API kết nối Supabase Storage bucket | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` | api-server | Khóa đặc quyền Server upload ảnh bypass RLS | ✅ |
| `PORT` | api-server | Cổng mạng máy chủ API (Mặc định: 4000) | ❌ |
| `RATE_LIMIT_LOGIN` | api-server | Số lần thử đăng nhập tối đa trong 15 phút (Mặc định: 10) | ❌ |
| `RATE_LIMIT_API` | api-server | Ngưỡng giới hạn request chung (Mặc định: 100/phút) | ❌ |
| `LOCATION_RETENTION_ENABLED`| api-server | Bật/tắt tiến trình dọn dẹp tọa độ GPS cũ | ❌ |
| `LOCATION_RETENTION_DAYS` | api-server | Số ngày lưu giữ tọa độ GPS trước khi xóa (Mặc định: 90) | ❌ |
| `NEXT_PUBLIC_API_URL` | web-admin | Địa chỉ API Server phía trình duyệt gọi về | ✅ |
| `EXPO_PUBLIC_API_URL` | mobile | Địa chỉ gốc máy chủ API của ứng dụng di động | ✅ |

---

## 7. Kiến Trúc Giao Diện Web Admin (Lucian UI & GSAP)

Hệ thống Web Admin được thiết kế theo tiêu chuẩn thẩm mỹ cao cấp **Lucian Design System**:
- **Bố cục Zero-Overlap (Không chồng lấn tọa độ)**: Thanh điều hướng `LucianSideRail` có tọa độ cố định (`74px` khi thu gọn, `240px` khi mở rộng), nút gập mở đặt ở hàng riêng bên trong thanh (In-rail toggle row), đảm bảo không bao giờ nhô ra đè lên nội dung Header hay bảng dữ liệu.
- **Tầng hiển thị z-index chuẩn hóa**: Thanh điều hướng (`3000`) -> Lớp mờ nền Backdrop (`3100`) -> Ngăn kéo Sheet/Modal (`3200`).
- **Bộ nhớ đệm tương tác thời gian thực (SWR & Deduplication)**: [operationalFetch](file:///apps/web-admin/src/lib/auth.ts) tự động gộp các yêu cầu mạng trùng lặp đồng thời (In-flight request deduplication), ngăn chặn ghi muộn (Late write prevention) và tự làm sạch khi đổi tài khoản.
- **Hoạt họa mượt mà với GSAP**: Tích hợp `@gsap/react` qua thư viện [motion.ts](file:///apps/web-admin/src/lib/motion.ts) giúp chuyển cảnh KPI, bảng điều khiển và modal phản hồi mượt mà, chuyên nghiệp.
