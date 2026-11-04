# 03 — Bản đồ database, API và kiểm soát dữ liệu

Ngày 02/11/2026. Chỉ đọc source; **chưa đối chiếu schema database đang chạy**. Tất cả endpoint có tiền tố `/api/v1`.

## 1. Nguồn schema

- Model: `apps/api-server/prisma/schema.prisma:576` (Payroll) và `:748` (Accounting).
- DDL kế toán: `apps/api-server/prisma/migrations/20261030090000_internal_accounting/migration.sql`.
- DDL ngân hàng: `apps/api-server/prisma/migrations/20261031090000_accounting_bank/migration.sql`.
- `20261101090000_backfill_missing_columns/migration.sql` chỉ bổ sung cột Checkin/Attendance, không thay thế migration tài chính.
- `render.yaml` có `prisma migrate deploy`; README còn hướng dẫn `db:push`. Đây là hai đường quản lý schema khác nhau, cần xác định đường thực tế. Không chạy đường nào trong audit.

## 2. Entity và quan hệ

```mermaid
erDiagram
    Organization ||--o{ AccountingEntry : contains
    User ||--o{ AccountingEntry : creates
    PayrollPeriod ||--o{ PayrollSlip : contains
    User ||--o{ PayrollSlip : receives
    PayrollSlip ||--o| AccountingEntry : payment_source
    PayrollSlip ||--o{ PayrollItem : contains
    User ||--o{ EmployeeSalaryProfile : has
    AccountingEntry ||--o{ AccountingMovement : records
    AccountingEntry ||--o{ AccountingSettlement : settles
    AccountingEntry ||--o{ AccountingDocument : attaches
    AccountingEntry ||--o{ AccountingHistory : traces
    AccountingEntry ||--o{ AccountingAdjustment : requests
    AccountingMovement o|--o| AccountingMovement : reverses
    AccountingSettlement o|--o| AccountingMovement : cash_return
    AccountingMovement o|--o| AccountingBankTransaction : matches
    AccountingBankTransaction ||--o{ AccountingBankHistory : traces
```

Sơ đồ mô tả quan hệ nghiệp vụ; mức cưỡng chế tenant của từng foreign key không giống nhau, xem bảng dưới.

| Bảng | Dữ liệu chính | Quan hệ và ràng buộc trong DDL/model |
|---|---|---|
| AccountingEntry | kind, party/title/category/workplace, amount BIGINT, date/dueDate, status, createdBy/approvedBy/At, version/reconciledVersion | PK id; unique id+org; FK Organization/User; unique payrollSlipId → PayrollSlip RESTRICT; CHECK kind/state/amount>0 và <=999999999999; PAYROLL phải có nguồn; nợ phải có dueDate; không tự duyệt |
| AccountingMovement | PAYMENT/ADVANCE_RETURN/REVERSAL, IN/OUT, amount, CASH/BANK, reference/date, requestHash | FK Entry bằng entryId+org; FK gốc và settlement có org; unique org+method+reference; unique originalMovementId và settlementId; REVERSAL bắt buộc có gốc; không có accountId/quỹ nguồn |
| AccountingSettlement | EXPENSE/CASH_RETURN, amount/date/note, RECORDED/VOIDED, requestHash | FK Entry+org; unique id+org; tiền dương; CASH_RETURN tạo Movement riêng, EXPENSE không tạo dòng tiền |
| AccountingDocument | name/mime/content BYTEA/sha256 | FK Entry+org; unique entryId+sha256; DB giới hạn bytes <=2MB/MIME; 5 tệp/Entry là kiểm tra service/router dưới khóa Entry, không phải CHECK DB |
| AccountingHistory | actorId/action/detail JSONB/createdAt | FK Entry+org và User; lưu trong cùng transaction nghiệp vụ; chưa thấy trigger/grant chống UPDATE/DELETE bất biến |
| AccountingAdjustment | targetType/targetId/reason, requestedBy/decidedBy, status/note/time | FK Entry+org; CHECK không tự quyết; partial unique org+targetType+targetId khi SUBMITTED. targetId đa loại không có FK đến movement/settlement; service xác minh |
| AccountingBankTransaction | account/reference/date/direction/amount/description; import/match actor/time | unique org+account+reference; unique movementId; FK movementId **chỉ id**, không ghép org. Service có lọc org khi match; account là text |
| AccountingBankHistory | transactionId/org/actor/action/detail/time | FK bank transactionId+org; import/match nằm cùng transaction; chưa có endpoint đọc lịch sử bank chuyên biệt |
| PayrollPeriod | org/month/year; status và salaryStatus riêng; publisher/revoker/time | unique org+month+year; FK Organization; các slip và status histories cascade khi xóa kỳ |
| PayrollSlip | org/periodId/userId; hai trạng thái; totals/netSalary BIGINT; file key/type; công, ứng còn lại | unique periodId+userId; FK org/period/user riêng lẻ; chưa cưỡng chế cùng org bằng FK tổng hợp; Accounting giữ FK nguồn RESTRICT |
| PayrollItem | group/name/amount/order, isManualOverride/overrideNote | FK slip cascade; trạng thái và tổng phù hợp do service chịu trách nhiệm |
| EmployeeSalaryProfile | baseSalary/positionBonus/responsibilityBonus BIGINT | unique org+userId; FK org/user riêng; cập nhật profile không phải lịch sử mức lương theo hiệu lực |
| PayrollStatusHistory | period/from/to/actor/reason/time | FK period cascade, User restrict; thiếu trường phân biệt loại trạng thái bảng công hay lương |
| AuditLog | organization/actor/action/resource/metadata/IP/timestamp | `schema.prisma:395`; logger chung fire-and-forget; khác AccountingHistory và BankHistory |
| Role/Permission/RolePermission | role và quyền hệ thống | Không được dùng để phân quyền từng hành động Accounting hiện tại |

