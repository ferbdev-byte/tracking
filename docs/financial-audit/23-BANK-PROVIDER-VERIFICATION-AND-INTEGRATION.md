# 23 — Kết nối ngân hàng gần thời gian thực: xác minh nhà cung cấp và kiến trúc

Ngày: 2026-11-03. Phạm vi: **backend độc lập + giao diện + test sandbox**. **Chưa có kết nối ngân hàng thật nào được kích hoạt, chưa có dữ liệu thật nào được đưa lên Tracking.** Không thao tác production.

## 1. Quy tắc đọc tài liệu này
Mọi mục “đã xác minh” dưới đây nghĩa là **tài liệu chính thức của nhà cung cấp nói như vậy** (đọc ngày 2026-11-03). Đó **không** phải bằng chứng một tài khoản thực tế của công ty đã được cấp quyền, đang gửi dữ liệu, hay sẽ gửi đủ trường. Chỉ một giao dịch thật đã được đối chiếu với ngân hàng mới chứng minh điều đó (bước “xác minh thực tế” ở mục 5).

## 2. Kết quả xác minh nhà cung cấp

| Hạng mục | SePay | Casso | ACB trực tiếp (“ACB OpenAPI”) |
|---|---|---|---|
| Tài liệu chính thức đã đọc | webhook (tích hợp, xác thực, retry, bảo mật), API v2 (bắt đầu nhanh, đối soát), danh sách ngân hàng, hướng dẫn kết nối ACB cá nhân, Bank Hub, bảng giá | hướng dẫn kết nối ACB / ACB Biz “Official API”, thiết lập webhook | bài hướng dẫn kết nối của MISA AMIS (bên thứ ba) |
| ACB cá nhân | **Có** (đối tác chính thức với ACB; chủ tài khoản nhập số TK, tên, SĐT đăng ký, OTP/SafeKey) | **Có** (qua bankHub; OTP) | Không có tài liệu công khai |
| ACB hộ kinh doanh / doanh nghiệp | **Có** trên bảng hỗ trợ webhook (“Cá nhân, hộ kinh doanh, doanh nghiệp”) | **Có** (“ACB Biz Official API”: STK, tên trùng khớp ACB, tên đăng nhập ACB One Biz, SĐT tài khoản duyệt lệnh, OTP; cần bật Safekey) | Cần đăng ký với ACB, nhận link kích hoạt, lấy Client ID/Secret; **không thấy** quy trình dành cho nhà phát triển độc lập |
| Tiền vào | Có | Có (“tiền vào hoặc tiền ra”) | Có (tra cứu lịch sử) |
| Tiền ra | **Có** (ACB đủ cả 4 cột trong bảng) | Có | Có |
| Mã tham chiếu | `referenceCode` (có thể rỗng) | `tid` (mô tả không đầy đủ) | không rõ |
| Thời gian giao dịch | `transactionDate` “YYYY-MM-DD HH:mm:ss”, giờ Việt Nam | `when` | không rõ |
| Số dư sau giao dịch | `accumulated`; **bằng 0 nếu ngân hàng không hỗ trợ trả số dư** — tài liệu **không nói ACB có trả hay không** | `cusum_balance` | tra cứu số dư |
| Lịch sử để đồng bộ bù | **API v2** `GET /v2/transactions` (lọc ngày, `since_id`, `per_page` tối đa 100, giới hạn **3 yêu cầu/giây**, HTTP 429); có **sandbox** `userapi-sandbox.sepay.vn` | API tải giao dịch + replay webhook HOLDING | tra cứu lịch sử |
| Xác thực webhook | **HMAC-SHA256** (`X-SePay-Signature: sha256=…` trên `{timestamp}.{raw_body}`, `X-SePay-Timestamp`, cửa sổ ±5 phút), hoặc `Authorization: Apikey …`, hoặc OAuth2 | khóa bảo mật gắn trong header; **không thấy chữ ký HMAC/chống replay** trong tài liệu đã đọc | — |
| Chống trùng do nhà cung cấp khuyến nghị | `id` bất biến qua retry/replay → UNIQUE | `id` | — |
| Retry/mất sự kiện | 8 lần trong ~33 phút (kiểu Fibonacci); sau đó “webhook mất” nhưng có công cụ đối soát/“Phát lại” và API; phải trả `{"success": true}` trong 30 giây | tối đa 17 lần/12 giờ; sau 24 giờ lỗi → PAUSED (giữ HOLDING), sau 7 ngày → Disabled **không replay được** | — |
| Chi phí (cần PO xác nhận trên trang giá hiện hành) | Gói theo giao dịch: FREE 0đ/tháng **50 giao dịch**; STARTUP 120.000đ/tháng; **chỉ giao dịch tiền VÀO tính hạn mức**; tiền ra miễn phí; vượt hạn mức vẫn chạy và tính phí sau; không giới hạn số tài khoản; gói “theo điểm bán” **không hỗ trợ API** | **không tìm thấy bảng giá** | cần hợp đồng ngân hàng (phí chưa rõ) |
| Nhiều tổ chức (SaaS) | **Bank Hub**: dành cho đối tác/nền tảng, “Hosted Link” (không lộ mật khẩu ngân hàng), ACB cá nhân/hộ KD/doanh nghiệp, webhook biến động số dư; điều kiện đối tác và giá **không nêu** | bankHub tương tự | — |

