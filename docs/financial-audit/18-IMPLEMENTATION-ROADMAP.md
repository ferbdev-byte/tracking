# 18 — Lộ trình triển khai

Ngày 02/11/2026. Kế hoạch; **chưa sửa code đại trà** theo yêu cầu. Quy mô dùng **S/M/L** (tương đối), **không** ước lượng ngày vì chưa có quyết định D-xx và chưa biết năng lực đội. Nguyên tắc: không viết lại hệ thống; mỗi pha tái sử dụng API/bảng hiện có, thêm tối thiểu, có test thật (PostgreSQL + HTTP) và rollback.

## 0. Trạng thái hoàn tất điều kiện P0 (Phần A)

| Hạng mục yêu cầu | Kết quả | Bằng chứng / blocker |
|---|---|---|
| Test HTTP đầu–cuối cho API điều chỉnh Payroll | **ĐÃ LÀM — 11/11 pass** | `tests/payroll-adjustments-http.test.ts`: Express thật (`src/index.ts`) + đăng nhập/JWT/phiên/phân quyền thật + PostgreSQL 15 cục bộ. Bao phủ 401, 403 (IT/EMPLOYEE), 201, 400, 409 + audit lần thử, duyệt 200, quyết định thứ hai bị từ chối, tự duyệt 403, hai duyệt đồng thời một thắng, hủy chỉ người lập, nhân viên không thấy dữ liệu điều chỉnh, cách ly tenant, làm mới quyền. Chạy tiếp bằng `npm run test:financial-p0:realdb` |
| **Lỗi thật tìm thấy khi chạy HTTP** | **ĐÃ SỬA** | Hàng audit `PAYROLL_MY_SALARY_SLIPS_VIEW`… (nhân viên tự xem lương) **không** nằm trong danh sách chặn ⇒ IT thấy được qua `/admin/audit-logs`. Sửa: loại theo **tiền tố** `PAYROLL_`, `SALARY_`, `ACCOUNTING_` (`utils/payrollAudit.ts: isFinancialAuditAction`, `controllers/audit.ts`); thêm test đơn vị. Test đơn vị trước đó (Prisma giả) **không** bắt được lỗi này |
| So 4 lỗi `api-idor-regression` với baseline | **ĐÃ LÀM — kết luận: có sẵn, không do thay đổi này** | Chạy cùng DB, cùng điều kiện (`TS_NODE_TRANSPILE_ONLY=true`) trên `HEAD 61ec05e` (worktree sạch ngoài repo, đã gỡ) và trên working tree hiện tại: **cùng 4 điểm FAIL** ở cả hai — `Admin can delete data retention` (400 do `days ≥ 90`), `Attendance Start self` (200 thay vì 201), `Checkin has correct Organization ID`, `Location Batch self` (409/200 thay vì 201). Lượt chạy thứ hai ở cả hai bên suy giảm giống nhau (“got undefined”, server con không lên kịp) ⇒ chỉ dùng lượt 1. **Giới hạn:** baseline là `HEAD`, không gồm ~320 thay đổi chưa commit có trước; test tự spawn server nên không ổn định; 4 lỗi thuộc điểm danh/vị trí/retention, không thuộc lương |
| Migration trên DB sandbox | **ĐÃ LÀM (sandbox cục bộ)** | Áp `20261102090000_payroll_adjustments` lên DB dựng từ schema **trước** thay đổi ⇒ `prisma migrate diff` trống (không lệch); đã áp lại `db push` trên DB mới cho phiên này. **Chưa** chạy trên Supabase staging/production |
| Storage với Supabase staging | **BLOCKED** | Xem §0.1 |
| Rà soát Git trước commit | **ĐÃ LÀM (chưa stage/commit)** | Xem §0.2 |

### 0.1 Blocker: Supabase staging

