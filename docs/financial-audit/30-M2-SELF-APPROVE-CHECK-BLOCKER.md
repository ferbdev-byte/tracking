# 30 — Ràng buộc "người duyệt khác người lập" chặn ghi nhận trực tiếp M2 (chưa sửa)

Ngày: 2026-11-03. Phát hiện trong lúc kiểm kê chức năng (`docs/ui-redesign/inventory/07-accounting.md`). **Chưa sửa gì**; cần quyết định trước khi deploy M2.

## 1. Sự việc
Migration gốc `20261030090000_internal_accounting/migration.sql:16` tạo bảng `AccountingEntry` với
`CHECK ("approvedBy" IS NULL OR "approvedBy"<>"createdBy")` (Postgres tự đặt tên `AccountingEntry_check`). Không migration nào về sau bỏ hoặc nới ràng buộc này.

M2 cố ý cho ghi nhận **không cần người duyệt riêng** (hồ sơ thường, không phải lương):
- `src/services/accounting/bankPosting.ts:63-64` INSERT với `"createdBy"=actor.id` và `"approvedBy"=actor.id`.
- `src/services/accounting/workflow.ts:295-296` (hành động `POST`) UPDATE `"approvedBy"=actor.id` trên hồ sơ do chính actor lập.

Cả hai vi phạm ràng buộc trên.

## 2. Bằng chứng thực nghiệm (PGlite, dựng từ chính các file migration qua `tests/accounting-fixture.cjs`)
Script: `scratchpad/check-self-approve.cjs` (ngoài repo). Kết quả:
- Danh sách CHECK trên `AccountingEntry` có `AccountingEntry_check: (("approvedBy" IS NULL) OR ("approvedBy" <> "createdBy"))`.
- INSERT như `bankPosting.ts` → `violates check constraint "AccountingEntry_check"`.
- `service.create` (kế toán) rồi `transition(POST)` cùng người → `violates check constraint "AccountingEntry_check"`.

## 3. Vì sao test trước đây vẫn "pass"
`tests/accounting-m2-http.test.ts` (14/14 ở tài liệu 27) chạy trên DB `p0test` dựng bằng `prisma db push` từ `schema.prisma`, rồi mới áp SQL các migration ngân hàng. `schema.prisma` không mô tả CHECK thô, nên `AccountingEntry` trên `p0test` **không có** ràng buộc này. Các bộ PGlite (dựng từ migration, có ràng buộc) lại không có ca ghi nhận trực tiếp. Kết luận ở tài liệu 27 rằng ghi nhận trực tiếp "đã chứng minh trên DB thật" là **chưa đủ**: nó chỉ đúng với DB dựng kiểu `db push`.

Production (`render.yaml` chạy `prisma migrate deploy`) sẽ dựng bảng từ migration gốc, nên ràng buộc **sẽ tồn tại** và mọi ghi nhận trực tiếp sẽ lỗi 500.

## 4. Phương án (chờ duyệt, chưa làm)
Thêm một migration mới (ví dụ `20261108090000_accounting_direct_post_check`) nới ràng buộc, giữ nguyên quy tắc cho hồ sơ cần duyệt riêng:
```sql
ALTER TABLE "AccountingEntry" DROP CONSTRAINT IF EXISTS "AccountingEntry_check";
ALTER TABLE "AccountingEntry" ADD CONSTRAINT "AccountingEntry_self_approve_chk"
  CHECK ("approvedBy" IS NULL OR "approvedBy"<>"createdBy" OR ("postedDirectly" AND "kind"<>'PAYROLL'));
```
Kèm: (a) thêm ca ghi nhận trực tiếp vào một bộ PGlite để ràng buộc được thử trên schema dựng từ migration; (b) sửa ghi chú ở tài liệu 27. Lương vẫn bị `AccountingEntry_direct_not_payroll_chk` chặn ghi nhận trực tiếp, và `approvedBy<>createdBy` vẫn bắt buộc với mọi hồ sơ không `postedDirectly`.

## 4b. Đã sửa (2026-11-03, theo yêu cầu chủ sản phẩm)
- Migration mới `prisma/migrations/20261108090000_accounting_direct_post_check/migration.sql`: tìm CHECK cũ **theo nội dung** (`"approvedBy" <> "createdBy"`, vì tên tự sinh có thể khác giữa các DB) rồi bỏ, thêm `AccountingEntry_self_approve_chk` như phương án ở mục 4. Chạy lại nhiều lần không lỗi (đã áp 2 lần lên Postgres thử).
- `src/services/accounting/workflow.ts`: hành động `POST` ghi `approvedBy` và `postedDirectly=TRUE` trong **cùng một câu UPDATE** (trước đây là hai câu; Postgres kiểm CHECK sau từng câu nên câu đầu vẫn vi phạm dù đã nới ràng buộc). Các hành động khác giữ nguyên câu cũ. `bankPosting.ts` không cần sửa (INSERT đã đặt cả hai cùng lúc).
- `tests/accounting-fixture.cjs` nạp thêm migration mới; test mới `tests/accounting-direct-post-check.test.cjs` (PGlite dựng từ migration): ghi nhận trực tiếp từ ngân hàng được nhận; tự duyệt khi không `postedDirectly` vẫn bị chặn; lương không bao giờ tự duyệt/ghi nhận trực tiếp; POST qua service đặt `postedDirectly`; luồng hai người không đổi. Các bộ PGlite `accounting`, `accounting-workflow`, `accounting-bank`, `accounting-payroll-authority` vẫn pass; `tsc` api-server 0 lỗi.
- Chạy: `ACCOUNTING_TEST_PGLITE=<đường dẫn pglite> node tests/accounting-direct-post-check.test.cjs`. Production nhận migration qua `prisma migrate deploy` ở lần deploy tới.

## 5. Bài học quy trình
Mọi kiểm chứng ràng buộc DB phải chạy trên schema dựng **từ migration** (PGlite fixture hoặc `migrate deploy` vào DB thử), không phải `db push`.