### 2.1 Điều **không** tìm thấy
- **“ACB ONE CONNECT”**: không có tài liệu chính thức nào dưới tên này. Có thể là tên gọi khác của ACB OpenAPI / ACB ONE Biz; **cần PO cho biết nguồn** trước khi tin vào nó.
- Việc ACB có trả `accumulated` (số dư sau giao dịch) qua SePay/Casso: **không xác minh được**. Hệ thống xử lý `0` là “ngân hàng không báo số dư”, **không** ghi số dư 0.
- Chữ ký HMAC của Casso Webhook V2: không thấy trong tài liệu đọc được → **không triển khai adapter Casso** (xem 3).
- Bảng giá Casso và điều kiện Bank Hub.

### 2.2 Phát hiện quan trọng về dữ liệu
- SePay webhook dùng `id` số nguyên còn API v2 dùng `id` UUID ⇒ **hai nguồn cho cùng một giao dịch không có chung khóa**. Hệ thống dùng khóa chống trùng **độc lập nhà cung cấp**: `ref:<mã tham chiếu ngân hàng>|<chiều>|<số tiền>`; không có mã thì băm (số TK, thời gian, chiều, số tiền, nội dung).
- Nút “giả lập/gọi thử” của nhà cung cấp tạo sự kiện **được xác thực hợp lệ** (Casso còn khuyên chuyển 5.000–10.000đ thật để thử). Vì vậy chữ ký hợp lệ **không** chứng minh giao dịch là thật → bước xác minh thực tế ở mục 5.

### 2.3 Nhà cung cấp phù hợp (đề xuất, chờ PO)
**SePay (webhook + API v2)** cho giai đoạn một công ty: tài liệu rõ nhất, có HMAC + chống replay, API đồng bộ bù có sandbox, ACB cá nhân + doanh nghiệp, tiền ra miễn phí. **Casso** là phương án thay thế chỉ khi tài liệu chữ ký được xác minh. **Bank Hub** chỉ cần khi Tracking trở thành SaaS nhiều tổ chức mà mỗi tổ chức tự liên kết (cần thỏa thuận đối tác, chưa có thông tin giá). **ACB trực tiếp** chỉ khi ACB xác nhận bằng văn bản cho phép tích hợp trực tiếp.

## 3. Kiến trúc đã triển khai (đối chiếu code)

```
Nhà cung cấp ──HTTPS──▶ POST /api/v1/bank-webhooks/:connectionId   (routes/bankWebhook.ts, TRƯỚC JSON parser: ký trên byte thô)
                         │ xác thực theo khóa của ĐÚNG kết nối ─ sai/thiếu/quá hạn → 401, đếm, KHÔNG lưu
                         ▼
                BankWebhookInbox (raw, UNIQUE(connectionId, dedupeKey))   ──▶ trả {"success":true} ngay
                         │ worker bất đồng bộ (cron mỗi phút + kích hoạt ngay sau khi nhận), SKIP LOCKED, back-off, tối đa 8 lần → FAILED + cảnh báo
                         ▼
                AccountingBankTransaction  (mở rộng từ M1; là SỰ THẬT NGÂN HÀNG, không phải bút toán)
                         ▲
Đồng bộ bù: GET /v2/transactions (adapter SePay, fetch được tiêm vào; hằng giờ) ──▶ đi qua CÙNG inbox
```
- **Adapter** (`services/bank/providers.ts`): `BankProviderAdapter { verify, parse, parseWebhookBody, fetchHistory }`. Đã có `SEPAY` (đã đối chiếu tài liệu) và `SANDBOX` (cùng cách xác thực, `documented:false`). **CASSO chưa có** vì chưa xác minh chữ ký.
- **Bảng** (migration `20261105090000_bank_provider_integration`, thêm mới, RLS bật):
  - `BankConnection` (1 tài khoản vật lý M0 ↔ 1 kết nối không bị thu hồi; trạng thái PENDING_OWNER_GRANT/ACTIVE/PAUSED/REVOKED; môi trường LIVE/SANDBOX; `shareScope` ALL|HELD; bằng chứng chủ tài khoản cấp quyền; khóa webhook/API token **mã hóa AES-256-GCM**; `liveVerifiedAt`; chỉ số sức khỏe).
  - `BankWebhookInbox` (sự kiện thô, trạng thái, số lần thử).
  - `AccountingBankTransaction` + `source`, `connectionId`, `providerTxnId`, `occurredAt`, `isSandbox`, `visibility` (SHARED|HELD).
  - `AccountingFundingTransfer` (ghép hai giao dịch ngân hàng; CHECK: CONFIRMED phải đủ hai chân).
  - **“BankTransaction” và “Reconciliation” theo yêu cầu**: tái dùng `AccountingBankTransaction` và luồng khớp `matchMovement` đã có (M1) thay vì tạo bảng trùng; dữ liệu ngân hàng **không** gộp với bút toán thu chi.
- **API** (`/api/v1/bank-integration`, SUPER_ADMIN hoặc Kế toán; IT/Employee 403): `GET /connections`; `POST /connections`, `/:id/activate`, `/:id/status`, `/:id/share-scope` (**chỉ SUPER_ADMIN**); `POST /:id/verify-live`, `/:id/sync`; `GET /flow/summary`; `GET /funding/suggestions`, `/funding/transfers`; `POST /funding/confirm`, `/:id/complete`, `/:id/dissolve`. Công khai: `POST /api/v1/bank-webhooks/:connectionId`.
- **Tận dụng M0/M1:** `AccountingAccount` là điểm neo; sao kê nhập tay vẫn hoạt động song song; cùng một giao dịch đến từ sao kê và từ webhook được hợp nhất theo mã tham chiếu (làm giàu, không nhân đôi; khác số tiền → CONFLICT, không ghi đè).

