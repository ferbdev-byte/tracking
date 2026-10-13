# FieldPulse Web Admin

Hệ thống quản trị giám sát nhân sự hiện trường, định vị thời gian thực và chấm công tự động cho doanh nghiệp.

## Khởi chạy môi trường phát triển (Development)

Chạy lệnh phát triển cục bộ:

```bash
npm run dev
# hoặc
pnpm dev
# hoặc
yarn dev
```

Mở [http://localhost:3000](http://localhost:3000) trên trình duyệt để sử dụng giao diện quản trị.

## Thư viện giao diện & Bản quyền (UI Components & License)

Hệ thống giao diện tương tác cao cấp của FieldPulse được tích hợp và tùy biến từ bộ sưu tập thành phần mã nguồn mở **[Lucian UX/UI Prompt](https://lucianlabs.dev/uxui-prompt/)** (Tác giả: Seokwoooo).
- **Giấy phép**: MIT License (c) 2026 Seokwoooo
- **Kho lưu trữ gốc**: [https://github.com/Seokwoooo/lucian-uxui-prompt](https://github.com/Seokwoooo/lucian-uxui-prompt)
- Mọi thành phần được ánh xạ trực tiếp sang hệ thống Design Tokens `--fp-*` của FieldPulse, tuân thủ hỗ trợ Dark/Light theme, thao tác một tay trên thiết bị di động (Mobile-First >= 44px touch targets), khả năng truy cập bàn phím (WCAG a11y) và tôn trọng thiết lập giảm chuyển động `prefers-reduced-motion`.

## Tài liệu sử dụng

Xem tài liệu hướng dẫn vận hành chi tiết dành cho quản trị viên trực tiếp tại đường dẫn `/help` sau khi đăng nhập vào hệ thống.

