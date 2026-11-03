# 14 — Đặc tả UX theo vai trò

Ngày 02/11/2026. Đặc tả; chưa sửa code cho phần này. **(CÓ)** = đã có trong source; **(MỚI)** = đề xuất cần PO duyệt (D-xx ở `13` §9). Chính sách vai trò lấy từ yêu cầu của PO (Phần B) và từ P0 đã kiểm chứng (`12`).

## 1. Nguyên tắc UX chung (áp dụng cho mọi vai trò)

1. **Task-based:** màn đầu tiên là *việc cần làm của tôi*, không phải bảng KPI. Mỗi việc là một dòng: *đối tượng · số tiền · lý do cần xử lý · người phụ trách · hạn · nút hành động duy nhất*.
2. **Một hành động tiếp theo rõ ràng** trên mọi hồ sơ (“Bước tiếp theo: Chờ SUPER_ADMIN duyệt”). Nếu người xem **không** phải người phụ trách, nút bị thay bằng dòng nói *ai* đang chờ.
3. **Quyền thực thi ở backend; giao diện chỉ phản chiếu.** Không có nút “bị vô hiệu” để lừa người dùng: hành động không được phép **ẩn**; nếu cần giải thích thì hiện dòng chữ “Chỉ SUPER_ADMIN duyệt được” thay vì nút mờ.
4. **Bốn trạng thái tách biệt** (`15` §1) luôn hiển thị bằng chip riêng.
5. **Ngôn ngữ nghiệp vụ**, không thuật ngữ kỹ thuật: dùng “Ghi nhận khoản chi” thay “PAYMENT”, “Phiên bản đã đổi” thay “version”; UUID, hash không bao giờ hiển thị.
6. **Không thông tin giả:** không dùng chữ “đồng bộ ngân hàng”, “kết nối ACB”, “tự động”; sao kê gọi là **“Sao kê do bạn nhập”**.
7. **Hiển thị tiền thống nhất:** `1.234.567 ₫`, căn phải, số tabular; không nhập dấu phân cách bằng tay (ô nhập tự định dạng, server nhận chuỗi số nguyên như hiện nay — CÓ).
8. **Không khóa người dùng bằng hướng dẫn:** hướng dẫn mở lại bất kỳ lúc nào từ nút “Trợ giúp” (`16`).

## 2. Vai trò và quyền (chính sách đã chốt + điểm chờ D-xx)

| Vai trò | Được | Không được |
|---|---|---|
| **SUPER_ADMIN** | Toàn quyền nghiệp vụ và quản trị trong tổ chức; duyệt tài chính và lương; quản lý người dùng/vai trò **kể cả IT** (CÓ, P0); xem toàn bộ nhật ký tài chính (CÓ, P0) | Tự duyệt hồ sơ do chính mình lập (CÓ); sửa chứng từ đã khóa/phiếu đã phát hành không qua điều chỉnh có lịch sử (CÓ, P0) |
| **ACCOUNTANT** | Lập, kiểm tra, ghi nhận tiền, quyết toán, nhập/ghép sao kê, lập điều chỉnh sổ và điều chỉnh lương, chuẩn bị/phát hành lương | Tự duyệt hồ sơ của mình (CÓ); duyệt điều chỉnh lương (CÓ); quản trị người dùng/vai trò; xem nhật ký tài chính (CÓ) |
| **IT** | Giám sát hệ thống, nhật ký kỹ thuật, quản lý tài khoản **không** thuộc SUPER_ADMIN/ACCOUNTANT/IT (CÓ, P0) | Duyệt, ghi tiền, hạch toán; xem dữ liệu lương nhạy cảm; xem nhật ký tài chính (CÓ, P0). **Bảo trì đặc biệt chỉ qua ủy quyền có thời hạn (MỚI, D-08)** |
| **EMPLOYEE** | Xem phiếu lương đã phát hành của mình (CÓ); **MỚI (D-04)**: lập và theo dõi *đề nghị tạm ứng / hoàn chi phí* của chính mình | Xem dữ liệu của người khác; xem module kế toán; xem điều chỉnh lương trước khi được công bố (CÓ — API nhân viên không trả dữ liệu điều chỉnh) |