## 4. Hành vi bảo vệ tiền (đã kiểm bằng test)
1. Giao dịch ngân hàng **không** tạo hồ sơ, khoản chi/thu, quyết toán; **không** tự đối soát; mặc định “Chưa phân loại”.
2. Tiền cấp co-founder = **chuyển tiền cấp**, không là doanh thu/chi phí, không tạo bút toán. Chỉ **người** xác nhận ghép; cần xác nhận rõ + ghi căn cứ; chỉ trùng số tiền và thời gian là **gợi ý yếu**: mặc định ẩn, và muốn ghép phải tick thêm “tôi đã tự kiểm chứng”. Chỉ cùng **mã tham chiếu ngân hàng** mới là bằng chứng chắc chắn. Thiếu một đầu → `PENDING_VERIFICATION`, CSDL từ chối CONFIRMED khi thiếu chân.
3. “Đã chi” chỉ tính tiền ra trên tài khoản được SUPER_ADMIN khai báo **tính vào sổ công ty**, do người phân loại “chi phí” hoặc đã đối soát với hồ sơ. “Chưa quyết toán = đã cấp − đã chi”. Nếu chưa có tài khoản nào khai báo thì hiện **“Chưa tính”**, không đoán.
4. **Số dư ngân hàng ≠ số dư theo sổ:** số dư ngân hàng lấy từ giao dịch mới nhất **có báo số dư** (kèm thời điểm); số dư theo sổ **không tính** vì khoản thu/chi trong sổ chưa gắn tài khoản (M2) — hiển thị rõ lý do.

## 5. Bảo mật và an toàn
- **Chủ tài khoản tự cấp quyền** ở nhà cung cấp/ngân hàng. Tracking **không** thấy hay lưu mật khẩu Internet Banking/OTP. Kết nối chỉ kích hoạt khi SUPER_ADMIN xác nhận “chủ TK đã tự cấp quyền” **và** ghi bằng chứng (ai, khi nào, qua kênh nào); lưu người ghi và thời điểm.
- **Kết nối thật (LIVE) bị khóa mặc định:** cần bật `BANK_LIVE_ENABLED=true` trên máy chủ; thiếu khóa mã hóa `BANK_SECRETS_KEY` thì **không lưu gì** (không bao giờ lưu rõ). CSDL có CHECK: LIVE không thể ACTIVE nếu chưa ghi bằng chứng cấp quyền.
- **Xác minh thực tế (LIVE):** đã được thiết kế lại ở **mục 10** (tự động qua API nhà cung cấp, không còn bắt kế toán xác nhận từng giao dịch). Đoạn mô tả bước đối chiếu thủ công trước đây chỉ còn là đường dự phòng khi không có mã API.
- **Quyền riêng tư tài khoản cá nhân:** `shareScope` mặc định **HELD**: giao dịch được nhận nhưng **không ai** (kể cả SUPER_ADMIN) thấy nội dung hay số tiền trong danh sách/tổng; không thấy cả **số lượng** (số lượng cũng làm lộ sự tồn tại; đã bỏ ở bản 10). Một chân tiền ra riêng tư chỉ lộ (ẩn nội dung) khi nó có **cùng mã tham chiếu** với một giao dịch đã chia sẻ, và chỉ được công khai khi người dùng xác nhận ghép. Mở rộng sang ALL cần SUPER_ADMIN + bằng chứng chủ tài khoản đồng ý; giao dịch cũ chỉ được giải phóng khi chọn rõ.
- **Chống giả mạo/replay/trùng:** HMAC trên byte thô, cửa sổ ±5 phút, so sánh thời gian hằng, UNIQUE inbox, rate limit theo kết nối, body ≤256 KB; sự kiện xác thực nhưng sai định dạng được lưu `REJECTED`, trả 200 để nhà cung cấp ngừng thử lại; khác số tài khoản → `REJECTED/ACCOUNT_MISMATCH`.
- **Giám sát:** cảnh báo khi webhook thất bại nhiều lần, xung đột dữ liệu, chữ ký bị từ chối, chưa/ngừng đồng bộ bù (>3 giờ), đồng bộ bù tìm thấy giao dịch bị lỡ, chưa có mã API để bù, chưa xác minh. Giao diện chỉ viết **“Đồng bộ trực tiếp”** khi kết nối LIVE đã cấp quyền + đã xác minh + không lỗi.
- **Không tự chuyển tiền:** không có lệnh chuyển tiền nào trong code; API nhà cung cấp chỉ dùng để đọc.

## 6. Bằng chứng kiểm thử
- `bank-provider-http.test.ts` — **30 test (bản cập nhật mục 10)** HTTP thật trên PostgreSQL cục bộ, webhook ký HMAC thật, **sự kiện tổng hợp** (không mạng): quyền (401/403, chỉ SA quản lý), vòng đời kết nối, kích hoạt cần bằng chứng, mã hóa khóa, LIVE bị khóa + ràng buộc CSDL, từ chối chữ ký sai/thiếu/quá hạn/body bị sửa, 8 lần giao trùng (cả đồng thời) → 1 dòng, credit/debit, giờ +07:00, `accumulated=0` → không số dư, cô lập dữ liệu thử, ACCOUNT_MISMATCH, retry → FAILED + cảnh báo, đồng bộ bù (fetch giả, phân trang, bỏ tài khoản khác, lỗi hiển thị), hợp nhất nguồn, tạm dừng/tiếp tục/thu hồi (xóa khóa), xác minh LIVE, quyền riêng tư HELD, gợi ý/ghép tiền cấp (mạnh/yếu/lệch tiền/một chân/đồng thời), báo cáo dòng tiền, RLS, tách tổ chức.
- Hồi quy: M1 18/18, accounts 15/15, parties 21/21, tasks 9/9, payroll-adjustments 11/11, payroll P0 17/17, `db-safety` 23/23, P0 26 + 15, PGlite accounting/workflow/bank; web 15 + 9 + 12 + 6 test, `tsc`, `next build`.
- Giao diện thật (dữ liệu sandbox trên DB tạm): trang `/accounting/cashflow` nhãn “Thử nghiệm: không phải dữ liệu ngân hàng thật”, tiêu đề “Chưa có kết nối ngân hàng nào được xác minh”, số dư ngân hàng và số dư sổ tách riêng, “Chưa tính” khi thiếu khai báo.
- **Chưa kiểm:** kết nối thật; chữ ký của SePay thật (đã triển khai theo tài liệu, kiểm bằng cùng công thức); `fetchHistory` với API thật hoặc sandbox thật của SePay; ACB có trả số dư; hiệu năng với khối lượng lớn; giao diện đăng nhập SUPER_ADMIN cho các thao tác quản lý (chưa có màn hình tạo/kích hoạt kết nối — hiện qua API).

