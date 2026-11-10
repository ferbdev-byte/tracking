# Kế hoạch hành động SEO cho baolongscrap.vn

Từ [FULL-AUDIT-REPORT.md](FULL-AUDIT-REPORT.md). Phần lớn việc sửa nội dung làm được ngay trong tracking: **Website › Bài viết** (tiêu đề, mô tả, đường dẫn ảnh, thẻ).

## Tuần 1: sửa nhanh (ảnh hưởng lớn, công sức nhỏ)

1. **Rút 25 tiêu đề bài blog về tối đa 44 ký tự** (web tự thêm " | Bảo Long Scrap", 16 ký tự, để tổng không quá 60). Ví dụ: "Tiêu Hủy Tài Liệu Giấy Trong Chuyển Đổi Số" thay cho bản 91 ký tự. **ĐÃ LÀM 10/11/2026** (xem `docs/website-admin/giai-doan-5-seo/`).
2. **Viết lại mô tả:** 3 bài đang trống (`phu-pham-xo-dua`, `phu-pham-nong-nghiep`, `thu-mua-tai-san-thanh-ly-tai-san-ngan-hang`), 1 bài quá ngắn, và 26 bài rút còn 110 đến 155 ký tự, có từ khóa chính và lời kêu gọi gọi điện. **ĐÃ LÀM 10/11/2026** (33 mô tả).
3. **Trang `/ecolong`:** thêm `noindex` hoặc canonical về trang chủ, hoặc viết thành trang có nội dung riêng và H1. **ĐÃ LÀM 10/11/2026** (xóa route, nay trả 404 thật).
4. **Sửa H1:** `hotel-anhdao` (4 H1) và `bao-long-scrap-tuyen-dung` (2 H1) còn đúng 1 H1. **ĐÃ LÀM 10/11/2026** (đợt 2: `# ` trong bài thành H2 ở code web).
5. **Dọn nhỏ:** tiêu đề 404 lặp thương hiệu; `robots.txt` bỏ dòng `/admin` cũ. **ĐÃ LÀM 10/11/2026**, cùng với thẻ meta bị in hai lần trên mọi bài blog.

## Tuần 2 đến 3: tác động cao

6. **Tạo trang dịch vụ theo địa phương**, mỗi trang một ý định tìm kiếm: "Thu mua phế liệu Rạch Giá", "Thu mua phế liệu Long Xuyên", "Tiêu hủy tài liệu An Giang", "Xử lý chất thải nguy hại Kiên Giang"... Mỗi trang có địa chỉ, khu vực phục vụ, giá tham khảo, câu hỏi thường gặp, nút gọi, lược đồ `Service` và `FAQPage`.
7. **Gộp bài trùng chủ đề:** 4 bài "phụ phẩm nông nghiệp" thành 1 bài đầy đủ, chuyển hướng 301 các bài còn lại; làm tương tự cho cụm "quy trình tiêu hủy hồ sơ". Bài tuyển dụng trong blog (`bao-long-scrap-tuyen-dung`) nên chuyển hướng 301 về `/careers`.
8. **Thay 4 ảnh AI ngoài** (`image.pollinations.ai`) bằng ảnh tự lưu của web.
9. **Khai báo chiều rộng và cao cho 41 ảnh ở `/blog`** (chống nhảy bố cục).

## Tháng 2: uy tín và nguồn tìm kiếm AI

10. **Tác giả có tên và vai trò** (người thật, chức vụ, ảnh) trên bài; trang "Giới thiệu" thêm giấy phép, chứng nhận (ISO 14001 đã nêu trên web), hồ sơ năng lực.
11. **Đo hiệu năng thật**: pagespeed.web.dev hoặc khóa API Google rồi `/seo google` để có LCP, INP, CLS và Search Console.
12. **Google Business Profile** (Rạch Giá): đầy đủ giờ mở cửa, ảnh, dịch vụ, xin đánh giá từ khách (bệnh viện, doanh nghiệp). Chạy `/seo local` sau khi có hồ sơ.
13. Cân nhắc `llms.txt` (tùy chọn) và siết CSP khi có thể (bỏ `unsafe-eval`).

## Theo dõi liên tục

- Sau mỗi đợt sửa, chạy lại `/seo audit` và so điểm (hiện **76/100**, mục tiêu trên 85).
- Dùng `/seo drift` ghi lại trạng thái trước và sau khi triển khai để phát hiện sửa nhầm làm hỏng SEO.
- Theo dõi Search Console: số trang được lập chỉ mục, từ khóa theo huyện.
