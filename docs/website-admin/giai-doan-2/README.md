# Giai đoạn 2 · Bài viết và bảng giá của web làm trong tracking

Ngày 10/11/2026. Thuộc đề xuất [DE-XUAT-TRACKING-LAM-ADMIN-CHO-WEB-BAOLONGSCRAP.md](../DE-XUAT-TRACKING-LAM-ADMIN-CHO-WEB-BAOLONGSCRAP.md). Số liệu thật lấy từ [giai đoạn 0](../giai-doan-0/README.md).

## 1. Đã làm gì

| Phần | Kết quả |
|---|---|
| **Bài blog** | Tracking giữ bài blog của web. 40 bài web đang đăng đã được nhập (cùng mã, đường dẫn, ngày và nội dung). Sửa, đăng, ẩn bài ngay trong **Website › Bài viết**. Bài bị ẩn, không xóa. Bài đã từng đăng thì không đổi được đường dẫn (liên kết cũ sẽ hỏng). |
| **Bảng giá** | Tracking giữ danh sách thị trường trên trang chủ, kèm **lịch sử đổi giá** (ai, lúc nào, từ bao nhiêu sang bao nhiêu). Web chỉ nhận tên, nhóm, đơn vị, xu hướng; **con số giá không rời tracking**. Hiện danh sách trống vì web cũ chưa ai nhập giá. |
| **Đường đọc cho web** | `GET /api/v1/public/site/content` (khóa của web): bài đã đăng và dòng giá đang bật, một câu trả lời có ETag. Chỉ đọc, không có dữ liệu cá nhân. |
| **Web đọc từ tracking** | `getAllBlogs()` và `/api/prices` của web đọc từ tracking (cache 5 phút); tracking tắt, chậm hay trả rỗng thì **tự quay về Supabase cũ**. Ô tìm kiếm trên đầu trang trước đọc thẳng Supabase từ trình duyệt, nay hỏi `/api/blogs/search-index` để cùng nguồn với các trang. |
| **Bật/tắt** | Web chỉ đọc từ tracking khi có biến `TRACKING_CONTENT=1` (cùng `TRACKING_API_URL` và `TRACKING_SITE_KEY`). Xóa biến này rồi triển khai lại là về nguồn cũ. |

## 2. Người dùng thao tác thế nào

- **Viết bài:** Website › Bài viết › Viết bài mới. Nhập tiêu đề (đường dẫn tự sinh từ tiêu đề, bỏ dấu), mô tả, nội dung theo Markdown, ảnh (đường dẫn `/blogs/...` hoặc `https://...`), thẻ. Bấm **Đăng bài** hoặc **Lưu bản nháp**. Bài hiện trên web trong vòng khoảng 5 phút.
- **Ẩn bài:** mở bài đang hiển thị › **Ẩn bài**. **Đăng lại** đưa bài về web, giữ ngày đăng đầu tiên.
- **Bảng giá:** Website › Bảng giá › Thêm dòng giá (nhóm, tên, giá thấp, giá cao, đơn vị, xu hướng, bật/tắt). Sửa giá thì lịch sử tự ghi.
- Bấm hai lần liên tiếp chỉ tạo **một** bài hoặc **một** dòng giá (mã tạo một lần khi mở form).

## 2b. Bằng chứng (10/11/2026)

| Kiểm | Kết quả | Cách kiểm |
|---|---|---|
| API: bài, giá, đọc công khai | **13/13 đạt** | `tests/website-content.test.cjs` trên cơ sở dữ liệu dựng từ các migration thật (PGlite): đúng người, sai người (403), khác tổ chức (404), bấm hai lần, gửi dồn dập, phiên bản cũ (409), đường dẫn trùng/khóa, khóa sai (401), ETag/304, bài nháp và bài ẩn không lộ, giá không lộ con số, RLS, chạy lại migration, nhật ký không chứa nội dung |
| Phase 1 không hỏng | đạt | `tests/website-leads.test.cjs` chạy lại sau thay đổi |
| Bản nhập 40 bài | **5/5 đạt** | `tests/website-posts-import.test.cjs`, có so từng bài với bản đọc từ web (địa chỉ, tiêu đề, mô tả, nội dung, ảnh, tác giả, thẻ, 3 mốc ngày) |
| Production sau khi chạy migration | **40 bài, đều Đang hiển thị, đúng một tổ chức; RLS bật cả 3 bảng; mã băm nội dung từng bài khớp bản gốc** (`a5bd4404…c7c3` ở cả hai bên) | SQL trên Supabase của tracking; `_prisma_migrations` có 2 migration mới |
| Giao diện | đạt trên trình duyệt thật (máy chủ thử chạy đúng mã API mới trên cơ sở dữ liệu dựng từ migration, không phải production): sửa bài, viết bài mới, bấm đúp ra **một** bài, ẩn bài, sửa giá có lịch sử | ảnh chụp trong phiên; web-admin `tsc` sạch, `next build` đạt, `npm test` đạt toàn chuỗi |
| Web đọc từ tracking | **đạt**: nhật ký Render có `GET /api/v1/public/site/content 200` lúc web build xong (14:03, 14:04); khóa kết nối của web vừa được dùng (14:03:36); `/api/blogs/search-index` trả 40 bài, cùng tập đường dẫn với Supabase; trang `/blog`, một bài, `/sitemap.xml` (40 đường dẫn) đều chạy | `curl` vào tên miền thật và nhật ký Render |
| Web của site | jest **31/31**, `next build` đạt, lint 0 lỗi | trong repo web |