Hai model Bank **chưa có trong schema.prisma**; sử dụng được theo source qua raw SQL nếu migration đã áp dụng. Các CHECK SQL, RLS và partial unique không được thể hiện đầy đủ trong Prisma schema. Không suy luận thiếu ràng buộc production chỉ từ việc model không mô tả chúng.

RLS được bật cho tám bảng Accounting trong hai migration; không thấy policy hoặc FORCE ROW LEVEL SECURITY trong hai file đó. Cần kiểm tra role kết nối, owner/BYPASSRLS, policies thực tế. Không thể kết luận RLS đang bảo vệ tenant hay làm API không đọc được dữ liệu chỉ bằng `ENABLE RLS`.

## 3. Công thức và tính nguyên tử

| Giá trị | Công thức nguồn |
|---|---|
| paid | Tổng PAYMENT trừ REVERSAL của PAYMENT |
| returned | Tổng ADVANCE_RETURN trừ REVERSAL của ADVANCE_RETURN |
| expensed | Tổng Settlement EXPENSE còn RECORDED |
| remaining | Entry.amount − paid |
| advanceBalance | paid − returned − expensed |
| Thu/chi kỳ | Movement theo ngày; REVERSAL trừ khỏi nhóm direction của dòng gốc, không đếm như một khoản thu/chi thương mại mới |
| Nghĩa vụ mở | Entry APPROVED ở mọi kỳ; phải thu/trả = amount-paid; quá hạn theo ngày Việt Nam |
| Lương tự tính | `PayrollService.calculateAutoSalaryItems:211`: tiền danh nghĩa theo công hiệu lực/công chuẩn, làm tròn và phân bổ chênh; cần kế toán xác nhận công thức/làm tròn |
| Lương lưu thủ công | `saveSalarySlip:2165`: tổng items tạo warnings; số total/net client gửi vẫn được ưu tiên. Khác với đường tự tính |

Accounting writes được bọc `prisma.$transaction` ở router; `entry()` khóa Entry theo id+org. `pay/settle` kiểm tra version bắt buộc sau kiểm tra request UUID. `edit/transition/reconcile/adjustment/decideAdjustment` chuyển `input.version` vào helper tùy chọn, có thể thiếu version mà vẫn tiếp tục. Khóa dòng vẫn giúp tuần tự hóa số tiền, nhưng chưa đảm bảo quyết định dựa trên đúng bản người dùng đã xem.

Bank import bọc một transaction cho tối đa 100 dòng, timeout 30s. Ghép khóa bank và movement/entry; unique movementId bảo vệ một dòng tiền không ghép hai sao kê. GET bank dùng RepeatableRead cho summary/count/list; candidates lấy sau đó ngoài snapshot. Tổng quan Accounting gọi list/summary bằng request riêng, không có snapshot chung.

