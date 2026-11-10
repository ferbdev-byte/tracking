# Bảo Long Hub: giao diện "Evergreen" (10/11/2026)

Chủ yêu cầu thiết kế lại hub, toàn quyền sáng tạo. Hướng chọn: **một hệ sinh thái, một họ màu**. Hub dùng cùng màu teal `#0F766E`, nền bạc hà và chữ Plus Jakarta Sans của app chấm công (hướng B), gần với màu xanh lá của web công khai.

## Thay đổi

- **Màu:** màu chính từ navy sang teal đậm; nền bạc hà nhạt có quầng sáng; chữ và đường kẻ ngả xanh rừng. Màu trạng thái (đạt, cảnh báo, lỗi) và các thẻ số liệu nhiều màu giữ nguyên.
- **Thanh bên:** nền xanh rừng đậm chuyển sắc, mục đang mở sáng màu bạc hà có vạch phát sáng, logo có ánh sáng.
- **Thanh trên:** kính mờ, biểu tượng mục trên nền chuyển sắc thương hiệu.
- **Chữ:** tiêu đề, tên thương hiệu dùng Plus Jakarta Sans; chữ đọc và bảng số vẫn là Geist.
- **Thẻ, nút:** bo góc mềm hơn (8/10/16/22), thẻ nổi nhẹ, nút chính có dải màu và ánh sáng.
- **Đăng nhập:** nền xanh rừng, quả cầu và hiệu ứng theo màu mới.
- **Bảng điều khiển:** dải "Nhịp GPS" và nút bản đồ theo màu mới.
- **Biểu tượng:** favicon và icon cài đặt đổi sang teal (`scripts/generate-hub-brand.cjs`).

## Cách làm

Phần lớn giao diện đọc màu từ token trong `apps/web-admin/src/app/calm.css`, nên đổi token là đổi toàn bộ các khu. Tên biến `--calm-navy*` giữ nguyên (hàng trăm chỗ đang dùng), chỉ đổi giá trị. Không đổi bố cục, chức năng, quyền, API hay dữ liệu.

## Ảnh (dữ liệu thử cục bộ)

- Trước: `truoc-bang-dieu-khien.jpg`
- Sau: `sau-bang-dieu-khien.jpg`, `sau-cong-luong.jpg`, `sau-phong-ban.jpg`, `sau-dang-nhap.jpg`

## Quay lại

Vercel: promote deployment trước đó. Code: revert commit này (chỉ CSS, màu trong vài file TSX và icon).

## Chưa làm

- Các ảnh hướng dẫn trong `public/guides` vẫn là giao diện cũ.
- App di động và email không đổi.
