# Bảo Long Hub: tên và logo của hệ thống

Ngày 10/11/2026. Chủ nói: hệ thống không còn là một ứng dụng riêng ("FieldPulse") mà là một hệ sinh thái (chấm công, kế toán, lương, quản trị website), nên cần tên và logo hợp với cấu hình hiện tại.

## Đã chọn (đổi được bằng một chỗ)

- **Tên: Bảo Long Hub.** "Hub" là nơi mọi phần nối vào; "Bảo Long" là tên công ty. Câu mô tả: *Chấm công, kế toán, lương và website trong một hệ thống.*
- **Logo:** một chấm ở giữa nối với ba chấm trên một vòng tròn, trắng trên nền xanh navy của giao diện (#1B2F5B). Ý nghĩa: một trung tâm, nhiều phần cùng kết nối. Không dùng cam. Dùng được ở cỡ nhỏ (32 px) và làm icon màn hình chính.

## Nằm ở đâu trong mã

| Thứ | Nơi |
|---|---|
| Tên, mô tả, tên công ty | `apps/web-admin/src/config/branding.ts` (một chỗ; thanh điều hướng, hộp Hỗ trợ, Cài đặt lấy từ đây) |
| Biểu tượng (React, đổi màu theo chỗ đặt) | `apps/web-admin/src/components/brand/HubMark.tsx` |
| Icon tab trình duyệt, icon iPhone, icon màn hình chính | `src/app/icon.svg`, `src/app/apple-icon.png`, `public/icons/app-192.png`, `app-512.png`, sinh bằng `node scripts/generate-hub-brand.cjs` từ cùng một hình |
| Chữ trên trang đăng nhập, tiêu đề tab, manifest | `src/app/login/page.tsx`, `src/app/layout.tsx`, `src/app/manifest.ts` |

Muốn đổi tên hoặc hình: sửa `branding.ts` (tên) hoặc `HubMark.tsx` và `generate-hub-brand.cjs` (hình), chạy lại script sinh icon.

## Cố ý chưa đổi (và vì sao)

| Chỗ | Lý do | Việc cần |
|---|---|---|
| **App điện thoại**: tên dưới biểu tượng, biểu tượng khởi chạy, màn hình chờ | Là phần gốc của app: chỉ đổi được bằng **bản APK mới** (cập nhật OTA không đổi được). Chữ trong app đổi được bằng OTA | Chủ xem tên và logo này rồi đồng ý thì mình đổi app và dựng APK mới |
| **Điều khoản sử dụng** (`apps/api-server/src/controllers/terms.ts`) có chữ "FieldPulse" | Là văn bản người dùng đã đồng ý; đổi chữ thường kéo theo nâng số phiên bản và bắt mọi người đồng ý lại | Chủ quyết có đổi và bắt đồng ý lại không |
| Thư mục Google Drive **"FieldPulse - Chứng từ kế toán"** (`driveStorageLogic.ts`) | Hệ thống tìm thư mục gốc theo đúng tên này; đổi tên trong mã sẽ tạo thư mục thứ hai và lạc chứng từ cũ | Nếu muốn đổi: đổi tên thư mục trên Drive và trong mã cùng lúc |
| Các **video và tệp hướng dẫn tĩnh** (`public/guides`, `payroll-guide`...) ghi "FieldPulse" | Là tệp được sinh sẵn từ kịch bản quay; sinh lại cả bộ rất tốn | Làm khi cập nhật hướng dẫn lần sau |
| Tên công ty đã lưu trong **Cài đặt** (cơ sở dữ liệu) nếu từng nhập "FieldPulse" | Là dữ liệu của chủ, không tự đổi | Chủ sửa ở Cài đặt › Tên công ty |
| Chú thích trong mã và tên lớp CSS tiền tố `fp-` | Không nhìn thấy; đổi chỉ làm nhiễu diff | không |
