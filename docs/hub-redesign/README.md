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

## Bố cục khung (đợt 2, cùng ngày)

- Trên máy tính, phần nội dung là **một tấm nổi bo góc 24px** đặt trên nền xanh rừng chạy liền với thanh bên (lớp `calm-shell` và `calm-main-sheet` trong `AppShell.tsx`, CSS trong `calm.css`). Trên điện thoại giữ nguyên toàn màn hình.
- Thẻ tài khoản ở chân thanh bên thành một thẻ kính.
- Số liệu lớn (ô KPI bảng điều khiển, phòng ban, nhân sự) dùng chữ thương hiệu, cỡ 30px.
- Ảnh: `sau-ke-toan.jpg`.

## Bảng điều khiển (đợt 3, cùng ngày)

- Khối "Nhịp GPS" thành thẻ tối màu xanh rừng, các ô bên trong dạng kính (mọi cỡ màn hình).
- Từ 1280px: **bản đồ là trung tâm bên trái**, chiếm hết chiều cao; cột phải 400px xếp 4 ô số liệu (2×2), danh sách nhân viên, rồi Trợ lý cảnh báo. Trước đây danh sách ở bên trái và bản đồ chia chiều cao với Trợ lý.
- 1024 đến 1279px và điện thoại: giữ bố cục cũ, chỉ đổi thẻ "Nhịp GPS".
- Chỉ CSS trong `calm-dashboard.css` (grid areas, `display: contents`); thứ tự trong DOM và mọi chức năng không đổi.

## Kế toán (đợt 4, cùng ngày)

- Thanh 7 mục bên trái thành **một thẻ nổi bo góc** (từ 768px), màu từng mục giữ nguyên.
- Trang Hôm nay mở bằng **dải chào màu xanh rừng**; bốn thẻ việc chính nằm đè lên mép dưới của dải (từ 768px). Điện thoại: dải chào gọn, thẻ xếp bên dưới.
- Số tiền lớn dùng chữ thương hiệu.
- Chỉ CSS ở cuối `accounting-calm.css`; DOM, chức năng và quyền không đổi. Ảnh: `sau-ke-toan.jpg`, `sau-ke-toan-thu-chi.jpg`.

## Công & Lương (đợt 5, cùng ngày)

- Trang mở bằng **dải đầu trang màu xanh rừng** chứa tên trang, ô chọn kỳ và nút hướng dẫn; hai thẻ khu (Kiểm tra chấm công, Lập & gửi lương) nằm đè lên mép dưới của dải (từ 768px). Điện thoại: dải gọn, hai thẻ xếp bên dưới.
- Chỉ CSS ở cuối `calm-payroll.css`, chỉ áp dụng cho trang có hai thẻ khu ngay sau phần đầu (`:has()`); các trang lương khác không đổi. Ảnh: `sau-cong-luong.jpg`.

## Các khu còn lại (đợt 6, cùng ngày)

- Đơn nghỉ phép, Báo cáo, Phòng ban & Đội nhóm, Tài khoản, Website, Nhật ký, Hướng dẫn và các trang Hệ thống khác: phần đầu trang thành **dải màu xanh rừng** như Kế toán và Công & Lương. Nút phụ trong dải dạng kính, nút chính giữ dải màu thương hiệu.
- Một quy tắc dùng chung ở cuối `calm.css` cho `.hr-head`, `.calm-org-head`, `.sys-head`, `.web-head`. Chỉ CSS. Ảnh: `sau-don-nghi-phep.jpg`, `sau-bao-cao.jpg`, `sau-tai-khoan.jpg`.
- Thư viện ảnh dùng chung `SysHead` nên cũng có dải này (kiểm trên web thật 10/11/2026). Không còn trang nào bọc `.fp-legacy`.

## Bộ icon mới (đợt 7, cùng ngày)

