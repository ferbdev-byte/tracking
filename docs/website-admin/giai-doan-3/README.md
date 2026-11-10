# Giai đoạn 3 · Theo dõi tiêu hủy tài liệu làm trong tracking

Ngày 10/11/2026. Thuộc đề xuất [DE-XUAT-TRACKING-LAM-ADMIN-CHO-WEB-BAOLONGSCRAP.md](../DE-XUAT-TRACKING-LAM-ADMIN-CHO-WEB-BAOLONGSCRAP.md). Số liệu thật từ [giai đoạn 0](../giai-doan-0/README.md): bảng `destruction_tracking` của web **không có dòng nào** (chưa từng dùng) và **không có trang công khai nào** của web gọi API tra cứu, nên không có dữ liệu cũ để chuyển; giai đoạn này chuyển **chức năng**.

## 1. Đã làm gì

| Phần | Kết quả |
|---|---|
| **Hồ sơ tiêu hủy** | Bảng `DestructionJob` trong tracking: tên khách (chỉ chủ thấy), dịch vụ, trạng thái (Đã tiếp nhận → Đang tiêu hủy → Đã tiêu hủy, chờ giấy chứng nhận → Hoàn tất), đường dẫn video, đường dẫn giấy chứng nhận. Không xóa hồ sơ từ màn hình. |
| **Mã tra cứu** | Do **máy chủ** tạo, dạng `BL-XXXXX-XXXXX`, 10 ký tự từ 32 chữ (bỏ I, O, 0, 1 để đọc qua điện thoại không nhầm), khoảng 50 bit. Mã cũ của web chỉ có 6 ký tự (31 bit). |
| **Màn hình** | **Website › Tiêu hủy**: tạo hồ sơ (hiện mã ngay, có nút sao chép), tìm theo mã hoặc tên, lọc theo trạng thái, chuyển trạng thái bằng một nút, dán đường dẫn video và giấy chứng nhận. |
| **Tra cứu công khai** | `GET /api/v1/public/site/destruction/:code` (khóa của web). Trả trạng thái, dịch vụ, hai đường dẫn, ngày tạo và ngày cập nhật. **Không trả tên khách**, không mã nội bộ. Mã sai, sai định dạng hay của tổ chức khác đều trả y hệt `200 {found:false}`. |
| **Web** | `/api/tracking?code=` của web hỏi tracking khi `TRACKING_CONTENT=1`; tracking chưa trả lời kịp thì báo "Hệ thống đang khởi động, thử lại" (không báo "không tìm thấy" sai cho mã thật). Câu trả lời giữ dạng cũ (`tracking_code`, `status` kiểu cũ...) trừ `client_name` đã bỏ. |
| **Bỏ phần trùng ở web** | Gỡ màn hình admin "Mã Tra Cứu" của web, 3 API quản trị của nó, mục menu, ô trên bảng điều khiển và lệnh nhanh. Chỉ gỡ mã, không xóa bảng hay dữ liệu; `git revert` khôi phục. |

## 2. Quyết định và giả định

| # | Việc | Mình chọn | Vì sao |
|---|---|---|---|
| 1 | Tên khách trong câu trả lời công khai | **Bỏ** | Web cũ trả `client_name` cho bất kỳ ai có mã. Tên một bệnh viện hay trường học không nên lộ ra chỉ vì có mã; không trang nào dùng nó |
| 2 | Mã sai | Trả `200 {found:false}`, không phải 404 | Tránh việc đoán mã làm cạn hạn mức "yêu cầu lỗi" mà cả lưu lượng thật của web dùng chung. Có hạn mức tra cứu riêng (120 lần mỗi 10 phút cho một web) |
| 3 | "Hoàn tất" | Bắt buộc có đường dẫn giấy chứng nhận (ở cả màn hình, API và cơ sở dữ liệu) | Khách chỉ được báo "hoàn tất" khi giấy đã có |
| 4 | Đường dẫn video, giấy chứng nhận | Chỉ `https://`, không khoảng trắng | Chặn `javascript:` và địa chỉ giả dạng |
| 5 | Ai tạo và sửa hồ sơ | Chỉ SUPER_ADMIN, như phần còn lại của Website | Web cũ cho cả "employee" tạo và sửa. Chủ chưa chọn ai xử lý; mặc định an toàn |
| 6 | Liên kết hợp đồng | **Chưa làm** | Đề xuất có nêu nhưng chưa ai yêu cầu và chưa có dữ liệu; thêm cột nullable sau này không phá gì |
| 7 | Trang tra cứu cho khách | **Chưa làm** | Web hiện **không có trang nào** gọi API này. API sẵn sàng; thêm một trang nhập mã là việc nhỏ nếu chủ muốn |
| 8 | Quy trình CRM cũ (liên hệ "thắng" → tự gán mã) | Chưa chuyển | Nằm trong trang `/admin/contacts` của web, sẽ bỏ ở giai đoạn 4; yêu cầu tư vấn đã có hộp thư riêng ở tracking. Trong lúc chờ, nút gán mã đó ghi vào bảng cũ mà không ai đọc |

