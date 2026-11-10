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

## Điều chủ cần biết

- **Đăng nhập lại một lần**: phiên đăng nhập của web nằm trong trình duyệt theo từng tên miền, nên ở tên miền mới mọi người phải đăng nhập lại. App điện thoại không bị ảnh hưởng (gọi thẳng API).
- Chuyển hướng dùng 307 (tạm thời) để nếu tên miền mới có sự cố thì tắt được ngay, trình duyệt không ghi nhớ. Khi dùng ổn vài tuần có thể đổi thành vĩnh viễn (308).
- **Quay lại**: bỏ cấu hình chuyển hướng của `fieldpulse-baolong.vercel.app` trên Vercel là địa chỉ cũ chạy lại như trước.
- Một số nơi còn ghi địa chỉ cũ nhưng vẫn chạy được nhờ chuyển hướng: đường dẫn video hướng dẫn trong app (`EXPO_PUBLIC_WEB_URL`), địa chỉ mặc định khi quay về sau cấp quyền Google Drive (chỉ dùng khi API không có `CORS_ORIGIN`; hiện có). Đổi hẳn sang địa chỉ mới là việc nhỏ nên làm sau khi chuyển hướng đã ổn.
