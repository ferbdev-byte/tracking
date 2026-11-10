# Giai đoạn 0 · Kiểm kê và rà soát trước khi làm admin cho baolongscrap.vn

Ngày 10/11/2026. Thuộc đề xuất [DE-XUAT-TRACKING-LAM-ADMIN-CHO-WEB-BAOLONGSCRAP.md](../DE-XUAT-TRACKING-LAM-ADMIN-CHO-WEB-BAOLONGSCRAP.md). Giai đoạn này **không viết mã, không đổi gì** trên web hay cơ sở dữ liệu.

**Giai đoạn 0 xong khi:** (1) có bảng kiểm kê số liệu thật của Supabase web; (2) chốt các quyết định ở mục 4; (3) bật xác thực hai bước và rà quyền truy cập (mục 3).

## 1. Đã điều tra xong (Claude, chỉ đọc)

| Điều tra | Kết quả |
|---|---|
| **Script lạ `giatuidana.com`** (PR #14) | Được thêm ngày **07/10/2025** trong commit lớn `a8e6139` ("add professional analytics, testing & typescript") của chính tài khoản `cuongvongocfe`; gỡ ngày 10/11/2026. Tên miền **chưa từng** nằm trong chính sách CSP của web, và CSP có từ **06/10/2025** (commit `41ca74b`, trước đó một ngày), nên trình duyệt đã **chặn nó từ đầu**: nó không chạy trên máy khách, chỉ tạo một yêu cầu thất bại. Không thấy dấu hiệu bị xâm nhập. Còn một câu hỏi cho chủ (mục 2, câu 4). |
| Ai đã sửa mã web | 349 commit, toàn bộ mang các định danh của chủ (`cuongvongocfe`, `Cuong`, `Võ Ngọc Cường`, `vongoccuongdev`, `vongoccuong`). Không có tác giả lạ. (Tên git có thể bị giả; đây là dấu hiệu chứ không phải bằng chứng.) |
| Quyền truy cập Vercel | Team Vercel chỉ có **1 thành viên: chủ (OWNER)**. 20 bản triển khai gần nhất đều do tài khoản của chủ tạo, từ repo `ferbdev-byte/baolongscrap.vn`. |
| Bề mặt bảo mật của web đang chạy | Có CSP, HSTS (preload), `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `object-src 'none'`, `form-action 'self'`. Điểm yếu để cải thiện sau: `script-src` cho phép `'unsafe-eval'` và `'unsafe-inline'` cùng `cdn.jsdelivr.net`; `connect-src` cho phép mọi `*.supabase.co`. |
| Hạ tầng làm mới nội dung | Web đã dùng ISR 5 phút cho blog, và đường `/api/admin/blogs` làm mới khi xuất bản. Rất hợp với thiết kế "đọc qua cache" của đề xuất. |
| Form trên trang | Trang `/contact` dùng `ModernContactSection` và form giữa trang chủ (`ScrapMarketBait`) đều gửi **thẳng `/api/contact`** (lưu `contacts`, báo Telegram), nên ở giai đoạn 1 chỉ cần một điểm để ghi song song. Còn một component cũ `Contact/ContactForm.js` gọi EmailJS trước rồi mới lưu; vì CSP không cho gọi `api.emailjs.com` nên nếu có trang nào còn dùng nó thì sẽ báo lỗi và **không lưu** yêu cầu. Mình chưa xác nhận có trang nào còn dùng (nhiều khả năng là mã cũ). |
| Zalo Mini App | **Đang được phát triển** (nhánh `feat/zalo-mini-app`, có bản xem trước ngày 09/11). Nó gọi `/api/contact` từ Zalo. Giai đoạn 1 phải giữ đường này chạy: để web vẫn nhận form rồi chuyển tiếp sang tracking. |

## 2. Việc của chủ

### A. Chạy bộ SQL kiểm kê (ĐÃ XONG 10/11/2026, kết quả ở mục 3; Claude chạy sau khi chủ đăng nhập)
1. Mở Supabase **của web** (không phải của tracking), vào **SQL Editor**.
2. Mở [01-kiem-ke-supabase-cua-web.sql](01-kiem-ke-supabase-cua-web.sql). File chỉ có `SELECT`, không có họ tên, số điện thoại, email hay nội dung khách gửi, chỉ có tên bảng, số dòng và ngày. Mình đã chạy thử cả 9 câu trên một cơ sở dữ liệu giả lập.
3. Dán **từng câu** (câu 1 đến 9), bấm Run, chụp hoặc sao chép bảng kết quả rồi dán vào chat. Câu nào báo "column … does not exist" thì bỏ qua và cho mình biết.
4. **Không gửi** khóa API, mật khẩu hay chuỗi kết nối. Không cần chúng.

### B. Trả lời nhanh
1. Chấm công, nghỉ phép, theo dõi tài xế trên **khu admin của web**: có ai đang dùng không (hay đã chuyển hẳn sang app tracking)?
2. Ai đang đăng nhập khu admin của web để sửa blog, giá, xem liên hệ?
3. Yêu cầu tư vấn hiện do ai đọc và trả lời (email, Telegram, hay vào khu admin)?
4. `giatuidana.com` có phải trang của bạn không? Nếu không, bạn có nhớ commit 07/10/2025 đó nhận nội dung từ đâu không (sao chép từ dự án khác, hay do công cụ AI sinh ra)?
5. Zalo Mini App định chạy chính thức khi nào?

### C. Bảo mật (bạn làm, mình hướng dẫn nếu cần)
- [ ] Bật xác thực hai bước cho **GitHub** (`ferbdev-byte`), **Vercel**, **Supabase của web**, **Google** (Analytics/Tag Manager), **Resend**, **Telegram** của bot.
- [ ] GitHub repo web: Settings → Collaborators (chỉ mình bạn?), Deploy keys, Actions secrets (liệt kê tên), Applications đã cấp quyền. Xóa cái không nhận ra.
- [ ] Vercel project web: Settings → Environment Variables. Liệt kê **tên** biến (không gửi giá trị), xóa biến không dùng. Kiểm tra Tokens của tài khoản Vercel.
- [ ] Supabase của web: Authentication → Users. Có tài khoản lạ không? Project Settings → API: khóa `service_role` hiện nằm trên Vercel của web; sẽ bỏ ở giai đoạn 4, **không cần đổi ngay**.
- [ ] Bot Telegram: nếu từng dán token vào nơi công khai hoặc chat, hãy tạo token mới (BotFather).

## 3. Bảng kiểm kê (số liệu thật, chạy 10/11/2026)

Nguồn: 9 câu chỉ đọc trong [01-kiem-ke-supabase-cua-web.sql](01-kiem-ke-supabase-cua-web.sql), chạy trên Supabase của web (dự án `dbbls`, vùng ap-southeast-1, gói Free). Claude chạy trong SQL Editor sau khi chủ đăng nhập; không có câu nào ghi hay đổi dữ liệu. Không lấy họ tên, email, số điện thoại hay nội dung khách gửi.

| Bảng của web | Số dòng | Ghi gần nhất | 30 ngày | Quyết định đề xuất | Chốt |
|---|---|---|---|---|---|
| `contacts` | 3 | 09/11/2026 | 3 | Chuyển sang tracking (GĐ 1). **Cả 3 dòng là 3 yêu cầu thử của chính Claude (09/11)**: trước đó bảng trống, chưa từng có yêu cầu thật nào | |
| `blogs` | 40 | 06/07/2026 | 0 | Chuyển (GĐ 2). Cột: tiêu đề, slug, mô tả, nội dung, ảnh (đường dẫn), tác giả, thẻ, đã xuất bản, ngày xuất bản | |
| `scrap_prices` | **0** | không có | 0 | Bảng **trống**: chưa ai nhập giá. Trang giá của web (API `/api/prices`) chỉ đọc bảng này và cố ý không trả `price_min`/`price_max`. Không có gì để chuyển; thiết kế lại ở GĐ 2 | |
| `destruction_tracking` | **0** | không có | 0 | Bảng **trống**, tính năng chưa từng dùng. GĐ 3 làm mới trong tracking, không có dữ liệu cũ phải chuyển | |
| `blog_comments` | 1 | 14/08/2026 | 0 | Không chuyển (quyết định 4) | |
| `blog_likes`, `comment_likes` | 0, 0 | không có | 0 | Không chuyển | |
| `blog_views_log` | 3259 | **10/11/2026** | 238 | Còn được ghi: web đang có người đọc blog (khoảng 8 lượt/ngày). Không chuyển nhật ký; giữ ở Supabase của web hoặc chỉ giữ tổng | |
| `blog_analytics` | 44 | cập nhật 10/11/2026 | 39 cập nhật | Như trên | |
| `view` | 71 | 18/07/2025 | 0 | Bộ đếm cũ, không còn ghi: bỏ ở GĐ 4 | |
| `user_roles` | 2 (cả 2 là `admin`) | 29/06/2026 | 0 | Bỏ ở GĐ 4 (tracking đã có đăng nhập) | |
| `admin_notifications` | 5 | 09/11/2026 | 3 (do các lần thử) | Bỏ ở GĐ 4 (tracking đã có thông báo) | |
| `admin_devices` | 0 | không có | 0 | Bỏ ở GĐ 4 | |
| `company_settings` | 1 | 28/06/2026 | 0 | Dòng cấu hình chấm công (IP văn phòng, giờ vào/ra chuẩn), không còn giao diện dùng: bỏ ở GĐ 4 | |
| `attendance_logs`, `leave_requests` | 0, 0 | không có | 0 | **Chưa từng có dòng nào**: bỏ ở GĐ 4. Giao diện của chúng trên web đã gỡ ngày 10/11 | |
| `trips`, `driver_locations`, `location_waypoints` | 0, 0, 0 | không có | 0 | Như trên | |
| `post_analytics` | 0 | không có | 0 | Bỏ ở GĐ 4 | |

**Kho tệp (câu 5):** chỉ có một kho `attendance_proofs`, **đang để công khai**, 13 tệp, 4,3 MB, tệp mới nhất 03/07/2026 (ảnh minh chứng chấm công thử). Ảnh blog **không** nằm trong kho này (cột `blogs.image` là đường dẫn chữ), nên quyết định 6 (ảnh blog lưu ở đâu) vẫn để GĐ 2.

**Tài khoản (câu 6, 7):** 2 tài khoản đăng nhập, cả hai quyền `admin`; lần đăng nhập gần nhất 02/08/2026; **không ai đăng nhập trong 30 ngày qua**. Nghĩa là khu admin của web gần như không được dùng.

**Bảo mật theo dòng (câu 4):** cả 20 bảng đều đã bật RLS, mỗi bảng có 1 đến 5 chính sách. Mình chưa đọc nội dung từng chính sách.

**Yêu cầu tư vấn (câu 8, 9):** chỉ có 3 dòng trạng thái `new`, ngày 09/11/2026, chính là 3 yêu cầu thử. Trước ngày đó không có yêu cầu nào.

**Cảnh báo của Supabase (không thuộc 9 câu):** đầu trang dự án có dòng "Grace period is over · Your projects will not be able to serve requests when you use up your quota". Mức dùng chu kỳ hiện tại còn trong hạn (egress 1,83 / 5 GB, cơ sở dữ liệu 32 / 500 MB, 0 người dùng hoạt động). Nếu vượt hạn mức egress, dự án sẽ ngừng phục vụ và web mất blog và form. Cần chủ xem mục Billing.

## 4. Phiếu quyết định (trả lời ngay trong chat, ghi "đồng ý" hoặc ý khác)

| # | Câu hỏi | Mặc định mình đề xuất |
|---|---|---|
| 1 | Render luôn bật hay chỉ giữ ấm? | **Luôn bật** (form phản hồi nhanh, không phụ thuộc cơ chế giữ ấm) |
| 2 | Bỏ phần chấm công, nghỉ phép, tài xế của web? | **Bỏ**, nếu bảng kiểm kê cho thấy không còn dùng |
| 3 | Ai nhận và xử lý yêu cầu tư vấn? | Cần bạn nêu tên hoặc vai trò (mặc định SUPER_ADMIN) |
| 4 | Bình luận, thích, lượt xem blog | **Không chuyển**; để ở Supabase của web hoặc bỏ bình luận (dễ bị thư rác) |
| 5 | Telegram, Zalo, Resend ở giai đoạn 1 | **Web giữ nguyên**, chỉ thêm đường chuyển tiếp sang tracking |
| 6 | Ảnh blog lưu ở đâu | Quyết ở giai đoạn 2 |
| 7 | Cho bắt đầu giai đoạn 1 (hộp thư yêu cầu tư vấn) | Sau khi mục A, B, C xong |

## 5. Mình làm tiếp khi có số liệu

1. Điền bảng kiểm kê, đối chiếu với tên cột thật (câu 3) để chốt cấu trúc bảng `Website*`.
2. Cập nhật đề xuất: phần nào bỏ, phần nào chuyển, cỡ việc thật.
3. Viết kế hoạch chi tiết giai đoạn 1 (bảng, API, màn hình, test) để bạn duyệt trước khi làm.