Đăng nhập web-admin: ADMIN, IT, SUPER_ADMIN, **ACCOUNTANT** (đã sửa ở P0). EMPLOYEE đăng nhập bằng app di động; **MỚI (D-04)**: nếu EMPLOYEE cần theo dõi hồ sơ trên web, cần một “Cổng nhân viên” tách biệt (không dùng web-admin) — xem `18` Phase 3.

## 3. Ma trận hành động × endpoint × vai trò

Ký hiệu: ✔ được; ✘ bị 403; ◐ có điều kiện. “Hiện” = trạng thái thực tế đã kiểm chứng ở P0 (4 vai trò, JWT thật); “MỚI” = đề xuất.

| Hành động | Endpoint | Hiện | EMP | ACC | SA | IT |
|---|---|---|---|---|---|---|
| Xem tổng quan/danh sách/chi tiết/lịch sử | `GET /accounting/context, /summary, /entries, /entries/:id, /entries/:id/history` | CÓ | ✘ | ✔ | ✔ | ✘ |
| Hộp việc “Việc của tôi” | `GET /accounting/tasks` (MỚI) | MỚI | ◐ (chỉ việc của mình) | ✔ | ✔ | ✘ |
| Lập/sửa bản nháp | `POST /accounting/entries`, `PUT /entries/:id` | CÓ | ◐ (D-04) | ✔ | ✔ | ✘ |
| Gửi/hủy/khôi phục | `POST /entries/:id/transition` | CÓ | ◐ | ✔ (người lập) | ✔ (người lập) | ✘ |
| Kiểm tra (CHECK) | `POST /entries/:id/transition {action:CHECK}` | MỚI | ✘ | ✔ (≠ lập) | ✔ | ✘ |
| Duyệt/Trả lại | `POST /entries/:id/transition {APPROVE|REJECT}` | CÓ | ✘ | ◐ (CÓ; D-02 có thể thu hẹp) | ✔ (≠ lập) | ✘ |
| Ghi tiền | `POST /entries/:id/payments` | CÓ | ✘ | ✔ | ✔ | ✘ |
| Ghi nhận từ sao kê | `POST /accounting/bank/:id/record` | MỚI (D-15) | ✘ | ✔ | ✔ | ✘ |
| Quyết toán ứng | `POST /entries/:id/settlements` | CÓ | ✘ | ✔ | ✔ | ✘ |
| Đối chiếu hồ sơ | `POST /entries/:id/reconcile` | CÓ | ✘ | ✔ | ✔ | ✘ |
| Yêu cầu/duyệt điều chỉnh sổ | `POST /entries/:id/adjustments`, `/adjustment-decision` | CÓ | ✘ | ✔ (duyệt ≠ yêu cầu) | ✔ | ✘ |
| Nhập sao kê / ghép | `POST /accounting/bank/import`, `/bank/:id/match` | CÓ | ✘ | ✔ | ✔ | ✘ |
| Gợi ý ghép / bỏ ghép | `GET /bank/:id/candidates`, `POST /bank/:id/unmatch` | MỚI (D-14) | ✘ | ✔ | ✔ | ✘ |
| Danh mục đối tác/nhóm/tài khoản | `GET/POST /accounting/parties|categories|bank-accounts` | MỚI (D-09, D-16) | ✘ | ✔ | ✔ | ✘ |
| Lương: xem kỳ/phiếu | `GET /admin/payroll/periods, /periods/:id, /slips/:id` | CÓ | ✘ | ✔ | ✔ | ✘ |
| Lương: nhập công, hồ sơ lương, lập/sửa phiếu | `POST /admin/payroll/import-timesheet, /salary-profiles/*, /periods/:id/salary-slips*` | CÓ | ✘ | ✔ | ✔ | ✘ |
| Lương: tạo/xóa/thu hồi/mở lại kỳ | `POST|PUT|DELETE /admin/payroll/periods*, /revoke, /reopen` | CÓ | ✘ | ✘ | ✔ | ✘ |
| Lương: phát hành phiếu | `POST /periods/:id/publish-salary` | CÓ | ✘ | ✔ (D-02: SA duyệt kỳ trước) | ✔ | ✘ |
| Lương: lập điều chỉnh | `POST /admin/payroll/slips/:id/adjustments` | CÓ | ✘ | ✔ | ✔ | ✘ |
| Lương: duyệt/từ chối điều chỉnh | `POST /admin/payroll/adjustments/:id/approve|reject` | CÓ | ✘ | **✘ (403)** | ✔ (≠ lập) | ✘ |
| Lương: công bố điều chỉnh cho nhân viên | `POST /admin/payroll/adjustments/:id/publish` | MỚI (D-06) | ✘ | ✘ | ✔ | ✘ |
| Nhân viên xem phiếu của mình | `GET /payroll/my-salary-slips` | CÓ | ✔ | ✔ | ✔ | ✔ (của chính họ) |
| Nhật ký kỹ thuật | `GET /admin/audit-logs` | CÓ | ✘ | ✘ (403) | ✔ | ✔ (không có hàng tài chính) |
| Nhật ký tài chính + before/after | `GET /admin/audit-logs` (hành động `PAYROLL_*`, `SALARY_*`, `ACCOUNTING_*`) | CÓ | ✘ | ✘ | ✔ | ✘ |
| Quản lý tài khoản | `POST|PUT|DELETE /admin/accounts*` | CÓ | ✘ | ✘ | ✔ (kể cả IT) | ◐ (không đụng SA/ACC/IT) |
| Ủy quyền bảo trì IT | `POST /admin/maintenance-grants` (MỚI, D-08) | MỚI | ✘ | ✘ | ✔ | ✘ (chỉ nhận) |

