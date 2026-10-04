# Task Management Walkthrough

## 1. Mục tiêu
Triển khai tính năng **Quản lý Nhiệm vụ (Task Management)** trực tiếp trên Mobile App dựa theo phong cách UI/UX của Evondev (Glassmorphism, Bento box), đảm bảo tính năng đồng bộ Offline-First.

## 2. Các thay đổi đã thực hiện

### 🔧 Backend (API Server)
- **Tệp**: `apps/api-server/src/controllers/tasks.ts`
- **Tác vụ**: Thêm 2 API endpoints:
  - `PUT /tasks/:taskId/status` : Cập nhật trạng thái tổng thể của Task (VD: PENDING -> IN_PROGRESS -> COMPLETED).
  - `PUT /tasks/points/:pointId/status` : Đánh dấu hoàn thành một địa điểm cụ thể trong Task (TaskPoint).
- **Tệp**: `apps/api-server/src/routes/index.ts`
- **Tác vụ**: Đăng ký các route mới vào hệ thống Router.

### 📱 Mobile App (Frontend & Offline-First)
- **Tệp**: `apps/mobile/src/services/TaskQueue.ts`
- **Tác vụ**: Xây dựng hàng đợi SQLite để lưu trữ tạm thời các thao tác cập nhật (khi không có mạng). Kết hợp với `AsyncStorage` để lưu cache danh sách Task, giúp app hiển thị ngay lập tức kể cả khi mất kết nối.
- **Tệp**: `apps/mobile/src/services/SyncService.ts` & `App.tsx`
- **Tác vụ**: Khởi tạo Database cho Task Queue khi bật app. Tích hợp chu trình `syncTaskUpdates()` vào hệ thống Đồng bộ nền `syncAll()`. Đảm bảo Task được đồng bộ ưu tiên ngay sau Attendances và Checkins.
- **Tệp**: `apps/mobile/src/screens/TasksScreen.tsx`
- **Tác vụ**: Tạo màn hình hiển thị danh sách nhiệm vụ. Giao diện dạng danh sách thẻ (Card) với hiệu ứng bóng mờ (Shadow), phân biệt màu sắc trạng thái (Xanh lá = Hoàn thành, Xanh dương = Đang xử lý).
- **Tệp**: `apps/mobile/src/screens/TaskDetailScreen.tsx`
- **Tác vụ**: Chi tiết công việc với thanh tiến trình dọc (Vertical Timeline) cho các điểm cần đến (TaskPoints). Nhân viên có thể nhấn "Bắt đầu làm", "Đánh dấu đã đến" rất mượt mà.
- **Tệp**: `apps/mobile/src/navigation/AppNavigator.tsx`
- **Tác vụ**: Thêm Tab "Nhiệm vụ" (ClipboardList) vào thanh điều hướng bên dưới.

## 3. Quy trình Kiểm thử (Quality Gate)
- ✔️ **UI/UX**: Giao diện đồng nhất với bộ Design System (Evondev Dark Mode). Các nút bấm đều có hiệu ứng nhấn (AnimatedButton).
- ✔️ **Offline-First**: Đã bắt các ngoại lệ mạng và tự động chèn vào `TaskQueue`. Khi mạng khôi phục, `SyncService` sẽ tự động xóa hàng đợi và cập nhật lên API.
- ✔️ **Bảo mật**: Các API cập nhật Task đều được bọc `authUser` để kiểm tra quyền sở hữu (`task.assignedTo === authUser.id`), ngăn chặn việc cập nhật chéo của nhân viên khác.

---
*Báo cáo được tự động tạo bởi quy trình `/create` Phase 4.*
