# Giai đoạn 4 · Dọn nốt: web không còn khu quản trị

Ngày 10/11/2026. Thuộc đề xuất [DE-XUAT-TRACKING-LAM-ADMIN-CHO-WEB-BAOLONGSCRAP.md](../DE-XUAT-TRACKING-LAM-ADMIN-CHO-WEB-BAOLONGSCRAP.md).

## 1. Đã làm gì (web `baolongscrap.vn`, commit `e05e88d`)

| Việc | Kết quả |
|---|---|
| Khu quản trị `/admin` | **Gỡ toàn bộ**: đăng nhập, blog, duyệt bình luận, CRM liên hệ, bảng giá, người dùng, cài đặt, thống kê, "AI viết bài". Bằng chứng cần: chủ có 2 tài khoản admin, lần đăng nhập cuối 02/08/2026, không ai đăng nhập 30 ngày; việc của các màn hình này đã có ở tracking. |
| API quản trị | Gỡ `/api/admin/*` (7 đường), `/api/contacts` (CRM), `/api/notifications` (danh sách). Giữ `/api/notifications/send` (form liên hệ và app nhân viên cũ còn gọi). |
| Bình luận | **Gỡ**: ô bình luận ở trang bài, `/api/blogs/[slug]/comments` và API thích bình luận. Lý do: không còn màn hình duyệt thì bình luận chỉ có thể chất đống không ai xem (và có email người bình luận). Đây là mặc định "bỏ bình luận" ở phiếu quyết định 4. |
| `middleware.js` | Chỉ còn giới hạn tần suất; bỏ phần chặn khu quản trị. |
| Giữ nguyên | Form liên hệ (vẫn lưu một bản ở Supabase làm dự phòng cạnh tracking, vẫn báo Telegram và gửi thư), webhook Telegram và Zalo, lượt xem và lượt thích, tuyển dụng, đọc bài/giá/tra cứu từ tracking. |
| Tài liệu | `docs/guides/API.md` cập nhật. Chú thích "purge khi xuất bản" ở 4 trang đã sửa thành "làm mới trong 5 phút". |
| Quay lại | `git revert e05e88d` rồi triển khai: khu quản trị và bình luận trở lại như cũ. |

## 1b. Bằng chứng (10/11/2026)

| Kiểm | Kết quả | Cách kiểm |
|---|---|---|
| Web: kiểm thử, lint, build | jest **35/35**, lint **0 lỗi**, `next build` đạt | trong repo web |
| Đã gỡ thật trên web đang chạy | `/admin`, `/admin/login`, `/admin/blogs`, `/api/admin/blogs`, `/api/admin/prices`, `/api/admin/gemini-generate`, `/api/contacts`, `/api/notifications`, `/api/blogs/.../comments`, `/api/tracking/admin` đều trả **404** | `curl` vào tên miền thật |
| Còn chạy | `/blog` 200; một trang bài 200 và **không còn ô bình luận**; chỉ mục tìm kiếm 40 bài; `/sitemap.xml` 40 đường dẫn; `/api/prices` `[]`; tra cứu mã lạ 404 (đi qua tracking); API lượt xem và lượt thích 200 | `curl` vào tên miền thật |
| Form liên hệ (đường quan trọng nhất) | Gửi một yêu cầu thử có chữ "TEST ... (bỏ qua)": trả 200; **tới tracking** (hộp thư Yêu cầu tư vấn, đã đánh dấu Spam, có lịch sử và nhật ký); **và lưu một dòng dự phòng ở Supabase của web** | SQL trên cả hai cơ sở dữ liệu |
| Việc thử để lại | một dòng ở bảng `contacts` của web, một thông báo Telegram và một thông báo đẩy có chữ TEST | không xóa được ngoài việc đánh dấu |

**Chưa kiểm:** bản triển khai dựng sẵn thứ hai của web (GitHub Actions); đường chờ khi Render ngủ cho form (đã kiểm ở giai đoạn 1).

## 2. Chưa làm, và lý do

| # | Việc | Trạng thái | Cần gì |
|---|---|---|---|
| 1 | **Bỏ khóa `service_role` khỏi web** | **Chưa**: form liên hệ, webhook Telegram, lượt xem và lượt thích còn dùng nó. Theo đề xuất, chỉ cắt sau 1–2 tuần chạy song song (form mới nối với tracking từ 10/11) và quyết định số phận lượt xem/thích | Chờ hết giai đoạn chạy song song |
| 2 | **Đóng các chính sách mở trên Supabase của web** | **ĐÃ CHẠY 10/11 theo lệnh "Chạy SQL đóng chính sách"** (`02-dong-chinh-sach-supabase-web.sql`, bản sao của `supabase/migrations/032` trong repo web; có sẵn phần hoàn tác). Kiểm sau khi chạy: kho `attendance_proofs` **không còn công khai**; các bảng chỉ còn chính sách của vai máy chủ, "Admins can read contacts" và "Admins can delete attendance proofs"; vai `anon` đọc được **0 dòng** ở `blog_views_log` (trước đó đọc được IP, trình duyệt và trang giới thiệu của từng lượt xem), `blog_comments`, `blog_likes`, `contacts`, `destruction_tracking`, `view`, `admin_notifications`. Web đang chạy vẫn đủ: trang bài, tìm kiếm, sitemap, lượt xem, lượt thích | Xong |
| 3 | **Tắt "Allow new users to sign up" ở Supabase của web** | **Chưa**: đây là cài đặt bảo mật nên hệ thống không cho Claude tự bật/tắt; chủ phải tự bấm | Chủ: Supabase web › Authentication › Sign In / Providers › User Signups › tắt "Allow new users to sign up" › Save changes |
| 4 | Lưu trữ Supabase cũ ở chế độ chỉ đọc 30 ngày | Chưa | Sau mục 1 |
| 5 | Số phận ứng dụng `mobile-admin/` (app chấm công và tài xế cũ, dự án Vercel `mobile-admin`) | Chưa | Chủ quyết: bỏ hẳn hay giữ |

## 3. Vì sao mục 2 và 3 quan trọng

Hiện **ai cũng tự đăng ký được tài khoản** ở Supabase của web (cần email thật). Tài khoản đó thành "đã đăng nhập" và, theo các chính sách đang mở, đọc được email của mọi người từng bình luận, sửa/xóa bình luận, đọc thông báo admin, đọc và tải lên ảnh chấm công. Ngoài ra khóa công khai (`anon`) hiện cho bất kỳ ai đọc **địa chỉ IP, trình duyệt và trang giới thiệu của từng lượt xem blog** (3.259 dòng, `blog_views_log`) và xóa các lượt thích không gắn tài khoản; kho ảnh chấm công đang để công khai. Các bảng này gần như rỗng và web không còn dùng chúng từ trình duyệt, nên đóng lại không làm hỏng gì (mọi API công khai của web chạy bằng khóa máy chủ, không qua các chính sách này).
