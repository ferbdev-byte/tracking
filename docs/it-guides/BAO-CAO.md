# Hướng dẫn kỹ thuật cho IT: nối ACB của kế toán vào SePay (09/11/2026)

Chủ yêu cầu: hướng dẫn cách cấu hình tài khoản ACB trong SePay, **chỉ hướng dẫn** (không tự cấu hình), làm **một video hướng dẫn chi tiết**, đưa vào tài khoản `vongoccuong`, và **chỉ tài khoản vai trò IT** xem được video.

Không cấu hình SePay, ACB hay Render thật. Không tạo tài khoản SePay. Không nhận hay dùng mã API thật.

## 1. Đã làm gì trên giao diện thật

- Web có trang mới **Hướng dẫn kỹ thuật** (`/it-guides`). Menu nằm ở nhóm *Hệ thống* và chỉ hiện với vai trò IT.
- Trang có video **"Nối ACB của kế toán vào SePay"**: 4 phút 41 giây, 18 bước, chia 5 phần.
  1. *Trên SePay*: đăng ký bằng email công ty, tắt Test Mode, Ngân hàng › Kết nối thêm › ACB › Cá nhân, nhập 3 thông tin, kế toán đọc OTP, tạo mã API.
  2. *Trên Render*: thêm `BANK_LIVE_ENABLED`, `BANK_SECRETS_KEY`, rồi deploy lại.
  3. *Trên Tracking*: Thiết lập › Người giữ & nối tự động › Nối tự động (SePay), dán mã, đánh dấu đã liên kết, khai số dư đầu.
  4. *Thử và kiểm tra*: chuyển thử 1.000 đ; khoản đó hiện ở Biến động ACB; nếu không thấy thì kiểm 5 chỗ.
  5. *Khi kế toán nghỉ*: Thôi giao, ngắt kết nối, gỡ ACB của người cũ trên SePay, chuyển trả tiền.
- Bên cạnh video là danh sách bước; bấm một bước thì video tua đến đúng chỗ. Có nút "Tải video".
- Dưới video có thêm:
  - "Các bước bằng chữ": cùng nội dung với video, có từng dòng chi tiết.
  - "Lưu ý và nguồn": các điểm chưa kiểm, và hai trang hướng dẫn chính thức của SePay (đọc ngày 09/11/2026).
- Các bước trên SePay và Render là **thẻ minh họa**, có ghi rõ "Hình minh họa · màn hình thật có thể khác". Không có tài khoản SePay nên không quay được màn hình thật của họ.
- Các bước trên Tracking là **thao tác thật trên bản thử**, dùng dữ liệu mẫu và mã API mẫu. Video **dừng trước khi bấm nối**.

Ảnh chụp:
- [IT xem video](anh/01-it-video.jpg)
- [Các bước bằng chữ](anh/02-it-cac-buoc.jpg)
- [Lưu ý và nguồn](anh/03-it-luu-y.jpg)
- [SUPER_ADMIN không thấy](anh/04-super-admin-khong-thay.jpg)

## 2. Người dùng thao tác thế nào

Đăng nhập web bằng `vongoccuong`, vào **Hệ thống › Hướng dẫn kỹ thuật**, bấm phát. Muốn xem lại một bước thì bấm bước đó trong danh sách bên phải.

Vai trò khác (kể cả SUPER_ADMIN) không thấy mục này trong menu. Nếu gõ thẳng địa chỉ thì trang báo "Không có quyền truy cập".

## 3. Giảm được bao nhiêu bước

Trước đây không có hướng dẫn nào cho phần SePay. Hướng dẫn nằm rải rác trong `docs/financial-audit/26-…RUNBOOK.md` và trong ghi chú bộ nhớ.

Nay toàn bộ từ tạo SePay đến khoản thử 1.000 đ nằm ở một trang, một video. IT mở ra là đọc được cho chủ và kế toán làm theo.

## 4. API và database xử lý ra sao

- Không có migration, không có bảng mới.
- Video, ảnh bìa và nội dung (`guides.json`) nằm cùng API, trong `apps/api-server/assets/it-guides/`. Chúng **không** nằm trong `public` của web và không nằm trong mã web.
  - `GET /api/v1/it-guides` trả nội dung.
  - `GET /api/v1/it-guides/:id/video|poster` trả tệp.
