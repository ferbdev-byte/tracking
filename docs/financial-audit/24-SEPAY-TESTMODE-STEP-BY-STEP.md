# 24 — Hướng dẫn từng bước: SePay Test Mode, API Token và webhook thử nghiệm

Ngày: 2026-11-03. Đối tượng: Product Owner (hoặc người được giao). Mục tiêu: kiểm chứng Tracking với **SePay thật ở chế độ Test Mode** trước khi đụng tới bất kỳ tài khoản ACB nào. Mọi bước dưới đây **không** liên kết tài khoản ngân hàng thật, **không** chuyển tiền.

> Cảnh báo an toàn
> - **Token SePay có toàn quyền** với tài khoản SePay của bạn: tài liệu SePay ghi *“Hiện tại SePay chưa hỗ trợ phân quyền cho API”*. Không có token “chỉ đọc”. Tracking chỉ gọi các lệnh GET, nhưng bạn vẫn phải giữ token như mật khẩu.
> - **Đừng dán token vào khung chat, tệp, ảnh chụp màn hình hay commit.** Chỉ đặt vào biến môi trường trong terminal của chính bạn (bước 4).
> - Token Test mode **chỉ hoạt động trên `userapi-sandbox.sepay.vn`**; token Live chỉ hoạt động trên `userapi.sepay.vn`. Hai loại hoàn toàn tách biệt.

## Phần A — Tạo tài khoản và bật Test Mode
1. Vào **https://my.sepay.vn** và đăng ký tài khoản SePay (bằng email của công ty). Xác nhận email.
2. Tạo hoặc chọn **công ty** trong SePay. Gói **FREE** đủ để thử (50 giao dịch tiền vào/tháng; Test Mode có hạn mức riêng cho giao dịch mô phỏng mỗi ngày).
3. Ở thanh bên trái của my.sepay.vn, **bật công tắc “Test mode”**. Một **thanh màu vàng/cam** “Test mode: dữ liệu không ảnh hưởng tài khoản thật” hiện ra: từ đây mọi thứ bạn tạo đều thuộc môi trường thử nghiệm, tách hẳn Live.

## Phần B — Tạo tài khoản ngân hàng thử nghiệm
4. Trong Test mode, vào **Ngân hàng / Tài khoản ngân hàng** và tạo một tài khoản test, **hoặc sao chép từ tài khoản Live** (tùy chọn có sẵn; mô phỏng không ảnh hưởng tài khoản Live gốc). Chọn ngân hàng **ACB** để giống thực tế. Nhớ **4 số cuối** của số tài khoản test.
   - Lưu ý: nếu sao chép từ Live thì số tài khoản trong dữ liệu thử có thể là số thật. Tracking vẫn coi dữ liệu Test Mode là **thử nghiệm**, không bao giờ tính vào dòng tiền thật.

## Phần C — Tạo API Token (Test mode)
5. Khi **Test mode đang bật**, vào **Cấu hình công ty → API Access** (địa chỉ my.sepay.vn/companyapi).
6. Bấm **“+ Thêm API”**, đặt tên (ví dụ `tracking-sandbox`), trạng thái **Hoạt động**, bấm **Thêm**.
7. **Sao chép token ngay** (chỉ hiện một lần). Không gửi cho ai, kể cả tôi.
8. Đặt token vào biến môi trường **trong terminal của bạn** (PowerShell), ẩn khi gõ:
   ```powershell
   $secure = Read-Host "Dán token Test mode" -AsSecureString
   $env:SEPAY_SANDBOX_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
   ```
   Biến này chỉ sống trong cửa sổ terminal đó và biến mất khi đóng.

## Phần D — Chạy kiểm chứng API (không cần webhook)
9. Trong cùng terminal, tại thư mục `apps/api-server`:
   ```bash
   npx tsx scripts/sepay-sandbox-check.ts api
   ```
   Tùy chọn, để chạy luôn bước chứng minh tài khoản của Tracking (nhập 4 số cuối tài khoản test và ngân hàng mong đợi):
   ```powershell
   $env:SEPAY_ACCOUNT_LAST4 = "1234"; $env:SEPAY_EXPECTED_BANK = "ACB"
   ```
