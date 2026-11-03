# 10 — Kết quả kiểm chứng P0

> **Đã được cập nhật bởi [`12-P0-COMPLETION-AND-VERIFICATION.md`](12-P0-COMPLETION-AND-VERIFICATION.md).** Các hạng mục “chưa kiểm chứng” về PostgreSQL thật, tranh chấp đồng thời, giao diện theo vai trò và làm mới phiên *đã được chạy* trong giai đoạn 2 (kết quả ở tài liệu 12); `payroll-system.test.ts` và ESLint vẫn bị chặn.

Ngày 02/11/2026, máy phát triển Windows, Node 24. Mọi số liệu dưới đây là kết quả chạy thật trong phiên này. **Chưa chạy test nào trên database Supabase** (không có biến môi trường test được cấp và `.env` của api-server trỏ tới Supabase đám mây có thể là dữ liệu thật; không dùng).

## Test đã thêm

| Tệp | Phạm vi | Số kiểm tra |
|---|---|---|
| `api-server/tests/payroll-p0-hardening.test.ts` | F02 (7), F03 (3), F04 (6), F05 (4), F06 (4) trên DB giả in-memory có rollback và khóa dòng | 24 |
| `api-server/tests/financial-rbac-p0.test.ts` | F01 (8: ma trận role, guard route, thứ tự middleware, `canManageAccountRole`) và F06 quyền xem audit (6) | 14 |
| `web-admin/tests/financial-role-gating.test.ts` | UI không mở Kế toán/Lương cho IT | 3 nhóm |
| `payroll-publication-notification.test.ts` (bổ sung) | Audit phát hành nằm trong transaction; lỗi audit chặn phát hành và push | +2 |

DB giả (`tests/helpers/fakePayrollDb.ts`) mô hình: rollback bằng nhật ký hoàn tác khi transaction ném lỗi, và `SELECT … FOR UPDATE` tuần tự hóa các transaction cùng slip. Nó chứng minh **logic dịch vụ**, không chứng minh hành vi khóa của PostgreSQL.

## Chứng minh test không rỗng (đối chứng với mã cũ)

Chạy các kịch bản trên bản `PayrollService.ts` gốc (HEAD) với cùng DB giả, rồi xóa tệp tạm:

- F02: slip của tổ chức khác **được chấp nhận** và bị cập nhật file.
- F04: số âm bị đổi âm thầm thành 0; hai override đồng thời (8.000.000 và 1.000.000) cho tổng thực lãnh **4.000.000** thay vì 7.000.000 (mất cập nhật).
- F05: client gửi `netSalary` 50.000.000 với khoản mục 5.000.000 → **lưu 50.000.000**.
- F03: kịch bản đối chứng của tôi viết chưa chuẩn (trỏ khoản mục không thuộc phiếu), **không dùng làm bằng chứng**; F03 dựa vào test trên mã mới.

## Kết quả chạy

| Lệnh | Kết quả |
|---|---|
| `npx tsx tests/payroll-p0-hardening.test.ts` | 24/24 pass |
| `npx tsx tests/financial-rbac-p0.test.ts` | 14/14 pass |
| `npx jest` trên 5 suite (`account-security-regression`, `account-role-assignment`, `payroll-run-api`, `audit-metadata`, `payroll-publication-notification`) | 5 suite, 56 test pass |
| `accounting.test.cjs`, `accounting-workflow.test.cjs`, `accounting-bank.test.cjs` (PostgreSQL nhúng PGlite 0.5.13, cài ngoài repo, qua `ACCOUNTING_TEST_PGLITE`) | pass cả 3 (HTTP + SQL thật: vai trò, tenant, thanh toán một phần, retry, đối soát) |
| `accounting-payroll-authority.test.cjs`, `payroll-operator-notification.test.cjs` | pass |
| `web-admin`: `npm test` | pass (gồm test mới) |
| `api-server`: `tsc --noEmit` | 0 lỗi |
| `web-admin`: `tsc --noEmit` | 0 lỗi |
| `web-admin`: `npx next build` | exit 0 (“Compiled successfully”) |

Test cũ phải sửa vì chính sách đổi (không phải làm test “xanh”): `accounting.test.cjs` (IT nay bị 403), `accounting-fixture.cjs` (actor “outsider” org-b đổi role IT→ACCOUNTANT để vẫn kiểm tra cách ly tenant), `accounting-payroll-authority.test.cjs`, `account-security-regression.test.ts` (IT bị chặn lương; SUPER_ADMIN→IT giữ nguyên bị chặn). Không tắt kiểm tra bảo mật nào.

