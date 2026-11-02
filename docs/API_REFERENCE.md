# 📘 TÀI LIỆU KỸ THUẬT GIAO DIỆN LẬP TRÌNH (API REFERENCE)
> **Phiên bản API**: `v1`  
> **Giao thức**: RESTful over HTTPS + WebSocket (Socket.IO)  
> **Mã hóa dữ liệu**: JSON (`Content-Type: application/json`) hoặc Multipart (`multipart/form-data`) cho tệp tin.  
> **Cơ chế xác thực**: JSON Web Token (JWT) qua Header `Authorization: Bearer <token>`.

---

## 1. Tiêu Chuẩn Phản Hồi Chung (Response Standard)

### Phản hồi thành công (Success Response):
```json
{
  "success": true,
  "data": { ... }
}
```
*(Hoặc trả về trực tiếp mảng `[...]` / thực thể JSON `{ ... }` tùy endpoint tiêu chuẩn)*

### Phản hồi lỗi (Error Response):
```json
{
  "error": "Mô tả chi tiết nguyên nhân lỗi",
  "code": "ERROR_IDENTIFIER" // Tùy chọn
}
```

| HTTP Status | Ý nghĩa |
| :---: | :--- |
| `200 OK` | Yêu cầu xử lý thành công. |
| `201 Created` | Tài nguyên mới đã được tạo thành công. |
| `400 Bad Request` | Tham số gửi lên không hợp lệ hoặc thiếu trường bắt buộc. |
| `401 Unauthorized` | Token không hợp lệ, hết hạn hoặc không được cung cấp. |
| `403 Forbidden` | Tài khoản không có đủ quyền thực hiện hành động này. |
| `404 Not Found` | Không tìm thấy tài nguyên yêu cầu. |
| `409 Conflict` | Xung đột dữ liệu (ví dụ: không thể xóa phòng ban đang có nhân sự). |
| `429 Too Many Requests` | Vượt ngưỡng giới hạn gọi API (Rate Limit). Xem header `Retry-After`. |
| `500 Internal Error` | Lỗi máy chủ nội bộ. |

---

## 2. Nhóm API Xác Thực & Hồ Sơ (`/api/v1/auth`)

### 2.1. Đăng nhập (`POST /auth/login`)
- **Mục đích**: Xác thực người dùng và nhận JWT token.
- **Giới hạn gọi (Rate Limit)**: Tối đa 10 lần trong 15 phút trên mỗi IP.
- **Body**:
  ```json
  {
    "username": "cuong.vo",
    "password": "SecretPassword123@"
  }
  ```
- **Phản hồi 200 OK**:
  ```json
  {
    "token": "eyJhbGciOiJIUzI1NiIsIn...",
    "user": {
      "id": "uuid-v4",
      "username": "cuong.vo",
      "fullName": "Võ Ngọc Cường",
      "role": "MANAGER",
      "attendanceMode": "NORMAL",
      "organizationId": "org-uuid-v4"
    }
  }
  ```

### 2.2. Lấy hồ sơ của tôi (`GET /auth/me`)
- **Header**: `Authorization: Bearer <token>`
- **Phản hồi 200 OK**:
  Trả về thông tin chi tiết của người dùng, quyền hạn, thông tin phòng ban, tổ chức và số phiên bản avatar (`avatarVersion`).

### 2.3. Cập nhật hồ sơ cá nhân (`PUT /auth/me`)
- **Body**:
  ```json
  {
    "fullName": "Võ Ngọc Cường",
    "phone": "0987654321",
    "email": "cuong@company.com"
  }
  ```

### 2.4. Đổi mật khẩu (`POST /auth/password/change`)
- **Body**:
  ```json
  {
    "currentPassword": "OldPassword123@",
    "newPassword": "NewStrongPassword456@"
  }
  ```

---

## 3. Nhóm API Ca Làm Việc & Chấm Công (`/api/v1/attendance` & `/checkins`)

### 3.1. Bắt đầu ca làm việc (`POST /attendance/start`)
- **Tính chất**: Idempotent. Nếu đã có ca đang mở, trả về ca hiện tại.
- **Body**:
  ```json
  {
    "latitude": 10.7769,
    "longitude": 106.7009,
    "accuracy": 12.5,
    "deviceTime": "2026-10-18T08:00:00.000Z"
  }
  ```

### 3.2. Kết thúc ca làm việc (`POST /attendance/end`)
- **Body**:
  ```json
  {
    "latitude": 10.7770,
    "longitude": 106.7010,
    "accuracy": 15.0,
    "deviceTime": "2026-10-18T17:30:00.000Z"
  }
  ```

