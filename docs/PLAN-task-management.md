# PLAN: Quản lý Nhiệm vụ (Task Management) cho Mobile App

## 1. Tổng quan & Mục tiêu (The "What" and "Why")
- **Mục tiêu**: Cho phép nhân viên hiện trường nhận, xem và cập nhật tiến độ công việc (Tasks) được giao trực tiếp trên điện thoại.
- **Giá trị cốt lõi**: Khép kín quy trình làm việc. Nhân viên không chỉ biết mình đang ở đâu (Tracking) mà còn biết mình phải làm gì (Task), tại địa điểm nào (TaskPoint).
- **Trải nghiệm (UX)**: Giao diện theo chuẩn thiết kế Bento Box / Glassmorphism (evondev-uiux) đã áp dụng. Có khả năng hoạt động Offline-First.

## 2. Phân tích Hiện trạng
- **Backend (API)**: Đã có DB Schema cho `Task` và `TaskPoint`. Đã có API lấy danh sách task (`GET /tasks/:userId`).
- **Thiếu sót Backend**: Chưa có API để nhân viên cập nhật trạng thái Task (từ PENDING -> IN_PROGRESS -> COMPLETED) và TaskPoint.
- **Mobile**: Chưa có giao diện Danh sách công việc và Chi tiết công việc. Chưa có cơ chế đồng bộ Offline cho Task.

## 3. Lộ trình Triển khai (Phase 3 Choreography)

### Bước 1: 🛠 Backend Specialist
- Mở rộng `apps/api-server/src/controllers/tasks.ts`.
- Thêm API: `PUT /tasks/:taskId/status` (Cập nhật trạng thái Task chung).
- Thêm API: `PUT /tasks/points/:pointId/status` (Đánh dấu đã đến điểm / hoàn thành điểm).
- Đăng ký các route mới vào `routes/index.ts`.

### Bước 2: 📱 Frontend Specialist (Mobile)
- **Offline Sync (SQLite)**: Tạo `TaskQueue.ts` để lưu trữ tạm thời các thao tác cập nhật task khi mất mạng.
- **Tích hợp SyncService**: Thêm logic đồng bộ Task vào chu kỳ `syncAll`.
- **UI/UX**: 
  - Tạo `TasksScreen.tsx` (Màn hình danh sách công việc).
  - Tạo `TaskDetailScreen.tsx` (Chi tiết công việc và các điểm đến - TaskPoints).
  - Áp dụng các Component cao cấp từ `ui-ux` (LinearGradient, BlurView, Bento Box).
  - Thêm tab "Nhiệm vụ" (ClipboardList icon) vào thanh điều hướng `AppNavigator.tsx`.

### Bước 3: 🔒 Quality Inspector & Test Engineer
- Kiểm tra tính bảo mật của API (Authorization check).
- Kiểm tra lỗi đồng bộ Offline (khi tắt mạng nhấn hoàn thành task, bật mạng lên task phải được đồng bộ).

---
*Vui lòng duyệt Kế hoạch này để Jarvis chuyển sang Phase 3 (Surgical Execution).*
