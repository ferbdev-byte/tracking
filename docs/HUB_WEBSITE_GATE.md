# Cổng ghi bài blog cho trung tâm điều hành

Máy chủ điều hành tự viết bài blog và tự đăng lên website qua cổng này, không cần ai đăng nhập. Cổng có khoá riêng, khác khoá đọc của cổng kế toán (`docs/HUB_ACCOUNTING_GATE.md`). Mã: `apps/api-server/src/routes/hubWebsite.ts`.

Cổng chỉ làm được bốn việc: xem danh sách bài (không có nội dung), tạo bài, sửa bài do chính máy chủ tạo, ẩn hoặc hiện bài. Cổng không xoá bài nào. Mọi lần ghi đi qua `services/website/posts`, cùng luật kiểm như trang quản trị.

## Cách gọi

Mọi lời gọi mang `Authorization: Bearer <khoá>`.

| Lời gọi | Việc |
| --- | --- |
| `GET /api/v1/hub/website/posts` | Danh sách bài: `id`, `slug`, `title`, `status`, `version`, `publishedAt`, `hub` (bài do máy chủ tạo) |
| `POST /api/v1/hub/website/posts` | Tạo bài, thân như trang quản trị (`id`, `slug`, `title`, `description`, `content`, `image`, `author`, `tags`, `status` là `DRAFT` hoặc `PUBLISHED`). Gửi lại cùng `id` thì không tạo bài thứ hai |
| `PATCH /api/v1/hub/website/posts/:id` | Sửa chữ, ảnh, thẻ của bài do máy chủ tạo, kèm `version` đang thấy. Bài của người khác: 403 |
| `POST /api/v1/hub/website/posts/:id/status` | `{ "status": "ARCHIVED" hoặc "PUBLISHED", "version": n }`: ẩn hoặc hiện lại. Bài người khác viết mà chưa từng đăng thì không hiện từ đây được (403) |

| Tình huống | Trả về |
| --- | --- |
| Chưa đặt `HUB_WRITE_TOKEN`, hoặc khoá ngắn hơn 32 ký tự | 404 cho mọi lời gọi (cổng tắt) |
| Thiếu khoá hoặc khoá sai | 401 |
| Sai khoá quá 100 lần trong 15 phút | 429 |
| Không có đúng một tổ chức có kết nối web đang bật (xem `HUB_ORG_ID`) | 404 |
| Đường dẫn khác, `DELETE` | 404 |

## Ai, khi nào

Máy chủ không có tài khoản người dùng. Mỗi lần ghi được ghi vào `AuditLog` dưới tên người đã tạo kết nối web (trang Website, Kết nối web), `metadata` có `"via":"HUB"`, kèm giờ ghi. Bài do máy chủ tạo được nhận ra bằng dòng `WEBSITE_POST_CREATE` có dấu đó.

## Biến môi trường (đặt trên Render, không ghi vào repo)

- `HUB_WRITE_TOKEN`: khoá, ít nhất 32 ký tự. Máy chủ điều hành đọc cùng khoá đó từ tệp riêng trên máy. Chủ tự dán vào Render; không gửi qua chat. Bỏ trống là tắt cổng.
- `HUB_ORG_ID`: dùng chung với cổng kế toán. Bỏ trống thì cổng chỉ chạy khi đúng một tổ chức có kết nối web đang bật.

Kiểm thử: `ACCOUNTING_TEST_PGLITE=<đường dẫn pglite> node apps/api-server/tests/website-hub.test.cjs`.
