# Làm lại giao diện web quản trị theo taste-skill — báo cáo (06/11/2026)

Yêu cầu của chủ dự án:
- "giờ dùng skill này làm lại toàn bộ giao diện web";
- "app và web phải có mối liên kết giao diện nhưng app thì phải tối ưu, hiện đại, dễ dùng, thân thiện";
- "ko dùng màu cam, màu của web hiện tại khá ổn".

Cách làm:
- Giữ nguyên bảng màu Calm hiện tại: navy `#1B2F5B`, nền `#F6F7F9`, trắng, các màu trạng thái. Không thêm màu nhấn mới, không dùng cam.
- Sửa mọi thứ khác theo nguyên tắc của skill `design-taste-frontend` (taste-skill 2.5): chữ, khoảng cách, nút, thẻ, bảng, chuyển động.
- Giữ đủ 100 % chức năng, đường dẫn và quyền.
- Bộ kiểm tra tự động của skill viết cho trang giới thiệu (landing page), nên không dùng làm tiêu chí đạt/không đạt cho màn quản trị.

## 1. Đã làm gì trên giao diện thật

**Quy chuẩn chung** (`src/app/calm.css`, một chỗ cho mọi trang):

| Hạng mục | Trước | Sau |
|---|---|---|
| Cỡ chữ nhỏ nhất | 9–12 px ở khoảng 280 chỗ | 13 px. Ngoại lệ: nhãn thanh tab dưới trên điện thoại 12 px |
| Chữ in hoa giãn cách | Nhóm menu, tiêu đề cột, nhãn ("HIỆN TRƯỜNG", "NHỊP GPS HÔM NAY"…) | Chữ thường, 13 px, đậm vừa |
| Chữ đọc / chữ trong bảng | 14 px / 13 px | 15 px / 14 px |
| Số liệu | Font máy đánh chữ (Geist Mono) | Font chính, chữ số đều cột. App điện thoại cũng dùng kiểu này |
| Nút, ô nhập | 28–36 px, mỗi khu một kiểu | 40 px (44 px khi chạm), nút nhỏ trong bảng 32 px, cùng bo góc 8 px |
| Bo góc | 6 / 10 / 16 | 6 chip · 8 nút, ô nhập · 12 thẻ, bảng · 16 hộp thoại |
| Thẻ số liệu | Nền tô màu, số tô màu (xanh lá, cam, tím…) | Nền trắng, số màu mực; màu chỉ còn ở ô biểu tượng |
| Màu tím, màu cam | Thẻ "Đã chi", ảnh đại diện, vòng hoạt động, 3D, chuông | Không còn. Tím và cam chuyển sang navy |
| Chuyển động | Mỗi nút một kiểu; chuông lắc; biểu tượng EKG chạy liên tục | Nút nhích 1 px khi rê chuột, lún khi bấm (140/200/90 ms); thẻ có liên kết nhấc 2 px; không xoay, không chạy vô hạn |

**Từng phần:**
- **Đăng nhập:** làm lại hẳn: trang sáng, giới thiệu ngắn bên trái, thẻ form bên phải.
  - Bỏ quả địa cầu 3D, chữ chạy loạn, tia lửa khi gõ, ký tự "mã hóa" trong ô mật khẩu, nút có vệt sáng.
  - Bỏ khoảng chờ 0,75 giây trước khi chuyển trang.
  - Giữ nguyên: ghi nhớ đăng nhập (mặc định bật), hiện/ẩn mật khẩu, thông báo lỗi và thiếu quyền, ACCOUNTANT vào thẳng Kế toán.
- **Khung chung:**
  - Bỏ dòng "Không gian làm việc" thừa trên tiêu đề.
  - Vai trò hiện bằng tiếng Việt ("Quản trị cấp cao", "Kế toán"…) thay cho mã `SUPER_ADMIN`.
  - Bỏ viền vuông lạ quanh chuông. Lỗi cũ do tên class `ring` trùng với tiện ích Tailwind.
  - Bỏ vệt sáng chạy theo chuột: trước đây cả màn hình vẽ lại mỗi lần rê chuột.
  - Bỏ màn chào 3D: trước đây chặn khoảng 1,5 giây mỗi lần mở trình duyệt và tải thư viện three.js.
- **Bảng điều khiển:**
  - Tiêu đề "Nhịp GPS hôm nay" là chữ thường, không còn chạy chữ.
  - Ô số liệu to và rõ hơn.
  - Nút trên bản đồ (Vệ tinh / Hybrid / Phố, Về Công ty, phóng to, thu nhỏ, công cụ vẽ vùng, chú thích) đổi từ kính tối + emoji sang nút trắng/navy. Bản đồ phụ MapLibre cũng đổi theo.