## 7. Giới hạn khi chưa kết nối được tài khoản thật
1. Không có dữ liệu thật: mọi con số trên màn hình hiện chỉ gồm sao kê nhập tay; dữ liệu thử nghiệm bị ẩn mặc định.
2. Chưa chứng minh ACB (cá nhân của co-founder và doanh nghiệp) trả đủ tiền vào/ra, mã tham chiếu, giờ, số dư; cần một giao dịch thật đã đối chiếu.
3. Tài khoản cá nhân của co-founder: chỉ co-founder cấp quyền được; nhiều giao dịch riêng tư sẽ đến cùng dữ liệu công ty (nhà cung cấp gửi **mọi** giao dịch của tài khoản đã liên kết). HELD giảm nhưng không loại bỏ rủi ro quyền riêng tư; PO phải đồng ý việc liên kết tài khoản cá nhân.
4. Webhook SePay chỉ retry ~33 phút: cần mã API (do SA nhập sau khi chủ TK cấp) để đồng bộ bù; không có mã thì mất sự kiện sẽ không tự phát hiện (có cảnh báo `NO_BACKFILL`).
5. Chưa có số dư theo sổ (cần M2: gắn khoản thu/chi với tài khoản).
6. Tiền cấp chỉ ghép được khi **cả hai** tài khoản (co-founder và kế toán) đều được kết nối; nếu chỉ có một đầu thì ở trạng thái chờ xác minh.

## 8. Điều kiện và chi phí cần PO xác nhận trước khi kết nối thật
1. Chọn nhà cung cấp (đề xuất SePay) và **gói giá hiện hành**: số giao dịch tiền vào/tháng dự kiến; xác nhận bằng chữ về chi phí (theo trang giá, FREE 50 giao dịch, STARTUP 120.000đ/tháng — cần kiểm tra lại).
2. **Chủ từng tài khoản tự đăng ký/cấp quyền** (co-founder cho ACB cá nhân; người có quyền duyệt lệnh cho ACB doanh nghiệp, cần ACB One Biz + Safekey nếu dùng Casso). Tracking không làm thay.
3. Quyết định phạm vi chia sẻ cho tài khoản cá nhân của co-founder (mặc định HELD) và ai là người xác minh với ngân hàng.
4. Bản chất kế toán của tiền co-founder cấp (đã nêu ở tài liệu 22) — ảnh hưởng báo cáo.
5. Môi trường triển khai: đặt `BANK_SECRETS_KEY`, URL HTTPS công khai cho webhook (SePay từ chối HTTP và IP nội bộ), danh sách IP của nhà cung cấp (chưa lấy được), `BANK_LIVE_ENABLED` chỉ bật sau khi staging đạt.
6. Staging có sao lưu, chạy migration `20261105090000_bank_provider_integration`, kiểm bằng `migrate diff`, sau đó thử bằng **tài khoản sandbox của nhà cung cấp** (SePay có chế độ Test mode/sandbox) trước khi đụng tài khoản thật.

## 9. Việc tiếp theo an toàn
- Màn hình quản lý kết nối cho SUPER_ADMIN (tạo, kích hoạt, nhập mã API, xác minh) — hiện chỉ qua API.
- Thử sandbox thật của SePay khi PO đồng ý tạo tài khoản thử (không cần dữ liệu thật).
- M2 (tạo hồ sơ từ giao dịch, đối soát không ghi trùng) rồi mới có số dư theo sổ.