Payroll không đồng nhất: phát hành dùng transaction/khóa kỳ; saveSalarySlip có transaction nhưng thiếu state guard/khóa nguồn nhất quán; override/reset cập nhật item và tổng Slip bằng hai thao tác rời nhau. Không phải toàn bộ Payroll đều thiếu transaction.

## 4. Middleware và bề mặt API Accounting

`src/index.ts` mount `/api/v1` → `routes/index.ts:73` authenticate → loadAuthContext → requireAuthSession → `/accounting`. Router Accounting dùng `requireAccounting`, rate-limit 120/phút/người+org, `Cache-Control: no-store`; role lấy từ DB auth context, không tin organizationId client.

Ký hiệu **A**: ACCOUNTANT/SUPER_ADMIN/IT; chưa có permission hành động. Các hàm dưới thuộc `services/accounting/workflow.ts`, trừ bank.

| Method + path sau `/accounting` | Handler/nguồn | Đọc/ghi, điều kiện chính |
|---|---|---|
| GET `/context` | router:108 | actor id/role, selfApproval=false |
| GET `/entries` | router:114, overview | month/module/filter/search/page; 50 dòng, open filters lấy mọi kỳ |
| GET `/summary` | router:159 | Thu/chi tháng + nghĩa vụ mọi kỳ; không phải số dư ngân hàng |
| GET `/payroll-sources` | router:173 | PUBLISHED Slip, tiền dương; LIMIT 500, chưa phân trang |
| GET `/entries/:id` | router:184 | Entry, tối đa 200 movements/settlements/adjustments và 200 history đầu; documents |
| GET `/entries/:id/history` | router:226 | offset, 100 sự kiện/trang; cùng org |
| POST `/entries` | `create:101` | Entry/History, client UUID; nguồn Payroll từ server; không tự approve |
| PUT `/entries/:id` | `edit:128` | Chỉ người lập DRAFT/REJECTED; không đổi kind/source |
| POST `/entries/:id/transition` | `transition:147` | SUBMIT/APPROVE/REJECT/CANCEL/RESTORE/REFRESH_PAYROLL |
| POST `/entries/:id/payments` | `pay:255` | Movement/History/Entry.version; APPROVED, giới hạn còn lại, idempotency UUID/hash |
| POST `/entries/:id/settlements` | `settle:300` | Settlement và tùy loại Movement hoàn ứng; UUID/hash, giới hạn ứng |
| POST `/entries/:id/reconcile` | `reconcile:360` | So số balance với tổng server; note; cập nhật version/reconciledVersion |
| POST `/entries/:id/adjustments` | `adjustment:374` | Yêu cầu đảo/void; Entry.version/History |
| POST `/entries/:id/adjustment-decision` | `decideAdjustment:402` | Người khác quyết; đảo movement hoặc void expense settlement |
| POST `/entries/:id/documents` | router:299 | multipart file/version, limiter 10/phút; signature, kích thước, SHA256; ghi History |
| GET `/documents/:id` | router:358 | Tải tệp cùng org; **có ghi DOCUMENT_VIEW trong transaction** |
| GET `/bank` | router:379 | from/to <=366 ngày, account/search/state, 50 dòng; export=1 tối đa 10.000; candidates 50/trang |
| POST `/bank/import` | `bank.importStatement:6`, router:401 | Lưu BankTransaction/BankHistory; exact duplicates bỏ qua |
| POST `/bank/:id/match` | `bank.matchMovement:21`, router:402 | Bank match/history và Entry history; không sinh Movement |

Không thấy endpoint Accounting DELETE, unmatch, tài khoản ngân hàng/quỹ, payment-order, webhook ngân hàng, refund riêng, khóa/mở kỳ hoặc báo cáo sổ cái. Không thấy endpoint sửa trực tiếp amount/party của Entry APPROVED.

## 5. Bề mặt API Payroll

Router: `src/routes/payroll.ts`, mount tại `routes/index.ts:133`. **A** cho mọi route admin bên dưới trừ **S = SUPER_ADMIN**. Các controller `src/controllers/payroll.ts` chuyển org từ phiên xuống service.