- `apps/api-server/.env` trỏ project ref **`xeetniywuqndwmuprvck`** — chính là `PROD_PROJECT_REF` mà `payroll-system.test.ts` cấm chạy. ⇒ **Môi trường đã cấu hình là production**; không dùng.
- `.env.test` chứa ref khác (`capnvobilzkdzwcxawrn`) nhưng: (a) **không** có `SUPABASE_URL`/`SERVICE_ROLE_KEY`/tên bucket của project đó (chỉ có `DATABASE_URL`), nên **không thể** kiểm thử storage; (b) tôi **không thể xác minh** đó là staging (không có tài liệu/xác nhận), schema có khớp không, bucket có private không; (c) bạn chưa cấp quyền ghi rõ ràng lên project đó. Dùng thông tin trong tệp cấu hình để ghi vào một dịch vụ chưa được xác nhận là không an toàn ⇒ **không chạy**.
- Đã làm được tương đương an toàn: kiểm tra tồn tại file chạy thật với **mock storage trong thư mục tạm**; nhánh Supabase `salarySlipObjectExists` thiết kế **fail-closed** nhưng **chưa chạy với bucket thật** (`FIXED BUT NOT VERIFIED`).
- **Cần từ PO/DevOps để mở blocker:** (1) xác nhận bằng văn bản `capnvobilzkdzwcxawrn` (hoặc project khác) là *staging*; (2) cấp `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SALARY_BUCKET` của staging qua biến môi trường (không commit); (3) xác nhận bucket private và có thể xóa dữ liệu thử; (4) cho phép chạy `prisma migrate`/`db push` trên staging. Khi có: chạy `test:financial-p0:realdb` với URL staging (cần bỏ chốt `localhost/p0test` có chủ đích bằng cờ riêng, không sửa lỏng mặc định), kiểm tra `FOR UPDATE` qua pgbouncer cổng 6543, kiểm tra `salarySlipObjectExists` và URL ký.

### 0.2 Rà soát Git (không stage, không commit, không push)

Nhánh `fix/financial-p0` (tạo từ `feat/shift-lifecycle`, HEAD `61ec05e`). Working tree: **123 tệp đã sửa + 201 tệp/thư mục chưa theo dõi** (324 mục). Các worktree `tracking-baseline` và `tracking-refactor` là của bạn, không đụng.

Phát hiện quan trọng:

1. **Toàn bộ module Kế toán chưa được commit** (đang là tệp chưa theo dõi): `routes/accounting.ts`, `services/accounting/*`, migration `20261030…`/`20261031…`, `AccountingWorkspace.tsx`, `BankReconciliation.tsx`, các test `accounting*.test.cjs`. Hệ quả: bản vá F01 trong các tệp này (ví dụ `rules.ts`) **không thể tách bằng `git add -p`** vì tệp là mới. Cần quyết định commit module Kế toán trước (kèm F01), hoặc commit cùng.
2. Nhiều migration cũ cũng chưa theo dõi (`firebase_identity`, `auth_sessions`, `backfill_missing_columns`) — **không phải của tôi**, không được gộp vào commit P0 nếu không có chủ ý.
3. `PayrollService.ts` (+724/−265 so với HEAD), `controllers/payroll.ts` (+118/−187), `schema.prisma` (+219) **trộn** thay đổi có trước và thay đổi P0 ⇒ phải chọn hunk.
4. `.claude/launch.json` (của tôi, để mở dev server) và `.claude/scheduled_tasks.lock` chưa theo dõi — nên thêm vào `.gitignore` hoặc bỏ qua.
5. Cảnh báo CRLF/LF: nhiều tệp có CRLF; tôi giữ nguyên kiểu xuống dòng từng tệp. Không dùng công cụ tự chuẩn hóa.

**Đề xuất nhóm commit (người dùng quyết định; tôi chưa chạy lệnh nào):**

