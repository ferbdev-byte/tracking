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
- `NEXT_PUBLIC_MAPLIBRE_SATELLITE_TILES`: (Tùy chọn) URL mẫu raster tile vệ tinh (dạng `https://.../{z}/{y}/{x}` hoặc `{z}/{x}/{y}`). Mặc định sử dụng nguồn ESRI World Imagery: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}`.

### Bảo mật & Tự host Web Worker (Self-hosted Runtime):
- Mặc định mapcn tải web worker từ CDN công cộng bên ngoài (`unpkg.com`). Để bảo vệ an toàn dữ liệu vị trí nhân viên và độc lập khỏi CDN bên thứ ba, FieldPulse đã **tự host toàn bộ web worker**:
  - Worker được lưu tại `public/maplibre-gl-worker.mjs` và nạp trực tiếp từ máy chủ nội bộ.
  - Script tự động đồng bộ `scripts/copy-maplibre-worker.js` được cấu hình qua hooks `predev`, `prebuild`, và `postinstall`, đảm bảo file worker luôn khớp chính xác với phiên bản `maplibre-gl` đã cài đặt trong `package.json`.

### Danh mục domain ngoài mà Dashboard MapLibre gọi lúc chạy (Runtime External Domains):
Khi sử dụng Dashboard ở chế độ MapLibre (`?map=maplibre`), trình duyệt sẽ tạo kết nối đến các domain bên ngoài sau:
1. **`basemaps.cartocdn.com`**:
   - Sử dụng cho chế độ bản đồ đường phố (*Streets*).
   - Tải file vector style JSON (`/gl/positron-gl-style/style.json` hoặc `/gl/dark-matter-gl-style/style.json`).
   - Tải vector tiles (MVT) địa hình, đường sá, tòa nhà.
   - Tải bộ font chữ glyphs PBF và biểu tượng sprite PNG/JSON.
2. **`server.arcgisonline.com`**:
   - Sử dụng cho chế độ ảnh vệ tinh (*Satellite*) và lai (*Hybrid*).
   - Tải raster tile ảnh chụp vệ tinh toàn cầu ESRI World Imagery (`/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}`).
   - Ở chế độ *Hybrid*, tải thêm raster tile nhãn ranh giới và địa danh (`/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`).
3. **Internal Domain (Self-hosted)**:
   - Worker script: `/maplibre-gl-worker.mjs` được nạp từ chính máy chủ web-admin (same-origin), hoàn toàn **không** gửi request ra `unpkg.com` hay CDN ngoài.

### Lưu ý điều khoản sử dụng & Bản quyền thương mại (Commercial License Notices):
1. **Basemap CARTO**:
   - Basemap mặc định từ CARTO (`basemaps.cartocdn.com`) được cung cấp cho mục đích phi thương mại, nghiên cứu hoặc thử nghiệm (OpenStreetMap data © OpenStreetMap contributors, © CARTO).
   - Khi sử dụng trong môi trường sản xuất thương mại quy mô lớn, doanh nghiệp cần đăng ký gói dịch vụ thương mại với CARTO hoặc chuyển `NEXT_PUBLIC_MAPLIBRE_STYLE_URL` sang nguồn tile tự host (Protomaps, OpenMapTiles, Stadia Maps, MapTiler).
2. **Ảnh vệ tinh ESRI (ESRI World Imagery Tiles)**:
   - Tile vệ tinh ESRI phục vụ mặc định cho mục đích nội bộ, thử nghiệm và đánh giá tính năng kỹ thuật.
   - Khi triển khai ứng dụng cho mục đích thương mại có thu phí khách hàng hoặc phục vụ hoạt động sản xuất kinh doanh diện rộng, điều khoản của Esri (Master License Agreement) yêu cầu tổ chức/doanh nghiệp sở hữu giấy phép bản quyền dịch vụ ArcGIS phù hợp (ArcGIS Location Services Developer Plan / Subscription).
   - Doanh nghiệp có thể dễ dàng thay thế sang nhà cung cấp bản đồ vệ tinh thương mại độc lập khác bằng cách thiết lập biến môi trường `NEXT_PUBLIC_MAPLIBRE_SATELLITE_TILES`.

## Tài liệu sử dụng

Xem tài liệu hướng dẫn vận hành chi tiết dành cho quản trị viên trực tiếp tại đường dẫn `/help` sau khi đăng nhập vào hệ thống.

