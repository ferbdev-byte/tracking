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

## Chưa làm (còn trong `KE-HOACH-HANH-DONG.md`)

- Trang dịch vụ theo địa phương, gộp bài trùng chủ đề, thay 4 ảnh AI ngoài, kích thước ảnh ở `/blog`.
- Chưa đo tốc độ thật (Google PageSpeed hết hạn mức), chưa có dữ liệu Search Console.
