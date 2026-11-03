# 04 — Audit vai trò và phân quyền

Ngày 02/11/2026. Đối chiếu **định hướng mới của người dùng** với source hiện có. Tài liệu `docs/accounting/SPEC.md` hiện cho IT thao tác tài chính; điều đó giải thích implementation nhưng không đáp ứng định hướng mới. Không sửa chính sách/code trong audit.

## Ma trận quyền thực tế

Trong bảng: **Có*** kèm điều kiện người lập/trạng thái/khác người duyệt. Tất cả scope dự kiến trong cùng tổ chức; ngoại lệ backend F02 ghi riêng.

| Hành động | SUPER_ADMIN | IT | ACCOUNTANT | EMPLOYEE/USER |
|---|---|---|---|---|
| Xem toàn module kế toán của org | Có | Có | Có | Không |
| Lập hồ sơ thu/chi/ứng/nợ/lương | Có | Có | Có | Không |
| Sửa/gửi/hủy/khôi phục nháp của mình | Có* | Có* | Có* | Không |
| Duyệt/trả lại hồ sơ người khác | Có* | Có* | Có* | Không |
| Tự duyệt hồ sơ | Không | Không | Không | Không |
| Ghi tiền/hoàn ứng/quyết toán | Có* | Có* | Có* | Không |
| Yêu cầu và duyệt điều chỉnh người khác | Có* | Có* | Có* | Không |
| Đối chiếu hồ sơ/import/ghép sao kê | Có | Có | Có | Không |
| Xem/sửa mức lương, import công, sửa khoản | Có | Có | Có | Không |
| Phát hành salary | Có | Có | Có | Không |
| Tạo kỳ Payroll thủ công | Có | Không | Không | Không |
| Tạo kỳ qua import công | Có | Có | Có | Không |
| Xóa kỳ/phiếu, revoke/reopen, publish bảng công | Có* | Không | Không | Không |
| Xem phiếu lương bản thân đã phát hành | Có | Có | Có | Có |
| Tạo tài khoản/cấp vai trò qua controller admin | Có | Không | Theo quyền hệ thống, controller vẫn chặn nếu không SUPER_ADMIN | Không mặc định |
| Reset/khóa tài khoản SUPER_ADMIN cùng org | Có* | **Có** | Không mặc định | Không |
| Quản lý tài khoản IT qua canManageAccountRole | **Bị chặn** | Có* | Bị chặn | Bị chặn |
| Xem AuditLog Payroll qua `/admin/audit-logs` | **Không do whitelist** | Có, còn bộ lọc riêng DEV | Không | Không |
| Xem AccountingHistory của org | Có | Có | Có | Không |

Không tự suy luận quyền của role tùy biến, ADMIN hoặc MANAGER từ tên gọi: router Accounting chặn cả ADMIN/MANAGER; quyền admin tài khoản ngoài controller role guard còn phụ thuộc RolePermission.

## Đối chiếu định hướng sản phẩm

### SUPER_ADMIN

- **Phù hợp:** có mọi chức năng nghiệp vụ Accounting trong org; không được sửa trực tiếp hồ sơ APPROVED bằng `edit`; điều chỉnh dòng tiền có lịch sử và duyệt người khác. Quản trị Payroll đặc biệt chỉ SUPER_ADMIN.
- **Sai lệch:** không quản lý được tài khoản IT qua `canManageAccountRole`; không xem đầy đủ audit Payroll hoặc actor IT qua màn Nhật ký chung. Vai trò IT thực tế có vị trí quyền cao hơn trong một số chức năng, trái mục tiêu kiểm soát toàn bộ của SUPER_ADMIN.
- **Cần xác nhận:** định hướng “toàn quyền phê duyệt” có cho tự duyệt không? Source hiện cấm, đây là kiểm soát nên giữ đến khi PO quyết định rõ. Không coi việc không tự duyệt là lỗi cần bỏ.
- **Phạm vi:** “toàn bộ” hiện nghĩa là toàn tổ chức, không phải tự truy cập các tenant khác. Không đề xuất bỏ tenant boundary.

### IT

- **Sai lệch P0/F01:** `ACCOUNTING_ROLES` và guard Accounting cấp cả đọc và ghi; IT có thể approve, ghi PAYMENT, settle, reconcile, import/match bank, quyết định đảo do người khác yêu cầu. Không cần grant bảo trì hoặc phiếu ủy quyền.
- `AuthorizationService.hasPermission` trả true cho IT ở mọi permission; `resolveScope` cấp toàn org. `accountAuthority.ts:3` trả true cho IT quản lý target role bất kỳ; controller resetPassword và updateAccountStatus sử dụng hàm đó. IT có thể tác động tài khoản người phê duyệt.
- Payroll cũng cho IT import/chỉnh mức lương/chỉnh khoản/phát hành salary. Không chỉ là quyền xem chẩn đoán.
- Có audit trong nhiều đường nhưng không có đầy đủ cơ chế người ủy quyền, ticket/phạm vi/thời hạn, before-image phục hồi và quy trình thu hồi quyền bảo trì. Không thể coi log đơn thuần là “đã có ủy quyền và khôi phục”.

