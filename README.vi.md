# 📍 FieldPulse — Hệ Thống Quản Lý & Theo Dõi Nhân Sự Chuyên Nghiệp

![Next.js](https://img.shields.io/badge/Next.js-16.3-black?logo=next.js)
![React Native](https://img.shields.io/badge/React_Native-Expo-blue?logo=react)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-blue?logo=postgresql)
![Prisma](https://img.shields.io/badge/Prisma-ORM-teal?logo=prisma)

FieldPulse là một giải pháp Monorepo toàn diện dùng để theo dõi vị trí GPS thời gian thực của nhân viên hiện trường. Hệ thống được trang bị các tính năng cấp Doanh nghiệp (Enterprise) như: đồng bộ dữ liệu ngoại tuyến (Offline queueing), định vị chạy ngầm (Background GPS), chấm công bằng hình ảnh, và hệ thống phân quyền phức tạp (RBAC).

---

## 🌟 Tính Năng Nổi Bật

### 🏢 **Đa Tổ Chức (Multi-Tenancy) & Phân Quyền (RBAC)**
- **Phòng ban & Đội nhóm**: Hỗ trợ phân tách dữ liệu độc lập cho từng tổ chức.
- **Vai trò Động (Dynamic Roles)**: Hệ thống phân quyền RBAC nâng cao, tách biệt rõ ràng quyền hạn giữa Chủ sở hữu (Owner), Quản lý (Manager) và Nhân viên.

### 📱 **Ứng Dụng Mobile (React Native / Expo)**
- **GPS Chạy Ngầm**: Tiếp tục theo dõi và ghi nhận vị trí ngay cả khi tắt ứng dụng.
- **Ưu tiên Ngoại tuyến (Offline-First)**: Sử dụng hàng đợi SQLite cục bộ để lưu trữ GPS/Check-in khi mất mạng và tự động đồng bộ (Auto-sync) khi có kết nối lại.
- **Chụp Ảnh & Media**: Hỗ trợ chấm công bằng Camera gốc và cho phép tải ảnh đại diện (Avatar) trực tiếp từ thư viện qua Expo Image Picker.

### 🗺️ **Bảng Điều Khiển Web Admin (Next.js)**
- **Bản đồ Thời gian thực**: Tích hợp bản đồ hiệu năng cao (Leaflet), tự động cập nhật vị trí nhân viên thông qua Socket.io.
- **Tối Ưu Siêu Tốc**: Đạt tốc độ hiển thị nội dung lớn nhất (LCP) <1.2s nhờ công nghệ `next/dynamic` lazy loading, biên dịch bằng Turbopack, và nén ảnh tự động chuẩn AVIF/WebP.
- **Nhật ký Hoạt động**: Luồng dữ liệu (Feed) liên tục hiển thị trạng thái check-in và di chuyển của nhân viên.

### ⚡ **Backend API (Node.js)**
- **Chịu Tải Cao (High Throughput)**: Có khả năng xử lý hơn 1000+ Request/giây nhờ bộ đệm bộ nhớ `lru-cache` và các chỉ mục (Index) PostgreSQL được tối ưu hóa `O(1)`.
- **Lưu Trữ File An Toàn**: Xử lý tải lên file đa phần (Avatar, Check-ins) với cơ chế tự động xác thực và nén dung lượng.

---

## 🏗️ Cấu Trúc Mã Nguồn (Monorepo)

```text
├── apps/
│   ├── mobile/        # React Native (Expo) - Ứng dụng Nhân viên
│   ├── web-admin/     # Next.js (Turbopack) - Bảng điều khiển Quản lý
│   └── api-server/    # Express.js & Socket.io - Máy chủ API Cốt lõi
├── packages/
│   └── shared-types/  # TypeScript interfaces dùng chung cho toàn dự án
├── prisma/            # Lược đồ PostgreSQL & Migrations
└── docker-compose.yml # Đóng gói toàn hệ thống
```

## 📚 Tài Liệu Kỹ Thuật Chi Tiết
- [Tổng quan Kiến trúc Hệ thống (System Overview)](SYSTEM_OVERVIEW.md)
- [Đặc tả Giao diện Lập trình (API Reference)](docs/API_REFERENCE.md)

---

## 🚀 Hướng Dẫn Cài Đặt Nhanh

### 1. Yêu Cầu Cấu Hình
- Node.js (v22.x khuyến nghị theo `engines` cấu hình)
- Docker & Docker Compose
- Expo Go (Dùng để chạy thử Mobile App)

### 2. Khởi Động Database
```bash
docker-compose up -d db
```

### 3. Cài Đặt & Cấu Hình
```bash
npm install
cp .env.example .env
# Cập nhật schema vào database
cd apps/api-server && npm run db:push && npm run db:generate
```

### 4. Chạy Máy Chủ Phát Triển (Development)
```bash
# Bật Backend API (Port 4000)
npm run dev:api

# Bật Web Admin (Port 3000)
npm run dev:web

# Bật Mobile Expo Server
cd apps/mobile && npm run start
```

## 📦 Triển Khai Thực Tế (Production)
Toàn bộ khối Backend (API & Web Admin) có thể được triển khai dễ dàng bằng Docker.
```bash
docker-compose up -d --build
```
*Lưu ý: Đối với ứng dụng Mobile, bạn cần sử dụng `eas build` để xuất ra file APK (Android) hoặc IPA (iOS) độc lập.*