| Commit | Nội dung | Cách chọn |
|---|---|---|
| C1 | Phần có trước không thuộc nhiệm vụ này (firebase_identity, auth_sessions, GPS privacy, mobile…) | Người dùng rà soát và nhóm riêng; **không** động tới |
| C2 | Module Kế toán nội bộ (tệp mới) | `git add apps/api-server/src/routes/accounting.ts apps/api-server/src/services/accounting apps/api-server/prisma/migrations/20261030090000_internal_accounting apps/api-server/prisma/migrations/20261031090000_accounting_bank apps/web-admin/src/components/accounting apps/web-admin/src/app/accounting apps/api-server/tests/accounting*` — đã gồm F01 (`ACCOUNTING_ROLES` không có IT) |
| C3 | Payroll P0 (F02–F06 + điều chỉnh + audit + kiểm tra file) | `git add -p` cho `PayrollService.ts`, `controllers/payroll.ts`, `routes/payroll.ts`, `controllers/audit.ts`, `utils/storage.ts`, `prisma/schema.prisma` (chỉ model `PayrollAdjustment*` + quan hệ); `git add` các tệp mới: `utils/payrollAudit.ts`, `utils/accountAuthority.ts`, migration `20261102090000_payroll_adjustments`, tests `payroll-p0-*`, `payroll-adjustments-http`, `financial-rbac-p0`, `helpers/fakePayrollDb.ts` |
| C4 | Phân quyền giao diện + sửa đăng nhập ACCOUNTANT | `lib/auth.ts`, `app/login/page.tsx`, `WorkPayWorkspace.tsx`, `LucianSideRail/CommandPalette/Sidebar.tsx`, `payrollGuideContent.json`, test `financial-role-gating` |
| C5 | Tài liệu | `docs/financial-audit/*`, `docs/accounting/SPEC.md` |
| C6 | Cải thiện giao diện đã làm trước (nếu muốn giữ) | `globals.css`, `Header.tsx`, `LocationDataTable.tsx`, `DashboardUI.tsx`, `WorkPayWorkspace.module.css` |

Kiểm tra trước mỗi commit: `git diff --cached --stat`, chạy `npm run test:financial-p0`, `tsc --noEmit` hai app. Không dùng `reset --hard`, `clean`, `add -A`.

### 0.3 An toàn thao tác schema/migration (đã triển khai)

Nguyên nhân sự cố 02/11/2026: `npm run db:push` chạy thẳng `prisma db push`; chỉ có `DATABASE_URL` được đặt nên Prisma lặng lẽ lấy `DIRECT_URL` từ `.env` (**cả hai biến trong `.env` đều trỏ project production**, xác nhận bằng `npm run db:audit-env`, đã che thông tin xác thực). Thực tế lệnh dừng ở bước xác thực và không ghi được gì.

| Biện pháp | Chi tiết |
|---|---|
| `scripts/safe-prisma.js` + `scripts/lib/db-target-guard.js` | `db:push` nay đi qua chốt chặn. Với mọi lệnh chạm CSDL (`db push/execute`, `migrate dev/deploy/reset/diff/status/resolve`, `studio`) yêu cầu **mọi biến URL mà schema dùng** (`DATABASE_URL`, `DIRECT_URL`, và `SHADOW_DATABASE_URL` cho `migrate dev/diff/reset`) được **cấp tường minh** — không có lối quay về `.env` |
| Phân loại đích | Chỉ cho: localhost/127.0.0.1 với tên CSDL thử (chứa `test`, `p0test`, `sandbox`, `scratch`…), hoặc project Supabase có trong `SAFE_PRISMA_ALLOWED_REFS` (staging đã xác nhận). **Luôn cấm** ref production (`xeetni…` + `PROD_PROJECT_REFS`), kể cả khi bị liệt kê vào allowlist. Từ chối khi đích không xác định, máy chủ từ xa chưa cho phép, CSDL cục bộ không nhận diện được (ví dụ `tracking_db`, `postgres`; trừ khi nêu rõ trong `SAFE_PRISMA_ALLOW_DATABASES`), hoặc `DATABASE_URL`/`DIRECT_URL` lệch đích |
| Không lộ thông tin xác thực | Chỉ in `postgresql://user:***@host:port/db` và 6 ký tự đầu của ref; test khẳng định mật khẩu và ref đầy đủ không xuất hiện trong đầu ra |
| Lệnh khác | `--check-only` (chỉ quyết định), `--audit-env` (phân loại URL trong `.env`, đã che), lệnh không chạm CSDL (`generate`, `validate`) đi qua; lệnh lạ bị từ chối |
| Test | `tests/db-safety.test.ts` — **18/18**: tái hiện sự cố (chỉ có `DATABASE_URL` ⇒ từ chối), production bị chặn ở mọi tổ hợp, shadow phải an toàn, thông tin xác thực không rò, các lệnh chạy qua tiến trình con (không chạm Prisma khi từ chối) |
| Không đụng | Container `tracking_db`; đường deploy production (`render.yaml` chạy `prisma migrate deploy` bằng biến của Render, cố ý **không** đi qua chốt này) |
| **Còn lại (chưa làm, cần chủ sở hữu)** | Chuyển thông tin xác thực production ra khỏi `.env` phát triển (dùng trình quản lý bí mật) và cân nhắc xoay mật khẩu CSDL production nếu `.env` từng được chia sẻ; thêm kiểm tra tương tự cho các script ghi dữ liệu trong `scripts/*.js` (ví dụ `reset_passwords.js`, `delete_user.js`) — chưa rà soát hết |

