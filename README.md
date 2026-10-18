# 📍 FieldPulse — Enterprise Workforce Tracking System

![Next.js](https://img.shields.io/badge/Next.js-16.3-black?logo=next.js)
![React Native](https://img.shields.io/badge/React_Native-Expo-blue?logo=react)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-blue?logo=postgresql)
![Prisma](https://img.shields.io/badge/Prisma-ORM-teal?logo=prisma)

FieldPulse is a complete, high-performance Monorepo solution for real-time GPS tracking of field staff. Built with Enterprise-grade features, it seamlessly handles background location syncing, offline queueing, photo check-ins, and complex RBAC (Role-Based Access Control).

---

## 🌟 Key Features

### 🏢 **Enterprise Multi-Tenancy & RBAC**
- **Organizations & Departments**: Full support for tenant separation.
- **Dynamic Roles**: Advanced Role-Based Access Control (RBAC) separating Owners, Managers, and Staff.

### 📱 **Mobile App (React Native / Expo)**
- **Background GPS**: Persistent tracking even when the app is closed.
- **Offline-First**: Uses local SQLite queuing to store GPS/Check-in data when offline and auto-syncs when the network is restored.
- **Camera & Media**: Native photo check-ins and direct Avatar uploads via Expo Image Picker.

### 🗺️ **Real-time Web Admin (Next.js)**
- **Live Map Dashboard**: High-performance interactive map (Leaflet) with auto-updating markers via Socket.io.
- **Performance Optimized**: Achieves <1.2s LCP with `next/dynamic` lazy loading, Turbopack, and AVIF/WebP image optimizations.
- **Activity Feed**: Real-time log of check-ins, status changes, and employee movements.

### ⚡ **Backend API (Node.js)**
- **High Throughput**: Capable of 1000+ RPS with in-memory `lru-cache` and optimized PostgreSQL indexing `O(1)`.
- **Secure File Storage**: Handles multipart file uploads (Avatars, Check-ins) with automatic validation and compression.

---

## 🏗️ Architecture (Monorepo)

```text
├── apps/
│   ├── mobile/        # React Native (Expo) - Staff application
│   ├── web-admin/     # Next.js (Turbopack) - Manager dashboard
│   └── api-server/    # Express.js & Socket.io - Core backend
├── packages/
│   └── shared-types/  # TypeScript interfaces shared globally
├── prisma/            # PostgreSQL Schema & Migrations
└── docker-compose.yml # Full-stack containerization
```

## 📚 Technical Documentation
- [System Architecture Overview](SYSTEM_OVERVIEW.md)
- [API Reference Specification](docs/API_REFERENCE.md)

---

## 🚀 Quick Start

### 1. Prerequisites
- Node.js (v22.x recommended based on `engines` field)
- Docker & Docker Compose
- Expo Go (for running Mobile App)

### 2. Setup Database
```bash
docker-compose up -d db
```

### 3. Install & Configure
```bash
npm install
cp .env.example .env
# Push schema to database
cd apps/api-server && npm run db:push && npm run db:generate
```

### 4. Run Development Servers
```bash
# Start Backend API (Port 4000)
npm run dev:api

# Start Web Admin (Port 3000)
npm run dev:web

# Start Mobile Expo Server
cd apps/mobile && npm run start
```

## 📦 Production Deployment
The entire backend (API & Web Admin) can be deployed using Docker.
```bash
docker-compose up -d --build
```
*Note: The Mobile App requires `eas build` to generate standalone APK or IPA files.*

## 📜 UI/UX Component Provenance & Licensing

Hệ thống giao diện Web Admin (`apps/web-admin`) kết hợp giữa các component chuyển giao (port) từ thư viện và các component do đội ngũ tự phát triển theo nhu cầu nghiệp vụ của FieldPulse:

### 1. Component Port từ thư viện [Lucian UX/UI Prompt](https://lucianlabs.dev/uxui-prompt/) (MIT License)
Tác giả: Seokwoooo ([GitHub Repository](https://github.com/Seokwoooo/lucian-uxui-prompt)).
- **Nhóm 1 - Thông báo & Tooltip**:
  - `070`: Toast xếp chồng (`LucianStackingToast.tsx`)
  - `071`: Snackbar hoàn tác có đếm ngược (`LucianUndoSnackbar.tsx`)
  - `074`: Chuông & Trung tâm thông báo (`LucianNotificationBell.tsx`)
  - `076`: Tooltip lướt với phím tắt & hỗ trợ bàn phím (`LucianGlidingTooltip.tsx`)
- **Nhóm 2 - Trạng thái tải & Rỗng**:
  - `079`: Skeleton quét sáng chống nhảy layout CLS (`LucianBloomSkeleton.tsx`)
  - `085`: Kéo để làm mới cho thiết bị cảm ứng (`LucianPullToRefresh.tsx`)
  - `092`: Trạng thái rỗng kèm nút xóa bộ lọc (`LucianEmptySearchState.tsx`)
- **Nhóm 3 - Biểu đồ & Chỉ số Dashboard**:
  - `095`: Biểu đồ thanh tương tác (`LucianBarChart.tsx`)
  - `098`: Số cuộn thời gian thực kèm throttle socket (`LucianRollingNumber.tsx`)
  - `099`: Vòng tròn hoạt động 3 chỉ số chuyên cần/đúng giờ/ca làm (`LucianActivityRings.tsx`)
  - `163`: Thước đo Bullet Gauge tỷ lệ đúng giờ trong kỳ (`LucianBulletGauge.tsx`)
- **Nhóm 4 - Điều hướng & Điều khiển**:
  - `040`: Side Rail máy tính thu gọn/mở rộng (`LucianSideRail.tsx`)
  - `041`: Thanh tab di động 5 mục + Bottom Sheet "Thêm" (`LucianBottomTabBar.tsx`)
  - `046`: Command Palette tìm kiếm nhanh & phím tắt Ctrl+K (`LucianCommandPalette.tsx`)
  - `039`: Thanh tab dạng con nhộng lướt mượt mà (`LucianSlidingTabs.tsx`)
  - `047`: Bộ chọn chu kỳ thời gian kéo dãn linh hoạt (`LucianPeriodSegmented.tsx`)
  - `031`: Menu thả xuống tùy biến chuẩn WAI-ARIA (`LucianCustomSelect.tsx`)
  - `044`: Accordion câu hỏi thường gặp đóng/mở mượt mà (`LucianFaqAccordion.tsx`)
- **Nhóm 5 - Nút, Nhập liệu & Thời gian**:
  - `008`: Nút sao chép biến thành dấu tích kèm vệt quét sáng (`LucianCopyButton.tsx`)
  - `036`: Đo độ mạnh mật khẩu kèm quy tắc trực quan (`LucianPasswordStrength.tsx`)
  - `030`: Lịch chọn dải ngày trực quan (`LucianDateRangeCalendar.tsx`)
  - `109`: Lưới chọn giờ rảnh trong tuần (`LucianWeeklyAvailability.tsx`) — Đã tích hợp Database & API `GET/PUT /api/v1/admin/schedule/availability` (lưu giờ rảnh).
  - `110`: Bộ giải quyết xung đột ca trùng có hộp thoại xác nhận (`LucianScheduleConflictResolver.tsx`) — Đã tích hợp Database & API `PUT /api/v1/admin/schedule/shifts/:id/reschedule` (dời ca có server-side conflict check, availability check & audit log).

### 2. Component Mã Tự Viết (Custom-built Components)
Các component sau đây là **mã tự phát triển bởi đội ngũ kỹ sư FieldPulse** để đáp ứng các quy tắc an ninh, kiểm toán và dữ liệu hiện trường đặc thù của hệ thống (không mượn số hiệu catalog từ thư viện Lucian):
- **Widget sao chép nhanh (Code / Token Copy)**: `LucianCodeCopyWidget.tsx` / `LucianInlineCopyPill` — Widget sao chép mã tài khoản, mã nhân viên với phản hồi trực quan.
- **Hộp thoại xác nhận an ninh (Audit-safe Confirmation)**: `LucianAuditConfirmModal.tsx` — Hộp thoại xác nhận có đếm ngược 3 giây cho các hành động xóa/khóa tài khoản, phụ thuộc vào kiểm toán máy chủ backend (`logAuditEvent`).
- **Ma trận phân quyền RBAC**: `LucianPermissionMatrix.tsx` — Bảng tra cứu đối chiếu ma trận phân quyền hệ thống khớp trực tiếp với Route Guards và Middleware ở backend (`apps/api-server`).
- **Xác thực bằng chứng chấm công 3 yếu tố**: `LucianFieldProofModal.tsx` — Modal kiểm tra ảnh chụp hiện trường kết hợp tọa độ GPS thực địa và thời gian thiết bị chấm công.


