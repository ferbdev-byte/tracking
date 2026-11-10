# Đề xuất: tracking làm admin cho baolongscrap.vn

Ngày 10/11/2026. Người quyết định: chủ dự án.

**Trạng thái cập nhật 10/11/2026 (chủ dặn "tự làm, không cần hỏi lại"):**

| Việc | Trạng thái |
|---|---|
| Dọn admin của web trùng với tracking (chấm công, theo dõi tài xế) | **Xong.** Repo web `master` `d968140`, đã triển khai. Chỉ xóa mã, không xóa dữ liệu; `git revert` hoặc Vercel rollback khôi phục được. Giữ "Mã Tra Cứu", thông báo admin, quản lý tài khoản, cài đặt. |
| Giai đoạn 1, phía tracking: hộp thư yêu cầu tư vấn (bảng, API công khai và quản trị, màn hình "Website") | **Xong và đã lên production** (`main` `4874f2d1`, `34a5d815`, `42e4c33f`). API công khai trả 401 cho mọi người cho tới khi có khóa. |
| Giai đoạn 1, phía web: chuyển tiếp `/api/contact` sang tracking | **Đã bật và kiểm 10/11** (3 yêu cầu thử đều tới tracking). Chi tiết trong [giai-doan-0/README.md](giai-doan-0/README.md) và bộ nhớ dự án. |
| Giai đoạn 0 (kiểm kê Supabase của web, 2FA, phiếu quyết định) | **Kiểm kê xong 10/11** (Claude chạy 9 câu chỉ đọc sau khi chủ đăng nhập). Còn chờ chủ: bật xác thực hai bước, 5 câu hỏi dùng thật, phiếu quyết định. Xem [giai-doan-0/README.md](giai-doan-0/README.md). |
| Giai đoạn 2 (bài blog, bảng giá) | **Xong phía tracking và đã lên production 10/11**: 40 bài đã nhập và khớp từng bài, màn hình Website › Bài viết và Bảng giá, API đọc cho web. Web đọc từ tracking khi bật `TRACKING_CONTENT=1`. Xem [giai-doan-2/README.md](giai-doan-2/README.md). |
| Giai đoạn 3 (theo dõi tiêu hủy tài liệu) | **Xong và đã lên production 10/11**: bảng, màn hình Website › Tiêu hủy, mã tra cứu do máy chủ tạo, tra cứu công khai không lộ tên khách; web tra cứu qua tracking; màn hình "Mã Tra Cứu" cũ của web đã gỡ. Xem [giai-doan-3/README.md](giai-doan-3/README.md). |
| Tên miền `admin.baolongscrap.vn` cho web quản trị tracking | **Chờ chủ thêm bản ghi DNS ở Tenten**; phần việc của Claude (Vercel, CORS) đã xong. Sau đó địa chỉ `fieldpulse-baolong.vercel.app` tự chuyển sang địa chỉ mới. Xem [TEN-MIEN-ADMIN.md](TEN-MIEN-ADMIN.md). |
| Giai đoạn 4 (dọn nốt) | Chưa làm. |

**Chủ bật hộp thư bằng 3 bước:** (1) trong tracking, mở **Website › Kết nối web**, bấm **Tạo kết nối và khóa**, sao chép khóa (chỉ hiện một lần); (2) trong Vercel của web `baolongscrap.vn`, thêm hai biến môi trường `TRACKING_SITE_KEY` (khóa vừa sao chép) và `TRACKING_API_URL` (địa chỉ API của tracking), rồi triển khai lại; (3) gửi thử một yêu cầu từ form trên web và mở **Website › Yêu cầu tư vấn** để thấy nó. **Đừng dán khóa vào chat.** Web vẫn lưu và báo Telegram như cũ; tracking chỉ nhận thêm một bản.

## 1. Tóm tắt