## 1. Pha 0 — Chốt quyết định (cổng)

| Việc | Đầu ra | Chặn |
|---|---|---|
| PO trả lời D-01…D-18 (`13` §9) và xác nhận AC ở `19` | Biên bản quyết định | Mọi pha có tham chiếu D-xx |
| Mở blocker staging §0.1 | Chạy lại P0 trên staging | Triển khai production |
| Đo **nền** (baseline) thời gian thao tác (`19` §3) trên giao diện hiện tại | Số liệu trước khi đổi | Chứng minh cải thiện |
| Commit sạch theo §0.2 | Lịch sử rõ ràng | Review |

Không có pha nào phụ thuộc D-xx được bắt đầu trước khi D-xx tương ứng được chốt.

## 2. Pha 1 — “Việc của tôi” và trạng thái bốn chiều (S/M, **không migration**)

> **Cập nhật hoàn thiện Pha 1 (lượt 2):** ngoài hộp việc, đã làm thêm — (1) **bốn chip độc lập trong danh sách** (thay nhãn gộp) và trong chi tiết; (2) **bỏ 4 thẻ KPI trùng** với hộp việc/bộ lọc (Chờ duyệt, Chờ thu/chi, Ứng chưa quyết toán, Nợ quá hạn); giữ mọi số liệu báo cáo (thu/chi ghi sổ, phải thu/phải trả, và **thêm** “Ứng chưa quyết toán · mọi kỳ”) trong khối “Số liệu tổng hợp”; các nút lọc nay hiển thị số đếm; (3) **thống nhất tên trạng thái**: “Bị trả lại” (thay “Cần bổ sung”), thanh toán theo chiều thu/chi (“Chưa chi”, “Đã thu một phần”…, “Chưa đến bước thanh toán” thay “Chưa ghi nhận tiền”); (4) **“Bước tiếp theo”** ở chi tiết, suy ra chỉ từ quy tắc hiện hành (`nextStep.ts`); (5) mỗi nhóm việc ghi **người/việc phụ trách tiếp theo** (dạng nhiệm vụ, không bịa tên người) và **thời điểm cập nhật** từ dữ liệu có sẵn; (6) bốn trạng thái giao diện: đang tải, rỗng, lỗi, **không có quyền**; (7) **nền tảng hướng dẫn tái sử dụng** `components/guide/` (nội dung theo vai trò, “chỉ tự mở một lần” lưu trong `localStorage`, nút “Hướng dẫn” mở lại bất cứ lúc nào, danh mục lỗi có cách khắc phục); (8) sửa thông báo `requireOtherActor` (bỏ “hoặc IT”).
>
> **Kiểm chứng giao diện thật (trình duyệt, tài khoản ACCOUNTANT):** hướng dẫn tự mở đúng một lần, tải lại không mở lại, nút mở lại được; danh sách có bốn chip; chi tiết có “Bước tiếp theo”; hạ vai trò trong DB ⇒ hộp việc hiện trạng thái không có quyền; mô phỏng rỗng/lỗi 503/đang tải hiển thị đúng. **axe-core (WCAG 2.0/2.1 A+AA + best-practice): 0 vi phạm** ở tổng quan + hộp việc + hướng dẫn, chi tiết hồ sơ, chi tiết + hướng dẫn. Trong lúc đo, axe tìm ra và đã sửa: `<main>` lồng nhau (nay là vùng `region`), tiêu đề cột rỗng, tương phản nhãn số liệu (slate-500→400) và nhãn thanh điều hướng dưới (muted→secondary), và `maximumScale: 1` chặn phóng to trong `layout.tsx`.