- **Kế toán:**
  - Tiêu đề trang 24 px; nút "Tải lại" về mép phải.
  - Sáu thẻ tiền ở "Hôm nay" chia 3 cột dưới 1440 px nên không còn ngắt số "20.000.000 đ".
  - Nút gợi ý người nhận canh trái.
  - Ô chọn tệp có nút "Chọn tệp" như nút phụ.
- **Tài khoản:** trạng thái hiện bằng tiếng Việt: "Đang hoạt động" / "Đã vô hiệu hóa" thay cho `ACTIVE` / `DISABLED`. Phụ đề tiếng Việt thay cho "Account Management".
- **Tìm kiếm Ctrl+K:** ô gõ không còn bị viền xanh chồng lên trong hộp tìm kiếm.
- **Mọi khu còn lại:** Nhân sự, Tổ chức, Lương, Hệ thống, Hộp thoại, Thông báo dùng chung chiều cao nút và ô nhập, kiểu bảng, bo góc.

## 2. Người dùng thao tác thế nào

Thao tác không đổi: cùng nút, cùng đường dẫn, cùng thứ tự. Chỉ khác cách hiển thị:
- chữ to và dễ đọc hơn;
- vùng bấm lớn hơn;
- nút phản hồi khi rê chuột và khi bấm;
- số tiền đều cột;
- vai trò và trạng thái đọc được bằng tiếng Việt.

## 3. Giảm được bao nhiêu bước

Không đổi số bước bấm, vì đây là việc trình bày. Giảm thời gian chờ:
- mở trình duyệt lần đầu trong phiên: bỏ màn chào khoảng 1,5 giây;
- đăng nhập: bỏ hoạt cảnh 0,75 giây trước khi vào trang.

## 4. API và database

Không đổi gì. Không có API, migration hay quyền nào thay đổi. Mọi thay đổi nằm trong `apps/web-admin` (CSS, TSX trình bày, test) và `designs/fieldpulse-accounting/project/tokens.json`.

## 5. Web và mobile đã liên thông chưa

- **Màu:** web và app dùng chung bảng Calm. Phiên [Giai đoạn 3 — Mobile App V1] được báo bỏ màu cam trên app và dùng màu web.
- **Token dùng chung:** đã cập nhật `designs/fieldpulse-accounting/project/tokens.json`, không đổi màu nào:
  - cỡ chữ 13 / 14 / 15 / 16 / 18 / 24;
  - số dùng font chính, chữ số đều cột;
  - bo góc 6 / 8 / 12 / 16.
- **Đã báo phiên mobile:** quy chuẩn trên được gửi cho phiên đó để app theo.
- **Chưa kiểm:** việc app đã theo đến đâu, vì phần đó do phiên mobile làm.

## 6. Test nào đạt

| Kiểm tra | Trước khi sửa | Sau khi sửa |
|---|---|---|
| Từng file test web (chạy riêng từng file) | 68 / 69 đạt | 69 / 70 đạt. Có thêm `document-inbox.test.ts` của Giai đoạn 4 |
| Test lỗi | `calm-payroll.test.ts` | Vẫn `calm-payroll.test.ts`, cùng thông báo: lỗi cũ, không do lần sửa này |
| `npx tsc --noEmit -p .` | — | Đạt |
| `npm run build` (Next 16.3.6) | — | Đạt, 28 route |

Test được sửa có chủ đích, cùng commit:
- `calm-header`: không còn nhãn "Không gian làm việc", vai trò tiếng Việt, biểu tượng real-time đứng yên.
- `calm-rail`: vai trò tiếng Việt.
- `calm-sys` (đăng nhập): không còn địa cầu, có nhãn ô nhập và phần giới thiệu.
- `calm-accounts`: phụ đề và trạng thái tiếng Việt.
- `accountant-shell-calls`: kiểm vẫn chuyển ACCOUNTANT vào `/accounting`.
- `login-motion-budget`: viết lại thành kiểm "trang đăng nhập không tải 3D/GSAP, không theo dõi chuột, không chờ, chỉ có vòng xoay của nút".

## 7. Phần nào chưa chạy

- **Chưa triển khai.** Việc deploy đi cùng bước phát hành của nhánh `feat/salary-advance`. Production migration ở các giai đoạn khác cần chủ sao lưu database trước.
- **Ảnh trong "Xem hướng dẫn bằng hình ảnh" (`public/guides/*`) vẫn là giao diện cũ.** Nội dung và các bước vẫn đúng, chỉ khác kiểu chữ và màu. Cần chụp lại bằng `scripts/visual-guides/capture.cjs` trên môi trường thử nghiệm 3001/4001.
- **Chỉ kiểm bằng Chrome không giao diện,** ở cỡ 1366×768 và 390×844. Chưa thử trên Safari, trên điện thoại thật, hay khi phóng to chữ của hệ điều hành.
- **Bản đồ MapLibre** chỉ bật theo cờ: đã đổi kiểu nút nhưng chưa chụp ảnh kiểm.
- **Đã bỏ hẳn các hiệu ứng trang trí** (mã chức năng trong ma trận tương đương):
  - địa cầu 3D, logo động, chữ chạy, tia lửa ở đăng nhập (SH-041, SH-042, SH-043, SH-045);
  - màn chào 3D (SH-303);
  - vệt sáng theo chuột.

  Muốn lấy lại thì hoàn tác các file đã xóa trong commit này. Các chế độ 3D người dùng tự bật vẫn giữ nguyên: dải 3D trên Bảng điều khiển, sơ đồ tổ chức 3D, nút "3D: Tự động".