Kiểm chứng “Hiện”: bảng gọi API thật theo 4 vai trò trong `12` §Trạng thái; thêm 11 test HTTP đầu–cuối cho điều chỉnh (`payroll-adjustments-http.test.ts`).

## 4. Trải nghiệm theo vai trò

### 4.1 ACCOUNTANT — “Việc của tôi” (màn đầu tiên)

Sắp xếp theo mức khẩn, mỗi nhóm có đếm và dòng việc:

| Nhóm việc | Điều kiện sinh việc | Nút | Nguồn dữ liệu |
|---|---|---|---|
| Hồ sơ cần kiểm tra | `status=SUBMITTED` (hoặc CHECKED chờ bổ sung) và tôi ≠ người lập | **Kiểm tra** | `AccountingEntry` |
| Hồ sơ bị trả lại | `status=REJECTED ∧ createdBy=tôi` | **Sửa và gửi lại** | |
| Khoản chờ ghi nhận chi/thu | `APPROVED ∧ remaining>0 ∧ (dueDate ≤ hôm nay+7 ∨ không có hạn)` | **Ghi nhận** | |
| Dòng sao kê chưa ghép | `BankTransaction.movementId IS NULL` | **Khớp** / **Ghi nhận từ sao kê** | |
| Ứng cần quyết toán | `ADVANCE ∧ còn giải trình>0` | **Quyết toán** | |
| Nợ đến hạn/quá hạn | `RECEIVABLE|PAYABLE ∧ remaining>0 ∧ dueDate ≤ hôm nay+7` | **Mở khoản nợ** | |
| Lương chờ xử lý | kỳ có `salaryStatus=PUBLISHED` nhưng chưa có hồ sơ PAYROLL cho một số phiếu; hoặc điều chỉnh lương của tôi đang PENDING | **Tạo đề nghị chi lương** / xem trạng thái | `PayrollSlip`, `PayrollAdjustment` |
| Việc nhanh | “Lập hồ sơ chi”, “Nhập sao kê”, “Công & Lương” | | |

Không có thẻ KPI nào ở màn đầu. Số liệu tổng hợp nằm ở “Báo cáo nội bộ” (tab riêng).

### 4.2 SUPER_ADMIN — “Chờ tôi duyệt”