- Chủ dự án muốn repo `tracking` kiêm luôn phần quản trị của web `baolongscrap.vn`.
- Điều tra cho thấy đây **không phải thêm một trang quản trị mới mà là hợp nhất**: repo của web (`ferbdev-byte/baolongscrap.vn`) đã có sẵn một khu `/admin` khá đầy đủ, chạy trên một cơ sở dữ liệu Supabase riêng. Một phần khu đó **trùng với tracking** (chấm công, nghỉ phép, theo dõi tài xế, người dùng).
- Đề xuất: tracking là **nơi duy nhất quản trị và là sổ gốc** (đăng nhập, quyền, nhật ký). Web chỉ còn là **mặt tiền công khai**, đọc nội dung qua một API công khai chỉ-đọc và gửi form qua một API công khai chỉ-ghi. Sau khi xong, web không còn trang đăng nhập admin và không còn khóa `service_role` của Supabase.
- Làm theo 4 giai đoạn nhỏ, mỗi giai đoạn tự kiểm được, bắt đầu bằng **hộp thư yêu cầu tư vấn** (giai đoạn 1). Giai đoạn nào cũng có đường quay lại.

## 2. Hiện trạng (bằng chứng đã xem 10/11/2026, chỉ đọc)

### 2.1 Trang web

| Mục | Hiện có | Cách kiểm |
|---|---|---|
| Hạ tầng | Next.js 14 trên Vercel, project `baolongscrap.vn`, tên miền `baolongscrap.vn` và `www`; triển khai bằng GitHub Actions/CLI | Vercel (đọc), `.github/workflows` của repo web |
| Mã nguồn | Repo riêng `ferbdev-byte/baolongscrap.vn`, nhánh `master` | `git log` của bản clone |
| Dữ liệu | Supabase **riêng**: các bảng của web **không có** trong project production của tracking; hai project còn lại của tài khoản Supabase đang nối với Claude đều đang tạm dừng (INACTIVE), nên nhiều khả năng nó nằm ở một tài khoản khác (chưa xác nhận) | `list_projects`, `list_tables` (xem 2.3) |
| Trang công khai | Giới thiệu, blog (kèm bình luận, thích, lượt xem), liên hệ, tuyển dụng, bảng giá thu mua, trang theo dõi tiêu hủy tài liệu theo mã, trang `ecolong` | `src/app/*` |
| Form liên hệ | `POST /api/contact`: kiểm hợp lệ, lọc XSS, giới hạn 3 lần/phút, lưu bảng `contacts`, báo Telegram | `src/app/api/contact/route.js` |
| Khu admin | `/admin`: blog (và bình luận, thống kê), liên hệ, bảng giá, người dùng/quyền, cài đặt, thống kê, **chấm công, nghỉ phép, theo dõi tài xế, thông báo**; có "AI viết bài" (Gemini) | `src/app/admin/*`, `src/app/api/admin/*` |
| Tích hợp | Supabase, Resend/Nodemailer (thư), Telegram bot, Zalo Mini App, Sentry, Google Analytics/Tag Manager, bản đóng gói Capacitor (Android/iOS) | `package.json`, tên biến môi trường |
| Bảng Supabase của web | `blogs`, `blog_comments`, `blog_likes`, `blog_views_log`, `blog_analytics`, `comment_likes`, `contacts`, `scrap_prices`, `destruction_tracking`, `user_roles`, `admin_devices`, `admin_notifications`, `trips`, `driver_locations`, `location_waypoints`, `leave_requests`, `attendance_logs`, `attendance_proofs` | `.from('...')` trong mã |
| Sự cố gần nhất | PR #14 (10/11) gỡ một thẻ script nạp từ tên miền lạ `giatuidana.com` (`LazyScriptLoader.js`). Nguyên nhân gốc **chưa điều tra** | `git show ca0e9dd` |

### 2.2 Phần nào chồng với tracking

| Chức năng | Trên web | Trên tracking | Đề xuất |
|---|---|---|---|
| Chấm công, nghỉ phép, vị trí tài xế, người dùng/quyền, thông báo | Có, kiểu cũ | Có đầy đủ và đang chạy thật | **Bỏ phần của web, không chuyển.** Hai sổ gốc cho cùng một việc sẽ lệch nhau. Chỉ bỏ sau khi xác nhận web không còn dùng. |
| Yêu cầu tư vấn (`contacts`) | Có | Chưa | **Chuyển sang tracking** (giai đoạn 1) |
| Blog, bảng giá, cài đặt liên hệ | Có | Chưa | **Chuyển** (giai đoạn 2) |
| Theo dõi tiêu hủy tài liệu cho khách | Có (`destruction_tracking`, trang công khai theo mã) | Chưa; gần với hợp đồng và tài liệu đang có | **Chuyển** (giai đoạn 3) |
| Bình luận, thích, lượt xem blog | Có | Chưa | Cần chủ quyết (mục 7): giá trị thấp, rủi ro thư rác cao |

