# TỔNG QUAN HỆ THỐNG (SYSTEM OVERVIEW)

## 1. Tổng quan
- **Vai trò ứng dụng**: Hệ thống quản lý nhân sự đi thực địa, bao gồm chấm công (check-in/out), theo dõi tọa độ GPS chạy ngầm, chụp ảnh hiện trường có gắn tọa độ, và một bảng điều khiển (dashboard) dành cho quản lý.
- **Cấu trúc Monorepo**:
  - `apps/mobile`: Ứng dụng di động (React Native / Expo). Xử lý giao diện người dùng, theo dõi GPS nền, camera, SQLite offline.
  - `apps/api-server`: Backend API (Express). Xử lý logic, kết nối DB bằng Prisma, Socket.IO realtime, node-cron.
  - `apps/web-admin`: Dashboard web dành cho quản lý (Next.js).
  - `packages/shared-types`: Chứa các interface/type chia sẻ dùng chung cho cả 3 dự án trên.

---

## 2. Dữ liệu (Prisma Schema Models)
Các bảng dữ liệu cốt lõi định nghĩa trong `apps/api-server/prisma/schema.prisma`:
- **`User`**: Lưu hồ sơ nhân viên (`username`, `role`, `isActive`, `avatarUrl`). Liên kết khóa ngoại với các bảng dưới.
- **`Organization`**: Bảng gốc định danh Tenant (Mỗi user đều thuộc một organizationId).
- **`Attendance`**: Lưu ca làm việc (`userId`, `startTime`, `startLatitude/Longitude`, `endTime`, `endLatitude/Longitude`).
- **`Checkin`**: Lưu điểm danh dọc đường (`userId`, `type` như REGULAR/OVERTIME, `latitude/longitude`, `imageUrl`, `syncStatus`).
- **`Location`**: Quỹ đạo GPS (`userId`, `latitude`, `longitude`, `speed`, `deviceTime`).
- **`Task`** và **`TaskPoint`**: Giao việc (`assignedTo`, `status`: PENDING, IN_PROGRESS, COMPLETED).

---

## 3. Các luồng (Flows) chính

### a) Điểm danh Check-in có ảnh (Hiện trường)
```mermaid
sequenceDiagram
    Mobile->>Mobile: Chụp ảnh bằng camera sau, lưu file tạm local
    Mobile->>API: POST /checkins (multipart/form-data: tọa độ, loại, ảnh)
    API->>SupabaseStorage: Upload lên bucket 'checkins'
    API->>DB: Ghi dòng mới vào bảng Checkin kèm imageUrl
    API->>WebAdmin: Socket emit 'new_checkin'
    WebAdmin->>WebAdmin: Hiển thị ngay trên Dashboard realtime
```
*Giải thích*: Ảnh được nén và lưu tạm ở mobile, gửi đi qua form-data. API đẩy ảnh trực tiếp vào bucket Supabase `checkins`, sau đó ghi DB và báo Socket cho Web-Admin hiện ảnh trên bản đồ ngay lập tức.

### b) Cập nhật hồ sơ & Đổi mật khẩu
```mermaid
sequenceDiagram
    Mobile->>API: 1. PUT /auth/me (Tên, SDT...)
    API-->>Mobile: OK
    Mobile->>API: 2. POST /auth/me/avatar (form-data: ảnh avatar)
    API->>SupabaseStorage: Upload lên bucket 'avatars' (Xóa file tạm server)
    API-->>Mobile: OK (kèm URL mới)
    Mobile->>Mobile: Lưu AsyncStorage thông tin user mới (kèm avatarVersion)
    Mobile->>API: Đổi MK: POST /auth/password/change (Pass cũ, Pass mới)
```
*Giải thích*: Cập nhật hồ sơ tách làm hai bước độc lập: Sửa chữ (`PUT`) trước, Đổi ảnh (`POST`) sau. Mobile dùng biến `avatarVersion` gắn vào URL để bẻ cache ảnh của React Native.

