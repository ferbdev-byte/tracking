# Làm lại giao diện web quản trị theo taste-skill — báo cáo (06/11/2026)

Yêu cầu của chủ dự án:
- "giờ dùng skill này làm lại toàn bộ giao diện web";
- "app và web phải có mối liên kết giao diện nhưng app thì phải tối ưu, hiện đại, dễ dùng, thân thiện";
- "giao diện web hiện tại, t khá thích màu này nên giữ lại màu này, bản app thì cái thiết kế này nó quá cũ, dùng taste skill làm lại hết".

Cách làm:
- **Giữ nguyên toàn bộ màu của web.** Gồm navy, nền xám nhạt, trắng, màu trạng thái, các thẻ số liệu có màu nền riêng (xanh lá, cam nhạt, xanh dương, vàng, tím), bản đồ nền tối, trang đăng nhập địa cầu.
- **Giữ nguyên chức năng và hiệu ứng.**
- **Chỉ sửa phần không phải màu,** theo nguyên tắc của skill `design-taste-frontend` (taste-skill 2.5): cỡ chữ, khoảng cách, chiều cao và bo góc của nút và ô nhập, kiểu bảng, trạng thái focus, phản hồi khi rê chuột và khi bấm.
- **Lịch sử:** bản đầu (commit `04255a15`) có đổi màu và gỡ vài hiệu ứng. Commit sau đó trả lại đúng màu và hiệu ứng cũ theo ý chủ dự án.

## 1. Đã làm gì trên giao diện thật

**Quy chuẩn chung** (`src/app/calm.css`, một chỗ cho mọi trang):

| Hạng mục | Trước | Sau |
|---|---|---|
| Cỡ chữ nhỏ nhất | 9–12 px ở khoảng 280 chỗ | 13 px. Ngoại lệ: nhãn thanh tab dưới trên điện thoại 12 px |
| Chữ in hoa giãn cách | Nhóm menu, tiêu đề cột, nhãn ("HIỆN TRƯỜNG", "KẾ TOÁN › HÔM NAY", "NHỊP GPS HÔM NAY"…) | Chữ thường, 13 px |
| Chữ đọc / chữ trong bảng | 14 px / 13 px | 15 px / 14 px; hàng bảng cao hơn |
| Số liệu | Font máy đánh chữ (Geist Mono) | Font chính, chữ số đều cột. App điện thoại cũng dùng kiểu này |
| Nút, ô nhập | 28–36 px, mỗi khu một kiểu | 40 px (44 px khi chạm), nút nhỏ trong bảng 32 px, bo góc 8 px |
| Bo góc | 6 / 10 / 16 | 6 chip · 8 nút, ô nhập · 12 thẻ, bảng · 16 hộp thoại |
| Rê chuột, bấm, focus | Mỗi khu một kiểu | Nút nhích 1 px khi rê chuột, lún khi bấm (140/200/90 ms); thẻ có liên kết nhấc 2 px; ô nhập có vòng focus mềm |
| Màu | — | Không đổi |

**Từng phần:**
- **Khung chung:**
  - Vai trò hiện bằng tiếng Việt ("Quản trị cấp cao", "Kế toán"…) thay cho mã `SUPER_ADMIN`.
  - Sửa lỗi viền vuông lạ quanh chuông khi có thông báo. Lỗi do tên class `ring` trùng với tiện ích Tailwind; chuông vẫn lắc như cũ.
  - Ô tìm kiếm Ctrl+K không còn bị viền xanh chồng lên ô gõ.
- **Bảng điều khiển:**
  - Tiêu đề "Nhịp GPS hôm nay" là chữ thường, vẫn có hiệu ứng chữ như cũ.
  - Ô số liệu to và rõ hơn.
  - Nút Vệ tinh / Hybrid / Phố dùng biểu tượng thay emoji; màu giữ nguyên.
- **Kế toán:**
  - Tiêu đề trang 24 px; nút "Tải lại" về mép phải.
  - Sáu thẻ tiền ở "Hôm nay" chia 3 cột dưới 1440 px, nên không còn ngắt số "20.000.000 đ" làm hai dòng.
  - Nút gợi ý người nhận canh trái.
  - Ô chọn tệp có nút "Chọn tệp" như nút phụ.