### 3.3. Lấy thông tin ca hiện hành (`GET /attendance/current`)
- **Mục đích**: Kiểm tra nhân viên có đang trong ca làm việc hay không để khôi phục giao diện tracking sau khi khởi động app.

### 3.4. Điểm danh hiện trường kèm ảnh (`POST /checkins`)
- **Content-Type**: `multipart/form-data`
- **Fields**:
  - `photo`: File ảnh JPEG/PNG (tối đa 5MB)
  - `latitude`: Tọa độ vĩ độ (Float)
  - `longitude`: Tọa độ kinh độ (Float)
  - `type`: `REGULAR` hoặc `OVERTIME`
  - `note`: Ghi chú hiện trường (tùy chọn)
  - `deviceTime`: Thời điểm chụp theo đồng hồ thiết bị

### 3.5. Đồng bộ hàng loạt check-in ngoại tuyến (`POST /checkins/batch`)
- **Body**:
  ```json
  {
    "checkins": [
      {
        "eventId": "local-uuid-1",
        "latitude": 10.7769,
        "longitude": 106.7009,
        "type": "REGULAR",
        "deviceTime": "2026-10-18T09:30:00Z"
      }
    ]
  }
  ```

---

## 4. Nhóm API Định Vị GPS & Ngoại Tuyến (`/api/v1/location`)

### 4.1. Gửi gói tọa độ GPS ngoại tuyến (`POST /location/batch`)
- **Body**:
  ```json
  {
    "locations": [
      {
        "eventId": "loc-uuid-1",
        "latitude": 10.7769,
        "longitude": 106.7009,
        "speed": 15.2,
        "accuracy": 8.0,
        "heading": 180.0,
        "deviceTime": "2026-10-18T08:15:00Z"
      }
    ]
  }
  ```
- **Xử lý đặc biệt**: Tọa độ lỗi `(0, 0)` sẽ tự động bị server loại bỏ.

---

## 5. Nhóm API Ngày Miễn Trừ Chấm Công (`/api/v1/exempt-days`)

Áp dụng cho nhân viên diện đặc thù `attendanceMode = 'EXEMPT'` (ví dụ cán bộ ngoại giao, cấp quản lý cấp cao).

### 5.1. Xem ngày miễn trừ của tôi (`GET /exempt-days/my`)
- **Query**: `?month=2026-10`

### 5.2. Đăng ký ngày miễn trừ (`POST /exempt-days/my`)
- **Body**:
  ```json
  {
    "date": "2026-10-25",
    "reason": "Nghỉ phép theo chế độ công tác đặc thù"
  }
  ```

### 5.3. Hủy đăng ký ngày miễn trừ (`DELETE /exempt-days/my/:date`)

---

## 6. Nhóm API Quản Trị & Báo Cáo (`/api/v1/admin`)

Tất cả các route yêu cầu xác thực và phân quyền RBAC tương ứng.

### 6.1. Bảng điều khiển (`GET /admin/dashboard`)
- **Quyền**: `reports.view`
- **Mô tả**: Trả về thống kê tổng nhân sự, số lượng đang trong ca, số lượng mất tín hiệu GPS (STALE), số lượng chưa vào ca.

### 6.2. Danh sách nhân sự & Lịch sử di chuyển
- `GET /admin/employees`: Danh sách nhân viên trong phạm vi quản lý.
- `GET /admin/employees/:id/history?date=YYYY-MM-DD`: Lịch sử ca và checkin.
- `GET /admin/employees/:id/route?date=YYYY-MM-DD`: Tọa độ GPS liên tục để vẽ đường đi.
- `GET /admin/employees/:id/locations?page=1&limit=50`: Danh sách tọa độ phân trang.

### 6.3. Quản lý tài khoản nhân viên
- `GET /admin/accounts`: Danh sách tài khoản người dùng trong tổ chức.
- `POST /admin/accounts`: Tạo tài khoản mới.
- `PUT /admin/accounts/:id/status`: Khóa hoặc kích hoạt tài khoản (`{ "isActive": false }`).
- `PUT /admin/accounts/:id/reset-password`: Đặt lại mật khẩu.
- `DELETE /admin/accounts/:id`: Xóa tài khoản (bảo vệ toàn vẹn: trả về 409 Conflict nếu tài khoản có dữ liệu ràng buộc ca làm việc).

