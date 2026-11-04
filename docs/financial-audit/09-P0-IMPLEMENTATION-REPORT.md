# 09 — Báo cáo triển khai P0

> **Đã được cập nhật bởi [`12-P0-COMPLETION-AND-VERIFICATION.md`](12-P0-COMPLETION-AND-VERIFICATION.md).** Các mục sau trong tài liệu này không còn đúng: quy trình điều chỉnh sau phát hành *đã được triển khai* (F03); kiểm tra file tồn tại trong storage *đã được thêm* (F02); audit cho tạo/sửa/xóa kỳ, upsert/xóa phiếu, nhập công, hồ sơ lương *đã chuyển sang cùng transaction* (F06); SUPER_ADMIN *quản lý được tài khoản IT*; `ACCOUNTANT` nay *đăng nhập được web-admin*.

Ngày 02/11/2026. Nhánh làm việc: `fix/financial-p0` (tạo từ `feat/shift-lifecycle`, **chưa commit, chưa push, chưa merge, chưa deploy**). Danh sách P0 lấy từ `05-RISKS-AND-GAPS.md` mục P0: **F01–F06** (6 phát hiện). Các nhãn P0-A…P0-F trong yêu cầu ánh xạ 1–1: A=F02, B=F01, C=F03, D=F04, E=F06 (audit), F=F06 (quyền xem), và F05 (tổng tiền lệch khoản mục) là phát hiện thật thứ sáu có trong audit nhưng không có nhóm riêng trong prompt; đã xử lý đầy đủ.

> Lưu ý working tree: trước khi bắt đầu đã có ~314 file thay đổi chưa commit của người dùng (cùng các chỉnh sửa giao diện trước đó). Không file nào bị reset/ghi đè; các bản vá P0 nằm xen với thay đổi cũ trong cùng file (ví dụ `PayrollService.ts`, `controllers/payroll.ts`). Khi commit nên dùng `git add -p`.

## Tóm tắt

