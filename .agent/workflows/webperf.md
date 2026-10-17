---
description: Kiểm tra và tối ưu hiệu năng Web & Core Web Vitals theo chuẩn Chrome DevTools
---

# /webperf - Kiểm tra Hiệu năng Web (Core Web Vitals)

$ARGUMENTS

Kích hoạt kỹ năng `performance-optimization` & `browser-testing-with-devtools`.

---

## 🟢 BƯỚC 1: Xác định chế độ đo lường
1. **Deep mode** (Khi có dữ liệu thực tế):
   - File báo cáo Lighthouse JSON (`npx lighthouse <url> --output json`).
   - PageSpeed Insights / CrUX API response.
   - DevTools performance trace.
2. **Quick mode** (Mặc định khi chỉ có source code):
   - Quét mã nguồn tìm các structural anti-patterns (layout shift, heavy bundle, re-render thừa, image chưa optimize).
   - Ghi nhãn từng phát hiện là `potential impact`.

## 🟡 BƯỚC 2: Rà soát các chỉ số cốt lõi
- **LCP (Largest Contentful Paint)**: Tối ưu tải ảnh hero, font, render blocking resources.
- **INP (Interaction to Next Paint)**: Giảm long tasks, chuyển sang non-blocking async, debouncing handlers.
- **CLS (Cumulative Layout Shift)**: Cố định kích thước ảnh/banner, tránh chèn DOM động bất ngờ.
- **Bundle & Network Waterfall**: Tách dynamic import (`React.lazy`), giảm import cả thư viện lớn.

## 🔵 BƯỚC 3: Đề xuất & Vá lỗi có căn cứ
- Luôn chỉ ra `file:line` cụ thể.
- Ước lượng mức độ cải thiện (High / Medium / Low).
- Không tự suy diễn số liệu đo lường nếu chưa có dữ liệu thật.
