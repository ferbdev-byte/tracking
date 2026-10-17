---
description: Trích xuất, phân tích và áp dụng bản sắc thiết kế thị giác (Design DNA) từ ảnh/URL
---

# /design-dna - Trích xuất & Áp dụng Design DNA

$ARGUMENTS

Kích hoạt kỹ năng `design-dna` (Zan Wei).

---

## 🟢 PHA 1: Trực quan hóa Cấu trúc (Schema)
Khi người dùng muốn xem cấu trúc định danh thiết kế 3 chiều:
- **Design System (Tokens)**: Màu sắc (Hex), Typography (scale, font family), Spacing, Layout, Elevation (shadow), Motion timing, Shape (border radius).
- **Design Style (Cảm quan)**: Mood, Ngôn ngữ thị giác, Bố cục phân cấp, Brand voice, Cảm giác tương tác.
- **Visual Effects (Hiệu ứng nâng cao)**: Canvas, WebGL, 3D, Particles, Shaders, Scroll-driven animations, Glassmorphism, SVG Micro-animations.

## 🟡 PHA 2: Trích xuất DNA từ Ảnh/Screenshot/URL (Analyze)
- Nếu có ảnh/screenshot: Chạy script đo lường màu sắc chính xác (`measure-colors.mjs`).
- Phân tích toàn bộ các thuộc tính thị giác và xuất ra file profile `design-dna.json`.

## 🔵 PHA 3: Tạo giao diện từ DNA (Generate)
- Dựa trên `design-dna.json` và nội dung yêu cầu, sinh ra code giao diện hoàn chỉnh (HTML/CSS/JS hoặc React/Tailwind/React Native).
- Tuân thủ nghiêm ngặt các token màu sắc, typography và hiệu ứng đã trích xuất.