> **Trạng thái (02/11/2026): ĐÃ TRIỂN KHAI ở phạm vi CHỈ ĐỌC; chưa commit.** Không đổi quy trình ghi/duyệt/thanh toán, không migration, không cờ cấu hình.
>
> | Đã làm | Chi tiết |
> |---|---|
> | `GET /api/v1/accounting/tasks` | `routes/accounting.ts`. Nhóm: Chờ duyệt, Điều chỉnh sổ chờ duyệt, Điều chỉnh lương chờ duyệt (chỉ SUPER_ADMIN) / đã gửi, Bị trả lại, Chờ ghi nhận thu/chi, Công nợ đến hạn/quá hạn, Tạm ứng cần giải trình, Sao kê chưa khớp, Bản nháp. Mỗi nhóm tối đa 5 dòng + tổng thật; tiền là chuỗi số nguyên; `Cache-Control: no-store`. Quyền duyệt hiển thị bám **quyền hiện hành** và nằm trong một hàm (`canApproveNow`) để D-02 thay sau. Nhóm phụ thuộc bảng có thể chưa tồn tại (điều chỉnh lương, sao kê) bị bỏ qua có log thay vì làm hỏng cả hộp việc |
> | Giao diện | `TaskInbox.tsx` (đặt trên cùng tab Tổng quan, chỉ gọi `GET /tasks`, mở màn hiện có), `FourStatusBar.tsx` (Hồ sơ · Thanh toán · Ghi sổ · Đối chiếu hồ sơ, ở đầu chi tiết hồ sơ). Thẻ KPI cũ **giữ nguyên bên dưới** để không đổi bố cục đột ngột; ẩn khi PO xác nhận. Dòng điều chỉnh lương hiển thị **không có nút** vì chưa có màn xử lý (Pha 5) |
> | Kiểm chứng | `tests/accounting-tasks-http.test.ts` **9/9** trên Express thật + PostgreSQL 15: 401/403 (IT, EMPLOYEE), loại hồ sơ của chính mình khỏi “Chờ duyệt”, cách ly tổ chức, giới hạn 5 dòng với tổng thật, **không ghi dòng nào vào bất kỳ bảng nào (kể cả audit)**, làm mới quyền. `web-admin/tests/task-inbox-readonly.test.ts` (chỉ gọi `/tasks`, không có động từ ghi, không câu chữ sai sự thật). Kiểm tra trình duyệt thật bằng tài khoản ACCOUNTANT: 6 nhóm hiển thị đúng; mở hồ sơ từ hộp việc ⇒ 4 chip “Đã duyệt / Thanh toán một phần / Đã ghi nhận tiền / Chưa đối chiếu” |
> | Chưa làm của Pha 1 | Kiểm tra truy cập tự động (axe); test nội dung cấm trên toàn module; số đo thời gian nền (cần giao thức ở `19` §3); ẩn thẻ KPI; chip bốn chiều ở danh sách (mới ở chi tiết) |

**Mục tiêu:** người dùng biết phải làm gì tiếp theo; bỏ nhầm lẫn “Đã duyệt = đã chi”.

| Hạng mục | Chi tiết |
|---|---|
| API | `GET /accounting/tasks` (đọc từ `AccountingEntry`, `AccountingMovement`, `AccountingBankTransaction`, `PayrollAdjustment`; quyền như `requireAccounting`; theo `14` §4) |
| Frontend | `TaskRow`, `FourStatusBar`, `NextActionBar`, `StatusChip` (`17` §2) ghép vào `AccountingWorkspace`; S01 làm trang đầu; **đổi nhãn** “Đã phát hành”→“Đã chốt công/Đã phát hành phiếu lương”, bỏ thẻ KPI khỏi màn đầu |
| Nội dung | Sửa các chữ gây hiểu nhầm (F18) theo bảng §2.2 của `17` |
| Test | Test HTTP trên PostgreSQL thật cho `/tasks` theo từng vai trò (IT/EMPLOYEE 403; ACCOUNTANT/SA đúng nhóm; cách ly tenant); test nội dung cấm (“đồng bộ ngân hàng”…) |
| Rollback | Ẩn route mới; giữ màn cũ |
| Rủi ro | Hiệu năng truy vấn tổng hợp → chỉ mục sẵn có + giới hạn 5 dòng/nhóm |
| Phụ thuộc | Không D-xx (chỉ đọc) |

## 3. Pha 2 — Nhập liệu thông minh, ít sai (M, migration thêm bảng)