## 2b. Bằng chứng (10/11/2026)

| Kiểm | Kết quả | Cách kiểm |
|---|---|---|
| API tiêu hủy | **11/11 đạt** | `tests/website-destruction.test.cjs` trên cơ sở dữ liệu dựng từ các migration thật (PGlite): đúng người, sai người (403), khác tổ chức (404), bấm hai lần và gửi dồn dập ra một hồ sơ một mã, phiên bản cũ (409), hoàn tất không có giấy bị từ chối ở cả API lẫn cơ sở dữ liệu, đường dẫn `http:`/`javascript:` bị từ chối, mã sai/lạ/của tổ chức khác trả y hệt nhau, 110 lần đoán sai không làm cạn hạn mức lỗi chung, nhật ký không chứa mã, tên khách hay đường dẫn. Bắt được một lỗi thật khi thử: mã dùng `URL` toàn cục mà môi trường kiểm không có (đã đổi sang import rõ ràng) |
| Các bộ kiểm trước vẫn đạt | đạt | yêu cầu tư vấn, bài và giá, bản nhập 40 bài |
| Web-admin | `tsc` sạch, `next build` đạt, `npm test` đạt, logic giai đoạn 3 đạt | trong repo |
| Giao diện | đạt trên trình duyệt thật (máy chủ thử chạy đúng mã API mới trên cơ sở dữ liệu dựng từ migration, không phải production): tạo hồ sơ (bấm đúp ra một hồ sơ, một mã), đi qua các trạng thái, `http://` bị từ chối kèm lời nhắc, "Hoàn tất" chỉ hiện khi có đường dẫn giấy chứng nhận hợp lệ | phiên làm việc |
| Production: cơ sở dữ liệu | migration chạy lúc 15:11 (`20261125090000_website_destruction_jobs`), bảng có **0 dòng, RLS bật, 7 ràng buộc kiểm** | SQL trên Supabase của tracking |
| Production: web quản trị | mã đang chạy có màn hình "Tạo hồ sơ và lấy mã" | tải mã từ tên miền đang chạy |
| Production: web `baolongscrap.vn` | API quản trị cũ `/api/tracking/admin` từ 403 thành **404** (đã gỡ); tra cứu một mã lạ trả 404 "Không tìm thấy" **và nhật ký Render ghi `GET /api/v1/public/site/destruction/:code 200` (535 ms, chỉ có dạng đường dẫn, không lộ mã)** | `curl` vào tên miền thật và nhật ký Render |
| Web `baolongscrap.vn` | jest **35/35**, `next build` đạt, lint 0 lỗi | trong repo web |

**Chưa kiểm:** tra cứu một mã **có thật** trên production (chưa có hồ sơ nào; mình không tạo hồ sơ giả trên production; đường này đã được kiểm đủ trên bản dựng từ migration); đăng nhập thật vào tracking production để bấm màn hình mới; bản triển khai dựng sẵn thứ hai của web (GitHub Actions); test HTTP trên Postgres thật (Docker tắt); đường chờ khi Render đang ngủ.

**Quay lại:** web: `git revert 076fa3c` rồi triển khai (màn hình admin cũ trở lại), hoặc gỡ biến `TRACKING_CONTENT`. Tracking: migration chỉ thêm bảng.

## 3. Người dùng thao tác thế nào

Website › **Tiêu hủy** › **Tạo hồ sơ mới** › nhập tên khách, chọn dịch vụ › **Tạo hồ sơ và lấy mã** › bấm **Sao chép mã** gửi cho khách. Khi có video: dán đường dẫn, **Lưu thay đổi**. Khi tiêu hủy xong và có giấy: dán đường dẫn giấy chứng nhận, bấm **Hoàn tất**.
