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
| Còn bài sai số H1 (khác 1) | 2 | 2 (chưa sửa) |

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

## Chưa làm (còn trong `KE-HOACH-HANH-DONG.md`)

- Trang `/ecolong` (trùng trang chủ, không H1, không canonical): cần sửa code web công khai.
- Hai bài sai số H1 (`hotel-anhdao`, `bao-long-scrap-tuyen-dung`): nằm trong nội dung bài.
- Trang dịch vụ theo địa phương, gộp bài trùng chủ đề, thay 4 ảnh AI ngoài, kích thước ảnh ở `/blog`, dọn `robots.txt`, tiêu đề trang 404.
- Mới thấy: mỗi trang bài blog có **hai thẻ `<title>`** giống nhau trong `<head>` (cả bài không sửa cũng vậy). Vô hại nhưng nên bỏ một thẻ.
- Chưa đo tốc độ thật (Google PageSpeed hết hạn mức), chưa có dữ liệu Search Console.