| Hạng mục | Chi tiết |
|---|---|
| Migration (thêm bảng) | `AccountingParty(id, organizationId, name, taxCode?, defaultDueDays?, isActive)`, `AccountingCategory(id, organizationId, name, kind?)`, unique `(organizationId, lower(name))`; **không** ép dữ liệu cũ, `party`/`category` văn bản giữ nguyên (tương thích) |
| API | `GET/POST /accounting/parties`, `/categories` (có tìm kiếm); `GET /accounting/entries/duplicate-check?party&amount&date` (cảnh báo trùng ±3 ngày, không chặn) |
| Wizard S03 | 4 bước, tự lưu nháp 30 giây (`PUT /entries/:id` CÓ), “Nhân bản hồ sơ” (`POST /entries/:id/duplicate`, MỚI, chỉ sao nội dung) |
| Bắt buộc `version` (A-MỚI-1) | Thay đổi **đồng thời** server + client: server trả 400 `VERSION_REQUIRED` khi thiếu; client luôn gửi; **không** triển khai server trước client |
| Sửa F13 | Giữ UUID thao tác khi mở lại hộp thoại; nút “Kiểm tra trạng thái” |
| Test | Real-PG: trùng tên đối tác không phân biệt hoa/thường; `version` thiếu/lệch; duplicate-check; HTTP đủ vai trò; kiểm thử giao diện thủ công theo `19` |
| Rollback | Cột/bảng mới vô hại nếu bỏ; tắt cờ tính năng wizard |
| Phụ thuộc | D-16 |

## 4. Pha 3 — Phân tách nhiệm vụ và quyền sở hữu (L, migration thêm cột)

| Hạng mục | Chi tiết |
|---|---|
| Trạng thái CHECKED | `status` là String ⇒ thêm giá trị; migration thêm `checkedBy`, `checkedAt` (nullable) trên `AccountingEntry`; `workflow.transition` thêm `CHECK` (≠ người lập); cấu hình bắt buộc theo tổ chức (D-03) |
| Hạn mức duyệt | Bảng `AccountingApprovalPolicy(organizationId, kind, role, maxAmount)` (D-02); `APPROVE` kiểm tra |
| Ownership nhân viên | Cột `AccountingEntry.requesterId` (nullable); API `GET /me/finance/requests` + wizard rút gọn; **không** mở `/accounting` cho EMPLOYEE (D-04) |
| Quyết toán ứng có duyệt | Trạng thái `PENDING_APPROVAL` cho `AccountingSettlement` (D-12) |
| Chứng từ gắn bản ghi | `AccountingDocument.targetType/targetId` (nullable; dữ liệu cũ giữ nguyên = gắn hồ sơ) |
| Ủy quyền bảo trì IT | `MaintenanceGrant(id, organizationId, grantedTo, grantedBy, scope, expiresAt, revokedAt)` + middleware kiểm tra; **grant không mở hành động tài chính** (D-08) |
| Test | Real-PG + HTTP: ma trận quyền mới theo `14` §3; không ai tự duyệt; CHECK/APPROVE đồng thời; hết hạn grant; EMPLOYEE chỉ thấy hồ sơ của mình (IDOR) |
| Rollback | Cột nullable: bỏ qua; tắt cờ cấu hình về quy trình cũ (không CHECK) |
| Phụ thuộc | D-01, D-02, D-03, D-04, D-08, D-12 |

## 5. Pha 4 — Ngân hàng và Đối soát (L, migration)

| Hạng mục | Chi tiết |
|---|---|
| Danh mục tài khoản | `AccountingBankAccount(id, organizationId, name, number, holder, kind, openingBalance?)`; cột `accountId` nullable trên `AccountingMovement`, `AccountingBankTransaction` (D-09) |
| API | `GET /bank/:id/candidates`; `POST /bank/:id/record` (một transaction pay+match, idempotent theo `bankTransactionId`; **mọi guard của `pay`**) (D-15); `POST /bank/:id/unmatch` (lý do, lịch sử); `POST /bank/import?dryRun=1` |
| Trạng thái đối soát | `UNMATCHED/MATCHED/DISCREPANCY` suy ra (không cột mới) |
| Hoàn tiền/thất bại | Loại hồ sơ REFUND hoặc mã lý do điều chỉnh theo D-11 |
| UI | S07 bàn làm việc đối soát |
| Test | Real-PG, hai kết nối: ghi nhận từ sao kê song song không tạo hai Movement; unmatch + re-match; sai tài khoản bị chặn; import dry-run khớp import thật |
| Rollback | Tắt `/record`, `/unmatch` bằng cờ; dữ liệu cũ không đổi |
| Phụ thuộc | D-09, D-11, D-14, D-15 |