| Nhóm | Điều kiện | Nội dung thẻ duyệt | Nút |
|---|---|---|---|
| Hồ sơ chờ duyệt | `SUBMITTED|CHECKED ∧ createdBy≠tôi` | Đối tượng, số tiền, chứng từ (xem trực tiếp), **danh sách kiểm tra tự động** (đủ chứng từ ✔/✘; số tiền so với trung bình đối tác; trùng ±3 ngày), người lập/kiểm tra | **Duyệt** / **Trả lại** (lý do bắt buộc) |
| Điều chỉnh lương chờ duyệt | `PayrollAdjustment.status=PENDING ∧ requestedBy≠tôi` | Phiếu gốc, từng dòng trước → sau, chênh lệch net, lý do | **Duyệt** / **Từ chối** (ghi chú bắt buộc) |
| Điều chỉnh sổ chờ duyệt | `AccountingAdjustment.status=SUBMITTED ∧ requestedBy≠tôi` | Dòng tiền gốc, lý do, tác động lên số còn lại | **Duyệt/Từ chối** |
| Kỳ lương chờ duyệt phát hành (D-02) | kỳ có phiếu nháp đủ điều kiện | Số nhân viên, tổng thực lãnh, cảnh báo | **Duyệt phát hành** |
| Yêu cầu bảo trì từ IT (D-08) | grant PENDING | Phạm vi, thời hạn | **Cấp/Từ chối** |
| Cảnh báo tổ chức | Chỉ một SUPER_ADMIN (không thể duyệt hồ sơ do mình lập) | Nhắc mời thêm SUPER_ADMIN | — |

Tổ chức chỉ có một SUPER_ADMIN: hồ sơ do chính họ lập **không có người duyệt** (đúng chính sách, D-07 chưa cho ủy quyền) ⇒ hiển thị rõ nguyên nhân và hướng dẫn nhờ ACCOUNTANT lập.

### 4.3 IT — “Sức khỏe hệ thống và hỗ trợ”

| Thành phần | Nội dung | Ghi chú |
|---|---|---|
| Menu | Bảng điều khiển, Hệ thống, Phiên đăng nhập, Nhật ký, Hướng dẫn, Thư viện ảnh; **không** có Kế toán; “Công & Lương” chỉ tab “Kiểm tra chấm công” (**đã kiểm chứng**: tab Lương bị ẩn) | CÓ |
| Màn chặn | `/accounting` hiện “Không có quyền truy cập” + câu giải thích IT không có quyền tài chính | CÓ (đã sửa câu chữ ở P0) |
| Nhật ký | Mọi hành động **trừ** `PAYROLL_*`, `SALARY_*`, `ACCOUNTING_*` (loại theo tiền tố — đã sửa sau khi test HTTP phát hiện hàng tự xem lương lọt) | CÓ |
| Bảo trì có ủy quyền | Nút “Yêu cầu quyền bảo trì” → chọn phạm vi (đọc nhật ký nghiệp vụ / chạy một tác vụ cụ thể), lý do, thời hạn ≤ 24 giờ → SUPER_ADMIN cấp → mọi thao tác trong thời hạn gắn `maintenanceGrantId` + audit; hết hạn tự thu hồi | **MỚI, D-08**: chưa có bảng `MaintenanceGrant`; **không tạo bypass tạm** |

IT **không bao giờ** có nút Duyệt/Ghi nhận/Hạch toán, kể cả khi có grant (grant chỉ mở đọc hoặc tác vụ kỹ thuật được liệt kê, không mở hành động tài chính).

### 4.4 EMPLOYEE (D-04)

- Hiện tại: chỉ phiếu lương đã phát hành của mình (CÓ). Điều chỉnh lương **không** hiện cho tới khi công bố (CÓ — không có dữ liệu điều chỉnh trong API của họ).
- Đề xuất “Cổng nhân viên” (MỚI): *Đề nghị của tôi* (tạm ứng, hoàn chi phí) với wizard rút gọn 3 bước, trạng thái bốn chiều dạng thu gọn (“Đã gửi → Kế toán đã kiểm tra → Đã duyệt → Đã chi”), lịch sử, nút Hủy khi còn DRAFT/SUBMITTED. Không thấy hồ sơ của người khác, không thấy sao kê/ngân hàng.

## 5. Điều hướng và route

| Vai trò | Menu chính (thứ tự) | Route chặn |
|---|---|---|
| ACCOUNTANT | Việc của tôi · Thu · Chi · Tạm ứng · Công nợ · Lương · Ngân hàng & Đối soát · Báo cáo · Trợ giúp | `/audit-log`, `/accounts`, `/sessions`, `/system-health` |
| SUPER_ADMIN | Chờ tôi duyệt · (toàn bộ menu ACCOUNTANT) · Nhật ký · Tài khoản & vai trò | — |
| IT | Hệ thống · Phiên · Nhật ký · Hướng dẫn | `/accounting`, tab Lương |
| EMPLOYEE | (Cổng nhân viên, ngoài web-admin) | web-admin (đăng nhập bị từ chối — CÓ) |