- **Tài khoản:** trạng thái hiện bằng tiếng Việt: "Đang hoạt động" / "Đã vô hiệu hóa" thay cho `ACTIVE` / `DISABLED`. Phụ đề tiếng Việt thay cho "Account Management".
- **Đăng nhập:** giữ nguyên thiết kế và hiệu ứng, chỉ nâng chữ nhỏ lên 13 px.
- **Mọi khu còn lại:** Nhân sự, Tổ chức, Lương, Hệ thống, Hộp thoại, Thông báo dùng chung chiều cao nút và ô nhập, kiểu bảng, bo góc.

## 2. Người dùng thao tác thế nào

Thao tác không đổi: cùng nút, cùng đường dẫn, cùng thứ tự, cùng màu. Chỉ khác cách hiển thị:
- chữ to và dễ đọc hơn;
- vùng bấm lớn hơn;
- nút phản hồi khi rê chuột và khi bấm;
- số tiền đều cột;
- vai trò và trạng thái đọc được bằng tiếng Việt.

## 3. Giảm được bao nhiêu bước

Không đổi số bước, vì đây là việc trình bày.

## 4. API và database

Không đổi gì. Không có API, migration hay quyền nào thay đổi. Mọi thay đổi nằm trong `apps/web-admin` (CSS, TSX trình bày, test) và `designs/fieldpulse-accounting/project/tokens.json`.

## 5. Web và mobile đã liên thông chưa

- **Màu:** web giữ màu hiện tại. Màu của app đã được quyết định ngày 06/11/2026; phiên [Giai đoạn 3 — Mobile App V1] đang áp dụng, **chưa phát hành**:
  - navy là màu nhấn duy nhất cho nút, tab và liên kết;
  - ô số liệu (Hôm nay, thẻ tháng Kế toán, Ngày công) dùng đúng màu nền của web trong `calm-accent.css`, cùng ý nghĩa thì cùng màu;
  - riêng "Đã chi" dùng xám xanh (`#475467` trên `#EEF1F6`) thay cho cam;
  - app không có màu cam ở đâu cả.
- **Token dùng chung:** đã cập nhật `designs/fieldpulse-accounting/project/tokens.json`, không đổi màu nào:
  - cỡ chữ 13 / 14 / 15 / 16 / 18 / 24 (app dùng chữ đọc 16 px, các bậc còn lại giống web);
  - số dùng font chính, chữ số đều cột;
  - bo góc 6 / 8 / 12 / 16.
- **Đã báo phiên mobile:** đã gửi quy chuẩn này và lời đính chính "web giữ thẻ có màu nền".
- **Chưa kiểm:** việc app đã theo đến đâu, vì phần đó do phiên mobile làm.

## 6. Test nào đạt

| Kiểm tra | Trước khi sửa | Sau khi sửa |
|---|---|---|
| Từng file test web (chạy riêng từng file) | 68 / 69 đạt | 69 / 70 đạt. Có thêm `document-inbox.test.ts` của Giai đoạn 4 |
| Test lỗi | `calm-payroll.test.ts` | Vẫn `calm-payroll.test.ts`, cùng thông báo: lỗi cũ, không do lần sửa này |
| `npx tsc --noEmit -p .` | — | Đạt |
| `npm run build` (Next 16.3.6) | — | Đạt, 28 route |

Test được sửa có chủ đích, cùng commit:
- `calm-header`: vai trò tiếng Việt.
- `calm-rail`: vai trò tiếng Việt.
- `calm-accounts`: phụ đề và trạng thái tiếng Việt.

Test về trang đăng nhập và hiệu ứng giữ nguyên như cũ, vì thiết kế đăng nhập không đổi.

## 7. Phần nào chưa chạy

- **Chưa triển khai.** Việc deploy đi cùng bước phát hành của nhánh `feat/salary-advance`. Production migration ở các giai đoạn khác cần chủ sao lưu database trước.
- **Ảnh trong "Xem hướng dẫn bằng hình ảnh" (`public/guides/*`) vẫn chụp bản cũ.** Màu giống hệt; khác ở cỡ chữ, chữ in hoa và chiều cao nút. Nội dung các bước vẫn đúng.
- **Chỉ kiểm bằng Chrome không giao diện,** ở cỡ 1366×768 và 390×844. Chưa thử trên Safari, trên điện thoại thật, hay khi phóng to chữ của hệ điều hành.

## 8. Commit

- Hai commit trên nhánh `feat/salary-advance` (worktree `C:\Users\CUONG\w1ux`):
  - `04255a15`: làm lại giao diện;
  - commit tiếp theo: trả lại đúng màu và hiệu ứng cũ.