10. Script chỉ **đọc** (GET) từ `userapi-sandbox.sepay.vn`, không ghi database, không in token. Nó kiểm tra: dạng phản hồi `data[]`, `id` tài khoản là UUID, các trường `account_number`, `active`, `bank_short_name`; các trường giao dịch (`transfer_type`, `amount_in/out`, `reference_number`, `bank_account_id`…); `id` giao dịch là UUID; adapter của Tracking đọc được tất cả. Nếu có mục ❌, **dừng** và gửi cho dev phần kết quả (không có token trong đó).
11. Chưa có giao dịch? Làm **Phần E** rồi chạy lại.

## Phần E — Mô phỏng giao dịch
12. Trong Test mode: **Giao dịch → Mô phỏng giao dịch** (sidebar Test mode). Chọn tài khoản test, chiều **Tiền vào**, số tiền (ví dụ 100.000đ), nội dung tùy ý, bấm **Mô phỏng**. Làm thêm một giao dịch **tiền ra** nếu có tùy chọn.
13. Giao dịch mô phỏng có `referenceCode` bắt đầu bằng **`SB`** (tài liệu SePay). Đây chỉ là dấu hiệu phụ; Tracking dựa chủ yếu vào việc **API Live không biết giao dịch đó**.

## Phần F — Webhook thử nghiệm (HMAC)
14. Cần một địa chỉ **HTTPS công khai** trỏ tới máy bạn. Trong **Test mode SSL không bị kiểm tra**, nên HTTP/chứng chỉ tự ký cũng chấp nhận được. Cách đơn giản: dùng một dịch vụ tunnel (ví dụ ngrok/cloudflared) trỏ tới cổng 4545.
15. Đặt khóa bí mật (≥16 ký tự, ngẫu nhiên) vào biến môi trường rồi chạy listener:
   ```powershell
   $env:SEPAY_WEBHOOK_SECRET = "<khóa-bí-mật-ngẫu-nhiên-của-bạn>"
   $env:PORT = "4545"
   npx tsx scripts/sepay-sandbox-check.ts webhook
   ```
16. Trong **Test mode → Webhooks → Thêm webhook**: Tên `tracking-test`, URL là địa chỉ tunnel, Sự kiện **Tất cả**, Tài khoản **Tất cả**, **Chứng thực: HMAC-SHA256** và nhập **đúng khóa bí mật** ở bước 15 (không dùng “Không chứng thực”).
17. Quay lại **Mô phỏng giao dịch** (phần E). Trong cửa sổ listener bạn phải thấy:
   - `✅ HMAC-SHA256 + timestamp verified…`
   - `✅ webhook id is an integer …` (id là số nguyên, khác UUID của API)
   - `✅ parsed: IN … VND, reference "SB…"`
   - `simulation marker: referenceCode bắt đầu bằng SB …`
   Kiểm tra thêm ở **Test mode → Webhooks → Lịch sử gửi** thấy trạng thái thành công.
18. Dừng listener (Ctrl+C), đóng terminal (xóa biến môi trường). Gửi cho dev **toàn bộ kết quả hai lần chạy** (script không in token/khóa).

