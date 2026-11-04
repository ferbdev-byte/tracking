# 29 — Baseline repository an toàn, đối chiếu schema và rủi ro triển khai

Ngày: 2026-11-03. Chỉ kiểm kê và bảo vệ. **Không commit, không push, không deploy, không chạy `db push`.**

## 1. Sao lưu (đã làm, đã kiểm chứng)
Thư mục `C:\Users\CUONG\Desktop\tracking-backup-2026-11-03\` (ngoài repo):
- `HEAD.txt`: commit gốc `61ec05e`, nhánh `fix/financial-p0`.
- `tracked-changes.patch` (~1 MB, `git diff HEAD --binary`): **đã kiểm `git apply --check` thành công trên một checkout HEAD sạch**.
- `untracked-files.tgz` (361 tệp mới, ~14,6 MB) + `untracked-list.txt` + `status.txt` (379 dòng) + `groups.json` (phân nhóm).
- Không gồm thư mục skill `baoyu-design` (40 MB, có vấn đề giấy phép) và `node_modules`.
Khôi phục: checkout `61ec05e`, `git apply tracked-changes.patch`, giải nén `untracked-files.tgz`.

## 2. Kiểm kê (379 mục chưa commit, phân theo chủ đề)
| Nhóm | Số mục | Sửa / mới | Ghi chú |
|---|---|---|---|
| 1. Danh tính, phiên, điều khoản, push | 13 | 0 / 13 | Firebase, phiên đăng nhập, điều khoản, push token |
| 2. GPS, ca làm, riêng tư | 28 | 9 / 19 | GPS riêng tư, vòng đời ca |
| 3. **Kế toán + ngân hàng + M2 (công việc này)** | 49 | 2 / 47 | migration `20261030…20261107`, dịch vụ, test, tài liệu 22–29 |
| 4. Lương | 37 | 7 / 30 | điều chỉnh phiếu lương |
| 5. api-server / web-admin / docs khác | 152 | 83 / 69 | không thuộc ngân hàng |
| 6. Mobile | 77 | 38 / 39 | không thuộc ngân hàng |
| 7. Công cụ/cấu hình | 23 | 5 / 18 | `.agent`, `.claude`, `.github`, `package*.json`, `.gitignore`, skill |
(Mục "mới" là mục Git, một thư mục mới đếm là một mục.)

**Khuyến nghị tách commit** (mỗi commit chạy lại test mảng của nó): (1) nhóm 1, (2) nhóm 2, (3) nhóm 4, (4) kế toán M0–M1 + đối tượng + tài khoản, (5) ngân hàng SePay + polling + M2 (nhóm 3, sau khi tách đúng thứ tự migration), (6) mobile, (7) công cụ/cấu hình (không gồm thư mục skill giấy phép chưa rõ), (8) phần còn lại. Đừng gom một commit; đừng commit `.env*`, `tracking-backup*`, `*-login.txt`.

## 3. Migration (12 mục chưa commit)
`20261028093000_firebase_identity`, `20261029180000_auth_sessions`, `20261030090000_internal_accounting`, `20261031090000_accounting_bank`, `20261101090000_backfill_missing_columns`, `20261102090000_payroll_adjustments`, `20261102120000_accounting_parties`, `20261103090000_accounting_accounts`, `20261104090000_accounting_bank_m1`, `20261105090000_bank_provider_integration`, `20261106090000_bank_polling`, `20261107090000_accounting_m2_posting`. Commit cuối trên nhánh chỉ có đến `20261025120000` (20 thư mục). Áp dụng sạch theo thứ tự trên PostgreSQL 15 thử nghiệm; chỉ thêm cấu trúc; hai câu `DROP` đã nêu ở tài liệu 26 chỉ thay thế đối tượng do chính các migration chưa commit tạo.

## 4. Đối chiếu `schema.prisma` với bảng thật (kiểm bằng `prisma migrate diff`)
- 41 model trong `schema.prisma`, 47 bảng trong DB dựng từ migration. **Mọi model đều có bảng.** Có **đúng 6 bảng trong DB mà `schema.prisma` không biết**: `AccountingBankHistory`, `AccountingBankImport`, `AccountingBankTransaction`, `AccountingFundingTransfer`, `BankConnection`, `BankWebhookInbox`.
- `prisma migrate diff --from-url <DB> --to-schema-datamodel schema.prisma` cho biết `db push` sẽ thực thi **6 câu `DROP TABLE` đúng sáu bảng đó** cùng toàn bộ khóa ngoại của chúng và hai khóa ngoại trên bảng khác (`AccountingEntry_from_bank_fk`, `AccountingMovement_account_fk`). Không có `DROP COLUMN`. Nghĩa là: **chạy `db push` trên DB đã có dữ liệu sẽ xóa toàn bộ giao dịch ngân hàng, kết nối và token đã mã hóa.**
- Các cột mới của `AccountingEntry`/`AccountingMovement` đã khai báo trong schema nên không bị xóa.
- **Cách sửa gốc (chưa làm, cần quyết định):** khai báo sáu bảng thành model Prisma (các ràng buộc CHECK, trigger, chỉ mục một phần vẫn do SQL), rồi thêm một test CI chạy `migrate diff` và **thất bại nếu có bất kỳ `DROP TABLE`**.

## 5. Rủi ro triển khai cần biết trước khi commit/push
1. **`render.yaml` chạy `npx prisma migrate deploy` trong `buildCommand`.** Commit và push 12 migration lên nhánh được deploy sẽ **tự áp chúng lên production** ở lần build kế tiếp, kể cả `20261101090000_backfill_missing_columns` và `20261102090000_payroll_adjustments`. Cần xem từng migration với DB production **trước** khi push.
2. **`scripts/safe-prisma.js` (guard chặn `db push` vào DB không phải DB thử) chưa được commit** (cùng `scripts/lib/`). Nếu ai đó checkout HEAD hiện tại thì guard không tồn tại. Cần commit sớm, trong commit công cụ.
3. Lịch sử migration không dựng lại được từ DB trống (không có baseline), nên staging phải bắt đầu từ bản sao cấu trúc của môi trường thật. `20261101090000_backfill_missing_columns` cho thấy DB các môi trường đã lệch nhau từng lần.
4. Cảnh báo CRLF/LF của Git trên nhiều tệp (`LF will be replaced by CRLF`): thống nhất `.gitattributes` trước commit lớn để không tạo diff giả.

## 6. Việc đã không làm (cố ý)
Không commit, không `git stash`, không đổi nhánh, không `db push`, không chạm DB thật, không deploy.