- Xem bằng `git log -2 -- docs/web-redesign/BAO-CAO.md`.
- **Chưa push.**
- Chỉ gồm các file của việc này. Không gồm file của phiên Giai đoạn 3/4.
- Đã tự đối chiếu mọi mã màu trong từng file so với trước khi sửa: chỉ khác ở trạng thái rê chuột/focus và nút "Chọn tệp".

## 9. Đã tự nghiệm thu được chưa

**Được, ở mức máy:**
- test, typecheck và build đạt;
- đã xem ảnh chụp các màn chính ở cả hai cỡ.

**Cần chủ xem bằng mắt** để duyệt cỡ chữ và khoảng cách mới.

## Ảnh trước / sau

Máy tính 1366×768:

| Trang | Trước | Sau |
|---|---|---|
| Bảng điều khiển | ![](anh/truoc-02-dashboard-may-tinh.jpg) | ![](anh/sau-02-dashboard-may-tinh.jpg) |
| Kế toán · Hôm nay | ![](anh/truoc-10-kt-hom-nay-may-tinh.jpg) | ![](anh/sau-10-kt-hom-nay-may-tinh.jpg) |
| Kế toán · Thu & Chi | ![](anh/truoc-11-kt-thu-chi-may-tinh.jpg) | ![](anh/sau-11-kt-thu-chi-may-tinh.jpg) |
| Tài khoản | ![](anh/truoc-07-tai-khoan-may-tinh.jpg) | ![](anh/sau-07-tai-khoan-may-tinh.jpg) |
| Báo cáo | ![](anh/truoc-05-bao-cao-may-tinh.jpg) | ![](anh/sau-05-bao-cao-may-tinh.jpg) |

Điện thoại 390×844:

| Trang | Trước | Sau |
|---|---|---|
| Bảng điều khiển | ![](anh/truoc-02-dashboard-dien-thoai.jpg) | ![](anh/sau-02-dashboard-dien-thoai.jpg) |
| Kế toán · Hôm nay | ![](anh/truoc-10-kt-hom-nay-dien-thoai.jpg) | ![](anh/sau-10-kt-hom-nay-dien-thoai.jpg) |

Lớp nổi sau khi sửa: ![Ghi khoản chi](anh/sau-19-kt-ghi-khoan-chi-may-tinh.jpg) ![Tìm kiếm Ctrl+K](anh/sau-20-tim-kiem-may-tinh.jpg)

## Chạy thử

- **Web:** `http://localhost:3011`, chạy từ worktree `w1ux`, API `http://localhost:4011`.
- **Tài khoản thử:** `superadmin` và `accountant`. Mật khẩu nằm trong `apps/api-server/scripts/e2e-local.seed.example.json`.

## Quy chuẩn để giữ khi làm màn mới

- Dùng token trong `calm.css`:
  - `--calm-text-*` cho cỡ chữ;
  - `--calm-control-h` cho chiều cao nút và ô nhập;
  - `--calm-radius-xs/sm/md/lg` cho bo góc;
  - `--calm-ease` và `--calm-dur-*` cho chuyển động.
- **Màu dùng đúng bảng hiện có:** token `--calm-*` và các màu nhấn `data-accent` của thẻ số liệu. Không thêm màu mới.
- Không đặt chữ dưới 13 px. Không dùng `uppercase` kèm giãn chữ. Không dùng font mono cho số; mono chỉ cho mã.
- Một nút chính màu navy mỗi màn; nút phụ viền xám.

---

# Đợt 2 — bố cục làm mới, "mạnh tay hơn" (06/11/2026)

Chủ dự án thấy đợt 1 "vẫn như cũ" và chọn "Làm mạnh tay hơn". Tôi làm trang mẫu trên nhánh `feat/web-layout-refresh`, chủ trả lời "Duyệt, làm tiếp", rồi áp dụng cho mọi khu. **Màu vẫn giữ nguyên.**

## 1. Đã làm gì trên giao diện thật

- **Menu trái:**
  - rộng 240 px;
  - ô tìm kiếm nhanh (Ctrl K) chuyển từ đầu trang vào ngay dưới logo;
  - mục đang mở có vạch navy bên trái;
  - thẻ tài khoản ở chân: ảnh đại diện tròn, nút đăng xuất chỉ còn biểu tượng.
- **Đầu trang:**
  - cao 60 px, bỏ dòng "Không gian làm việc";
  - cạnh tên trang có biểu tượng của mục đang mở;
  - điện thoại vẫn giữ nút tìm kiếm ở đầu trang.
