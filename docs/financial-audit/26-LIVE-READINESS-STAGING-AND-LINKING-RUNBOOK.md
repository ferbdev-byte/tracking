# 26 — Chuẩn bị kết nối ACB Live an toàn: rà soát, staging và quy trình liên kết

Ngày: 2026-11-03. Phạm vi: **chuẩn bị**. Tài liệu này và các thay đổi kèm theo **không** kích hoạt Live, không kết nối tài khoản ACB thật, không dùng production, không commit/push/deploy. Cơ chế polling SePay API v2 (tài liệu 25) giữ nguyên.

## 1. Git chưa commit và migration (rà soát thực tế)

**Nhánh** `fix/financial-p0` (HEAD `61ec05e`). **372 mục chưa commit** (144 sửa, 228 mới), gồm nhiều mảng không liên quan đến ngân hàng:

| Mảng | Số tệp | Ghi chú |
|---|---|---|
| `apps/api-server` | 136 | kế toán + ngân hàng (phần của công việc này), cùng GPS riêng tư, phiên đăng nhập, điều khoản, push token, danh tính Firebase… |
| `apps/web-admin` | 128 | màn kế toán/ngân hàng + các màn khác |
| `apps/mobile` | 77 | không liên quan ngân hàng |
| `scripts`, `docs`, `.agent`, `.github`, `.claude`, gốc | 31 | gồm kỹ năng `ponytail` cài theo yêu cầu |

**Khuyến nghị (chưa làm, cần chủ dự án quyết):** tách nhiều commit theo chủ đề, không gom một commit. Đề xuất thứ tự: (1) danh tính/phiên (`20261028…`, `20261029…`), (2) kế toán nội bộ + đối tượng + tài khoản (`20261030…`, `20261102120000`, `20261103…`), (3) ngân hàng M1 + nhà cung cấp SePay (`20261031…`, `20261104…`, `20261105…`), (4) polling (`20261106…`), (5) M2 (`20261107…`) cùng test, (6) phần còn lại (mobile, GPS riêng tư, điều khoản…). Mỗi commit phải chạy lại test của mảng đó. Không commit `.env*`, `scratchpad`, token hay tệp `*-login.txt`.

**Migration chưa commit (11):** `20261028093000_firebase_identity`, `20261029180000_auth_sessions`, `20261030090000_internal_accounting`, `20261031090000_accounting_bank`, `20261101090000_backfill_missing_columns`, `20261102090000_payroll_adjustments`, `20261102120000_accounting_parties`, `20261103090000_accounting_accounts`, `20261104090000_accounting_bank_m1`, `20261105090000_bank_provider_integration`, `20261106090000_bank_polling`, và mới `20261107090000_accounting_m2_posting`. Bản commit cuối cùng trên nhánh là `20261025120000`.
- **Đã kiểm:** các migration ngân hàng/kế toán áp dụng sạch theo đúng thứ tự trên PostgreSQL 15 thử nghiệm (mọi bộ test dựng DB từ chúng). Chúng **chỉ thêm** cấu trúc.
- **Câu lệnh phá hủy duy nhất** (quét `DROP/TRUNCATE/DELETE/RENAME/ALTER TYPE/SET NOT NULL`): `20261105` bỏ ràng buộc `…_refsrc_chk` và chỉ mục `…_org_account_ref` do `20261104` tạo (cả hai chưa commit, thay bằng định nghĩa mới); `20261107` thay ràng buộc `…_class_chk` bằng bản thêm 2 giá trị. Không xóa dữ liệu.
- **Rủi ro cần biết:** các bảng `Bank*`, `AccountingBankTransaction` và các bảng liên quan là SQL thuần, **không có trong `schema.prisma`** (chỉ các cột mới của `AccountingEntry`, `AccountingMovement` được khai báo). Dự án từng dùng `prisma db push`; chạy `db push --accept-data-loss` trên một DB đã có các bảng đó có thể **xóa chúng**. Trên staging/production chỉ áp dụng migration theo thứ tự bằng SQL, không `db push`. Lịch sử migration không dựng lại được từ DB trống (không có baseline), nên staging phải bắt đầu từ bản sao cấu trúc của môi trường thật.
- **Kiểm tự động:** `npx tsx scripts/bank-preflight.ts --staging` kiểm DB có đủ cột, chỉ mục duy nhất, ràng buộc CHECK, row level security và không có token/khóa dạng chữ thường (xem mục 4).

## 2. Rà soát bảo mật token SePay