### c) Bắt đầu / Kết thúc ca làm việc
- Khôi phục ca: Nếu app crash, dùng `GET /attendance/current` kết hợp sự kiện socket `shift_restored`.
- Logic `startShift` mang tính idempotent. Ca mở quá 16 giờ sẽ bị API từ chối bỏ qua.

### d) Theo dõi GPS nền và Realtime (Xử lý mốc 0,0)
Phân biệt 2 loại mốc tọa độ `(0,0)`:
1. **Tọa độ `(0,0)` do check-in tăng ca (OVERTIME)**: Mobile không gửi, Server chủ động lọc/từ chối tại `/location/batch` và `/checkins`.
2. **Tọa độ `endLatitude/endLongitude = 0` do Cron đóng ca**: Nằm trong bảng `Attendance`. Web-admin không lấy trường này để vẽ bản đồ (đã kiểm chứng mã nguồn), tránh việc nhân viên bị vẽ ngoài đại dương.

---

## 4. Tương tác Realtime (Socket.IO)
- **API Server phát (emit) / Web-admin nhận (on)**:
  - `new_checkin`: Có Check-in mới.
  - `user_location_update`: Có điểm định vị mới (cá nhân).
  - `user_locations_batch`: Có tập định vị mới (đẩy hàng loạt).
  - `user_heartbeat_update`: Nhịp tim để tính trạng thái online.
  - `user_presence`: Nhân viên online/offline.
  - `geofence_violation`: Ra/Vào vùng giới hạn.
  - `new_activity`: Có hoạt động mới.
  - `settings:updated`: Báo hiệu có cập nhật cấu hình hệ thống.
  - `force_logout`: Lệnh đuổi nhân viên khỏi phiên làm việc.
- **Mobile phát (emit) / API Server nhận (on)**:
  - `client_location_update`: Báo tọa độ tức thời.

---

## 5. Bảng Tra Cứu (Cheatsheets)

### 5.1. Bảng API Routes (`api-server/src/routes/index.ts`)
| Method | Đường dẫn | Controller | Auth? | Quyền (Permission) |
|--------|-----------|------------|-------|---------------------|
| POST | `/auth/login` | login | Không | Không |
| GET | `/files/local/:bucket/*` | serveLocalFile | Không | Không |
| GET | `/auth/me` | getMe | Có | Không |
| PUT | `/auth/me` | updateProfile | Có | Không |
| POST | `/auth/me/avatar` | uploadMyAvatar | Có | Không |
| POST | `/auth/me/push-token` | savePushToken | Có | Không |
| POST | `/auth/password/change` | changePassword | Có | Không |
| GET | `/files/checkins/:id/url` | getCheckinUrl | Có | Không |
| GET | `/tasks/:userId` | getTasks | Có | Không |
| PUT | `/tasks/:taskId/status` | updateTaskStatus | Có | Không |
| PUT | `/tasks/points/:id/status` | updateTaskPointStatus | Có | Không |
| POST | `/location/batch` | processLocationBatch | Có | Không |
| POST | `/checkins` | processCheckin | Có | `checkin.create` |
| POST | `/checkins/batch` | processCheckinBatch | Có | `checkin.create` |
| GET | `/attendance/current` | getCurrentShift | Có | Không |
| POST | `/attendance/start` | startShift | Có | Không |
| POST | `/attendance/end` | endShift | Có | Không |
| POST | `/tracking/heartbeat` | processHeartbeat | Có | Không |
| * | `/admin/*` | adminRouter | Có | *Đa số yêu cầu quyền Admin* |