## Phần G — Thử với Tracking (staging, kết nối Test Mode)
19. Trên Tracking **staging** (không phải production): đặt `BANK_SECRETS_KEY` (32 byte base64). **Không** đặt `BANK_LIVE_ENABLED`.
20. Vào `/accounting/accounts` → “Kết nối ngân hàng tự động” → **Thêm kết nối**: chọn tài khoản trong danh mục, nhà cung cấp **SePay**, môi trường **Test mode của SePay**, nhập 4 số cuối. Nếu SePay có nhiều tài khoản cùng 4 số cuối, nhập **mã tài khoản UUID** (lấy từ phản hồi `/v2/bank-accounts`).
21. **Ghi nhận cấp quyền** (với Test Mode, bằng chứng có thể là “tài khoản test do PO tạo ngày …”), nhập **mã API Test mode**, khóa webhook (hoặc để trống để hệ thống tạo) → Tracking hiện **URL webhook và khóa một lần**; dán vào webhook Test mode ở SePay.
22. Mô phỏng giao dịch: dòng phải vào Tracking trong vài giây ở trạng thái **thử nghiệm**, **không** xuất hiện trong dòng tiền thật, không tạo bút toán.

## Phần H — Khi nào mới kết nối Live
Chỉ sau khi Phần D và F **đều ✅** và staging đạt: chủ từng tài khoản ACB tự liên kết tại SePay (OTP/SafeKey) → tạo **API token Live** và **webhook Live với khóa bí mật KHÁC** khóa Test → bật `BANK_LIVE_ENABLED` **chỉ trên staging** → tạo kết nối Live (bắt buộc có mã API; Tracking tự xác minh tài khoản và từng giao dịch) → làm nghiệm thu một giao dịch thật nhỏ (xem 23, mục 10.8). **Không** kết nối ACB thật trước khi hoàn tất các bước trên.

## Khi gặp lỗi thường gặp
- `401` ở script `api`: token không phải token **Test mode** (hoặc đã hết hạn/xóa).
- Listener báo `verification failed: bad-signature`: khóa bí mật trên SePay khác `SEPAY_WEBHOOK_SECRET`, hoặc webhook đang để “Không chứng thực”.
- Listener báo `stale-timestamp`: đồng hồ máy lệch hơn 5 phút so với thực tế.
- Không thấy webhook: kiểm tra Lịch sử gửi trong Test mode; tunnel đang chạy; URL đúng.

## Khi danh sách tài khoản/giao dịch trả về RỖNG (đã gặp ngày 2026-11-03)
Script `api` báo `NOT VERIFIED` khi `data[]` rỗng (`total: 0`) dù token Test mode được chấp nhận (HTTP 200). **Tài liệu SePay không nói** tài khoản/giao dịch tạo trong bảng điều khiển Test mode có hiện qua API v2 sandbox hay không, nên đây chưa kết luận là lỗi của Tracking. Kiểm tra theo thứ tự:
1. **Cùng một công ty:** token (Cấu hình công ty → API Access trong Test mode) và các tài khoản test/giao dịch mô phỏng phải thuộc **cùng công ty** (kiểm tra công ty đang chọn ở góc trên my.sepay.vn).
2. **Đúng chế độ:** tài khoản test tạo khi Test mode **bật** (thanh vàng); không phải tài khoản Live.
3. **Giao dịch có thật:** ở Test mode, trang giao dịch trong bảng điều khiển phải liệt kê giao dịch mô phỏng (có thể cần tải lại). Quota mô phỏng: 500 giao dịch/ngày/công ty.
4. **Token:** trạng thái “Hoạt động”; thử tạo token mới trong đúng công ty rồi chạy lại.
5. Chạy chẩn đoán (chỉ in số lượng và tên khóa, không in dữ liệu hay token): `npx tsx scripts/sepay-sandbox-check.ts diagnose`.
6. Nếu mọi số đếm vẫn bằng 0 dù bảng điều khiển có dữ liệu: liên hệ hỗ trợ SePay với câu hỏi cụ thể: *“GET https://userapi-sandbox.sepay.vn/v2/bank-accounts và /v2/transactions trả total 0 với token Test mode, dù Test mode có N tài khoản và M giao dịch mô phỏng; sandbox API v2 có trả dữ liệu tạo trong bảng điều khiển Test mode không?”*
Việc kiểm chứng **webhook HMAC (Phần F) không phụ thuộc** vào việc API liệt kê dữ liệu: webhook Test mode được gửi khi mô phỏng giao dịch, nên có thể làm song song.