## 6. Pha 5 — Payroll hoàn chỉnh (M/L)

| Hạng mục | Chi tiết |
|---|---|
| Bốn chip trên kỳ/phiếu (S09) | Chỉ đọc: kết hợp `PayrollSlip`, `PayrollAdjustment`, `AccountingEntry(payrollSlipId)` |
| UI điều chỉnh (S10) | Dùng API **đã có** (đã kiểm chứng) |
| Công bố cho nhân viên (D-06) | Migration thêm `publishedToEmployeeAt/By` trên `PayrollAdjustment`; `POST /admin/payroll/adjustments/:id/publish` (SA); API nhân viên trả bản tóm tắt **chỉ** khi đã công bố |
| Bổ sung/thu hồi (D-05) | Cột `AccountingEntry.payrollAdjustmentId` (nullable) + luồng theo quyết định; **không** sửa hồ sơ PAYROLL đã duyệt |
| Duyệt kỳ trước khi phát hành (D-02) | Trạng thái “Chờ duyệt phát hành” ở kỳ; SA duyệt |
| Không đổi | Công thức lương, `calculateAutoSalaryItems`, quy tắc công chuẩn |
| Test | Real-PG + HTTP: nhân viên không thấy điều chỉnh chưa công bố; sau công bố thấy bản tóm tắt đúng; bổ sung tạo đúng một hồ sơ liên kết, không đụng phiếu gốc |
| Phụ thuộc | D-02, D-05, D-06 |

## 7. Pha 6 — Hướng dẫn và thực hành (M)

| Hạng mục | Chi tiết |
|---|---|
| Registry nội dung | Chuyển 14 bài hiện có sang `content/guides/*` + schema CI (`16` §3.1) |
| Tiến độ | Bảng `UserGuideProgress` + `GET/PUT /guide/progress` |
| UI | Chuyến tham quan theo vai trò, tooltip thuật ngữ, ngăn trợ giúp, danh mục lỗi (`errorCatalog.ts`), `requestId` trong mọi lỗi |
| Chế độ thực hành | `Organization.kind='PRACTICE'`, `seedPractice(orgId)`, token thực hành, dải cảnh báo (D-18) |
| Test | Không nội dung cấm; tour tối đa một lần; cách ly tenant của thực hành (test tự động); axe/kiểm tra truy cập |
| Phụ thuộc | D-18; chính sách đo lường |

## 8. Pha 7 — Khóa kỳ và báo cáo (L, **BLOCKED**)

Chỉ bắt đầu khi D-09, D-10, D-17 chốt: `AccountingPeriod`, số dư theo tài khoản, snapshot báo cáo, điều chỉnh kỳ cũ có duyệt. Không thiết kế/hứa số dư ngân hàng khi chưa có nguồn bằng chứng.

## 9. Thứ tự và phụ thuộc

```
Pha 0 ──► Pha 1 ──► Pha 2 ──► Pha 3 ──► Pha 4 ──► Pha 5 ──► Pha 7
                       └───────────────────────────► Pha 6 (song song từ Pha 2)
```
Pha 1 và Pha 6 (phần nội dung/từ điển) có thể bắt đầu sớm vì không đổi quy tắc nghiệp vụ.

## 10. Chất lượng bắt buộc cho **mọi** pha

1. Test thật: PostgreSQL (≥ 2 kết nối cho thao tác tiền) + HTTP đầu–cuối với JWT/phiên thật; mock chỉ cho logic thuần.
2. `tsc` hai app, build web-admin, test web-admin; ESLint khi môi trường sửa được.
3. Migration: kiểm tra “áp lên schema trước ⇒ không lệch” như đã làm; không chạy `migrate deploy` toàn chuỗi cho tới khi chuỗi migration lịch sử được dựng lại đúng (F20).
4. Mỗi thao tác ghi tiền: audit cùng transaction + idempotency + test đua.
5. Triển khai theo cờ tính năng theo tổ chức; có kế hoạch rollback ghi rõ; backup trước migration.
6. Không thao tác production, không seed/migration thật nếu chưa có phê duyệt riêng.