Mọi route kiểm tra **cả** ở client (`AuthGuard`, role từ token) **và** ở API (vai trò đọc từ DB mỗi yêu cầu, cache 30 giây, thu hồi ngay qua `invalidateAuthUserCache`) — đã kiểm chứng: hạ vai trò ⇒ API 403 với token cũ.

## 6. Làm mới quyền và phiên

| Tình huống | Hành vi chuẩn |
|---|---|
| Vai trò đổi khi đang đăng nhập | API 403 ngay (≤ 30 giây nếu sửa thẳng DB; ngay lập tức qua màn quản lý — CÓ); UI nhận 403 ⇒ hiện “Quyền của bạn đã thay đổi. Đăng nhập lại để cập nhật.” và nút **Đăng nhập lại** (MỚI: hiện chỉ lỗi chung) |
| Tài khoản bị khóa | 403 ACCOUNT_DISABLED ⇒ đăng xuất, thông báo rõ |
| Phiên bị thu hồi | 401 ⇒ về `/login` giữ lại đường dẫn quay lại |
| Menu lệch quyền sau đổi vai trò | Menu lấy từ token ⇒ giữ nguyên tới khi đăng nhập lại (đã ghi nhận ở P0); MỚI: gọi `GET /auth/me` khi mở lại tab để làm mới vai trò |

## 7. Lỗi quyền và thông báo (tiếng Việt, kèm cách xử lý)

| Mã/ngữ cảnh | Thông báo hiển thị | Gợi ý hành động |
|---|---|---|
| 403 `NOT_ALLOWED_ROLE` (Kế toán) | “Tài khoản vai trò {role} không có quyền thao tác tài chính.” | “Liên hệ SUPER_ADMIN nếu bạn cần quyền này.” |
| 403 `SELF_APPROVAL` | “Bạn là người lập hồ sơ này nên không thể tự duyệt.” | “Nhờ người khác duyệt.” |
| 403 `PAYROLL_FORBIDDEN` (duyệt điều chỉnh) | “Chỉ SUPER_ADMIN được duyệt điều chỉnh phiếu lương.” | “Gửi yêu cầu cho SUPER_ADMIN.” |
| 409 `PAYROLL_PUBLISHED_LOCKED` | “Phiếu lương đã phát hành, không sửa trực tiếp được.” | Nút **Tạo yêu cầu điều chỉnh** |
| 409 `STALE_VERSION` | “Hồ sơ vừa được {người} cập nhật lúc {giờ}.” | **Tải lại** (giữ nội dung đang nhập) |
| 400 `VERSION_REQUIRED` | (không hiển thị — lỗi lập trình giao diện) | Ghi log lỗi |

## 8. Tách nhiệm (segregation of duties) — quy tắc sản phẩm

| Quy tắc | Trạng thái |
|---|---|
| Người lập ≠ người duyệt | CÓ (Accounting, Payroll adjustment) |
| Người yêu cầu điều chỉnh ≠ người duyệt điều chỉnh | CÓ |
| Người kiểm tra ≠ người lập | MỚI (A-MỚI-3) |
| Người chi tiền ≠ người duyệt (hồ sơ chi) | **D-01 — chưa chốt** |
| Người đối soát ≠ người ghi tiền | **D-01/D-14 — chưa chốt** |
| IT không bao giờ nằm trong chuỗi duyệt/chi | CÓ (P0) |
| Mọi hành động tài chính ghi `AuditLog`/`AccountingHistory` cùng transaction | CÓ |

## 9. Tiêu chí chấp nhận liên quan (chi tiết ở `19`)

AC-ROLE-01…10: ma trận §3 được kiểm chứng bằng test HTTP với 4 vai trò (đã có 11 + tập bảng 8 endpoint; mở rộng cho endpoint MỚI); menu từng vai trò khớp §5; mọi 403 hiển thị đúng thông báo §7.
