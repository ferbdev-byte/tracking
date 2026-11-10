# Kiểm tra SEO thử: https://baolongscrap.vn

Ngày 10/11/2026. Chạy thử skill `seo-audit` của claude-seo. Chỉ đọc các trang công khai (46 địa chỉ trong sitemap, gồm 40 bài blog). **Chưa đo được tốc độ thật** (xem mục Hiệu năng). Dữ liệu thô: `raw-data.json`.

## Điểm sức khỏe SEO: **76 / 100** (không tính hiệu năng vì chưa đo)

| Nhóm | Trọng số | Điểm | Nhận xét ngắn |
|---|---|---|---|
| SEO kỹ thuật | 22% | 85 | HTTPS, HSTS, chuyển hướng đúng, robots và sitemap tốt, 404 thật |
| Chất lượng nội dung | 23% | 78 | Bài dài (trung vị 1.909 từ), nhưng trùng chủ đề và có bài lạc đề |
| On-page | 20% | **62** | Tiêu đề và mô tả bài blog sai độ dài, mục yếu nhất |
| Dữ liệu có cấu trúc | 10% | 88 | Rất đầy đủ, hợp lệ |
| Hiệu năng (CWV) | 10% | chưa đo | Google PageSpeed hết hạn mức, xem dưới |
| Sẵn sàng cho tìm kiếm AI | 10% | 65 | Có dữ liệu cấu trúc tốt, thiếu tín hiệu tác giả |
| Hình ảnh | 5% | 85 | Không thiếu alt, tải lười; thiếu kích thước ở /blog |

Loại hình: **doanh nghiệp dịch vụ tại địa phương** (thu mua phế liệu, tiêu hủy tài liệu, An Giang và Kiên Giang).

## Điểm tốt

- Trang chủ: tiêu đề 61 ký tự, mô tả 151 ký tự có số điện thoại, canonical đúng, Open Graph và Twitter Card đủ, 1 H1, ngôn ngữ `vi`, logo đầu trang ưu tiên tải (`fetchPriority=high`; phần tử LCP thật chưa xác định được vì chưa đo).
- `http://` và `www.` đều chuyển 308 về `https://baolongscrap.vn`. Có HSTS (1 năm, preload), `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- `robots.txt` hợp lý và khai báo sitemap; `sitemap.xml` có 46 địa chỉ, **đủ 46 có `lastmod`**; có `rss.xml` và `manifest`.
- Trang không tồn tại trả đúng mã 404 và `noindex`.
- Dữ liệu có cấu trúc JSON-LD hợp lệ trên mọi trang: `Organization`, `LocalBusiness` (địa chỉ, tọa độ, giờ mở cửa), `Service`/`OfferCatalog`, `WebSite` + `SearchAction`; **mọi bài blog có `BlogPosting`**.
- 40/40 bài trả 200, trung bình 0,6 giây, có canonical đúng, 0 ảnh thiếu `alt`, 0 tiêu đề trùng nhau.

## Vấn đề, theo mức độ

### Cao
1. **25/40 bài có tiêu đề quá dài** (66 đến 108 ký tự, đã tính hậu tố "| Bảo Long Scrap"). Google cắt ở khoảng 60 ký tự nên người tìm không thấy phần quan trọng. Ví dụ: "Tiêu Hủy Tài Liệu Giấy Công Đoàn Quan Trọng Trong Chuyển Đổi Số | Bảo Long Scrap" (108).
2. **Mô tả bài blog lỗi:** 26 bài dài hơn 160 ký tự (tới 496, là cả đoạn đầu bài), **3 bài không có mô tả** (`phu-pham-xo-dua`, `phu-pham-nong-nghiep`, `thu-mua-tai-san-thanh-ly-tai-san-ngan-hang`), 1 bài chỉ 69 ký tự.
3. **Trang `/ecolong`** trùng y hệt tiêu đề và mô tả trang chủ, không có H1, chỉ 138 từ, **không có canonical**, đang `index`. Dễ bị Google coi là bản trùng của trang chủ.
4. **Chưa có trang dịch vụ riêng theo địa phương.** Ngoài trang chủ chỉ có blog. Người tìm "thu mua phế liệu Rạch Giá", "tiêu hủy tài liệu Long Xuyên" không có trang đích tương ứng.

### Trung bình
5. **Trùng chủ đề (tranh nhau từ khóa):** ít nhất 4 bài về "phụ phẩm nông nghiệp" (`phu-pham-nong-nghiep`, `-vietnam`, `-xo-dua`, `-vo-trau`) và hơn 10 bài "quy trình / quy định tiêu hủy hồ sơ".
6. **Bài có lỗi cấu trúc hoặc yếu:** `hotel-anhdao` ("Phá dỡ khách sạn Anh Đào", đúng ngành phá dỡ nhưng có **4 thẻ H1**, các tiêu đề phụ phải là H2), `bao-long-scrap-tuyen-dung` (bài tuyển dụng có **2 thẻ H1**, và trùng chủ đề với trang `/careers`), `phu-pham-xo-dua` (571 từ, không mô tả).
7. **`/blog` có 41 ảnh không khai báo chiều rộng và cao** (nguy cơ nhảy bố cục khi tải), 42 thẻ H2.
8. **4 bài dùng ảnh AI từ `image.pollinations.ai`** làm ảnh chia sẻ (OG), phụ thuộc dịch vụ ngoài, dễ mất.
9. Trang chủ nặng: HTML 237 KB, 55 thẻ script; lần tải đầu mất 2,2 giây (các trang khác 0,6 giây).
10. **Chính sách bảo mật nội dung (CSP) cho phép `unsafe-eval` và `unsafe-inline`:** giảm tác dụng chống chèn mã.

### Thấp
11. Tiêu đề trang 404 lặp thương hiệu: "404 - Trang không tồn tại | Bảo Long Scrap | Bảo Long Scrap".
12. `/about` có mô tả 190 ký tự.
13. `robots.txt` còn cấm `/admin/` và `/api/admin/*` (khu quản trị đã gỡ; vô hại, nên dọn).
14. `http://www` sang `https://www` rồi mới sang tên miền gốc (2 bước chuyển).
15. Chưa có `llms.txt` (tùy chọn, Google Search không dùng) và `security.txt`.
16. Tác giả bài là "baolongscrap", "Admin", "Cuongvongoc": thiếu tác giả có tên và vai trò, giảm tín hiệu E-E-A-T.

## Hiệu năng (chưa đo)

Google PageSpeed trả 429 (hết hạn mức ngày khi không có khóa API), nên **không có điểm Lighthouse hay dữ liệu thực tế (LCP, INP, CLS)**. Chỉ có dấu hiệu gián tiếp ở mục 7 và 9. Cách đo: bạn dán địa chỉ vào pagespeed.web.dev, hoặc cho mình khóa API Google (miễn phí) rồi dùng `/seo google`.

## Chưa kiểm tra

Hồ sơ Google Business Profile, trích dẫn địa phương (NAP), liên kết ngược, thứ hạng từ khóa, Search Console. Cần khóa API hoặc đăng nhập của bạn.
