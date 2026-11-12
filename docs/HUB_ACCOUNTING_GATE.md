# Cổng chỉ đọc cho trung tâm điều hành: việc kế toán đang chờ

Trung tâm điều hành hỏi API "phần kế toán đang có bao nhiêu việc chờ" qua một cổng riêng. Cổng chỉ trả **số đếm theo nhóm của cả tổ chức**. Không có số tiền, tên người, tên khách, mã phiếu hay dòng chi tiết nào. Cổng không ghi gì vào database.

## Cách gọi

```
GET /api/v1/hub/accounting
Authorization: Bearer <khoá>
```

Trả lời 200:

```json
{ "v": 1, "at": "2026-11-13T02:00:00.000Z", "groups": [{ "id": "REVIEW", "title": "Chờ duyệt", "total": 4 }] }
```

| Tình huống | Trả về |
| --- | --- |
| Chưa đặt `HUB_READ_TOKEN`, hoặc khoá ngắn hơn 32 ký tự | 404 cho mọi lời gọi (tính năng tắt) |
| Thiếu khoá hoặc khoá sai | 401 |
| Không xác định được tổ chức (xem dưới) | 404 |
| Phương thức khác GET, hoặc đường dẫn con | 404 |
| Sai khoá quá 100 lần trong 15 phút từ một địa chỉ | 429 |

## Biến môi trường (đặt trên Render, không ghi vào repo)

- `HUB_READ_TOKEN`: khoá, ít nhất 32 ký tự. Chủ tự tạo và tự gõ vào Render; không gửi qua chat. Bỏ trống là tắt cổng.
- `HUB_ORG_ID`: id tổ chức cần đếm. Bỏ trống thì cổng chỉ trả lời khi database có đúng một tổ chức. Id không tồn tại thì 404.

## Nhóm được đếm

Cùng các phép đọc với `GET /accounting/tasks` (dùng chung hàm `taskQueue`), nhưng tính cho cả tổ chức, không trừ hồ sơ của riêng ai:

`PAYROLL_ADJUSTMENT_REVIEW`, `REVIEW`, `ENTRY_ADJUSTMENT`, `IMPORT_STATEMENT`, `FUNDING_CONFIRM`, `BANK_UNCLASSIFIED`, `BANK_TO_BOOK`, `BANK_NOT_ON_STATEMENT`, `MISSING_DOCUMENT`, `PAPER_EXPIRING`, `CONTRACT_ENDING`, `PAYMENT`, `SETTLEMENT`, `DEBT_DUE`.

- Bỏ ba nhóm chỉ có nghĩa với một người: `RETURNED`, `DRAFT`, `PAYROLL_ADJUSTMENT_WAITING`.
- `BANK_UNMATCHED` không còn trong `/accounting/tasks` (đã thay bằng ba nhóm `BANK_*` ở trên) nên không có ở đây.
- Nhóm không có việc vẫn xuất hiện với `total: 0`. Nhóm **vắng mặt** nghĩa là lần đọc nhóm đó lỗi; các nhóm khác vẫn trả bình thường.

## Kiểm thử

`apps/api-server/tests/hub-accounting-http.test.ts` (Postgres cục bộ có tên chứa `p0test`):

```bash
P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/hub-accounting-http.test.ts
```