| Điểm kiểm | Kết quả |
|---|---|
| Lưu trữ | AES-256-GCM, khóa `BANK_SECRETS_KEY` (32 byte) tách khỏi DB; không khóa thì không lưu (không có đường lưu chữ thường). **Mới:** mã hóa gắn theo kết nối (`v2`, AAD `<id kết nối>:api|webhook`) nên chép mã của kết nối A sang B hoặc sang cột khác sẽ **không giải mã được**; bản `v1` cũ vẫn đọc được. **Mới:** xoay khóa bằng `BANK_SECRETS_KEY_PREVIOUS` (đọc bằng khóa cũ, ghi bằng khóa mới) |
| Rò ra ngoài | Không thấy chỗ nào ghi token ra log, thông báo lỗi, JSON trả về hay nhật ký kiểm toán. Danh sách kết nối chỉ trả `hasApiToken`/`hasSecret` (boolean). Có test tĩnh `tests/bank-security.test.ts` (8 test) giữ các điều này: không `fetch(` ngoài `providers.ts`, không động từ ghi, không log chứa token/khóa, không cột mã hóa nào được trả về |
| Quyền của token | **SePay chưa hỗ trợ giới hạn quyền cho token**: token có toàn quyền với tài khoản SePay. Tracking chỉ phát lệnh GET qua một cửa duy nhất (test chặn). Không có cách giảm quyền, nên: dùng token đặt tên riêng cho Tracking, thu hồi ở SePay khi ngắt kết nối (Tracking chỉ xóa bản của mình, **không** thu hồi được ở SePay) |
| Tách Test/Live | Token Test chỉ chạy trên `userapi-sandbox.sepay.vn`, Live trên `userapi.sepay.vn`; kích hoạt Live bằng token Test bị từ chối (test); mỗi kết nối chỉ gọi đúng máy chủ của nó |
| Còn lại (chưa giải quyết được bằng code) | (1) khóa mã hóa và DB do cùng một người quản trị có thể giải mã; (2) token nhập qua trình duyệt: staging/production **bắt buộc HTTPS**; (3) không có xoay token tự động: đặt lịch xoay ở SePay |

## 3. Rà soát quyền riêng tư tài khoản cá nhân

Quy tắc: giao dịch của kết nối `HELD` (mặc định cho tài khoản cá nhân) không hiện ra ở **bất kỳ** màn hình, danh sách, số tổng hay số dư nào, kể cả với SUPER_ADMIN; số giao dịch/số tiền cũng không được suy ra.

- **Đã rà** mọi truy vấn đọc `AccountingBankTransaction` (đối soát, phân loại, đối chiếu, tiền cấp, dòng tiền, danh sách việc, số dư, dashboard mới).
- **Lỗ rò tìm thấy và đã sửa:** hàng đợi việc "Sao kê chưa khớp" (`routes/accounting.ts`) không lọc `visibility='SHARED'` và `isSandbox=FALSE`, nên có thể lộ mã, nội dung và số tiền của giao dịch giữ kín và giao dịch thử nghiệm cho kế toán. Có test hồi quy (`accounting-m2-http`).
- Số dư ngân hàng chỉ hiện khi kết nối chia sẻ toàn bộ (số dư sẽ lộ hoạt động riêng tư theo suy luận); số dư theo sổ không đầy đủ khi tài khoản có giao dịch giữ kín và **không nêu số lượng**.
- Tiền "cấp" chỉ tính trên tài khoản được SUPER_ADMIN xác định là tính vào sổ công ty: tiền vào tài khoản cá nhân không bao giờ thành "tiền đã cấp" hay doanh thu của công ty một cách tự động.
- **Rủi ro thấp còn lại, đã chấp nhận:** khi nhập sao kê tay, kiểm tra trùng có thể cho biết "mã này đã có" đối với giao dịch giữ kín cùng tài khoản và cùng mã (người nhập tự có sao kê đó).

## 4. Chuẩn bị staging (riêng, không dùng production)

Yêu cầu: máy chủ và DB staging **tách hẳn** production (khác máy, khác DB, khác `JWT_SECRET`, khác `BANK_SECRETS_KEY`); HTTPS; cấu trúc DB sao từ môi trường thật rồi áp dụng migration mục 1 bằng SQL theo thứ tự.

1. Tạo cấu hình từ `apps/api-server/staging.env.example` (không có giá trị thật; điền trên máy chủ staging, đặt khóa vào kho bí mật của máy).
2. Điền `BANK_PREFLIGHT_PRODUCTION_HOSTS` = máy chủ DB production để script **từ chối** mục tiêu nhầm.
3. Chạy `npx tsx scripts/bank-preflight.ts --staging`. Phải không còn mục ❌. Script chỉ đọc danh mục hệ thống, không ghi, không gọi SePay/ngân hàng, không in mật khẩu. (Đã chạy thử trên DB thử cô lập: phát hiện đúng một kết nối Live còn hoạt động do bộ test để lại.)
4. Giữ `BANK_LIVE_ENABLED=false` và `BANK_WEBHOOKS_ENABLED=false`. Staging chỉ dùng **SePay Test mode** (mục 5.1 của tài liệu 24, bản polling ở tài liệu 25).
5. Chạy lại toàn bộ bộ test (bank, polling, bảo mật, M2) trên DB staging hoặc bản sao của nó; thử màn Dòng tiền và Theo dõi tiền cấp bằng dữ liệu Test mode.

