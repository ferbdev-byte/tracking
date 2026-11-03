# 11 — Triển khai và rollback P0

> **Đã được cập nhật bởi [`12-P0-COMPLETION-AND-VERIFICATION.md`](12-P0-COMPLETION-AND-VERIFICATION.md).** Câu “Không có migration” ở mục Migration *không còn đúng*: giai đoạn 2 thêm migration `20261102090000_payroll_adjustments` (chỉ thêm bảng; đã kiểm tra không lệch schema trên DB thử; chưa chạy trên Supabase/production). Thứ tự triển khai: **chạy migration trước**, rồi backend, rồi frontend. Rollback migration: xem tài liệu 12.

Chưa có bước nào trong tài liệu này được thực hiện trên production. Đây là kế hoạch để người có thẩm quyền thực hiện.

## Migration

**Không có migration.** Không đổi schema Prisma, không SQL mới. Hàng audit mới dùng bảng `AuditLog` sẵn có (cột `metadata` text, giới hạn 2 KB sau sanitize). Dữ liệu hiện có không vi phạm ràng buộc mới vì không có ràng buộc DB mới; các kiểm tra mới là ở tầng ứng dụng.

## Điều kiện trước khi triển khai

1. Chạy lại các suite cần DB trên **DB phát triển/test riêng**: `payroll-system.test.ts`, `api-idor-regression.test.ts` và bài hai kết nối song song (xem `10-P0-VERIFICATION-RESULTS.md`). Không dùng `.env` đang trỏ Supabase.
2. Xác nhận với PO/kế toán: (a) IT bị bỏ hoàn toàn khỏi Kế toán và Lương; (b) server là nguồn chuẩn cho tổng lương khi có khoản mục; (c) chấp nhận chưa có quy trình điều chỉnh sau phát hành (chỉ chặn).
3. Kiểm tra có ít nhất một tài khoản ACCOUNTANT hoặc SUPER_ADMIN đang hoạt động trong **mỗi tổ chức**, vì IT hết quyền dự phòng.
4. Thông báo cho người dùng IT đang thao tác nghiệp vụ: cần tài khoản vai trò phù hợp.
5. Kiểm tra dữ liệu cũ (chỉ đọc, bản sao hoặc replica): các phiếu có khoản mục nhưng `netSalary` lệch tổng khoản mục sẽ **bị chặn phát hành** cho tới khi lưu lại:

```sql
SELECT s.id, s."periodId", s."netSalary",
       COALESCE(SUM(CASE i."group" WHEN 'DEDUCTION' THEN -i.amount ELSE i.amount END), 0) AS computed
FROM "PayrollSlip" s JOIN "PayrollItem" i ON i."slipId" = s.id
WHERE s."salaryStatus" <> 'PUBLISHED'
GROUP BY s.id HAVING s."netSalary" <> COALESCE(SUM(CASE i."group" WHEN 'DEDUCTION' THEN -i.amount ELSE i.amount END), 0);
```

6. Backup: snapshot/PITR của database trước khi bật; xác nhận khôi phục được. Backup bucket `salary-slips` nếu có thay đổi quy trình file.

## Thứ tự triển khai

1. **Backend trước** (`apps/api-server`): thắt quyền và bất biến có hiệu lực ngay, kể cả khi frontend cũ còn hiển thị menu cho IT (IT chỉ thấy 403, không nguy hiểm).
2. **Frontend sau** (`apps/web-admin`): ẩn menu/route Kế toán-Lương với IT, đồng bộ hướng dẫn.
3. Không trộn với các thay đổi chưa liên quan trong working tree: dùng `git add -p` để commit đúng các hunk P0 (xem danh sách tệp ở `09-P0-IMPLEMENTATION-REPORT.md`). Nhánh `fix/financial-p0` mới là nhánh cục bộ; chưa push.

## Kiểm tra sau triển khai (smoke)

- IT: `GET /api/v1/accounting/context` và `POST /api/v1/admin/payroll/periods/:id/salary-slips` → 403; menu Kế toán không hiện.
- ACCOUNTANT: lập phiếu nháp, override khoản mục → tổng khớp khoản mục; audit có một dòng `PAYROLL_ITEM_MANUAL_OVERRIDE` với role, before/after.
- ACCOUNTANT: gán file bằng `slipId` của tổ chức khác (môi trường có 2 tổ chức thử) → bị từ chối.
- Phiếu đã phát hành: override/gán file/lưu lại → 409 `PAYROLL_PUBLISHED_LOCKED`, phiếu không đổi, có dòng `PAYROLL_CHANGE_REJECTED`.
- SUPER_ADMIN: Nhật ký thấy các hành động `PAYROLL_*` kèm chi tiết; IT không thấy.
- Thanh toán một phần và ghi tiền Accounting vẫn hoạt động như cũ.
- Theo dõi tỷ lệ 409/403 và lỗi audit trong log máy chủ trong 24 giờ đầu (lỗi audit nay làm thất bại thao tác nghiệp vụ; nếu tăng đột biến, kiểm tra DB trước khi nghi ngờ mã).

## Rollback

- Mã: revert các commit P0 (backend và frontend) và triển khai lại phiên bản trước; **không cần rollback dữ liệu** vì không có migration.
- Hàng `AuditLog` đã ghi giữ nguyên (chỉ thêm). Không xóa.
- Hệ quả khi rollback: IT lấy lại quyền tài chính cũ, mất bất biến sau phát hành; chỉ nên làm khi có sự cố vận hành nghiêm trọng, và ghi nhận quyết định.
- Nếu chỉ một phần gây sự cố (ví dụ guard phát hành chặn dữ liệu cũ lệch): ưu tiên sửa dữ liệu bằng cách lưu lại phiếu qua giao diện (có audit), không tắt guard.

## Tuyệt đối không làm trực tiếp trên production

- Chạy test (đặc biệt `payroll-system.test.ts`) hoặc script đối chứng trên database production.
- `UPDATE`/`DELETE` thủ công vào `PayrollSlip`, `PayrollItem`, `PayrollPeriod`, `Accounting*` để “sửa nhanh”: sẽ bỏ qua audit và khóa.
- Gỡ guard `assertSlipNotPublished` hoặc thêm đường ghi bỏ qua audit để xử lý sự cố.
- Cấp quyền ACCOUNTANT/SUPER_ADMIN cho tài khoản IT để lách; việc sửa dữ liệu nghiệp vụ khẩn cấp cần quy trình ủy quyền riêng của SUPER_ADMIN (chưa xây; xem Rủi ro còn lại).
- Chạy migration không có trong repo.
- Bật `TEST_MODE_MOCK_STORAGE` (F14, P1) hoặc đặt seed/dữ liệu thử vào môi trường thật.
