# Giai đoạn 5: SEO cho baolongscrap.vn, sửa tiêu đề và mô tả 40 bài blog

Ngày 10/11/2026. Từ bản kiểm tra SEO thử (`BAO-CAO-KIEM-TRA-SEO.md`, điểm 76/100) đã sửa ngay phần yếu nhất, mục On-page: tiêu đề và mô tả bài blog.

## Đã làm

- Sửa **37 trong 40 bài** trong tracking, mục Website › Bài viết: 29 tiêu đề (3 trong số đó sửa lại lần hai cho gọn) và 33 mô tả. 3 bài còn lại đã đạt chuẩn nên không đụng tới.
- Cách ghi: API quản trị `PATCH /api/v1/website/posts/:id` kèm `version`, bằng phiên đăng nhập SUPER_ADMIN. Mỗi lần ghi tăng `version` và để lại `AuditLog` `WEBSITE_POST_UPDATE` (chỉ tên trường). Không động tới nội dung, đường dẫn, ảnh, trạng thái hay ngày đăng.
- Web công khai đọc từ tracking (bộ nhớ đệm 5 phút) nên không cần deploy: chữ mới lên trang sau tối đa vài phút.

## Quy tắc đã dùng

- Web tự thêm hậu tố ` | Bảo Long Scrap` (17 ký tự), nên **tiêu đề trong tracking tối đa 43 ký tự** để tổng không quá 60 (Google cắt ở khoảng 60). Kế hoạch ban đầu ghi nhầm "55": đã sửa.
- Mô tả 110 đến 155 ký tự, nêu đúng chủ đề bài, có số điện thoại 087.678.9252 ở các bài dịch vụ. Chỉ nói những gì bài viết có thật (đối chiếu các tiêu đề trong nội dung).
- Tiêu đề cũng là H1 hiển thị trên trang, nên H1 các bài này ngắn lại theo.

## Kết quả đo trên web công khai (đọc lại 46 địa chỉ trong sitemap, chỉ đọc)

| Chỉ số (40 bài blog) | Trước | Sau |
|---|---|---|
| Tiêu đề quá 60 ký tự (đã gồm hậu tố) | 25 | 0 (dài nhất đúng 60) |
| Mô tả quá 160 ký tự | 26 | 0 |
| Mô tả trống | 3 | 0 |
| Mô tả quá ngắn (dưới 70) | 1 | 0 |
| Tiêu đề trùng nhau | 0 | 0 |
| Còn bài sai số H1 (khác 1) | 2 | 0 (sau đợt 2, xem dưới) |

Trang chủ, sitemap (46 địa chỉ), canonical và `BlogPosting` của 40 bài không đổi.

## Phát hiện khi viết lại (chữ cũ sai nội dung)

- `phu-pham-nong-nghiep-vo-trau`: mô tả cũ nói về Angular, React, Vue.js (chép nhầm).
- `thu-hoi-pin-cu`: mô tả cũ nêu tên công ty khác ("Môi Trường Á Châu"). Nội dung bài không còn nhắc tên này.
- `tieu-huy-giay-bang-hinh-thuc-dot`: mô tả cũ quảng cáo "dịch vụ tiêu hủy giấy bằng đốt", trong khi bài nói đốt là vi phạm quy định môi trường. Mô tả mới khớp nội dung.
- `hotel-anhdao`: mô tả cũ viết số điện thoại bằng ký tự số in đậm Unicode (máy tìm kiếm không đọc là số).
- Lỗi chính tả trong tiêu đề: "Phá Dở" thành "Phá Dỡ" (2 bài), thừa dấu cách trước dấu hai chấm (2 bài).

## Quay lại

- Chữ cũ của cả 40 bài nằm trong migration `20261124100000_website_posts_import`. Muốn trả một bài: `PATCH` cùng đường dẫn với chữ cũ và `version` hiện tại, hoặc sửa tay trong Website › Bài viết.
- Chữ mới: `tieu-de-mo-ta-moi.json` (theo đường dẫn bài).

## Đợt 2: sửa nhanh code web công khai (repo `baolongscrap.vn`, commit `0034708`, đã lên web)

- Mỗi bài blog trước đây in **mọi thẻ meta hai lần** (hai `<title>`, hai `description`, hai canonical, hai bộ Open Graph/Twitter, hai khối `BlogPosting`) vì component `DynamicSEO` chạy song song với `generateMetadata`. Đã bỏ `DynamicSEO` (xóa file, không còn ai dùng); phần `article:section` và `article:tag` chuyển vào `generateMetadata`.
- `/ecolong` chỉ gọi `notFound()` nhưng trả **HTTP 200** kèm cả `index` lẫn `noindex` (soft 404). Đã xóa route nên trả 404 thật. Thư mục `sections` của EcoLong vẫn nằm đó như cũ (mã chết, chưa xóa).
- Trong bài, dòng `# tiêu đề` giờ thành H2 (trước là H1 ẩn bằng CSS). Hai bài `hotel-anhdao`, `bao-long-scrap-tuyen-dung` về đúng 1 H1; hai tiêu đề mục của bài khách sạn trước bị ẩn nay hiện ra.
- Tiêu đề trang 404 không lặp thương hiệu; `robots.txt` bỏ các dòng `/admin` cũ.
- Kiểm trên web thật (40 bài): mỗi bài đúng 1 `<title>`, 1 `description`, 1 canonical, 1 `og:title`, 1 `BlogPosting`, 1 H1; không tiêu đề nào quá 60 ký tự; `/ecolong` 404; sitemap vẫn 46 địa chỉ.