### 2.3 Điều chưa biết

- Mình **chưa thấy dữ liệu của web**. Supabase của web nằm ngoài tài khoản đang nối với Claude. Chưa biết số dòng thật, và **chưa biết khu admin cũ (chấm công, nghỉ phép, tài xế) có còn được dùng không**.
- Chưa biết Zalo Mini App và bản Capacitor còn hoạt động không.
- Chưa điều tra nguyên nhân script lạ.

## 3. Kiến trúc đề xuất

```
Khách ──► baolongscrap.vn (Next.js, Vercel)           Chủ / nhân viên
              │  đọc nội dung (cache, ISR)                    │
              │  gửi form (kèm mã chống gửi lại)              ▼
              ▼                                      tracking web-admin  ──► tracking API (Render) ──► Postgres (Supabase)
   /api/v1/public/site/*  ◄────────────────────────────────────────────────┘      Bảng Website*, RLS bật
   (không đăng nhập, giới hạn tần suất,
    CORS chỉ cho tên miền của web)
```

Nguyên tắc (theo CLAUDE.md mục 2 và 5):
1. **Web không bao giờ cầm bí mật hay quyền vào cơ sở dữ liệu của tracking.** Web chỉ có một *khóa site chỉ-ghi* (tạo yêu cầu tư vấn) và đọc nội dung công khai. Nếu web bị chèn mã độc như vụ vừa rồi thì kẻ xấu không chạm được sổ tiền hay lương.
2. **Không dựng cơ sở dữ liệu thứ hai.** Dữ liệu web nằm trong cùng Postgres của tracking, bảng tiền tố `Website*`, tách khỏi bảng kế toán, bật RLS.
3. Dùng lại cái đã có: bảng `Notification` và `deliverPushNotification`, hệ phân quyền `Role/Permission`, `AuditLog`, `authFetch` ở web-admin, `helmet` và giới hạn tần suất ở API.
4. Web vẫn **triển khai riêng**, độc lập với tracking. Không gộp mã web vào monorepo (rủi ro lớn, ít lợi).

**Ràng buộc quan trọng: Render miễn phí tự tắt khi rảnh, mất khoảng 50 giây để khởi động lại.** Trang công khai không được chờ tracking lúc khách mở trang. Cách xử lý:
- Nội dung đọc qua ISR có `revalidate`: khách luôn nhận bản cache gần nhất; nếu API chậm hay lỗi thì giữ bản cũ.
- Khi xuất bản, tracking gọi một đường `revalidate` của web (bí mật chung chỉ dùng để làm mới cache, không đọc được dữ liệu).
- Form gửi đi cần phản hồi nhanh. Chọn một: (a) **nâng Render lên gói luôn bật** (khuyên dùng, chi phí nhỏ hằng tháng, chủ quyết); (b) tạm thời ping giữ ấm mỗi 10 phút; (c) web giữ lại email/Telegram hiện có làm đường dự phòng để không mất yêu cầu nào.

## 4. Dữ liệu mới trong tracking (chỉ thêm, bật RLS, có thể chạy lại)