### 5.2. Bảng Biến Môi Trường (Đọc chính xác theo code)
| Biến (Key) | Thành phần | Mục đích | Nơi đặt |
|---|---|---|---|
| `DATABASE_URL` | api-server, web-admin | Chuỗi kết nối đến DB PostgreSQL | `.env` / Render Env |
| `SUPABASE_URL` | api-server | URL kết nối API Supabase Storage | `.env` / Render Env |
| `SUPABASE_SERVICE_ROLE_KEY` | api-server | Khóa truy cập Storage (Vượt RLS) | `.env` / Render Env |
| `JWT_SECRET` | api-server | Ký/Giải mã token đăng nhập | `.env` / Render Env |
| `PORT` | api-server | Cổng chạy server backend | `.env` / Render Env |
| `RATE_LIMIT_LOGIN` | api-server | Hạn mức số lần gọi đăng nhập | `.env` / Render Env |
| `RATE_LIMIT_API` | api-server | Hạn mức số lần gọi chung | `.env` / Render Env |
| `NODE_ENV` | api-server | Xác định môi trường chạy (dev/prod) | `.env` / Render Env |
| `TEST_MODE_MOCK_STORAGE` | api-server | Bật để chuyển sang chế độ lưu ảnh local | `.env` / Render Env |
| `NEXT_PUBLIC_API_URL` | api-server, web-admin | Sinh route URL tạm cho ảnh Mock / Trỏ API | `.env` / Vercel Env |
| `EXPO_PUBLIC_API_URL` | mobile | Địa chỉ gốc kết nối đến backend API | `.env` (Mobile) |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` | mobile | Khóa API vẽ bản đồ Google Maps | `eas.json` (suy đoán) / `.env` |
- *Lưu ý: Biến `WEB_ADMIN_ORIGIN` có tồn tại trong file `.env.example` của api-server nhưng kiểm tra mã nguồn cho thấy code thực tế không hề đọc biến này.*

### 5.3. Bảng Local Storage (Mobile)
**SQLite (`fieldpulse.db`)**: Chứa 4 bảng đợi (queue) để đồng bộ offline.
- `locations` / `checkins` / `attendances` / `task_updates`

**AsyncStorage**:
- `auth_token`: Token JWT định danh.
- `user`: Thông tin rút gọn của hồ sơ cá nhân.
- `attendance_shift_status`: Cờ báo trạng thái ca (ví dụ: ACTIVE).
- `@tasks_cache_{userId}`: Caching hiển thị màn hình Task khi không có mạng.

### 5.4. RBAC (Quyền truy cập)
Hệ thống cấp quyền theo 4 vai trò chính: `SUPER_ADMIN`, `ADMIN`, `MANAGER`, `EMPLOYEE`.
- **`MANAGER`**: Phạm vi xem/duyệt dữ liệu được giới hạn theo phòng ban/team trong `ManagerAssignment`.
Middleware `loadAuthContext` đọc DB để nhúng `authUser` vào request. Lệnh `requirePermission('checkin.create')` kiểm tra xem Role hiện tại có quyền đó không.

### 5.5. Cron Jobs
- **Tên Job**: `autoCheckoutJob` (`apps/api-server/src/jobs/cron.ts`).
- **Thời gian chạy**: `17:30` (Múi giờ `Asia/Ho_Chi_Minh`) hàng ngày.
- Đóng các ca làm việc bị treo quá giờ.

---

## 6. Cơ chế Retry & Quarantine (SyncService - Mobile)

Quản lý hàng đợi SQLite tại Mobile có quy trình dự phòng ngắt lỗi và xử lý 401 như sau:
1. **Retry (Thử lại sau)**: Gặp lỗi Network Error (mất mạng) hoặc lỗi Server nội bộ (5xx). Hệ thống tăng `retries`, giữ `synced = 0` và tiếp tục thử lại ở chu kỳ **3 giây** kế tiếp *(tham chiếu: `apps/mobile/src/services/SyncService.ts`, dòng 56)*.
2. **Quarantine (Cách ly chống lặp)**: Gặp lỗi từ chối vĩnh viễn (400, 403, 413, 422). Hệ thống chuyển `synced` thành chuỗi trạng thái lỗi (vd: `OUT_OF_SHIFT` hoặc `HTTP_403`), đánh dấu thất bại vĩnh viễn để chống vòng lặp vô hạn.
3. **Bắt 401 (Unauthorized)**: Tự động đăng xuất, nhưng hàng đợi SQLite **ĐƯỢC BẢO LƯU**, sẽ gửi đi tiếp nếu đăng nhập lại thành công. Bỏ qua 401 nếu Content-Type không chứa JSON (chống việc bị Wi-Fi Captive Portals đăng xuất nhầm).

---

## 7. Rủi ro & Điểm yếu

1. **Cấu hình Storage Lỗi & Không Nhất Quán (NGUYÊN NHÂN GỐC)**:
   - **Lỗi mất ảnh**: `SUPABASE_URL` trên Render từng bị đặt là `dummy.supabase.co`. Lẽ ra sẽ gây lỗi 500 khi upload, nhưng biến `TEST_MODE_MOCK_STORAGE=true` lại được bật vô tình làm server lưu ảnh vào ổ cứng tạm (chết khi redeploy), che giấu hoàn toàn lỗi URL giả.
2. **Dùng chung Database giữa Dev và Prod**:
   - Dev và Prod đang dùng chung Supabase Project. Kết hợp với việc bật nhầm Mock, bản ghi lưu trên Prod DB nhưng file lại nằm ở local disk của Render hoặc Dev, gây ô nhiễm dữ liệu và gây nhầm lẫn khi chẩn đoán.
3. **Lỗi Rate Limit do Proxy (Đã xử lý)**:
   - Trên Render, server bị lỗi `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` do thiếu cấu hình `trust proxy`, làm rate limit hiểu sai IP. (Đã khắc phục bằng `app.set('trust proxy', 1)`).
4. **Nhánh Deploy của Render có thể bị sai lệch**:
   - Render theo dõi nhánh `main`; do đó các commit `94b37ce` và `61eae2c` chỉ có trên nhánh `feature/db-migration-and-web-admin`, cần merge qua PR để có hiệu lực.
5. **JWT Không Bị Thu Hồi Khi Đổi Mật Khẩu**:
   - JWT cấp 365 ngày không lưu blacklist.
6. **Đường dẫn `/files/local` công khai**:
   - Route `/files/local/:bucket/*` không bị chắn bởi auth middleware. Bất kỳ file nào lưu tạm chưa kịp xóa đều bị public ẩn danh.
7. **Khóa Google Maps**:
   - `eas.json` có thể chứa khóa API vẽ bản đồ của Google ở dạng plain-text.

---

## 8. Môi trường đang chạy (Runtime Environment)

- **Backend API (Render)**:
  - URL công khai: `https://tracking-ih70.onrender.com`
  - Gói tài nguyên: Miễn phí (Free Tier). Server tự ngủ đông sau 15 phút không có request. Đăng nhập lúc ngủ đông mất khoảng 35 giây.
- **Database / Storage (Supabase)**:
  - Máy chủ: Region `ap-northeast-1` (Tokyo).
  - Database vẫn hoạt động bình thường, chỉ có kết nối API tới Storage đang báo lỗi.
- **Ứng dụng Mobile (Expo EAS)**:
  - Profile Build: `preview`
  - OTA Channel: `preview`
  - Runtime Version: `1.0.1`
  - Quy định OTA: Phải publish thẳng vào branch `preview`.

---
### DANH SÁCH CHƯA KIỂM CHỨNG
1. Khóa Google Maps nằm trong `eas.json` (chưa rà soát trực tiếp file này).
2. Lỗi `fetch failed` của Supabase Storage chưa được khẳng định bằng một cú check-in thực tế trên thiết bị.
3. Next.js dashboard đang host ở Vercel (suy đoán thông qua thư mục `.vercel` có trong repo).
4. Tiến trình Build của Render đang "Live" hay "Failed" do lỗi Type TS2353 của cron.