## 5. Quy trình liên kết MỘT tài khoản ACB Live sau khi chủ tài khoản đồng ý

**Không bắt đầu nếu bất kỳ điều kiện nào dưới đây chưa có.** Mọi bước chỉ làm trên **staging** trước; production là quyết định riêng.

**Điều kiện:** (a) chủ tài khoản đồng ý bằng văn bản (ai, ngày nào, tài khoản nào, phạm vi chia sẻ HELD hay ALL); (b) mục 4 đã xong, preflight sạch; (c) Product Owner chỉ định đúng **một** tài khoản đầu tiên (nên là tài khoản doanh nghiệp, **không** phải tài khoản cá nhân); (d) có người trực lúc liên kết.

| Bước | Ai | Việc |
|---|---|---|
| 1 | Chủ tài khoản | Tự liên kết tài khoản ACB với SePay (OTP/SafeKey ở phía SePay/ACB). Tracking và nhóm kỹ thuật **không bao giờ** nhận mật khẩu hay OTP |
| 2 | Chủ tài khoản | Tạo **API token Live** riêng đặt tên `tracking-live-<ngày>` ở SePay, nhập thẳng vào form của Tracking (không gửi qua chat/email/tệp) |
| 3 | Dev | Đặt `BANK_LIVE_ENABLED=true` và `BANK_LIVE_OWNER_CONSENT=recorded` **chỉ trên staging**; chạy `bank-preflight.ts --staging --live-rehearsal` (yêu cầu tối đa một kết nối Live) |
| 4 | SUPER_ADMIN | Ở "Tài khoản & quỹ" xác định tài khoản trong danh mục (4 số cuối, ngân hàng ACB), đặt cách tính vào sổ; tạo kết nối: nhà cung cấp SePay, môi trường **Kết nối thật**, chế độ **đồng bộ định kỳ**, phạm vi chia sẻ theo văn bản của chủ tài khoản (mặc định **Giữ kín** nếu là tài khoản cá nhân) |
| 5 | SUPER_ADMIN | "Ghi nhận chủ tài khoản đã cấp quyền": tích xác nhận, ghi bằng chứng (ai/ngày/kênh), dán token Live. Tracking tự **xác minh tài khoản qua API Live** (UUID + băm số tài khoản + ngân hàng); sai tài khoản/ngân hàng/token Test thì bị từ chối |
| 6 | Dev + kế toán | **Nghiệm thu bằng một giao dịch thật nhỏ** (ví dụ chuyển 1.000 đ giữa hai tài khoản của chủ tài khoản): xuất hiện trong ≤ 60 s, trạng thái "Đã xác minh", đúng số tiền/chiều/mã tham chiếu, **không** có bút toán tự tạo, **không** lẫn dữ liệu Test |
| 7 | Dev | Kiểm tra chéo: mọi dòng Live là phạm vi `REAL`, giao dịch có dấu `SB…` bị loại, số dư chỉ ghi khi ngân hàng báo, tài khoản giữ kín không lộ ở dashboard |
| 8 | Dev | Tắt `BANK_LIVE_ENABLED` ngay nếu bất kỳ kiểm tra nào lệch; **không** mở thêm tài khoản thứ hai trong cùng ngày |

**Hoàn tác / thu hồi:** SUPER_ADMIN bấm "Ngắt kết nối" (nhập lý do): Tracking xóa token và khóa của mình, dừng đồng bộ, giữ nguyên lịch sử. **Chủ tài khoản phải thu hồi token ở SePay và, nếu cần, gỡ liên kết ở ACB** (Tracking không làm được thay). Nghi lộ token: thu hồi ở SePay trước, rồi ngắt kết nối trong Tracking.

**Chưa chứng minh được trước khi liên kết thật:** ACB có báo số dư (`accumulated`) hay không; Test và Live tách bạch trên API Live thật; hành vi 429/5xx của SePay thật. Bước 6–7 là lúc kiểm.

## 6. Danh sách phê duyệt trước khi bật Live trên staging
- [ ] Chủ tài khoản đồng ý bằng văn bản, ghi rõ phạm vi chia sẻ
- [ ] Preflight sạch, kể cả `--live-rehearsal`
- [ ] Staging dùng HTTPS, DB/khóa tách khỏi production
- [ ] Có người trực và đã đọc phần "Hoàn tác / thu hồi"
- [ ] Đã chốt cách chia commit và đã chạy lại test của từng mảng