| Bảng | Dùng cho | Ghi chú |
|---|---|---|
| `WebsiteSite` | Mỗi web một dòng: tổ chức sở hữu, danh sách tên miền cho phép, **băm** của khóa site | Không hardcode mã tổ chức; khóa site chỉ ghi được yêu cầu tư vấn |
| `WebsiteLead` + `WebsiteLeadHistory` | Yêu cầu tư vấn: họ tên, điện thoại, email, dịch vụ, nội dung, trạng thái (MỚI, ĐÃ LIÊN HỆ, ĐÃ BÁO GIÁ, THÀNH CÔNG, MẤT, THƯ RÁC), người phụ trách | Mã tạo một lần ở phía web, `ON CONFLICT`: bấm hai lần không sinh hai bản. Không lưu IP thô, chỉ băm để chống lạm dụng |
| `WebsitePost` (+ bản nháp/đã xuất bản) | Bài blog | Trạng thái nháp → xuất bản, có `AuditLog` |
| `WebsitePrice` + `WebsitePriceHistory` | Bảng giá thu mua | Lưu lịch sử đổi giá |
| `WebsiteSetting` | Liên hệ, giờ làm việc, địa chỉ, logo đối tác | Một dòng cho mỗi khóa |
| `DestructionJob` (giai đoạn 3) | Hồ sơ tiêu hủy tài liệu theo mã công khai | Liên kết khách hàng/hợp đồng sẵn có; trang công khai chỉ trả trạng thái, không trả thông tin cá nhân |

## 5. API và quyền

- Quản trị (cần đăng nhập): `/api/v1/website/*`, bọc `safe()`, mọi câu SQL có `organizationId`, quyền qua hệ `Permission` có sẵn (ví dụ `website.leads.read`, `website.content.write`), mặc định **SUPER_ADMIN**. Không thêm vai trò mới và không hardcode vai trò.
- Công khai chỉ-ghi: `POST /api/v1/public/site/leads` với `X-Site-Key`. Có giới hạn tần suất theo IP, bẫy bot (ô ẩn, thời gian điền), kiểm tra bằng `zod`, trả `201`/`200` (gửi lại cùng mã)/`400`/`429`. Chỉ báo "đã nhận" khi tracking đã ghi xong.
- Công khai chỉ-đọc: `GET /api/v1/public/site/content` (bài đã xuất bản, bảng giá, liên hệ). Có `ETag`, cache, giới hạn tần suất.
- Thông báo đẩy khi có yêu cầu mới dùng nội dung chung ("Có yêu cầu tư vấn mới"), **không kèm họ tên hay số điện thoại** (CLAUDE.md mục 5).
- Dữ liệu cá nhân của khách: chỉ người có quyền xem; có nhật ký ai xem hay đổi; thư rác tự xóa sau một thời hạn do chủ chọn.

## 6. Các giai đoạn (mỗi bước có cách kiểm)

| GĐ | Việc | Cỡ | Cách kiểm |
|---|---|---|---|
| 0 | **Chuẩn bị, không viết mã**: chủ xuất cấu trúc và số dòng từ Supabase của web (tự làm trong console, không dán bí mật vào chat); xác nhận phần admin cũ nào còn dùng; chốt các quyết định ở mục 7; bật xác thực hai bước cho GitHub, Vercel, Supabase của web và rà soát ai có quyền | S | Có bảng kiểm kê; mục 7 đã chốt |
| 1 | **Hộp thư yêu cầu tư vấn**: migration `WebsiteSite/WebsiteLead`, API công khai chỉ-ghi, màn hình danh sách và xử lý trong tracking, thông báo đẩy. Phía web: `/api/contact` **ghi song song** vào cả hệ cũ và tracking (cờ bật/tắt), giữ Telegram/email như hiện nay | M | Test HTTP trên Postgres thật: đúng khóa site, **khóa sai (401)**, bấm hai lần (một bản), mất mạng rồi gửi lại, gửi dồn dập (429), ô bẫy bot, đúng vai trò (**403**), khác tổ chức (**404**). So số lượng hai hệ trong 1–2 tuần trước khi cắt |
| 2 | **Nội dung**: bài blog, bảng giá, liên hệ trong tracking; một lần nhập từ Supabase của web (idempotent, mã ổn định); web chuyển sang đọc API qua ISR, giữ nguồn cũ làm dự phòng 2 tuần | L | Nhập xong số bài/giá khớp hệ cũ; trang web hiển thị như cũ; API chậm thì vẫn có trang; sửa trong tracking thì web làm mới trong vài phút |
| 3 | **Theo dõi tiêu hủy tài liệu**: `DestructionJob`, trang công khai tra theo mã, liên kết hợp đồng | M | Mã sai không lộ thông tin; kiểm quyền; số liệu khớp hệ cũ |
| 4 | **Dọn**: gỡ `/admin` và khóa `service_role` khỏi web, bỏ phần chấm công/nghỉ phép/tài xế trùng, lưu trữ Supabase cũ ở chế độ chỉ đọc 30 ngày | S | Web chạy không cần khóa Supabase; không còn đường đăng nhập admin trên web; có cách quay lại |

