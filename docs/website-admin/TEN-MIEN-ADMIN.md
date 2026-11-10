# Tên miền cho web quản trị tracking: admin.baolongscrap.vn

Ngày 10/11/2026. Chủ có tên miền `baolongscrap.vn` (DNS đặt ở **Tenten**: `ns-b1/b2/b3.tenten.vn`) và muốn web quản trị tracking, trước chỉ có địa chỉ `https://fieldpulse-baolong.vercel.app`, chạy ở một tên miền con. Mình chọn **`admin.baolongscrap.vn`** (đổi được). Sau khi chạy ổn, ai vào địa chỉ cũ sẽ tự chuyển sang địa chỉ mới.

## Trạng thái từng bước

| Bước | Ai làm | Trạng thái |
|---|---|---|
| 1. Gắn `admin.baolongscrap.vn` vào dự án Vercel `tracking` (cùng dự án với địa chỉ cũ, nên **không có bản sao thứ hai**) | Claude | Xong 10/11, Vercel báo đã xác minh |
| 2. API cho phép địa chỉ mới gọi (CORS và socket). Trước đó API trả lỗi 500 cho mọi địa chỉ lạ | Claude | **Xong và đã kiểm trên production** (`7c10755f`, Render live 15:19): địa chỉ mới nhận `204` kèm đúng tiêu đề CORS; địa chỉ lạ và địa chỉ giả dạng (`admin.baolongscrap.vn.evil.example`) vẫn bị chặn; địa chỉ cũ vẫn chạy |
| 3. **Thêm bản ghi DNS ở Tenten**: loại `CNAME`, tên `admin`, giá trị `9671f9674ada7176.vercel-dns-017.com.` (Vercel đề nghị; `cname.vercel-dns.com.` cũng được, giống bản ghi `www` của web). **Không sửa** các bản ghi `@` và `www` đang chạy | **Chủ** (Claude không vào được Tenten) | Chờ chủ |
| 4. Kiểm tên miền mới: phân giải DNS, chứng chỉ HTTPS, mở trang đăng nhập, API trả CORS đúng | Claude | Sau bước 3 |
| 5. Bật chuyển hướng từ `fieldpulse-baolong.vercel.app` sang `admin.baolongscrap.vn` (cấu hình tên miền trên Vercel, **tạm thời 307**, không phải vĩnh viễn) | Claude | Chỉ sau bước 4 đạt: bật sớm hơn thì nhân viên vào trang lỗi |

## Cập nhật 10/11 chiều: đã thêm bản ghi ở Tenten, và phát hiện tên miền đang trỏ về HAI nơi quản lý DNS

- **Đã làm (Claude, trong Chrome của chủ, sau khi chủ tự đăng nhập và nhập mã xác thực email):** thêm ở Tenten bản ghi `CNAME admin → 9671f9674ada7176.vercel-dns-017.com`. Tenten báo đã thêm. Không sửa hay xóa bản ghi nào khác.
- **Phát hiện (hỏi thẳng máy chủ tên miền của .vn):** `baolongscrap.vn` được trỏ về **5 nameserver**: `ns-b1/b2/b3.tenten.vn` **và** `ns1/ns2.vercel-dns.com`. Hai bên có dữ liệu **khác nhau**:

  | Bản ghi | Vùng ở Tenten | Vùng ở Vercel (nằm ở một tài khoản Vercel mà mình không vào được) |
  |---|---|---|
  | `@` A | 76.76.21.21 | 66.33.60.194, 76.76.21.241 |
  | `www` | CNAME cname.vercel-dns.com | **không có** |
  | `@` MX (thư Google, `info@baolongscrap.vn`) | smtp.google.com | **không có** |
  | `@` TXT (xác minh Google) | có | **không có** |
  | `mail` | CNAME ghs.googlehosted.com | **không có** |
  | `admin` (mới) | CNAME… | **không có** |

  Bộ phân giải nào hỏi nhầm nameserver Vercel thì nhận "không có dữ liệu". Đo lúc 15:4x: Google (8.8.8.8) và Cloudflare (1.1.1.1) **không thấy `www` lẫn bản ghi thư MX**; OpenDNS thấy `admin` nhưng không thấy `www`; máy này (NextDNS) thấy `www` và MX nhưng chưa thấy `admin`. Nghĩa là **sự cố này có từ trước** và đang ảnh hưởng cả `www.baolongscrap.vn` lẫn việc nhận thư gửi tới `@baolongscrap.vn` ở một phần người gửi, không chỉ tên miền mới.
- **ĐÃ SỬA 10/11 lúc 15:50 theo lệnh của chủ ("Gỡ nameserver Vercel")**: Claude vào Tenten › Cài đặt NS (trong Chrome của chủ), xóa trống hai ô `ns1.vercel-dns.com` và `ns2.vercel-dns.com`, giữ `ns-b1/b2/b3.tenten.vn`; Tenten báo "Cập nhật NameServer thành công". Máy chủ `.vn` còn hiện năm nameserver ở phút đầu (đang cập nhật). Đã bật theo dõi: khi Google, Cloudflare và Quad9 cùng thấy `admin`, `www` và MX thì mới bật chuyển hướng. Quay lại: thêm lại hai nameserver Vercel ở cùng màn hình. Phần còn lại của mục này là lý do và cách đã chọn.
- **Cách sửa gọn nhất (cần chủ đồng ý vì đụng DNS của cả công ty):** ở Tenten › Quản lý tên miền › **Cài đặt NS**, bỏ hai nameserver `ns1.vercel-dns.com` và `ns2.vercel-dns.com`, chỉ giữ ba nameserver Tenten. Vùng Tenten đã đủ mọi bản ghi đang dùng (A, `www`, MX, TXT, `mail`, `admin`); vùng Vercel chỉ có hai địa chỉ A của tên miền gốc, nên không mất gì. Hiệu lực dần trong vài giờ đến 24 giờ theo bộ nhớ đệm. Quay lại: thêm lại hai nameserver Vercel.
- **Chuyển hướng địa chỉ cũ chưa bật** và sẽ chưa bật cho tới khi `admin.baolongscrap.vn` phân giải ổn ở Google, Cloudflare và Quad9 (không chỉ trên máy này).

## Điều chủ cần biết

- **Đăng nhập lại một lần**: phiên đăng nhập của web nằm trong trình duyệt theo từng tên miền, nên ở tên miền mới mọi người phải đăng nhập lại. App điện thoại không bị ảnh hưởng (gọi thẳng API).
- Chuyển hướng dùng 307 (tạm thời) để nếu tên miền mới có sự cố thì tắt được ngay, trình duyệt không ghi nhớ. Khi dùng ổn vài tuần có thể đổi thành vĩnh viễn (308).
- **Quay lại**: bỏ cấu hình chuyển hướng của `fieldpulse-baolong.vercel.app` trên Vercel là địa chỉ cũ chạy lại như trước.
- Một số nơi còn ghi địa chỉ cũ nhưng vẫn chạy được nhờ chuyển hướng: đường dẫn video hướng dẫn trong app (`EXPO_PUBLIC_WEB_URL`), địa chỉ mặc định khi quay về sau cấp quyền Google Drive (chỉ dùng khi API không có `CORS_ORIGIN`; hiện có). Đổi hẳn sang địa chỉ mới là việc nhỏ nên làm sau khi chuyển hướng đã ổn.