### ACCOUNTANT

- **Phù hợp:** có nghiệp vụ kế toán và chuẩn bị lương; không mặc nhiên là quản trị người dùng/hệ thống; không xóa/revoke/reopen kỳ Payroll.
- **Sai lệch:** “theo quyền được giao” chưa được triển khai đến mức hành động. Mọi ACCOUNTANT được xem tài chính/lương toàn org và duyệt hồ sơ của người khác, không có tách accountant nhập liệu, thủ quỹ, người duyệt, người đối soát hoặc mức tiền.
- Quy trình hai người chỉ tách **creator/requester** và **approver**, không tách approver khỏi người ghi tiền hoặc người đối soát. Cần PO/kế toán xác nhận mức phân tách cần thiết.

### EMPLOYEE

- **Phù hợp:** API phiếu bản thân lọc userId+org và điều kiện phát hành; Accounting trả 403, không chỉ ẩn nút.
- **Thiếu P1/F12:** chưa có hồ sơ ứng/hoàn phí tự lập hoặc theo dõi của chính nhân viên. `party` là text, không phải quan hệ người đề nghị nên chưa thể dùng ownership chính xác để cấp quyền.
- Không nên cấp toàn module Accounting cho EMPLOYEE để lấp khoảng trống; cần xác định loại hồ sơ và phần dữ liệu họ được xem.

## Backend và frontend

| Lớp | Bằng chứng | Nhận xét |
|---|---|---|
| JWT/session | `middleware/auth.ts`, `authorization.ts`, `authSession.ts`; `routes/index.ts:73` | Có xác thực và load trạng thái từ DB. Không kết luận API kế toán đang public |
| Role runtime | `authorization.ts` gán role từ `rbacRole.name` nếu có | UI lấy role từ token (`web-admin/src/lib/auth.ts`); thay quyền có thể làm UI và server khác tạm thời |
| Accounting role | `rules.ts:1`, `routes/accounting.ts:18` | Một allowlist bao trùm mọi endpoint, không có requirePermission theo hành động |
| Accounting scope | `workflow.entry:30`, các GET và bank match | Có organizationId server; đối chiếu đúng điểm mạnh, không gán nhầm lỗi Payroll cho toàn module |
| Payroll scope | `PayrollService.assignSalaryFile:2586` | Khi client có slipId, update thẳng theo id; không validate org/period/fileKey. Lỗi F02 |
| Payroll admin | `routes/payroll.ts` requirePayrollOrAccountant/requirePayrollAdmin | A cho chuẩn bị/phát salary, S cho thao tác đặc biệt. Comment cũ “chỉ SUPER_ADMIN” không mô tả đúng mọi route |
| Navigation | `Sidebar.tsx:17`, `AccountingWorkspace.tsx:160`, `auth.ts:50` | UI cũng mở cho IT; không phải lỗi chỉ backend hoặc chỉ ẩn/hiện menu |
| Account admin | `routes/admin.ts`, `accounts.controller.ts`, `utils/accountAuthority.ts` | Một số chức năng chỉ SUPER_ADMIN nhưng reset/khóa bị IT vượt tầng quyền |
| Audit access | `controllers/audit.ts:243` | SUPER_ADMIN whitelist không gồm PAYROLL_*, và loại actor IT; AccountingHistory là kênh riêng |

## Ma trận đích đề nghị để PO phê duyệt

Đây là **đề xuất**, chưa triển khai và chưa tự coi là đặc tả được duyệt.

| Năng lực | SUPER_ADMIN | IT | ACCOUNTANT | EMPLOYEE |
|---|---|---|---|---|
| Quản trị người dùng/quyền | Có | Chỉ bảo trì được ủy quyền cụ thể | Không | Không |
| Xem tài chính | Toàn org | Theo scope giám sát được cấp, dữ liệu nhạy cảm theo nhu cầu | Theo scope nghiệp vụ | Hồ sơ mình được phép |
| Lập/ghi tiền/quyết toán/đối soát | Có, tuân thủ quy trình | Không mặc định | Quyền hành động và hạn mức được giao | Chỉ tạo/theo dõi hồ sơ được phép |
| Phê duyệt nghiệp vụ | Có, giữ dấu vết | Không | Chỉ khi có quyền duyệt rõ ràng | Không |
| Sửa chứng từ ghi sổ | Quy trình điều chỉnh | Chỉ can thiệp kỹ thuật được ủy quyền, có phục hồi | Quy trình điều chỉnh theo quyền | Không |
| Nhật ký tài chính | Đầy đủ trong org | Theo nhiệm vụ giám sát | Theo quyền kiểm tra | Lịch sử hồ sơ bản thân được phép |

Trước triển khai cần chốt: ai cấp ủy quyền IT, thời hạn và bằng chứng; người duyệt ACCOUNTANT có được tự ghi tiền sau duyệt không; ai giữ quyền mở kỳ; quyền xem lương có tách khỏi thu/chi không; quy trình vận hành khi chỉ có một người lập/người duyệt.