Cách quay lại: mỗi giai đoạn chạy song song với hệ cũ (cờ bật/tắt) nên tắt cờ là về hệ cũ; migration chỉ thêm nên mã cũ vẫn chạy. Việc triển khai tuân theo quy trình sẵn có (API trước web, `Deploy live` trên Render).

## 7. Quyết định cần chủ dự án

1. **Render luôn bật hay giữ ấm?** (mục 3). Khuyên luôn bật.
2. **Chấm công, nghỉ phép, theo dõi tài xế của web còn dùng không?** Nếu không, bỏ ở giai đoạn 4. Cần số liệu thật từ giai đoạn 0.
3. **Ai nhận và xử lý yêu cầu tư vấn?** (người hay vai trò) để đặt quyền và thông báo.
4. **Bình luận, thích, lượt xem blog**: giữ (cần chống thư rác) hay bỏ?
5. **Telegram/Zalo/Resend**: mặc định **web giữ nguyên** ở giai đoạn 1 để không phải chuyển bí mật sang tracking.
6. **Ảnh blog lưu ở đâu** (kho của web, Vercel Blob hay nơi khác): chốt ở giai đoạn 2.
7. Cho phép **bắt đầu giai đoạn 0 và 1**.

## 8. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Biểu mẫu công khai bị spam hoặc dùng để dò thông tin | Giới hạn tần suất, bẫy bot, khóa site chỉ-ghi, không trả lại dữ liệu khi ghi, tự xóa thư rác |
| Đường công khai làm lộ dữ liệu của tracking | Bảng `Website*` tách riêng, RLS bật, công khai chỉ trả nội dung đã xuất bản; kiểm tra khác tổ chức và sai khóa |
| Render ngủ làm form chậm | Mục 3 |
| Chuyển dữ liệu làm mất hoặc nhân đôi | Nhập idempotent, đối chiếu số lượng, giữ nguồn cũ chỉ đọc |
| Web bị chèn mã độc lần nữa | Web không có quyền vào dữ liệu tracking; thêm CSP, không nạp script từ tên miền lạ, xác thực hai bước, rà soát quyền truy cập (giai đoạn 0) |
| Mất tính năng mà nhân viên vẫn dùng | Giai đoạn 0 kiểm kê trước; chỉ bỏ khi xác nhận |

## 9. Phát hiện ngoài phạm vi: 32 bảng của tracking chưa bật RLS

Khi đọc Supabase production của tracking (`list_tables`), công cụ cảnh báo **32 bảng chưa bật Row Level Security**, gồm `User`, `AuthSession`, `Attendance`, `Location` (khoảng 2.082 dòng vị trí), `PayrollPeriod/Slip/Item/Adjustment`, `AuditLog`, `Notification`, `Role`, `Permission`…. Các bảng kế toán mới thì đã bật.

- **Mức độ**: là rủi ro phòng thủ, **chưa phải lỗ thủng đang bị khai thác**. Mã tracking không đưa khóa `anon` của Supabase ra web hay app (đã kiểm: không có `NEXT_PUBLIC_SUPABASE_*`, `@supabase/supabase-js` chỉ được khai báo ở phía API và `render.yaml` chỉ có `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` cho máy chủ). Tuy vậy, **ai có được khóa `anon` đều đọc và sửa được các bảng đó** qua giao diện REST mặc định của Supabase.
- **Cách xử lý đề xuất** (chưa làm): một migration chỉ-thêm bật RLS cho 32 bảng, **không** tạo policy. Nhiều khả năng API không bị ảnh hưởng, suy ra từ việc các bảng kế toán đã bật RLS mà API vẫn đọc và ghi được (Prisma kết nối bằng vai chủ bảng); điều này cần được kiểm lại bằng test. Phải thử trên cơ sở dữ liệu dựng từ migration trước khi chạy production.
- Việc này độc lập với đề xuất web. Cần chủ dự án đồng ý trước khi làm.