## Nguồn (tài liệu chính thức, đọc ngày 2026-11-03)
SePay: [Tích hợp webhook](https://developer.sepay.vn/vi/sepay-webhooks/tich-hop-webhook), [Xác thực](https://developer.sepay.vn/vi/sepay-webhooks/xac-thuc), [Xử lý lỗi/retry](https://developer.sepay.vn/vi/sepay-webhooks/xu-ly-loi), [Bảo mật](https://developer.sepay.vn/vi/sepay-webhooks/bao-mat), [Ngân hàng hỗ trợ](https://developer.sepay.vn/vi/sepay-webhooks/tai-khoan-ngan-hang), [Đối soát giao dịch](https://developer.sepay.vn/en/sepay-webhooks/doi-soat-giao-dich), [API v2](https://developer.sepay.vn/vi/sepay-api/v2/bat-dau-nhanh), [Bank Hub](https://developer.sepay.vn/en/bankhub/tong-quan), [Kết nối ACB cá nhân](https://docs.sepay.vn/ket-noi-acb.html), [Bảng giá](https://sepay.vn/bang-gia.html). Casso: [ACB](https://docs.casso.vn/huong-dan/ket-noi-tai-khoan-ngan-hang-acb-co-api-chinh-thuc), [ACB Biz](https://docs.casso.vn/huong-dan/ket-noi-tai-khoan-ngan-hang-acb-biz-co-api-chinh-thuc), [Webhook](https://developer.casso.vn/english-v2-new/webhook/thiet-lap-webhook-thu-cong.md). ACB OpenAPI (qua bên thứ ba): [MISA AMIS](https://helpact.misa.vn/kb/ket-noi-voi-ngan-hang-dien-tu-acb/).


---

## 10. Bản cập nhật 2026-11-03 (lần 2): Test Mode, xác minh tự động, quản lý kết nối, dashboard

### 10.1 SePay Test Mode theo tài liệu chính thức (đã đọc)
- Test Mode là **môi trường tách biệt hoàn toàn**: tài khoản ngân hàng test, webhook, **API token test (chỉ xác thực trên `userapi-sandbox.sepay.vn`)**, và giao dịch mô phỏng. Tài liệu nói: *“không webhook Live nào nhận payload của Test mode”*. Tài khoản test có thể **sao chép từ tài khoản Live** (nên số tài khoản trong payload test có thể là số thật).
- **Mô phỏng giao dịch** tạo bản ghi giả và đẩy webhook *“đúng như khi tiền vào tài khoản thật”*; payload **cùng dạng với Live, không có cờ hay header đánh dấu test**. Dấu hiệu phụ duy nhất được tài liệu nêu: `referenceCode` sinh tự động **bắt đầu bằng `SB`** và tài khoản ảo mô phỏng dùng tiền tố **`SBSEPAY`**.
- Webhook Test Mode dùng được cả 5 kiểu xác thực như Live (kể cả HMAC): **chữ ký hợp lệ không chứng minh giao dịch là thật.**
- Không nêu rõ có được trỏ webhook Test và Live vào cùng một URL hay không ⇒ Tracking **chống** bằng khóa bí mật riêng cho từng kết nối (từ chối dùng lại một khóa).

### 10.2 Bốn loại dữ liệu và cách Tracking đối xử
| Loại | Nhận biết | Kết quả trong Tracking |
|---|---|---|
| Webhook gửi thử / giả lập trong Test Mode | Đến một kết nối **SANDBOX**; hoặc đến kết nối Live nhưng `referenceCode` bắt đầu `SB` / `SBSEPAY` | Kết nối SANDBOX: dòng `SANDBOX`, **không bao giờ tính là thật**. Kết nối Live: dòng `TEST_EXCLUDED`, bị loại, có cảnh báo, **không thể dùng để xác minh kết nối** |
| Giao dịch mô phỏng không mang dấu hiệu | Chỉ phát hiện được bằng **API Live** (Test mode không tồn tại trong tài khoản Live) | Dòng `UNVERIFIED`, không tính; sau 24 giờ không được API xác nhận ⇒ cảnh báo `UNVERIFIABLE` |
| Giao dịch Live | Kết nối Live; API Live xác nhận có tồn tại (hoặc đến từ chính API lịch sử) | Dòng `VERIFIED`: **tự động** vào báo cáo biến động, không cần ai duyệt |
| Giao dịch Live chưa phân loại kế toán | `VERIFIED` nhưng `classification='UNCLASSIFIED'` | Có trong dòng tiền; chỉ hiện ở danh sách “chưa phân loại/chưa khớp” cho kế toán xử lý. **Không** là bút toán chi phí |

### 10.3 Cơ chế xác minh mới (thay cho việc người xác nhận từng giao dịch)
1. **Xác minh quyền kết nối ban đầu** — khi SUPER_ADMIN ghi nhận chủ tài khoản đã cấp quyền và nhập **mã API** (chỉ đọc), Tracking gọi `GET /v2/bank-accounts` (host Live cho Live, host sandbox cho Test) và **bắt buộc thấy tài khoản có 4 số cuối đã khai báo**; sai ⇒ 422, không lưu gì. Thành công ⇒ `apiVerifiedAt` (không có người can thiệp).
2. **Xác thực từng webhook:** HMAC-SHA256 trên byte thô + `X-SePay-Timestamp` ±5 phút, so sánh thời gian hằng; sai ⇒ 401, không lưu.
3. **Chống trùng/replay:** UNIQUE trên khóa chống trùng độc lập nhà cung cấp.
4. **Nhận diện payload mô phỏng:** dấu hiệu `SB`/`SBSEPAY` ⇒ `TEST_EXCLUDED` (chỉ là gợi ý, không phải bằng chứng).
5. **Kiểm tra ID giao dịch qua API khi cần:** với kết nối Live có mã API, mỗi dòng webhook là `UNVERIFIED` cho tới khi `GET /v2/transactions` (cửa sổ thời gian quanh dòng) trả về đúng giao dịch đó (cùng mã tham chiếu, chiều, số tiền; không có mã thì cùng chiều, số tiền, giờ ±2 phút). Chạy ngay sau khi nhận webhook và mỗi phút. Dòng từ **API lịch sử** được coi là đã xác minh.
6. **Lưu và cập nhật báo cáo:** dòng `VERIFIED` tự vào `flow/summary`; kế toán chỉ phải xử lý chưa phân loại, chưa khớp, bất thường (cảnh báo).
7. **Đường dự phòng khi không có mã API:** SUPER_ADMIN/Kế toán đối chiếu **một lần cho cả kết nối** (không phải từng giao dịch) bằng một giao dịch không phải mô phỏng; các dòng sau đó tính là thật. An toàn kém hơn (dựa vào việc webhook Live không nhận payload Test) nên giao diện khuyên thêm mã API.

### 10.4 Quản lý kết nối (`/accounting/accounts`, mục “Kết nối ngân hàng tự động”)
SUPER_ADMIN thấy: tài khoản, nhà cung cấp + môi trường, trạng thái, loại dữ liệu đồng bộ, cập nhật cuối, đồng bộ bù cuối, cách xác minh, lỗi gần nhất và cảnh báo, phạm vi chia sẻ; thao tác: thêm, ghi nhận chủ tài khoản đã cấp quyền (kèm bằng chứng, mã API, khóa webhook hiện **một lần**), tạm dừng/bật lại, đổi phạm vi chia sẻ, **ngắt kết nối an toàn** (cần lý do + tick; xóa khóa bí mật và mã API; giữ lịch sử). Kế toán chỉ xem. Không có ô nào nhận mật khẩu Internet Banking hay OTP. Kết nối thật bị khóa khi `BANK_LIVE_ENABLED` tắt.

### 10.5 Dashboard co-founder (`/accounting/cashflow`)
Hiển thị riêng: tiền đã cấp cho kế toán; các khoản chi đã xác minh; chưa phân loại; chưa quyết toán; **số dư ngân hàng** (kèm nguồn: sao kê nhập tay / nhà cung cấp Live / thử nghiệm); **số dư theo sổ** (hiện “chưa tính” + lý do); chênh lệch (chưa tính được vì thiếu số dư sổ) và **giao dịch thiếu** (số dư không liền mạch, chưa xác minh, bị loại). **Quyền riêng tư:** tài khoản giữ kín không hiện số dư (số dư sau giao dịch riêng tư sẽ lộ chúng bằng suy luận) và không hiện cả số lượng giao dịch bị giữ; mọi tổng chỉ tính dòng đã chia sẻ và đã xác minh.

### 10.6 SePay Test Mode đã được kiểm chứng thật chưa? — **CHƯA**
**Blocker:** không có tài khoản SePay, token Test mode, hay quyền truy cập sandbox. Toàn bộ test hiện nay dùng **dữ liệu tổng hợp tự dựng** và `fetch` giả: chúng chứng minh **hành vi của Tracking**, **không** chứng minh tích hợp với SePay thật. Chưa kiểm chứng: (a) hình dạng phản hồi `GET /v2/bank-accounts` (tôi giả định `data[]` có `account_number`, `id`); (b) các trường của `GET /v2/transactions` ngoài mẫu trong tài liệu; (c) chữ ký HMAC thật; (d) độ trễ để một giao dịch Live xuất hiện trên API; (e) việc ACB có trả `accumulated`.
**Công cụ để kiểm chứng (xem mục 11 và tài liệu 24):** `apps/api-server/scripts/sepay-sandbox-check.ts` (chỉ gọi host sandbox, chỉ đọc, không ghi DB, không in token; từ chối chạy khi thiếu token — đã kiểm). Chế độ `api` kiểm các trường và chạy adapter trên dữ liệu thật của Test mode; chế độ `webhook` mở một listener in kết quả xác minh HMAC và phân tích payload khi bạn bấm “Mô phỏng giao dịch”.

### 10.7 Các bước Product Owner cần làm để kết nối thật
1. Tạo tài khoản SePay (my.sepay.vn), chọn gói (tiền vào tính hạn mức; kiểm tra bảng giá hiện hành).
2. **Test Mode trước:** bật Test mode → tạo tài khoản test (hoặc sao chép từ Live) → API Access (token test) → tạo webhook kiểu **HMAC-SHA256**, URL là địa chỉ HTTPS công khai tới môi trường staging (hoặc tunnel tới listener của script). Chạy `sepay-sandbox-check.ts api` và `webhook`; bấm “Mô phỏng giao dịch”; gửi kết quả cho dev.
3. Trên Tracking staging: đặt `BANK_SECRETS_KEY`; tạo kết nối **SePay · Test mode** ở `/accounting/accounts`, ghi nhận cấp quyền, nhập mã API test ⇒ phải thấy “Xác minh tự động qua API”; mô phỏng giao dịch ⇒ dòng `SANDBOX`, không vào dòng tiền thật.
4. **Chủ từng tài khoản tự liên kết ACB** tại SePay (OTP/SafeKey). Co-founder làm với ACB cá nhân; người có quyền duyệt lệnh làm với ACB doanh nghiệp. Tracking không làm thay và không nhận mật khẩu/OTP.
5. Tạo **API token Live** (SePay không hỗ trợ giới hạn quyền: token có toàn quyền) và **webhook Live** với **khóa bí mật khác** khóa Test.
6. Quyết định phạm vi chia sẻ cho ACB cá nhân của co-founder (khuyên: giữ kín).
7. Bật `BANK_LIVE_ENABLED=true` **chỉ trên staging**, tạo kết nối Live, ghi nhận cấp quyền + mã API Live ⇒ tự xác minh; chạy nghiệm thu một giao dịch (10.8).
8. Chỉ sau khi staging đạt mới cân nhắc production.

### 10.8 Điều kiện nghiệm thu một giao dịch ngân hàng thật
Chuyển một khoản **nhỏ thật** (ví dụ 10.000đ) giữa hai tài khoản đã kết nối và kiểm:
1. Webhook Live đến **đúng một lần có chữ ký hợp lệ** (kể cả khi nhà cung cấp gửi lại: vẫn chỉ một dòng).
2. Dòng được tạo với đúng **chiều, số tiền, mã tham chiếu, thời gian (giờ Việt Nam)**; số dư sau giao dịch **chỉ có khi ngân hàng báo** (ghi nhận rõ ACB có báo hay không).
3. Dòng chuyển `UNVERIFIED → VERIFIED` **tự động** trong vài phút nhờ API Live; không cần ai bấm.
4. Dòng xuất hiện trong dòng tiền, **chưa phân loại, chưa khớp**, **không** tạo bút toán/khoản chi.
5. Đồng bộ bù tìm lại đúng giao dịch này và **không** tạo bản thứ hai.
6. Đối chiếu bằng mắt với ứng dụng ACB: số tiền, giờ, mã khớp.
7. Với tài khoản giữ kín: giao dịch **không** hiện cho ai; chỉ chân tiền cấp được ghép mới lộ.
8. Giao dịch mô phỏng từ Test Mode **không** vào dòng tiền Live.

### 10.9 Khả năng cập nhật số dư và giới hạn của nguồn dữ liệu
- **Số dư ngân hàng** chỉ cập nhật khi giao dịch mới **có `accumulated` khác 0** (0 = ngân hàng không báo ⇒ Tracking bỏ qua). Chưa biết ACB có báo hay không. Không có giao dịch thì không có số dư mới; không có cách “hỏi số dư hiện tại” trong thiết kế này.
- Số dư chỉ hiện cho tài khoản chia sẻ toàn bộ, trên dòng đã xác minh; có kèm thời điểm và nguồn.
- Phát hiện thiếu giao dịch qua chuỗi số dư; chỉ có khi ngân hàng báo số dư liên tục.
- **Số dư theo sổ chưa có** (cần M2); chênh lệch sổ–ngân hàng chưa tính được.
- Webhook SePay thử lại ~33 phút; muốn bù phải có mã API (đồng bộ hằng giờ, 3 yêu cầu/giây).
- Độ trễ xác minh = độ trễ API nhà cung cấp (chưa đo); giao dịch Live mới có thể ở trạng thái “chờ xác minh” trước khi vào dòng tiền.
- Nguồn dữ liệu là **nhà cung cấp trung gian**, không phải ngân hàng trực tiếp: phụ thuộc dịch vụ và hợp đồng của họ; giao dịch tài khoản cá nhân đến cùng mọi giao dịch riêng tư (giảm rủi ro bằng giữ kín nhưng không loại bỏ).


---

## 11. Bản cập nhật 2026-11-03 (lần 3): đối chiếu API v2 thật theo tài liệu, định danh, tách Test/Live

**Thay thế** những chỗ ở mục 10 nói về đường “đối chiếu thủ công một lần”, “mã API chỉ đọc” và định danh bằng 4 số cuối. Người dùng xác nhận mọi tài khoản đang dùng đều là **ACB** (cá nhân co-founder, cá nhân kế toán, doanh nghiệp).

### 11.1 Response API v2 của SePay so với code (theo tài liệu chính thức; **chưa kiểm với tài khoản thật**)
| Tài nguyên | Dạng theo tài liệu | Code adapter (`providers.ts`) |
|---|---|---|
| Danh sách tài khoản `GET /v2/bank-accounts` | `{status, data[], meta.pagination}`; mỗi phần tử: `id` (**UUID**), `account_holder_name`, `account_number`, `accumulated`, `last_transaction`, `label`, `active`, `bank_short_name`, `bank_full_name`, `bank_code` | Đọc `data[]`; chỉ nhận phần tử có `id` UUID và `active` là `1`/`"1"`/`true` (sandbox thật trả chuỗi `"1"`, đã kiểm 03/11/2026; giá trị lạ coi là KHÔNG hoạt động); so `bank_short_name` với ngân hàng khai báo (ACB); thiếu `data[]` ⇒ từ chối |
| Giao dịch `GET /v2/transactions` | `id` (**UUID**), `transaction_date`, `account_number`, `va`, `transfer_type`, `amount_in`, `amount_out`, `accumulated`, `transaction_content`, `reference_number`, `code`, `bank_brand_name`, `bank_account_id` (UUID), `va_id`, `webhook_success`; phân trang `page/per_page` (tối đa 100), `since_id` (UUID), `meta.pagination.has_more`; lọc `transaction_date_from/_to`, `bank_account_id` | Bắt buộc `id` UUID, `transfer_type` ∈ {in,out} **khớp** với đúng một trong `amount_in/amount_out`; đọc `bank_account_id`; lọc `bank_account_id` khi đồng bộ |
| Webhook | `id` (**số nguyên**), `gateway`, `transactionDate`, `accountNumber`, `content`, `transferType`, `transferAmount` (luôn dương), `accumulated` (0 nếu ngân hàng không hỗ trợ), `referenceCode` | Bắt buộc `id` là số nguyên; `gateway` so với ngân hàng khai báo |
Lệch với giả định cũ của tôi đã sửa: (a) phản hồi tài khoản trước đây được đọc “khoan dung”; nay đúng dạng tài liệu và từ chối nếu khác; (b) giao dịch API v2 trước đây không bắt buộc `transfer_type` và `id` UUID; (c) `bank_account_id` trước đây không dùng.

### 11.2 `id` số của webhook và UUID của API v2
Tài liệu SePay (“Nâng cấp từ API v1”) nói **không có trường ánh xạ**; muốn biết UUID tương ứng phải *“đối chiếu dựa trên các trường nghiệp vụ (số tài khoản, mã tham chiếu, v.v.)”*. Tracking **không giả định chúng trùng nhau**: `webhookTxnId` (số) và `apiTxnId` (UUID) là hai cột riêng; parser từ chối id sai kiểu; hai nguồn được nối bằng khóa sự kiện ngân hàng `ref:<mã tham chiếu>|<chiều>|<số tiền>` (hoặc băm thời gian/nội dung khi không có mã); UUID chỉ được ghi vào dòng sau khi **đối chiếu đầy đủ** thành công (bằng chứng), không bao giờ thay thế id webhook.

### 11.3 Định danh tài khoản đáng tin cậy
Không còn dùng 4 số cuối làm định danh. Khi kích hoạt kết nối thật, API của nhà cung cấp phải trả về **tài khoản đang hoạt động, đúng ngân hàng, có UUID**; nếu nhiều tài khoản trùng 4 số cuối thì **bắt buộc khai báo UUID**. Tracking lưu `providerAccountRef` (UUID) và **băm có khóa (HMAC) của số tài khoản đầy đủ** (không lưu số). Mọi webhook phải có số tài khoản băm trùng khớp; mọi bản ghi lịch sử phải có `bank_account_id` và số tài khoản trùng. Sai ⇒ `ACCOUNT_MISMATCH`; sai ngân hàng ⇒ `BANK_MISMATCH`; không lưu gì. 4 số cuối chỉ còn dùng cho kết nối **thử nghiệm không có mã API**.

### 11.4 Tách Test và Live (endpoint, token, secret, phạm vi dữ liệu)
- **Endpoint:** Test ⇒ `userapi-sandbox.sepay.vn`; Live ⇒ `userapi.sepay.vn`. Test tự động khẳng định kết nối LIVE chỉ gọi host Live (và ngược lại).
- **Token:** mỗi môi trường một token (SePay: token Test chỉ xác thực trên sandbox); kích hoạt chạy chứng minh tài khoản với **đúng host của môi trường**.
- **Webhook secret:** **không cho dùng lại** một khóa cho hai kết nối (`SECRET_REUSED`).
- **Phạm vi dữ liệu trong CSDL:** cột `scope` REAL|TEST; ràng buộc và trigger: môi trường kết nối **bất biến**; kết nối SANDBOX chỉ chứa dòng `TEST/SANDBOX` và **không thể** thành thật; kết nối LIVE không bao giờ chứa dòng test; “đã xác minh” ⇔ “được tính” (CHECK). Khóa duy nhất theo `(tài khoản, mã, scope)` nên dữ liệu Test không bao giờ va chạm, bị nhập chung hay làm giàu dòng sao kê thật.
- Dữ liệu Test Mode vào kết nối **Live** (cấu hình nhầm) bị chặn bởi: dấu hiệu `SB`/`SBSEPAY` ⇒ `TEST_EXCLUDED`; không có ở API Live ⇒ `UNVERIFIED` (không tính, cảnh báo ERROR sau 24 giờ).

### 11.5 Phạm vi quyền API token — **không phải “chỉ đọc”**
Tài liệu SePay: *“Hiện tại SePay chưa hỗ trợ phân quyền cho API”*; token có toàn quyền, dùng chung cho v1/v2; **không thấy** tài liệu về thu hồi hay giới hạn IP. Vì vậy: UI/tài liệu không còn gọi token là “chỉ đọc”; Tracking **chỉ phát lệnh GET** (adapter không chứa động từ ghi; test bắt mọi lệnh gọi đều là GET); token lưu mã hóa AES-256-GCM, không bao giờ trả lại qua API; thu hồi kết nối xóa bản lưu. **Phương án có phạm vi hẹp hơn:** SePay OAuth 2.0 có scope `bank-account:read`, `transaction:read` (chỉ đọc) nhưng cần SePay cấp `client_id/client_secret` (liên hệ hỗ trợ) và token truy cập 1 giờ/làm mới 1 tháng — nên cân nhắc nếu muốn giảm rủi ro token toàn quyền; chưa triển khai.

### 11.6 Số dư
Số dư **ngân hàng xác minh được** = số dư ngân hàng báo trên giao dịch đã xác minh (kèm nguồn và thời điểm). Số dư **Tracking tính toán (theo sổ)** hiện **chưa có** (ghi rõ lý do) và không bao giờ được gọi là số dư ngân hàng; chênh lệch chỉ tính khi cả hai tồn tại.

### 11.7 Chỉ đánh dấu Live “đã xác minh” khi đối chiếu đầy đủ với API hợp lệ
Bỏ hẳn đường “người đối chiếu thủ công”. Mọi dòng webhook Live là `UNVERIFIED` cho đến khi `GET /v2/transactions` (lọc theo UUID tài khoản) trả về một bản ghi **khớp toàn bộ**: UUID tài khoản, số tài khoản băm, chiều, số tiền, thời gian (±2 phút), mã tham chiếu (hoặc nội dung nếu không có mã) và số dư khi cả hai bên có. Khác một trường ⇒ không xác minh. Dòng từ chính API lịch sử (đúng tài khoản) được xác minh theo cấu trúc.

### 11.8 Không tạo bút toán/chi phí từ webhook
Không đổi: dòng ngân hàng không tạo hồ sơ, khoản thu/chi, quyết toán; chi tiền ra không tự là chi phí; tiền co-founder cấp không là doanh thu/chi phí. Test kiểm số bút toán/khoản chi/quyết toán không đổi sau khi nhận và xác minh giao dịch.

### 11.9 Trạng thái kiểm chứng SePay thật
**Chưa kiểm chứng.** Máy làm việc không có tài khoản SePay hay token (đã kiểm biến môi trường); fetch giả trong test **không** là bằng chứng. Script `scripts/sepay-sandbox-check.ts` đã được cập nhật để đối chiếu đúng các trường ở 11.1 với sandbox thật; hướng dẫn tạo tài khoản, token và webhook ở tài liệu `24-SEPAY-TESTMODE-STEP-BY-STEP.md`. Khi bạn đã đặt token Test mode vào biến môi trường trong terminal của bạn, tôi có thể chạy script và báo kết quả thật.