## 11. Rủi ro tổng

| Rủi ro | Giảm thiểu |
|---|---|
| Đổi quy trình làm kế toán cũ bối rối | Cờ theo tổ chức; chế độ thực hành; không xóa màn cũ tới khi xác nhận |
| `version` bắt buộc làm hỏng client cũ (di động/phiên bản cũ) | Triển khai server+client cùng lúc; giai đoạn “cảnh báo” trước “bắt buộc” |
| Danh mục đối tác làm lệch dữ liệu cũ | Không ép; gợi ý hợp nhất, không tự hợp nhất |
| Phạm vi nở ra (sổ cái, báo cáo thuế) | Giữ D-17: nội bộ trước |
| Chế độ thực hành trong cùng DB | D-18 + test cô lập; hoặc môi trường demo riêng |
| Khoảng trống blocker staging | §0.1; không tuyên bố an toàn production khi chưa chạy staging |


## Pha 2 — Financial Workflow UX (trạng thái 2026-11-02)

**Đã làm xong (vertical slice: Frontend → Validation → API → DB → Authz → Tests):**
- Form lập hồ sơ thành 4 bước (Loại và đối tượng → Số tiền và ngày → Ghi chú và chứng từ → Kiểm tra và lưu nháp); chỉ hỏi trường cần cho từng loại; quay lại không mất dữ liệu; trang xem lại có nút “Sửa” từng mục; lời hướng dẫn ngắn ở mỗi bước; thông báo lỗi nói cách sửa; số tiền tự thêm dấu chấm.
- Danh mục đối tượng dùng chung theo tổ chức (D-16): `AccountingParty`, tìm không phân biệt hoa/thường/dấu/mã số thuế, chặn trùng (unique index, an toàn khi tạo đồng thời), gợi ý “thêm vào danh mục” cho tên đã gõ tay trên hồ sơ cũ (không tự sửa dữ liệu cũ), “Không có đối tượng” chỉ cho Thu/Chi. Đổi tên đối tượng không sửa tên in trên hồ sơ cũ.
- Cảnh báo nhập trùng (cùng đối tượng + số tiền, ±3 ngày) ở bước xem lại — chỉ cảnh báo, không chặn.
- Gợi ý nhóm thu/chi từ lịch sử tổ chức (không tự đặt hạng mục kế toán).
- Lưu nháp cục bộ theo người dùng, khôi phục sau khi đóng/tải lại (chỉ khi người dùng đồng ý).
- Khóa phiên bản (optimistic concurrency) bắt buộc ở sửa/gửi/duyệt/đối chiếu/thanh toán/quyết toán: thiếu → 400 `VERSION_REQUIRED`; lệch → 409 `STALE_VERSION` nêu ai sửa, lúc nào, và “chưa được ghi”.
- Không đổi công thức kế toán/lương; duyệt vẫn không ghi tiền; thanh toán từng phần, idempotency, audit, tách tenant giữ nguyên.

**Migration:** `20261102120000_accounting_parties` (additive: bảng `AccountingParty`, cột `AccountingEntry.partyId` nullable, 3 index, RLS bật). Chưa chạy trên môi trường thật.

**Chưa làm / cần quyết định:** thực thi D-01..D-04 (cấu hình tổ chức, trạng thái CHECKED, cổng duyệt SUPER_ADMIN), gộp đối tượng trùng, bắt buộc đối tượng theo loại, cổng nhân viên (Pha 3) — xem mục 12 tài liệu 20.

**Kiểm thử Pha 2:** 17 test HTTP thật trên PostgreSQL (đối tượng, trùng, tenant, RBAC, audit, version, đua ghi 15 vòng), 13 test web (validate, body, lưu nháp, a11y tĩnh, luồng), 3 bộ PGlite kế toán, db-safety 23, build Next.js. Ghi chú môi trường: trên Windows dùng `127.0.0.1` thay `localhost` cho DB Docker (kết nối đầu ~2s vượt maxWait 2s của Prisma gây P2028 giả).