| P0 | Nguyên nhân gốc | Giải pháp | Trạng thái |
|---|---|---|---|
| F01 IT có quyền tài chính | `ACCOUNTING_ROLES` gồm `IT`; một allowlist dùng chung cho Accounting và Payroll; `canManageAccountRole` cho IT quản lý mọi role | Bỏ IT khỏi `ACCOUNTING_ROLES`; IT không quản lý được SUPER_ADMIN/ACCOUNTANT/IT; UI đồng bộ | **Đã sửa, có test** |
| F02 Gán file không kiểm tra tenant/kỳ | `assignSalaryFile` update theo `slipId` không scope; `fileKey` do client gửi | Slip phải cùng org **và** cùng kỳ; nhân viên phải cùng org; `fileKey` phải bắt đầu `<org>/<kỳ>/`, cấm `..`, `//`, `\`; chặn phiếu đã phát hành; khóa dòng + audit | **Đã sửa, có test** |
| F03 Sửa phiếu đã phát hành | Các đường ghi chỉ xét `status` bảng công, không xét `salaryStatus` | Chặn ở override/reset/save/assign/replace/upload ghép tự động/xóa phiếu/upsert/xóa kỳ/nhập công; trả 409 `PAYROLL_PUBLISHED_LOCKED`; ghi nhận lần thử bị từ chối | **Đã sửa phần chặn**; quy trình điều chỉnh sau phát hành **chưa có** (cần quyết định nghiệp vụ) |
| F04 Cập nhật không nguyên tử | Đọc snapshot → update item → tính tổng từ snapshot → update slip, không chung transaction/khóa | Một transaction: `SELECT … FOR UPDATE` slip → ghi item → đọc lại item → tính tổng BigInt → ghi slip → audit | **Đã sửa; chưa kiểm chứng trên PostgreSQL thật** |
| F05 Tổng tiền lệch khoản mục | Server ưu tiên số client gửi, chỉ cảnh báo | Có khoản mục: tổng do server tính, số client chỉ sinh cảnh báo. Không khoản mục: net = công thức nhóm. Chặn số âm/không hợp lệ/vượt 999.999.999.999. Phát hành từ chối phiếu có tổng lệch khoản mục | **Đã sửa, có test** |
| F06 Audit và quyền xem | `logAuditEvent` fire-and-forget; whitelist SUPER_ADMIN thiếu `PAYROLL_*`, IT bị loại | Audit ghi **trong cùng transaction** cho 10 đường ghi tiền; SUPER_ADMIN thấy `PAYROLL_*` (kể cả actor IT) kèm before/after; IT không thấy `PAYROLL_*` | **Đã sửa phần trọng yếu**; một số đường ghi phụ còn best-effort (xem “Rủi ro còn lại”) |

## F01 — Quyền IT

- **Nguyên nhân:** `services/accounting/rules.ts` `ACCOUNTING_ROLES = [ACCOUNTANT, SUPER_ADMIN, IT]` được dùng bởi `requireAccounting` và `requirePayrollOrAccountant`; `utils/accountAuthority.ts` cho IT quản lý mọi role (reset mật khẩu/khóa tài khoản người duyệt).
- **Đã sửa:** `rules.ts` (bỏ IT), `routes/accounting.ts` và `routes/payroll.ts` (thông báo lỗi), `utils/accountAuthority.ts` (`canManageAccountRole`: IT chỉ quản lý các role không phải SUPER_ADMIN/ACCOUNTANT/IT; quy tắc cũ “không ai quản lý IT qua form quản trị” giữ nguyên).
- **Frontend:** `lib/auth.ts` (`canViewPayroll`, `canPreparePayroll`), `AccountingWorkspace.tsx`, `LucianSideRail.tsx`, `LucianCommandPalette.tsx`, `Sidebar.tsx`, `payrollGuideContent.json` (bỏ IT khỏi 2 hướng dẫn lương). Backend vẫn là điểm thực thi; UI chỉ phản chiếu.
- **Không đổi:** `AuthorizationService.hasPermission` vẫn cho IT qua cổng permission **phi tài chính** (`leave.approve`, `attendance.exempt.manage`…); không có permission tài chính nào dùng cổng này (đã grep).
- **Tác động:** IT không còn xem/ghi Kế toán và Lương. Không có tầng “IT chỉ xem tài chính”: bỏ hẳn, vì F06 yêu cầu IT không thấy dữ liệu lương nhạy cảm mặc định.

## F02 — Gán file lương

`PayrollService.assignSalaryFile` viết lại trong một transaction: kiểm tra kỳ thuộc org → slip thuộc org **và** kỳ → (nhánh userId) nhân viên active cùng org → khóa dòng → kiểm tra chưa phát hành → update → audit. Phản hồi dùng `serializeSlip` (sửa luôn lỗi BigInt của F13 cho hai endpoint này). Mime giới hạn pdf/jpeg/png/webp. Alias route dùng cùng handler nên được bảo vệ chung.
**Chưa làm:** kiểm tra file tồn tại thật trong storage (không có helper “exists”; ràng buộc prefix org/kỳ ngăn trỏ sang tenant khác).

## F03 — Bất biến sau phát hành

Điểm chặn dùng chung `assertSlipNotPublished` / kiểm tra `period.salaryStatus`: `overridePayrollItem`, `resetPayrollItemOverride`, `saveSalarySlip`, `assignSalaryFile`, `replaceSalarySlipFile` (kiểm tra lại **dưới khóa**, vì upload chạy trước), `uploadSalaryFiles` (file khớp slip đã phát hành chuyển sang “chưa ghép”, không ghi đè), `deleteSlip`, `upsertSlip`, `deletePeriod`, `importTimesheet`. Lỗi `PayrollLockedError` → controller trả **409** + `code`. `payrollFailure` ghi `PAYROLL_CHANGE_REJECTED` (best-effort) cho mỗi lần thử.
**Quyết định cần PO/kế toán:** quy trình điều chỉnh sau phát hành (lý do, người duyệt, tham chiếu chứng từ gốc, liên kết khoản đã trả) **chưa được xây**; hiện chỉ chặn và báo lỗi rõ. Không tự tạo quy tắc thu hồi lương khi chưa xác nhận.

## F04 — Nguyên tử và đồng thời

`overridePayrollItem`/`resetPayrollItemOverride`: một transaction, khóa `PayrollSlip` `FOR UPDATE` (cùng mẫu đã dùng ở `publishSalaryPeriod`), đọc lại toàn bộ item **sau khi giữ khóa** rồi mới tính tổng bằng BigInt. Retry cùng yêu cầu idempotent (tổng tính lại từ item, không cộng dồn). `saveSalarySlip` khóa dòng slip trước khi đọc/xóa/tạo item. Số tiền: `toMoney` chấp nhận số nguyên không âm ≤ 999.999.999.999, từ chối âm/NaN/Infinity/không an toàn (trước đây `Math.max(0, …)` âm thầm đổi số âm thành 0). Công thức lương **không đổi**.

## F05 — Tổng tiền

Xem bảng trên. **Quy tắc nghiệp vụ được chọn (cần xác nhận):** server là nguồn chuẩn; chênh lệch với số client chỉ là cảnh báo (`warnings`, giữ nguyên hình dạng API). Nếu kế toán muốn “từ chối thay vì cảnh báo” hoặc “số file Excel là chuẩn”, đó là quyết định riêng. `publishSalaryPeriod` từ chối phát hành khi có phiếu có khoản mục mà tổng lưu ≠ tổng khoản mục (bắt dữ liệu cũ hỏng) — thông báo yêu cầu lưu lại phiếu.

## F06 — Audit và quyền xem

- **Mới:** `utils/payrollAudit.ts` (`writePayrollAuditInTx`, `PAYROLL_AUDIT_ACTIONS`). Ghi qua client transaction: lỗi audit **làm hỏng thay đổi nghiệp vụ**. Metadata gồm role tại thời điểm thực hiện, result, reason, before, after (BigInt dạng chuỗi chính xác), đi qua `sanitizeAuditMetadata` (loại khóa nhạy cảm, giới hạn 2 KB). `organizationId`, `actorUserId`, `resourceType/Id`, `action`, `timestamp`, `ipAddress` là cột sẵn có.
- **Transactional audit cho:** override, reset, lưu phiếu, gán file, thay file, ghép file tự động, phát hành lương, phát hành/thu hồi/mở lại bảng công. Log fire-and-forget trùng ở controller đã gỡ.
- **`controllers/audit.ts`:** SUPER_ADMIN thấy mọi `PAYROLL_*` kể cả actor là IT, kèm metadata before/after (chỉ cho action payroll); IT không thấy `PAYROLL_*` (mặc định và khi lọc trực tiếp); ADMIN vẫn không thấy.

## Tệp thay đổi (P0)

Backend: `services/PayrollService.ts`, `controllers/payroll.ts`, `controllers/audit.ts`, `utils/payrollAudit.ts` (mới), `utils/accountAuthority.ts`, `services/accounting/rules.ts`, `routes/accounting.ts`, `routes/payroll.ts`, `package.json` (script `test:financial-p0`).
Frontend: `lib/auth.ts`, `components/accounting/AccountingWorkspace.tsx`, `components/navigation/LucianSideRail.tsx`, `components/navigation/LucianCommandPalette.tsx`, `components/Sidebar.tsx`, `components/payroll/payrollGuideContent.json`, `package.json`.
Tài liệu: `docs/accounting/SPEC.md` (cập nhật ma trận quyền).
Test mới: `api-server/tests/payroll-p0-hardening.test.ts`, `api-server/tests/financial-rbac-p0.test.ts`, `api-server/tests/helpers/fakePayrollDb.ts`, `web-admin/tests/financial-role-gating.test.ts`.
Test sửa (do chính sách đổi): `accounting.test.cjs`, `accounting-fixture.cjs`, `accounting-payroll-authority.test.cjs`, `account-security-regression.test.ts`, `payroll-publication-notification.test.ts` (thêm 2 test audit trong transaction).

## Ảnh hưởng đến chức năng cũ

- IT không còn dùng Kế toán/Lương (chủ đích). Chủ sở hữu kỹ thuật cần dùng tài khoản SUPER_ADMIN/ACCOUNTANT nếu phải thao tác nghiệp vụ.
- Lưu phiếu lương: tổng tiền do server tính khi có khoản mục (trước đây có thể là số client). Phản hồi vẫn có `warnings`.
- Override khoản âm: trước đây về 0 âm thầm, nay trả lỗi.
- API gán/thay file trả JSON (trước đây có thể lỗi BigInt sau khi đã ghi).
- Mã lỗi mới 409 `PAYROLL_PUBLISHED_LOCKED` cho thao tác lên dữ liệu đã phát hành (client cũ vẫn đọc được trường `error`).
- Thanh toán một phần, idempotency, khóa dòng Accounting, công thức lương: **không đổi** (suite Accounting trên PostgreSQL nhúng vẫn pass).
