---
description: Thiết kế và tích hợp hiệu ứng chuyển động chuyên nghiệp với GSAP (GreenSock)
---

# /gsap - Animation & Motion Suite với GSAP

$ARGUMENTS

Kích hoạt bộ kỹ năng chính thức của GreenSock (`gsap-core`, `gsap-react`, `gsap-scrolltrigger`, `gsap-timeline`, `gsap-performance`).

---

## 🟢 BƯỚC 1: Xác định Môi trường & Mục tiêu Animation
1. **Framework**: React / Next.js, Vue, Nuxt, hoặc Vanilla JS/Web.
2. **Loại chuyển động**:
   - Chuyển động cơ bản: Tweens, Stagger (`gsap-core`).
   - Chuỗi chuyển động phức tạp: Timelines lồng nhau (`gsap-timeline`).
   - Chuyển động theo cuộn trang: ScrollTrigger, scrub, pin (`gsap-scrolltrigger`).
   - Biến hình SVG / Text: MorphSVG, SplitText, Flip, MotionPath (`gsap-plugins`).

## 🟡 BƯỚC 2: Tiêu chuẩn Triển khai (Best Practices)
1. **React / Next.js**:
   - Luôn ưu tiên dùng hook `useGSAP()` từ `@gsap/react`.
   - Bắt buộc khai báo `scope: containerRef` để tự động scoping selector và dọn dẹp (cleanup) khi unmount, chống rò rỉ bộ nhớ.
   - Bọc event handlers tương tác với `contextSafe()`.
2. **Đăng ký Plugin**:
   - Luôn gọi `gsap.registerPlugin(...)` một lần duy nhất ở cấp module trước khi chạy code animation.

## 🔵 BƯỚC 3: Tối ưu Hiệu năng (GSAP Performance)
- **Chỉ animate các thuộc tính GPU-accelerated**: `x`, `y`, `scale`, `rotation`, `opacity` (hạn chế tối đa animate `top`, `left`, `width`, `height` để tránh layout thrashing).
- Không lồng `ScrollTrigger` bên trong tweens của một timeline. Hãy gắn `scrollTrigger` trực tiếp vào chính timeline cha.
- Dùng `gsap.quickTo()` hoặc `gsap.quickSetter()` cho các animation theo dõi con trỏ chuột (mouse-follow) với tần suất cao (60fps/120fps).
