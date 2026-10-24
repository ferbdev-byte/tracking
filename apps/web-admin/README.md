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

## Bản đồ & Cơ chế Feature Flag (Map Engine)

FieldPulse hỗ trợ song song 2 động cơ hiển thị bản đồ với cơ chế chuyển đổi an toàn và linh hoạt:
- **Leaflet (Mặc định)**: Động cơ bản đồ raster truyền thống, ổn định cao, tương thích toàn bộ thiết bị và không đòi hỏi GPU/WebGL.
- **MapLibre GL (mapcn)**: Động cơ bản đồ vector thế hệ mới, mượt mà, hỗ trợ xoay góc, pitch 3D và tự động thích ứng với Dark/Light theme thật của hệ thống.

### Thứ tự ưu tiên kích hoạt Feature Flag:
1. **URL Query Parameter**: `?map=maplibre` hoặc `?map=leaflet` (ví dụ: `/employees/NV001?map=maplibre`).
2. **Lưu trữ trình duyệt (localStorage)**: Khóa `fp_map_engine` (được lưu tự động khi quản trị viên bấm nút chuyển đổi *Leaflet* / *MapLibre* trên thanh công cụ chi tiết nhân viên).
3. **Biến môi trường (Build-time)**: `NEXT_PUBLIC_MAP_ENGINE=maplibre|leaflet` trong file `.env`.
4. **Mặc định dự phòng**: `leaflet`.

### Biến môi trường bản đồ:
- `NEXT_PUBLIC_MAP_ENGINE`: Cấu hình động cơ mặc định (`leaflet` hoặc `maplibre`). Mặc định: `leaflet`.
- `NEXT_PUBLIC_MAPLIBRE_STYLE_URL`: (Tùy chọn) URL file JSON vector style MapLibre tự định nghĩa. Nếu không cấu hình, hệ thống sẽ sử dụng basemap CARTO (Positron cho Light, Dark Matter cho Dark).

### Bảo mật & Tự host Web Worker (Self-hosted Runtime):
- Mặc định mapcn tải web worker từ CDN công cộng bên ngoài (`unpkg.com`). Để bảo vệ an toàn dữ liệu vị trí nhân viên và độc lập khỏi CDN bên thứ ba, FieldPulse đã **tự host toàn bộ web worker**:
  - Worker được lưu tại `public/maplibre-gl-worker.mjs` và nạp trực tiếp từ máy chủ nội bộ.
  - Script tự động đồng bộ `scripts/copy-maplibre-worker.js` được cấu hình qua hook `postinstall`, đảm bảo file worker luôn khớp chính xác với phiên bản `maplibre-gl` đã cài đặt trong `package.json`.

### Lưu ý bản quyền Basemap CARTO (Commercial License Notice):
- Basemap mặc định từ CARTO (`basemaps.cartocdn.com`) được cung cấp miễn phí cho mục đích phi thương mại hoặc nghiên cứu/thử nghiệm.
- **Khi sử dụng trong môi trường sản xuất thương mại**, CARTO yêu cầu đăng ký gói bản quyền thương mại theo điều khoản dịch vụ của họ. Để thay thế basemap thương mại độc lập, có thể trỏ `NEXT_PUBLIC_MAPLIBRE_STYLE_URL` sang nguồn tile tự host (OpenMapTiles, Protomaps, hoặc OpenStreetMap).

## Tài liệu sử dụng

Xem tài liệu hướng dẫn vận hành chi tiết dành cho quản trị viên trực tiếp tại đường dẫn `/help` sau khi đăng nhập vào hệ thống.