- Toàn bộ 140 icon của hub được vẽ lại theo một bộ riêng: `apps/web-admin/src/icons` (import `@/icons`). Hình lấy từ Phosphor Icons (giấy phép MIT), sinh bằng `scripts/generate-hub-icons.cjs`.
- Hai kiểu vẽ cho mỗi icon: **hai tông** (nét + mảng màu nhạt) cho icon từ 17px, **nét đậm** cho icon nhỏ để vẫn rõ. Tự chọn theo `size` hoặc lớp Tailwind (`size-4`, `w-5`...).
- 94 file đổi dòng import từ `lucide-react` sang `@/icons`; tên icon trong code giữ nguyên nên không đổi logic. Gỡ `lucide-react` khỏi `package.json` và lock.
- Test mới `tests/hub-icons.test.ts` (trong chuỗi `npm test`): mọi icon vẽ được, chọn đúng kiểu theo cỡ, và mọi tên icon màn hình import đều có trong bộ.
- Thêm icon: thêm một dòng vào bảng trong script rồi chạy lại (cần tải `@phosphor-icons/core` về một thư mục tạm, không phải dependency của app).
- Ảnh: `icon-moi-ke-toan.jpg`, `icon-moi-tai-khoan.jpg`, `icon-moi-phong-ban.jpg`.
- Chưa đổi: hình vẽ SVG riêng (logo, nút Android/iPhone ở trang đăng nhập), ký hiệu trên bản đồ, icon app di động.
- Đã lên web thật 10/11/2026 (commit `f7580ad3`): trang Kế toán có 48 icon bộ mới, không còn icon cũ, không lỗi console.

## Cách làm

Phần lớn giao diện đọc màu từ token trong `apps/web-admin/src/app/calm.css`, nên đổi token là đổi toàn bộ các khu. Tên biến `--calm-navy*` giữ nguyên (hàng trăm chỗ đang dùng), chỉ đổi giá trị. Không đổi bố cục, chức năng, quyền, API hay dữ liệu.

## Ảnh (dữ liệu thử cục bộ)

- Trước: `truoc-bang-dieu-khien.jpg`
- Sau: `sau-bang-dieu-khien.jpg`, `sau-cong-luong.jpg`, `sau-phong-ban.jpg`, `sau-dang-nhap.jpg`

## Quay lại

Vercel: promote deployment trước đó. Code: revert commit này (chỉ CSS, màu trong vài file TSX và icon).

## Ảnh hướng dẫn (đợt 8, cùng ngày)

- Chụp lại toàn bộ **82 ảnh** của nút "Xem hướng dẫn bằng hình ảnh" ở 9 khu (Bảng điều khiển, Thư viện ảnh, Kế toán, Công & Lương, Đơn nghỉ phép, Báo cáo, Phòng ban & Đội nhóm, Tài khoản, Nhật ký) trên giao diện mới, rồi tạo lại 9 bản tải về (.html). Tên file giữ nguyên.
- 15 ảnh đổi kích thước vì bố cục mới không còn vừa khung 1280×800 (cột mục Kế toán, bản đồ bên trái của Bảng điều khiển, thanh bước của kỳ lương); `width`/`height` trong file nội dung đã cập nhật theo.
- Chương Kế toán: ảnh cũ chụp giao diện trước 07/11 (thanh tab ngang, trang Tổng quan, ngăn lập hồ sơ 4 bước) nên không chụp lại y nguyên được. Ảnh mới chụp màn hình hiện tại (Hôm nay, Thu chi, các trang trong Tiền công ty và Thiết lập) và phần chữ từng bước được sửa cho khớp ảnh; số chương, số bước và tên file không đổi. Chữ "co-founder" trong hướng dẫn đổi thành "người cấp tiền".
- Cách chụp lại: xem đầu file `scripts/visual-guides/capture.cjs`. Hai điểm mới: DB thử nghiệm phải dựng từ migration, và ảnh Bảng điều khiển / Thư viện ảnh chỉ có dữ liệu trong khung giờ GPS nên có `scripts/visual-guides/fake-clock.cjs` để chụp ngoài giờ.
- Màn hình Kế toán có thể được rút gọn sau khi kế toán mới trả lời 5 câu hỏi của chủ; khi đó cần chụp lại chương Kế toán.
- Tên trên hướng dẫn (chủ duyệt tối 10/11): đầu hộp hướng dẫn và 9 bản tải về ghi "Bảo Long Hub" thay cho "FIELDPULSE"; tiêu đề chương trong bản tải về đổi từ navy `#16295A` sang teal `#0F766E`. Test `visual-guides.test.cjs` chặn tên cũ quay lại.

## Chưa làm

- 22 video hướng dẫn trong `public/guides/videos` (11 bài, mỗi bài một file .webm và một ảnh bìa) vẫn quay trên giao diện cũ.
- Trang Hướng dẫn quản trị (`/help`) và một mục cũ trong lịch sử cập nhật vẫn nhắc tên "FieldPulse". Tên thư mục Google Drive "FieldPulse - Chứng từ kế toán" là tên thư mục thật, không đổi.
- App di động và email không đổi.