### 6.4. Quản lý cơ cấu tổ chức & Phân quyền Manager (XOR Semantics)
- `GET/POST/PUT/DELETE /admin/departments`: Quản lý phòng ban.
- `GET/POST/PUT/DELETE /admin/teams`: Quản lý đội nhóm.
- `GET/POST/DELETE /admin/manager-assignments`: Phân quyền quản lý.
  - **Quy tắc XOR**: Mỗi chỉ định quản lý chỉ được gán cho một Phòng ban HOẶC một Đội nhóm cụ thể, không được rỗng cả hai.

### 6.5. Hàng rào địa lý (Geofences)
- `GET/POST/PUT/DELETE /admin/geofences`: Quản trị ranh giới làm việc cho phép nhân viên check-in hợp lệ.

### 6.6. Sổ quỹ thu chi (`/admin/fund`)
Chỉ **ACCOUNTANT** hoặc **SUPER_ADMIN** (ngoài ra trả `403 PAYROLL_ACCOUNTANT_REQUIRED`). Số tiền là số nguyên VND. Số dư hệ thống được tính lũy kế theo `transactionDate`, nên khoản ghi bù (ngày cũ) và khoản bị hủy đều tự cân lại số dư các dòng sau.

| Method | Đường dẫn | Chức năng |
| :--- | :--- | :--- |
| `GET` | `/admin/fund/transactions?from=YYYY-MM-DD&to=YYYY-MM-DD&type=IN\|OUT&categoryId=&includeVoided=true\|false` | Danh sách biến động + `summary` (số dư hiện tại/đầu kỳ/cuối kỳ, số dư NH gần nhất, tổng thu/chi, tổng theo hạng mục, số khoản lệch) |
| `POST` | `/admin/fund/transactions` | Ghi 1 khoản THU/CHI. **Multipart**: `type`, `categoryId`, `amount`, `transactionDate` (ISO), `description`, `recipientUserId?`, `recipientName?`, `bankBalanceAfter?`, `proof` (ảnh JPG/PNG/WEBP ≤ 5MB, **bắt buộc**) |
| `POST` | `/admin/fund/transactions/:id/void` | Hủy khoản (không xóa). Body: `{ "reason": "..." }`. Hủy 2 lần trả `409 FUND_ALREADY_VOIDED` |
| `GET` | `/admin/fund/transactions/:id/proof-url` | Signed URL ảnh chứng từ (hết hạn sau 10 phút) |
| `GET` | `/admin/fund/recipients` | Nhân viên đang hoạt động để chọn người nhận tiền |
| `GET` | `/admin/fund/categories?includeInactive=true` | Hạng mục thu/chi. Lần đầu gọi, server tự tạo hạng mục mặc định cho tổ chức |
| `POST` | `/admin/fund/categories` | **SUPER_ADMIN**. Thêm hạng mục: `{ "type": "IN" \| "OUT", "name": "Xăng xe" }`. Trùng tên trả `409 FUND_CATEGORY_EXISTS` |
| `PATCH` | `/admin/fund/categories/:id` | **SUPER_ADMIN**. Đổi tên / ẩn-hiện: `{ "name"?: "...", "isActive"?: false }` |

Mỗi khoản trả về có `balanceAfter` (số dư hệ thống sau khoản đó), `bankBalanceAfter` (số kế toán nhập theo thông báo ngân hàng), `isMatched` (`true` khớp, `false` lệch, `null` chưa nhập số dư NH hoặc đã hủy) và `mismatchAmount` (= ngân hàng − hệ thống).

Khi ghi khoản mới, Super Admin (trừ người tự ghi) nhận push + thông báo trong app loại `FUND_TRANSACTION`.

---

## 7. Realtime WebSockets (Socket.IO)

- **Địa chỉ kết nối**: `wss://<host>/?token=<JWT_TOKEN>`
- **Sự kiện gửi từ Client**:
  - `location_update`: `{ latitude: number, longitude: number, speed: number, accuracy: number, timestamp: string }`
- **Sự kiện nhận từ Server**:
  - `employee_location`: `{ userId: string, name: string, latitude: number, longitude: number, status: string }`
  - `new_checkin`: `{ checkinId: string, userId: string, userName: string, imageUrl: string, type: string, createdAt: string }`
  - `attendance_updated`: `{ userId: string, action: "STARTED" | "ENDED", timestamp: string }`
  - `fund_transaction`: `{ action: "CREATED" | "VOIDED", transaction: FundTransaction }`. Chỉ gửi tới phòng riêng của SUPER_ADMIN và ACCOUNTANT trong tổ chức.