## Chưa kiểm chứng / bị chặn bởi môi trường

| Hạng mục | Lý do | Cách chạy lại |
|---|---|---|
| `payroll-system.test.ts` và các suite cần DB thật (`api-idor-regression`, `authorization*`, `gap*`, `shift-*`…) | Cần `DATABASE_URL`, `DIRECT_URL`, `PAYROLL_DEV_PROJECT_REF`, `ALLOW_PAYROLL_TEST=1` hoặc `TEST_DATABASE_URL` trỏ tới DB **phát triển/test riêng**, không phải production | Cấp biến từ PowerShell theo hướng dẫn trong test, trên DB dev đã xác minh |
| Tranh chấp đồng thời trên PostgreSQL thật (khóa `FOR UPDATE`, hai kết nối) | PGlite là một kết nối; DB giả chỉ mô hình hóa khóa | Test hai kết nối độc lập trên DB dev (đề xuất bên dưới) |
| Lint | `eslint` web-admin không chạy được trên máy này (lỗi nạp `@typescript-eslint`); api-server không có script lint | Sửa môi trường rồi `npm run lint` |
| Toàn bộ `npx jest` | Nhiều suite cũ là script `tsx` cần DB; jest báo FAIL trước cả khi có thay đổi này | Chạy từng suite theo loại |
| Mã tách storage thật (upload file, URL ký) | Dùng stub/không gọi | Kiểm thử thủ công trên môi trường dev có bucket |
| Giao diện sau đổi quyền | Đã xem giao diện bằng dữ liệu giả trước đó, **chưa** xem lại sau thay đổi P0 | Đăng nhập bằng IT/ACCOUNTANT trên dev |

Test đề xuất cho bước tiếp: 2 kết nối Prisma thật chạy song song `overridePayrollItem` trên cùng slip, và `saveSalarySlip` tạo trùng cùng nhân viên.

## Rà soát sau sửa (đối chiếu từng P0)

| P0 | Nguyên nhân | Mã đã sửa | Test chứng minh | Còn lại |
|---|---|---|---|---|
| F01 | allowlist chung gồm IT | `rules.ts`, `accountAuthority.ts`, UI | `financial-rbac-p0` (8), `accounting.test.cjs`, `financial-role-gating` | Chưa có quy trình ủy quyền bảo trì IT; SUPER_ADMIN→IT vẫn bị chặn (quy tắc cũ, chờ PO) |
| F02 | update theo id không scope | `assignSalaryFile` | `payroll-p0-hardening` F02 ×7 + đối chứng mã cũ | Chưa kiểm tra file tồn tại trong storage |
| F03 | thiếu guard `salaryStatus` | `assertSlipNotPublished` & các guard kỳ | F03 ×3 | Chưa có quy trình điều chỉnh có duyệt |
| F04 | không transaction/khóa | override/reset/save | F04 ×6 + đối chứng mã cũ | Khóa DB thật chưa chạy; tạo slip trùng đồng thời trả lỗi unique (không hỏng dữ liệu) |
| F05 | tin số client | `saveSalarySlip`, guard publish | F05 ×4 + đối chứng mã cũ | Quy tắc “server là chuẩn” cần kế toán xác nhận; dữ liệu cũ lệch sẽ chặn phát hành tới khi lưu lại |
| F06 | audit bất đồng bộ; whitelist | `payrollAudit.ts`, `audit.ts` | F06 ×4 (service), ×6 (quyền xem), `publication-notification` | Ghi audit chưa transactional cho: tạo/sửa/xóa kỳ, upsert/xóa phiếu, nhập công, nhập hồ sơ lương, upload hàng loạt (tóm tắt), lần thử bị từ chối |

Kiểm tra thêm: không phát hiện permission bypass mới trong các route đã đọc (guard là middleware đầu của cả hai router; đã test thứ tự); thanh toán một phần và khóa dòng Accounting không bị ảnh hưởng (suite PGlite pass); không có migration, không đổi schema; công thức lương không đổi; hợp đồng API giữ nguyên (thêm mã 409 và `code`).

## Kết luận kiểm chứng

F01, F02, F05 và phần chặn của F03 có bằng chứng test mạnh ở mức logic. F04 và F06 **đã sửa nhưng chưa được kiểm chứng đầy đủ** cho tới khi có chạy hai kết nối trên PostgreSQL thật. Không tuyên bố an toàn cho production.