- Hai đường này yêu cầu đăng nhập và phiên còn hiệu lực, giống mọi API khác.
- Controller `src/controllers/itGuides.ts` kiểm tra vai trò:
  - không phải IT thì trả 403 với mã `IT_ONLY`;
  - id lấy từ danh sách bài trong `guides.json`, không ghép đường dẫn từ yêu cầu;
  - trả kèm `Cache-Control: private, no-store`.
- Web tải video bằng `authFetch` (có token), rồi phát từ blob tạm trong trình duyệt. Video không có địa chỉ công khai nào.
- Công cụ quay `scripts/video-guides/record.cjs` có thêm `--set=it-sepay` và thẻ minh họa cho bước làm ngoài Tracking. Các video Kế toán cũ không đổi.
- Nội dung video nằm ở `scripts/video-guides/it-sepay.cjs`. Muốn sửa chữ thì sửa ở đó rồi quay lại; test sẽ báo nếu video và kịch bản lệch nhau.

## 5. Web và mobile đã liên thông chưa

Chỉ làm web, vì app điện thoại không có vai trò IT dùng việc này. Web lấy mọi thứ từ API.

## 6. Test nào đạt

- **API** (`tests/it-guides-http.test.ts`): 5/5 đạt, chạy trên Postgres cục bộ `p0test_itguide` dựng bằng `migrate deploy`.
  - IT đọc được nội dung, video WebM và ảnh JPEG.
  - SUPER_ADMIN, ACCOUNTANT và nhân viên bị 403 `IT_ONLY` ở cả 3 đường.
  - Không đăng nhập thì bị 401.
  - Id lạ, loại tệp lạ, hoặc id có `../` đều bị 404.
- **Web**:
  - `tests/it-guides.test.ts`: 6/6 đạt.
  - `tests/nav-items.test.ts`: đã sửa cho mục menu mới, chỉ IT thấy.
  - Kết quả `test:all` và `build`: xem mục 8.
- **Typecheck**: `npx tsc --noEmit` đạt ở cả API và web.
- **Trình duyệt** (web thử nghiệm `http://localhost:3011`):
  - Đăng nhập `vongoccuong`: thấy menu, video phát được, bấm bước 10 thì tua đến 2:37.
  - Đăng nhập `superadmin`: không thấy menu, trang báo không có quyền, gọi thẳng API video thì bị 403.
  - Tài khoản thử lấy từ `apps/api-server/scripts/e2e-local.seed.example.json`; không ghi mật khẩu ở đây.

## 7. Phần nào chưa chạy

- Chưa ai làm thật các bước SePay. Thẻ minh họa viết theo tài liệu của SePay, nên màn hình thật có thể khác.
- Chưa kiểm:
  - bảng giá các gói SePay;
  - SePay có bắt chủ tài khoản SePay trùng tên chủ tài khoản ACB không;
  - ACB qua SePay có báo số dư sau từng giao dịch không;
  - nút "Generate" của Render có tạo khóa 32 byte dạng base64 không. Trong video có ghi cách tạo khóa dự phòng.
- Trên production: xem mục 8 và 9.

## 8. Commit

- `09bb37ef`: API, gồm route, controller, video, nội dung và test HTTP. Đã push lên `main` trước để API lên trước web.
- `d05671f9`: web, gồm trang `/it-guides`, mục menu và các test.
- Commit báo cáo này.

Đã chạy:
- web `npm run test:all`: 86/87 ở lần đầu. File lỗi là `calm-header.test.ts`, vì bảng tiêu đề trang có thêm "Hướng dẫn kỹ thuật"; đã sửa test trong cùng commit web.
- `npm test`: exit 0.
- `npm run build`: đạt.

Quay lại bản trước nếu cần:
- web: promote bản Vercel trước đó;
- API: deploy lại commit `5a3ecfe9` trên Render.

Không có migration.

## 9. Đã tự nghiệm thu được chưa

- Trên bản thử: đạt, theo các test và ảnh chụp ở trên.
- Trên production: xem tóm tắt cuối việc. Phần này kiểm sau khi Render deploy API và Vercel deploy web.