**Chưa kiểm:** test HTTP trên Postgres thật (Docker đang tắt; đã kiểm trên bản dựng từ migration bằng PGlite); đường chờ khi Render đang ngủ (web giữ trang cũ và dùng Supabase nếu tracking quá 20 giây); bản triển khai dựng sẵn thứ hai của web (GitHub Actions, khoảng 12 phút sau bản build đầu); đăng nhập thật vào tracking production để bấm thử màn hình mới (mình không có mật khẩu: chỉ kiểm được mã đã lên production có chữ "Viết bài mới").

**Quay lại:** xóa biến `TRACKING_CONTENT` trên Vercel của web rồi triển khai lại là web đọc Supabase như cũ (không cần quay mã). Tracking: migration chỉ thêm bảng nên bản API cũ vẫn chạy; 40 bài nhập vẫn nằm đó.

## 3. Quyết định và giả định (mình chọn theo hướng an toàn, bạn đổi được)

| # | Việc | Mình chọn | Vì sao |
|---|---|---|---|
| 1 | Ảnh blog (quyết định 6) | Giữ nguyên: ô nhập đường dẫn ảnh. Ảnh `/blogs/...` vẫn nằm trong thư mục `public` của web; 4 bài dùng ảnh AI từ `image.pollinations.ai` (dễ mất). **Chưa có nơi tải ảnh lên trong tracking.** | Việc tải ảnh lên cần chọn nơi lưu (Drive, Vercel Blob...). Không chặn việc đăng bài |
| 2 | Cài đặt liên hệ (địa chỉ, giờ làm, logo đối tác) | **Chưa làm** | Web không có dữ liệu nào để chuyển (thông tin liên hệ nằm trong mã web; bảng `company_settings` cũ chỉ là cấu hình chấm công đã bỏ). Làm bây giờ là dựng thứ chưa ai dùng |
| 3 | Bình luận, thích, lượt xem | Không chuyển (quyết định 4 mặc định) | Bình luận 1 dòng, thích 0 |
| 4 | Kiểu xuống dòng | Bài xuống dòng kiểu Windows (`\r\n`) trong web cũ được chuyển thành `\n` khi nhập | Markdown hiển thị như nhau; tránh đổi nội dung khi lưu vào git |
| 5 | Web trả rỗng | Nếu tracking trả **0 bài**, web coi như lỗi và dùng nguồn cũ | Chặn trường hợp nhập lỗi làm trống blog. Gỡ quy tắc này ở giai đoạn 4 |
| 6 | Làm mới trang | Bằng cache 5 phút của web, không gọi từ tracking sang web | Đơn giản hơn, không cần thêm bí mật chung; đúng tiêu chí "vài phút" |
| 7 | Nội dung bài là MDX | Chỉ SUPER_ADMIN sửa được (như trước, chỉ admin web sửa được). Web hiển thị bằng `next-mdx-remote` nên **đừng dán mã lạ** vào bài | Rủi ro cũ, chưa tăng thêm |

## 4. Phát hiện bảo mật mới trên Supabase của web (**đã vá bảng `contacts` ngày 10/11 theo lệnh của chủ; kiểm lại: vai `anon` đọc 0 dòng**)

Xem [01-va-quyen-doc-contacts-supabase-cua-web.sql](01-va-quyen-doc-contacts-supabase-cua-web.sql). Tóm tắt: bảng `contacts` cho **bất kỳ ai cầm khóa công khai** đọc toàn bộ yêu cầu của khách (họ tên, điện thoại, email, nội dung). Mình đã kiểm bằng vai `anon` và thấy đọc được 3/3 dòng. Hiện cả 3 là yêu cầu thử của mình; từ nay là dữ liệu khách thật. Câu vá 3 dòng, có sẵn câu kiểm và cách quay lại. Các chính sách rộng khác nằm ở bảng rỗng hoặc bảng sẽ bị bỏ ở giai đoạn 4 (`destruction_tracking` cho đọc công khai toàn bộ, `view` cho vai ẩn danh sửa số đếm, `admin_notifications` và `blog_comments` cho mọi tài khoản đăng nhập). Bộ nhớ ghi lại để xử lý ở giai đoạn 3 và 4.