## 8. Commit

- Một commit trên nhánh `feat/salary-advance` (worktree `C:\Users\CUONG\w1ux`): `feat(web): làm lại giao diện web theo taste-skill…`. Xem bằng `git log -1 -- docs/web-redesign/BAO-CAO.md`.
- **Chưa push.**
- Chỉ gồm các file của việc này. Không gồm file của phiên Giai đoạn 3/4 (commit `563412d3`, `90dd7102`).

## 9. Đã tự nghiệm thu được chưa

**Được, ở mức máy:**
- test, typecheck và build đạt;
- đã xem ảnh chụp 22 màn ở cả hai cỡ: 18 trang và 4 lớp nổi (form ghi khoản chi, tìm kiếm Ctrl+K, thông báo, cài đặt).

**Cần chủ xem bằng mắt** để duyệt cảm nhận chung, nhất là trang đăng nhập mới và thẻ số liệu nền trắng.

## Ảnh trước / sau

Máy tính 1366×768:

| Trang | Trước | Sau |
|---|---|---|
| Đăng nhập | ![](anh/truoc-01-login-may-tinh.jpg) | ![](anh/sau-01-login-may-tinh.jpg) |
| Bảng điều khiển | ![](anh/truoc-02-dashboard-may-tinh.jpg) | ![](anh/sau-02-dashboard-may-tinh.jpg) |
| Kế toán · Hôm nay | ![](anh/truoc-10-kt-hom-nay-may-tinh.jpg) | ![](anh/sau-10-kt-hom-nay-may-tinh.jpg) |
| Kế toán · Thu & Chi | ![](anh/truoc-11-kt-thu-chi-may-tinh.jpg) | ![](anh/sau-11-kt-thu-chi-may-tinh.jpg) |
| Tài khoản | ![](anh/truoc-07-tai-khoan-may-tinh.jpg) | ![](anh/sau-07-tai-khoan-may-tinh.jpg) |
| Báo cáo | ![](anh/truoc-05-bao-cao-may-tinh.jpg) | ![](anh/sau-05-bao-cao-may-tinh.jpg) |

Điện thoại 390×844:

| Trang | Trước | Sau |
|---|---|---|
| Đăng nhập | ![](anh/truoc-01-login-dien-thoai.jpg) | ![](anh/sau-01-login-dien-thoai.jpg) |
| Bảng điều khiển | ![](anh/truoc-02-dashboard-dien-thoai.jpg) | ![](anh/sau-02-dashboard-dien-thoai.jpg) |
| Kế toán · Hôm nay | ![](anh/truoc-10-kt-hom-nay-dien-thoai.jpg) | ![](anh/sau-10-kt-hom-nay-dien-thoai.jpg) |

Lớp nổi sau khi sửa: ![Ghi khoản chi](anh/sau-19-kt-ghi-khoan-chi-may-tinh.jpg) ![Tìm kiếm Ctrl+K](anh/sau-20-tim-kiem-may-tinh.jpg)

## Chạy thử

- **Web:** `http://localhost:3011`, chạy từ worktree `w1ux`, API `http://localhost:4011`.
- **Tài khoản thử:** `superadmin` và `accountant`. Mật khẩu nằm trong `apps/api-server/scripts/e2e-local.seed.example.json`.
- **Môi trường thử chuẩn:** `node apps/api-server/scripts/dev-e2e-local.cjs` và `node apps/web-admin/scripts/dev-e2e-local.cjs`, cổng 4001 / 3001.

## Quy chuẩn để giữ khi làm màn mới

- Dùng token trong `calm.css`:
  - `--calm-text-*` cho cỡ chữ;
  - `--calm-control-h` cho chiều cao nút và ô nhập;
  - `--calm-radius-xs/sm/md/lg` cho bo góc;
  - `--calm-ease` và `--calm-dur-*` cho chuyển động.
- Không đặt chữ dưới 13 px. Không dùng `uppercase` kèm giãn chữ. Không dùng font mono cho số; mono chỉ cho mã.
- Một nút chính màu navy mỗi màn; nút phụ viền xám. Không gradient, không bóng trên nút.
- Thẻ nền trắng; màu chỉ ở ô biểu tượng hoặc chip trạng thái. Không tím, không cam.
- Không chuyển động lặp vô hạn, không hiệu ứng khi cuộn, không xoay.
