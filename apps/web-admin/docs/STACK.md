# STACK.md - 3D / WebGL & Motion Architecture Contract

Tài liệu này là hợp đồng công nghệ cố định (Stack Lock) cho phân hệ 3D/WebGL và Motion tại `apps/web-admin`.
Mọi cài đặt, import và sử dụng trong toàn bộ mã nguồn `apps/web-admin` **CHỈ ĐƯỢC PHÉP** sử dụng các gói đã được phê duyệt và ghim phiên bản cụ thể dưới đây.

---

## 1. Công nghệ Đã có sẵn (Giữ nguyên phiên bản)

| Gói | Phiên bản | Phạm vi sử dụng | Ghi chú |
| :--- | :--- | :--- | :--- |
| `next` | `16.3.6` | App Router, Dynamic Import (`next/dynamic`) | Giữ nguyên |
| `react` | `19.2.8` | Core UI Engine | React 19 Core |
| `react-dom` | `19.2.8` | DOM Renderer | React 19 DOM |
| `gsap` | `^3.15.0` | Text scramble, number counting, modal 3D flip | High performance motion |
| `@gsap/react` | `^2.1.2` | GSAP hook integration (`useGSAP`) | Lifecycle safe |
| `leaflet` | `^1.9.4` | Bản đồ giám sát GPS thực địa | Giữ nguyên logic |
| `react-leaflet`| `^5.0.0` | Leaflet React Wrapper | Giữ nguyên logic |
| `lucide-react` | `^1.47.0` | Hệ thống Icon giao diện | Không đổi |

---

## 2. Gói Cài mới (Đã ghim phiên bản chính xác --save-exact)

| Tên gói | Phiên bản đã ghim | Dùng ở đâu | Lý do chọn & Tương thích |
| :--- | :--- | :--- | :--- |
| `three` | `0.186.1` | Core WebGL Scene, Mesh, Geometry, Material, Shader, Fog | Bản ổn định phát hành > 3 tuần, tương thích Three.js ecosystem |
| `@types/three` | `0.186.0` | TypeScript typings cho Three.js | Khớp phiên bản type an toàn 100% |
| `@react-three/fiber` | `9.8.2` | R3F Canvas container, scene hierarchy cho React | Bản v9 chính thức tương thích React 19 (`react: ^19.0.0`) |
| `@react-three/drei` | `10.7.9` | `OrbitControls`, `Float`, `Billboard`, procedural helpers | Bản v10 chính thức tương thích React 19 + R3F v9 |
| `@react-three/postprocessing` | `3.2.0` | Bloom nhẹ, Vignette, Depth of Field cho 3D scenes | Tương thích React 19 + R3F v9 + postprocessing v6 |
| `postprocessing` | `6.39.5` | Engine xử lý hiệu ứng hậu kỳ trên GPU | Tương thích three và postprocessing pipeline |
| `motion` | `13.4.6` | Sidebar active pill (`layoutId`), Page warp transition | Chuẩn Framer Motion v13/v14 tương thích React 19 |

---

## 3. Nền tảng Trình duyệt Sử dụng Trực tiếp (Native APIs - Không cài thêm)

- **WebGL2 / WebGL**: Render đồ họa 3D tăng tốc phần cứng.
- **IntersectionObserver**: Tự động tạm dừng render khi Canvas ngoài viewport.
- **Page Visibility API (`document.visibilityState`)**: Ngắt render khi chuyển tab để bảo vệ pin và CPU/GPU.
- **CSS perspective / backdrop-filter / conic-gradient**: Hiệu ứng kính mờ và viền quét sáng.
- **`window.matchMedia('(prefers-reduced-motion: reduce)')`**: Tự động tắt motion/3D đối với người dùng nhạy cảm.
- **`localStorage` / `sessionStorage` (bọc `try/catch`)**: Lưu cấu hình mức chất lượng 3D và trạng thái màn chào.

---

## 4. Danh sách CẤM TUYỆT ĐỐI (Blacklist)

Cấm cài đặt hoặc import bất kỳ thư viện nào ngoài danh sách trên, bao gồm:
- ❌ Babylon.js, PixiJS, Theatre.js
- ❌ anime.js, react-spring, Lenis, cobe
- ❌ Mọi CDN script / asset ngoài không được phép