| Method + path sau `/admin/payroll` | Quyền | Controller / dữ liệu |
|---|---|---|
| GET `/periods`, `/periods/:id`, `/slips/:slipId` | A | getAdminPeriods/getAdminPeriodDetail/getAdminSlipDetail |
| POST `/periods` | S | createAdminPeriod → PayrollPeriod |
| PUT/DELETE `/periods/:id` | S | updateAdminPeriod/deleteAdminPeriod; status guard chủ yếu theo bảng công |
| POST `/periods/:id/slips` | A | upsertAdminSlip → Slip/Item |
| DELETE `/slips/:slipId` | S | deleteAdminSlip |
| POST `/periods/:id/publish`, `/revoke`, `/reopen` | S | Publish/revoke/reopen bảng công, StatusHistory |
| POST `/periods/:id/publish-salary` | A | publishAdminSalaryPeriod → salaryStatus, lịch sử và notification |
| POST `/import-timesheet` | A | importTimesheet → Period/Slip/Item, có thể tạo kỳ mới |
| GET `/salary-profiles` | A | getAdminSalaryProfiles |
| POST `/salary-profiles/import`, `/bulk-upsert`, `/preview` | A | Import/preview mức lương; preview chỉ xem |
| DELETE `/salary-profiles/:userId` | A | deleteAdminSalaryProfile |
| PATCH/DELETE `/slips/:slipId/items/:itemId/override` | A | overrideAdminPayrollItem/resetAdminPayrollItemOverride |
| POST `/periods/:id/salary-slips`, `/salary-slips/batch` | A | saveAdminSalarySlip/saveAdminSalarySlipsBatch |
| POST `/periods/:id/salary-files` | A | uploadAdminSalaryFiles, tối đa 100 file, 5MB/file |
| POST `/periods/:id/assign-salary-file` | A | assignAdminSalaryFile; **F02 thiếu scope target** |
| POST `/slips/:slipId/salary-file` | A | replaceAdminSalarySlipFile |
| GET `/slips/:slipId/salary-file-url` | A | getAdminSalaryFileUrl; signed URL 600s, audit async |
| POST `/periods/:id/prepare-salary` | **Chưa mount** | Client gọi; `payrollRun` tồn tại nhưng không import/register router |

Nhân viên: GET `/payroll/my-slips`, `/my-slips/:id`, `/my-salary-slips`, `/my-salary-slips/:id`; auth/session chung, limiter 60/15 phút; service lọc userId+org và cả trạng thái Slip/Period đã phát hành tương ứng. Không tìm thấy luồng nhân viên tự tạo hồ sơ Accounting.

## 6. Tích hợp và nhật ký

- **ACB:** chỉ chuỗi account và dữ liệu sao kê thủ công, không có SDK/API ký lệnh, OAuth, webhook, truy vấn số dư trong service/route đã đọc. Không suy đoán hợp đồng hay tích hợp nằm ngoài repo.
- **Storage:** helper upload/signed URL cho salary; mode mock ghi local disk. `/files/local/:bucket/*` được mount trước auth và chỉ mở khi mock flag bật; URL không có expiry/signature thực sự. Đây là rủi ro cấu hình có điều kiện, chưa xác nhận bật production.
- **AccountingHistory:** cùng transaction và cùng org; endpoint history cho A. HistoryTrail chỉ render một số trường được gán nhãn, không hiển thị tất cả chi tiết JSON.
- **AccountingBankHistory:** lưu import/match nhưng UI chưa đọc lịch sử riêng của bank transaction.
- **AuditLog:** `utils/auditLogger.ts:88` bắt lỗi và ghi console, không rollback nghiệp vụ. `/admin/audit-logs` cho SUPER_ADMIN chỉ lấy whitelist action không gồm Payroll và loại actor IT. Vì vậy có log trong DB không đồng nghĩa chủ doanh nghiệp xem được qua màn Nhật ký.

## 7. Kiểm chứng còn thiếu và checklist đọc DB cho đợt sau

Chưa có bằng chứng DB/production về: migration đã áp dụng/checksum; CHECK/unique/FK/index thực tế; role kết nối và RLS; bucket privacy; backup/restore đã diễn tập; dữ liệu trùng/cross-org; deployment version; auth cache giữa nhiều instance. Đợt kiểm chứng sau chỉ nên SELECT catalog và số liệu tổng hợp không lộ lương cá nhân, không chạy seed/ghi tiền thử. Cần người phụ trách cung cấp nguồn dữ liệu đúng môi trường trước khi kết luận thực trạng vận hành.

Các test Accounting hiện có dùng PGlite fixture và auth giả lập tại test app, không qua toàn bộ JWT/session production; test payroll-run gọi controller với mock DB. Audit đã đọc, **không chạy lại** và không dùng chúng làm chứng cứ endpoint đã được mount hoặc tải đa tiến trình đã an toàn.