## Menu Website (web quản trị, commit `f9f7616b`, đã lên admin.baolongscrap.vn)

Giai đoạn 1 chỉ thêm mục Website vào `Sidebar.tsx` (bản cũ, không còn được vẽ), còn thanh điều hướng thật đọc `src/config/navItems.ts`, nên màn hình chỉ mở được bằng cách gõ `/website`. Đã thêm vào `NAV_ITEMS` (nhóm Tổ chức, chỉ SUPER_ADMIN), tiêu đề trang ở `CalmHeader`, và sửa hai test điều hướng.

## Đợt 3: ba trang dịch vụ theo địa phương (repo `baolongscrap.vn`, commit `79cb9ac` và `8f402fa`, đã lên web)

- `/thu-mua-phe-lieu-rach-gia`, `/tieu-huy-tai-lieu-an-giang`, `/thu-mua-pha-do-thanh-ly-an-giang`. Mỗi trang: tiêu đề và mô tả ngắn đúng chuẩn, nút gọi và Zalo, danh sách việc nhận hoặc đối tượng cần, các bước, khu vực phục vụ và văn phòng (có chỉ đường), câu hỏi thường gặp (hiện thấy được), dữ liệu `Service`, `FAQPage`, `BreadcrumbList`, liên kết tới bài viết và hai trang kia. Khoảng 540 đến 680 chữ mỗi trang.
- Dẫn vào từ: chân trang, khung cuối mọi bài blog, sitemap (46 thành 49 địa chỉ). Địa chỉ không có thật trả 404 thật.
- **Cố ý làm 3 trang theo dịch vụ, không nhân bản theo từng thị xã** (Long Xuyên, Châu Đốc, Hà Tiên...). Trang chỉ đổi tên địa phương bị Google coi là trang rác. Muốn thêm trang cho một địa phương cần dữ kiện thật từ công ty: có phục vụ không, lịch thu gom, thông tin riêng của nơi đó.
- Chỉ dùng điều web đã nói sẵn (địa chỉ, hotline, thu gom tận nơi miễn phí, thanh toán nhanh, tiêu hủy có biên bản, quy trình trong blog). Không có giá, giờ làm việc, chứng chỉ, tên khách hàng. Test `src/data/__tests__/localPages.test.js` giữ các quy tắc này.
- Theo yêu cầu chủ (10/11/2026), đã bỏ phần thu mua tài sản ngân hàng khỏi trang thứ ba và **xóa vĩnh viễn** mọi thứ liên quan: bài blog `thu-mua-tai-san-thanh-ly-tai-san-ngan-hang` (dòng `WebsitePost` trong database tracking, vì API chỉ có lưu trữ nên xóa bằng SQL, để lại dòng nhật ký `WEBSITE_POST_DELETE`), bản sao cũ của bài trong bảng `blogs` của Supabase web, và lựa chọn "Thu mua tài sản thanh lý" ở hai form liên hệ (commit `44d3a2f`). Còn 39 bài. Không khôi phục được; chữ của bài chỉ còn trong lịch sử git và migration `20261124100000_website_posts_import`. Địa chỉ cũ của bài nay hiện trang "không tồn tại" kèm noindex (HTTP vẫn 200, lỗi chung ghi bên dưới).
- Nội dung ba trang nằm trong code (`src/data/localPages.js`), sửa chữ phải deploy lại web công khai; chưa quản lý được trong Website › Bài viết.

## Phát hiện cần chủ quyết

- **Giờ làm việc đang ba kiểu trên cùng một web:** dữ liệu cho Google ghi Thứ 2 đến Chủ nhật 8:00 đến 18:00; mục liên hệ ghi Thứ 2 đến Thứ 6 8:00 đến 17:00; chân trang ghi Thứ 2 đến Thứ 7 8:00 đến 17:00; ngoài ra có chữ "Hotline 24/7". Giờ lệch nhau làm yếu tín hiệu địa phương trên Google. Cần chủ chọn một bản đúng, rồi sửa cả ba chỗ.
- Địa chỉ `/blogs/<không có>` và `/categories/<không có>` trả HTTP 200 (kèm noindex) thay vì 404, giống lỗi cũ của `/ecolong`. Chưa sửa vì hai route này cần `dynamicParams` để bài mới từ tracking lên được.

## Chưa làm (còn trong `KE-HOACH-HANH-DONG.md`)

- Gộp bài trùng chủ đề, thay 4 ảnh AI ngoài, kích thước ảnh ở `/blog`, thêm trang địa phương khi có dữ kiện thật.
- Chưa đo tốc độ thật (Google PageSpeed hết hạn mức), chưa có dữ liệu Search Console.
