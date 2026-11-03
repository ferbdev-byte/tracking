# 25 — SePay API v2 Polling (không cần webhook)

Ngày: 2026-11-03. Thay thế webhook làm đường nhận giao dịch mặc định. Webhook (tài liệu 23, 24) vẫn còn trong code làm phương án dự phòng nhưng **tắt mặc định**.

## 1. Cách hoạt động
- Mỗi kết nối `ACTIVE` ở chế độ `POLLING` được hỏi `GET /v2/transactions` mỗi `BANK_POLL_SECONDS` giây (ép trong khoảng 30–60, mặc định 45) bằng mã API do chủ tài khoản cấp. Chỉ gọi GET.
- Kết quả đi qua **cùng inbox** như mọi nguồn khác, nên mọi bảo đảm cũ giữ nguyên: không tạo bút toán/doanh thu/chi phí, Test và Live tách biệt, quyền riêng tư (HELD/SHARED), nhật ký kiểm toán, kiểm tra danh tính tài khoản (UUID + băm số tài khoản).
- Không cần webhook, khóa HMAC, ngrok hay địa chỉ công khai. Kích hoạt kết nối polling **bắt buộc** có mã API (database cũng từ chối kết nối polling ACTIVE thiếu mã đã được API xác minh).

## 2. Cửa sổ đọc, phân trang, chống trùng
- Con trỏ là một **mốc thời gian** (giao dịch mới nhất đã thấy), không phải `since_id` (SePay không cam kết thứ tự). Mỗi lượt đọc từ `con trỏ − 10 phút` đến hiện tại: giao dịch về muộn trong 10 phút vẫn được thấy; trùng được loại.
- Lượt đầu bắt đầu từ lúc chủ tài khoản cấp quyền (trừ 10 phút chồng lấn). Khi tiếp tục sau tạm dừng, mốc sàn `syncFloorAt` = lúc bật lại: **không tự bù khoảng tạm dừng**.
- Phân trang theo `has_more`, tối đa 50 trang mỗi lượt, nghỉ 400 ms giữa trang (SePay: 3 yêu cầu/giây).
- Chống trùng ba lớp: (1) khóa sự kiện độc lập nhà cung cấp trong inbox, (2) kiểm tra `apiTxnId` (UUID SePay) trước khi ghi, (3) chỉ mục duy nhất `(connectionId, apiTxnId)` ở database.
- Giao dịch không đọc được **không bị nuốt**: lưu ở inbox trạng thái `REJECTED`, lượt đó báo lỗi, các giao dịch đọc được vẫn vào.

## 3. Lỗi và nhiều worker
| Tình huống | Hành xử |
|---|---|
| HTTP 429 | Tôn trọng `Retry-After`; không có thì 2, 4, 8… phút, tối đa 10 phút |
| 5xx / mất mạng | Lùi dần theo lũy thừa (bắt đầu 90 s), tối đa 10 phút |
| 401/403 (mã bị từ chối/thu hồi) | Chờ 15 phút, báo rõ trên bảng điều khiển, không dồn dập gọi |
| Hết sự cố | Lượt kế tiếp tự đọc bù phần bị lỡ nhờ cửa sổ chồng lấn |
| Nhiều worker | Mỗi lượt phải giành **lease nguyên tử** (3 phút) trên dòng kết nối; chỉ một worker chạy, worker khác `SKIPPED/LEASED`; lease của worker chết tự hết hạn |

## 4. Bảng điều khiển
`health.sync` cho mỗi kết nối: chế độ, chu kỳ, lần thành công gần nhất (lượt lỗi **không** làm mới mốc này), lần thử gần nhất, lần thử tiếp theo, trạng thái (`NEVER/OK/FAILED`), số lần lỗi liên tiếp. Cảnh báo: `POLL_PENDING`, `POLL_STALE` (quá `max(5 phút, 4 chu kỳ)` không thành công), `POLL_FAILED`. Màn Dòng tiền tự làm mới mỗi 30 giây. Kết nối polling không bao giờ hiện cảnh báo về webhook.

## 5. Cấu hình
`BANK_POLLING_ENABLED` (mặc định bật; `false` tắt bộ lập lịch), `BANK_POLL_SECONDS` (30–60), `BANK_WEBHOOKS_ENABLED` (mặc định tắt: đường webhook trả 404), `BANK_LIVE_ENABLED` (mặc định tắt), `BANK_SECRETS_KEY` (mã hóa mã API). Migration: `20261106090000_bank_polling` (chỉ thêm cột/chỉ mục; chưa áp vào DB thật nào).

## 6. Bằng chứng (3/11/2026)
**Fake provider (kiểm hành vi, KHÔNG chứng minh SePay thật):** `tests/bank-polling-http.test.ts` 15/15, chạy 6 lần liên tiếp; bộ webhook cũ 36/36 (webhook bật tường minh).

**SePay Sandbox thật** (DB Postgres tạm cô lập, backend local, token Test mode nhập qua form của Tracking, không webhook/ngrok):
- Kích hoạt: API SePay thật xác nhận tài khoản ACB (UUID + băm số tài khoản).
- Tiền vào 200.000 đ xuất hiện ~43 s sau khi gửi; tiền ra 100.000 đ ~27 s; chỉ polling, không nhập tay.
- Sau nhiều lượt đọc chồng lấn: 2 dòng, 2 mã giao dịch SePay khác nhau; 0 bút toán, 0 phát sinh tiền, 0 thanh toán trừ.
- Dòng ở phạm vi TEST, `SANDBOX`, có mã UUID API, không có mã webhook, không có số dư (ngân hàng chưa báo); dòng chảy thật = 0 dòng, dòng chảy thử nghiệm = 2 dòng.
- Mất kết nối phía Tracking: tắt backend, mô phỏng thêm 1.000.000 đ, bật lại → giao dịch được tìm thấy sau 16 s, không trùng.
- Đường webhook trả 404.

**Chưa chứng minh bằng SePay thật:** HTTP 429, 5xx, mất mạng phía SePay và từ chối mã (chỉ có test với nhà cung cấp giả); ACB thật có báo số dư không; Test/Live tách bạch trên API Live thật (chưa kết nối Live).