- **Mọi trang:**
  - tiêu đề trang 28 px (22 px trên điện thoại), lề trang 32/40 px, khoảng cách giữa các khối 24 px;
  - số liệu trên thẻ 28 px, tiêu đề khối 18 px;
  - hộp thoại có lề 24 px, tiêu đề 18 px.
- **Kế toán · Hôm nay:**
  - "Việc cần xử lý" nằm ở cột chính, ngay dưới ô Ghi nhanh và lời chào;
  - cột phải có "Bắt đầu một việc" và "Tiền công ty", mỗi khoản một dòng (nhãn bên trái, số bên phải).
- **Tài khoản:** 4 nút thao tác nằm trên một hàng, cỡ 32 px.
- **Công & Lương:** nhãn "Quản lý công và lương" viết chữ thường; thanh tab khớp lề trang mới.

## 2–4. Thao tác, số bước, API và database

- **Thao tác:** không đổi; chỉ đổi chỗ đặt ô tìm kiếm trên máy tính. Ctrl K vẫn mở tìm kiếm như cũ.
- **API và database:** không đổi gì.

## 5. Web và mobile

- Cỡ chữ, bo góc và chiều cao nút vẫn là quy chuẩn chung đã ghi trong `tokens.json`.
- App không có menu trái kiểu máy tính, nên phần khung này chỉ áp dụng cho web.

## 6. Test

- **Từng file test web, chạy riêng:** 74/75 đạt, trên bản đã gộp `main` có bản "Kế toán làm lại". Lỗi còn lại là `calm-payroll.test.ts`, cùng thông báo "app/payroll/[id]/page.tsx không còn class tối"; lỗi này có từ trước, không do lần sửa này.
- **Kiểm tra kiểu và build:** `npx tsc --noEmit -p .` đạt; `npm run build` đạt (Next 16.3.6, 28 route).
- Test được sửa có chủ đích:
  - `calm-rail`: ô tìm kiếm ở menu trái, độ rộng 240 px;
  - `calm-header`: không còn nhãn phụ, có biểu tượng mục, header chỉ còn nút tìm kiếm của điện thoại;
  - `siderail-layout`: 240 px, khối logo vẫn không có nút;
  - `calm-payroll`: nhãn chữ thường.

## 7. Phần nào chưa chạy

- Chưa thử trên điện thoại thật hay Safari; chỉ kiểm bằng Chrome không giao diện, cỡ 1366×768 và 390×844.
- Ảnh trong "Xem hướng dẫn bằng hình ảnh" vẫn chụp bố cục cũ.

## 8–9. Commit, triển khai, nghiệm thu

- **Commit:** `68857d33` (mẫu), `bc68d812` (mọi khu), `b7ac748c` (gộp `main` có bản "Kế toán làm lại"), `5859b844` (báo cáo).
- **Đã đẩy lên `main`** (`164cbd52..5859b844`); Vercel tự triển khai. Không đổi API nên không cần deploy Render.
- **Đã kiểm trên production** (`fieldpulse-baolong.vercel.app`): CSS đang phục vụ có đủ quy tắc mới, gồm ô tìm kiếm ở menu trái, cỡ tiêu đề 28 px, bố cục hai cột của Hôm nay, lề tab của Công & Lương.
- Không đăng nhập vào production để chụp ảnh; ảnh trong báo cáo chụp từ môi trường thử nghiệm ở máy.

## Ảnh

| Trang | Trước | Sau |
|---|---|---|
| Tài khoản | ![](anh/dot-2/truoc-tai-khoan.jpg) | ![](anh/dot-2/sau-tai-khoan.jpg) |
| Bảng điều khiển | ![](anh/dot-2/truoc-bang-dieu-khien.jpg) | ![](anh/dot-2/sau-bang-dieu-khien.jpg) |

Sau khi sửa (Kế toán đã gồm bản "Kế toán làm lại" mới gộp từ `main`):

![Kế toán · Hôm nay](anh/dot-2/sau-ke-toan-hom-nay.jpg)
![Kế toán · Hôm nay, phần dưới: tiền công ty ở cột phải](anh/dot-2/sau-ke-toan-hom-nay-cuon.jpg)
![Công & Lương](anh/dot-2/sau-cong-luong.jpg)
![Đơn nghỉ phép](anh/dot-2/sau-nghi-phep.jpg)
![Kế toán · Hôm nay trên điện thoại](anh/dot-2/sau-ke-toan-hom-nay-dien-thoai.jpg)
