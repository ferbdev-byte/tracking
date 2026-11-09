# 20 — Bảng quyết định nhóm 1: D-01 → D-04

> **⚠ ĐÃ THAY THẾ (2026-11-02):** Product Owner xác nhận kế toán được giao tiền và quyền tài khoản, thu/chi KHÔNG cần duyệt từng giao dịch. Các phần về phê duyệt nhiều cấp (D-01, D-02, D-03, luồng kiểm tra → duyệt → người chi) trong tài liệu này chỉ còn giá trị lịch sử cho thu/chi; vẫn áp dụng cho Payroll. Xem `22-CORRECTED-OPERATING-MODEL-RECONCILIATION-FIRST.md`.

Ngày 02/11/2026. Đây là **đề xuất để Product Owner (PO) quyết định**, không phải quyết định đã chốt. Các quyết định D-xx lấy từ `13` §9. Không có dòng code nghiệp vụ nào được thay đổi dựa trên tài liệu này; phần triển khai song song duy nhất là Pha 1 **chỉ đọc** (xem §7).

## 0. Cách đọc

| Nhãn | Nghĩa |
|---|---|
| **Đề xuất chốt** | Suy ra chắc chắn từ nguyên tắc đã thống nhất (không cần PO chọn phương án). Vẫn ghi lại để có biên bản |
| **Cần Product Owner phê duyệt** | Là chính sách kiểm soát nội bộ/nghiệp vụ; có khuyến nghị nhưng PO phải chọn |
| **CÓ** (trong mã) | Đã đọc và xác minh trong source hiện tại |

Nguyên tắc đã thống nhất, dùng làm căn cứ suy luận: **(N1)** SUPER_ADMIN toàn quyền quản trị và phê duyệt; **(N2)** IT chỉ giám sát/hỗ trợ, không tham gia nghiệp vụ tài chính; **(N3)** kế toán thao tác đơn giản, hạn chế nhập trùng; **(N4)** nhân viên mới có hướng dẫn ngay trong hệ thống; **(N5)** phê duyệt ≠ đã thanh toán; **(N6)** không tự sửa dữ liệu đã ghi sổ/phát hành; **(N7)** không tự sáng tạo quy tắc kế toán và chính sách lương; **(N8)** người lập hồ sơ không tự phê duyệt hồ sơ của mình.

### 0.1 Thứ tự theo mức ảnh hưởng đến triển khai

Xếp theo số pha/quyết định khác bị chặn (đếm từ `13` §9 và `18`):

| Thứ tự | Quyết định | Chặn | Nhóm |
|---|---|---|---|
| 1 | **D-02** Ai duyệt, hạn mức | D-01, D-03, D-07, D-05, D-12; Pha 3, Pha 5 | **1** |
| 2 | **D-04** Nhân viên lập hồ sơ | D-03, D-12, D-16 (người nhận); Pha 3 (cổng nhân viên) | **1** |
| 3 | **D-03** Bước “Kế toán kiểm tra” | D-02, D-04; Pha 3, trạng thái `CHECKED` | **1** |
| 4 | **D-01** Tách người duyệt và người chi | D-14, D-15; Pha 3, Pha 4 | **1** |
| 5 | D-12 Quyết toán tạm ứng | Pha 3 | 2 |
| 6 | D-05, D-06 Điều chỉnh lương đã trả; công bố cho nhân viên | Pha 5 | 2 |
| 7 | D-07, D-08 Ủy quyền duyệt; ủy quyền bảo trì IT | Pha 3 | 2 |
| 8 | D-16 Danh mục đối tác | Pha 2 | 3 |
| 9 | D-09, D-11, D-14, D-15 Ngân hàng/đối soát/hoàn tiền | Pha 4 | 3 |
| 10 | D-10, D-17, D-18 Khóa kỳ, báo cáo, chế độ thực hành | Pha 6, 7 | 4 |
| — | D-13 Tổng lương do server tính | — | **Đề xuất chốt** (đã áp dụng: giữ cảnh báo, server là nguồn chuẩn, khớp N7 và “backend là nguồn chuẩn”) |

Thứ tự **trình bày** dưới đây ưu tiên D-01 → D-04 theo yêu cầu, nhưng thứ tự **quyết** hợp lý là D-02 → D-04 → D-03 → D-01 (vì D-01/D-03 phụ thuộc D-02/D-04). Chỉ sau khi nhóm 1 được chốt mới trình bày nhóm 2.

---

## D-01 — Tách người duyệt và người ghi nhận chi tiền

### 1. Vấn đề nghiệp vụ thực tế
Hiện nay `workflow.pay` chỉ yêu cầu hồ sơ ở trạng thái APPROVED và người gọi thuộc nhóm kế toán; **không** kiểm tra ai là người ghi nhận (CÓ). Vì vậy cùng một người có thể lập → (người khác duyệt) → ghi nhận chi, hoặc **duyệt rồi tự ghi nhận chi** chính hồ sơ mình vừa duyệt. Phê duyệt mà không tách người chi là điểm yếu kiểm soát nội bộ kinh điển: người có quyền cho phép chi cũng là người xác nhận tiền đã chi.

Tách bạch cần xét: *chi tiền* (EXPENSE, PAYABLE, giải ngân ADVANCE, PAYROLL) khác *thu tiền* (INCOME, RECEIVABLE) — thu thường không cần ràng buộc tương tự.

### 2. Phương án
| | Nội dung |
|---|---|
| **A — Giữ hiện trạng** | Không ràng buộc người ghi nhận |
| **B — Người chi ≠ người duyệt** (chỉ với hồ sơ chi) | Người ghi nhận chi **khác** người đã duyệt hồ sơ; người lập có thể là người ghi nhận. Thu tiền: không ràng buộc |
| **C — Ba vai tách biệt** | Người lập ≠ người duyệt ≠ người ghi nhận (chi); người đối soát ≠ người ghi nhận |

### 3. Ưu, nhược, rủi ro
| | Ưu | Nhược | Rủi ro |
|---|---|---|---|
| A | Không đổi quy trình | Người duyệt tự chi được; khó chứng minh kiểm soát khi bị kiểm tra | Gian lận nội bộ không có rào cản thủ tục |
| B | Chặn điểm yếu chính; vẫn chạy được với tổ chức nhỏ (1 SUPER_ADMIN + 1 kế toán: kế toán lập và chi, SUPER_ADMIN duyệt) | SUPER_ADMIN không tự chi khoản mình duyệt, nên nếu kế toán vắng thì khoản chờ chi bị kẹt | Kẹt vận hành khi thiếu kế toán; cần D-07 (người thay thế) |
| C | Kiểm soát chặt nhất | Cần ≥ 3 người cho mỗi khoản; với tổ chức 2 người **không chạy được** | Người dùng tìm cách lách (dùng chung tài khoản) — rủi ro lớn hơn lợi ích ở tổ chức nhỏ |

### 4. Khuyến nghị — **Cần Product Owner phê duyệt** (có khuyến nghị)
**Phương án B**, triển khai thành **cấu hình theo tổ chức** `paymentSeparation ∈ {OFF, PAYEE_NOT_APPROVER, STRICT}`: mặc định `OFF` (= A) cho tổ chức hiện có để **không đổi quy trình âm thầm**; PO bật `PAYEE_NOT_APPROVER` khi chốt; `STRICT` (= C) dành cho tổ chức lớn. Hai thành phần **Đề xuất chốt** (không cần chọn): (a) IT không bao giờ ghi nhận chi/thu (N2, đã áp dụng); (b) người lập không tự duyệt (N8, đã áp dụng).

### 5. Tác động
| Lớp | Thay đổi |
|---|---|
| Backend | `workflow.pay` (và `settle` loại CASH_RETURN nếu PO muốn): đọc `approvedBy`; nếu cấu hình bật và `approvedBy = actor.id` ⇒ 403 `PAYER_IS_APPROVER`. Một hàm `canRecordPayment(entry, actor, settings)` dùng chung cho `/tasks`, danh sách và `pay` (một nguồn sự thật) |
| Database | Bảng cấu hình theo tổ chức `AccountingSettings(organizationId PK, paymentSeparation, approvalMode, checkMode, updatedBy, updatedAt)` (migration **thêm bảng**; không đổi dữ liệu cũ). Không cần cột mới trên `AccountingEntry` (`approvedBy` đã có) |
| Frontend | Nút “Ghi nhận” ẩn cho người đã duyệt khi bật, kèm dòng “Bạn đã duyệt hồ sơ này nên người khác sẽ ghi nhận chi”; “Việc của tôi” không liệt kê khoản đó cho người duyệt; màn cấu hình (SUPER_ADMIN) có audit |
| Phân quyền | Không thêm vai trò; SUPER_ADMIN và ACCOUNTANT đều bị ràng buộc như nhau; IT không liên quan |

### 6. Ngoại lệ phải xử lý
1. Chỉ có **một** người đủ điều kiện ghi nhận (kế toán duy nhất vắng/nghỉ): khoản kẹt ⇒ cần D-07 hoặc cho phép SUPER_ADMIN thứ hai; **không** tự thêm “ngoại lệ khẩn cấp” mà PO chưa duyệt.
2. Ghi nhận chi từng phần bởi nhiều người: mỗi lần ghi nhận đều phải thỏa quy tắc.
3. Người duyệt bị hạ vai trò/xóa sau khi duyệt: `approvedBy` giữ nguyên làm căn cứ, không cho “thừa kế” quyền.
4. Hồ sơ PAYROLL: người duyệt hồ sơ chi lương ≠ người ghi nhận chi lương (áp dụng như chi khác).
5. “Ghi nhận từ sao kê” (D-15) và đối soát (D-14) phải áp dụng **cùng** quy tắc, không tạo đường tắt.
6. Điều chỉnh/đảo sổ vẫn theo quy tắc hiện có (người yêu cầu ≠ người duyệt).

### 7. Phụ thuộc
Bị chi phối bởi **D-02** (ai duyệt), **D-07** (người thay thế khi vắng). Quyết định này là điều kiện của **D-14/D-15** (đối soát, ghi nhận từ sao kê).

---

## D-02 — Ai có quyền phê duyệt và theo hạn mức nào

### 1. Vấn đề nghiệp vụ thực tế
Mã hiện tại cho **mọi người thuộc nhóm kế toán** (ACCOUNTANT, SUPER_ADMIN) duyệt hồ sơ của **người khác** (CÓ: `requireOtherActor`, không có cấp duyệt hay hạn mức). Trong khi quy trình chi bạn định nghĩa là “… → Kế toán kiểm tra → **Super Admin duyệt** → …”, và “SUPER_ADMIN có toàn quyền phê duyệt”. Nghĩa là hiện trạng cho kế toán quyền duyệt **rộng hơn** chính sách mong muốn.

### 2. Phương án
| | Nội dung |
|---|---|
| **A — Giữ hiện trạng** | ACCOUNTANT và SUPER_ADMIN đều duyệt hồ sơ của người khác |
| **B — Chỉ SUPER_ADMIN duyệt** | Mọi hồ sơ tài chính và lương do SUPER_ADMIN duyệt; kế toán chỉ lập/kiểm tra/ghi nhận |
| **C — Hạn mức** | SUPER_ADMIN duyệt mọi hồ sơ; ACCOUNTANT chỉ duyệt hồ sơ **dưới ngưỡng** do tổ chức cấu hình theo loại; PAYROLL, ADVANCE và điều chỉnh lương **luôn** do SUPER_ADMIN |

### 3. Ưu, nhược, rủi ro
| | Ưu | Nhược | Rủi ro |
|---|---|---|---|
| A | Không đổi gì; không nghẽn | Trái chính sách “SUPER_ADMIN duyệt”; kế toán A duyệt hồ sơ kế toán B không cần chủ sở hữu | Kiểm soát yếu; khó giải trình |
| B | Đơn giản, đúng chính sách; dễ giải thích | **Nút cổ chai**: mọi khoản nhỏ đều chờ SUPER_ADMIN; tổ chức một SUPER_ADMIN không thể duyệt hồ sơ do chính mình lập | Backlog; người dùng lách bằng cách nhờ người khác lập tên mình |
| C | Cân bằng kiểm soát và tốc độ; mở rộng thương mại (cấu hình theo tổ chức) | Cần PO/kế toán trưởng **đưa ra con số ngưỡng** (hệ thống không được tự đặt, N7); phức tạp hơn | Cấu hình sai ngưỡng; chia nhỏ hồ sơ để né ngưỡng (cần cảnh báo “cùng đối tượng, cùng ngày”) |

### 4. Khuyến nghị
- **Đề xuất chốt** (suy ra từ N1, N2, N8): SUPER_ADMIN có thể duyệt mọi loại hồ sơ **trừ hồ sơ do chính mình lập**; IT **không bao giờ** duyệt; điều chỉnh lương **chỉ SUPER_ADMIN** duyệt (đã áp dụng).
- **Cần Product Owner phê duyệt:** quyền duyệt của ACCOUNTANT. Khuyến nghị **C**, vận hành bằng cấu hình `approvalMode ∈ {LEGACY, SUPER_ADMIN_ONLY, THRESHOLD}`: mặc định `LEGACY` (= A) cho tổ chức hiện có để không đổi âm thầm; PO chọn `SUPER_ADMIN_ONLY` (= B) hoặc `THRESHOLD` (= C) và **nhập ngưỡng**. Trong chế độ C, PAYROLL, ADVANCE, REFUND và điều chỉnh sổ **không** có ngưỡng cho kế toán.

### 5. Tác động
| Lớp | Thay đổi |
|---|---|
| Backend | Hàm duy nhất `canApprove(entry, actor, settings)` (vai trò, hạn mức, người lập) dùng ở `workflow.transition` (APPROVE/REJECT) **và** ở hộp việc/danh sách (`canApprove` trả về cho giao diện). Lỗi: 403 `NOT_ALLOWED_ROLE`, 403 `OVER_APPROVAL_LIMIT`, 403 `SELF_APPROVAL` (đã có dưới dạng thông điệp) |
| Database | `AccountingSettings.approvalMode` (D-01); bảng `AccountingApprovalPolicy(organizationId, kind, role, maxAmount)` (chỉ dùng khi `THRESHOLD`), unique `(organizationId, kind, role)` |
| Frontend | Nút Duyệt chỉ hiện cho người được phép; thẻ “Chờ tôi duyệt” cho SUPER_ADMIN; màn cấu hình (SUPER_ADMIN) có xác nhận và audit; nếu tổ chức chỉ có một SUPER_ADMIN ⇒ cảnh báo “bạn không thể duyệt hồ sơ do chính mình lập” |
| Phân quyền | ACCOUNTANT: ở `SUPER_ADMIN_ONLY` mất quyền duyệt (thu hẹp có chủ đích, bật theo cấu hình); IT/EMPLOYEE không đổi |

### 6. Ngoại lệ phải xử lý
1. Tổ chức chỉ có **một** SUPER_ADMIN và chính họ lập hồ sơ ⇒ không ai duyệt được (đúng chính sách); cần thông báo và hướng dẫn (ACCOUNTANT lập, hoặc thêm SUPER_ADMIN).
2. SUPER_ADMIN vắng ⇒ khoản chờ; ủy quyền duyệt là **D-07** (hiện chưa cho phép).
3. Biên ngưỡng: `amount = maxAmount` được hay không (đề xuất: ≤ ngưỡng được duyệt); đơn vị VND nguyên.
4. Né ngưỡng bằng cách tách nhỏ: cảnh báo (không chặn) khi cùng đối tượng + ngày vượt ngưỡng tổng.
5. Đổi cấu hình khi đang có hồ sơ SUBMITTED: hồ sơ giữ nguyên trạng, quy tắc mới áp dụng cho lần duyệt kế tiếp; ghi audit người đổi.
6. Hồ sơ PAYROLL: người duyệt hồ sơ chi lương luôn là SUPER_ADMIN trong mọi chế độ khác `LEGACY` (**cần PO xác nhận riêng**).
7. Duyệt điều chỉnh sổ (đảo): hiện “người khác người yêu cầu” (CÓ); trong `SUPER_ADMIN_ONLY` cần SUPER_ADMIN (xác nhận cùng PO).

### 7. Phụ thuộc
Quyết định này chặn **D-01, D-03, D-07, D-12, D-05** và Pha 3/5. Quyết D-02 **trước**.

---

## D-03 — Bước “Kế toán kiểm tra” (trạng thái CHECKED)

### 1. Vấn đề nghiệp vụ thực tế
Quy trình chi bạn mô tả có bước **Kế toán kiểm tra** tách khỏi **Super Admin duyệt**. Mã hiện tại không có bước đó: `SUBMITTED → APPROVED` (CÓ). “Kiểm tra” ở đây là kiểm tra tính đầy đủ (chứng từ, số tiền, đối tượng, khoản mục) **trước** khi người có thẩm quyền duyệt, giúp SUPER_ADMIN không phải soát chi tiết từng hồ sơ.

### 2. Phương án
| | Nội dung |
|---|---|
| **A — Không thêm trạng thái** | “Kiểm tra” là việc của người duyệt (hiện trạng) |
| **B — Bắt buộc cho mọi hồ sơ chi** | Mọi hồ sơ phải qua `CHECKED` do người **khác người lập** |
| **C — Bắt buộc khi người lập không phải kế toán** (nhân viên lập); khi **kế toán** lập, việc lập đã gồm kiểm tra (ghi nhận “tự kiểm” trong lịch sử); tổ chức có thể bật **STRICT** (luôn cần kế toán thứ hai) |

### 3. Ưu, nhược, rủi ro
| | Ưu | Nhược | Rủi ro |
|---|---|---|---|
| A | Không đổi | SUPER_ADMIN gánh toàn bộ việc soát; hồ sơ nhân viên chưa được kế toán xem trước | Duyệt nhầm hồ sơ thiếu |
| B | Kiểm soát chặt | Tổ chức **một kế toán**: hồ sơ do kế toán đó lập **không ai kiểm tra được** ⇒ kẹt | Người dùng lách; backlog |
| C | Khớp luồng PO (nhân viên → kế toán → SUPER_ADMIN); không kẹt ở tổ chức nhỏ; mở rộng được bằng STRICT | Có hai đường đi (cần giải thích rõ trên giao diện) | “Tự kiểm” có thể bị lạm dụng ⇒ phải hiện rõ trong lịch sử/danh sách |

### 4. Khuyến nghị
- **Đề xuất chốt:** luồng chi **có** bước kiểm tra (suy ra từ luồng PO định nghĩa) và hồ sơ do **nhân viên** lập **bắt buộc** được kế toán kiểm tra trước khi tới SUPER_ADMIN.
- **Cần Product Owner phê duyệt:** cách xử lý hồ sơ do **kế toán** lập. Khuyến nghị **C** (mặc định “tự kiểm” có ghi nhận), cấu hình `checkMode ∈ {OFF, EMPLOYEE_ONLY, ALWAYS_OTHER_ACCOUNTANT}`; mặc định `OFF` cho tổ chức hiện có (không đổi), PO bật `EMPLOYEE_ONLY` (= C) khi chốt.

### 5. Tác động
| Lớp | Thay đổi |
|---|---|
| Backend | Thêm hành động `CHECK` vào `workflow.transition`: `SUBMITTED → CHECKED` (người kiểm tra ≠ người lập, vai trò ACCOUNTANT/SUPER_ADMIN theo D-02); `APPROVE` yêu cầu `CHECKED` khi `requiresCheck`; `REJECT` được từ cả `SUBMITTED` và `CHECKED` (lý do bắt buộc). `requiresCheck` tính **lúc SUBMIT** từ vai trò người lập và `checkMode`, lưu để không đổi giữa chừng. `version` tăng như các bước khác; lịch sử ghi người/giờ/danh sách đã kiểm |
| Database | `AccountingEntry`: thêm cột nullable `checkedBy`, `checkedAt`, `requiresCheck` (migration **thêm cột**); `status` là cột chuỗi nên **không cần đổi enum**. Dữ liệu cũ không bị ảnh hưởng (`requiresCheck` rỗng = không yêu cầu) |
| Frontend | Nhóm việc “Cần kiểm tra”; màn kiểm tra có **danh sách kiểm** (đủ chứng từ, số tiền khớp chứng từ, đối tượng đúng, không trùng) — mỗi mục tick được ghi vào lịch sử; nút **Kiểm tra** / **Trả lại**; chip hồ sơ có nhãn “Đã kiểm tra, chờ duyệt”; hướng dẫn lần đầu (`16` §4.2) |
| Phân quyền | ACCOUNTANT/SUPER_ADMIN kiểm tra (≠ người lập); EMPLOYEE/IT không; người kiểm tra **không** bắt buộc khác người duyệt (khuyến nghị — nếu PO muốn, đó là ràng buộc bổ sung tương tự D-01) |

### 6. Ngoại lệ phải xử lý
1. Chỉnh sửa sau khi đã `CHECKED`: chỉ được sửa ở `DRAFT/REJECTED`; trả lại ⇒ phải kiểm tra lại (kết quả kiểm cũ bị vô hiệu).
2. Người kiểm tra bị xóa/hạ quyền sau khi kiểm: giữ `checkedBy` làm lịch sử; không ảnh hưởng hiệu lực.
3. Người kiểm tra cũng là SUPER_ADMIN và sau đó duyệt: cho phép trừ khi PO yêu cầu 3 người (nêu thành lựa chọn).
4. Hồ sơ PAYROLL: nguồn từ phiếu đã phát hành; “kiểm tra” = đối chiếu số tiền với phiếu (đã có kiểm tra tự động nguồn thay đổi — CÓ).
5. Tổ chức chỉ có một kế toán và `ALWAYS_OTHER_ACCOUNTANT`: hồ sơ do kế toán đó lập kẹt ⇒ cảnh báo khi bật cấu hình.
6. Hồ sơ cũ đang ở `SUBMITTED` khi bật `checkMode`: giữ nguyên đường đi cũ (không buộc kiểm tra hồi tố).

### 7. Phụ thuộc
Phụ thuộc **D-02** (ai duyệt sau kiểm) và **D-04** (hồ sơ nhân viên). Chặn trạng thái `CHECKED` và nhóm việc “Cần kiểm tra” ở Pha 3. **Không** chặn Pha 1 (read-only).

---

## D-04 — Nhân viên được lập loại hồ sơ nào

### 1. Vấn đề nghiệp vụ thực tế
Nhân viên hiện **không** lập hay theo dõi hồ sơ nào: module Kế toán trả 403 cho EMPLOYEE (CÓ, đã kiểm chứng). Họ nhờ kế toán lập rồi hỏi “hồ sơ của tôi tới đâu”. Chính sách yêu cầu “Nhân viên: tạo và theo dõi hồ sơ **được phép**”. `AccountingEntry.party` là chuỗi tự do nên chưa có quan hệ “người đề nghị” (F12).

### 2. Phương án
| | Nội dung |
|---|---|
| **A — Không** | Giữ hiện trạng |
| **B — Hai loại tối thiểu** | **Đề nghị tạm ứng** (ADVANCE, nhận ứng = chính họ) và **đề nghị hoàn chi phí** (EXPENSE, người nhận = chính họ); chỉ xem hồ sơ **của mình** |
| **C — Mở rộng** | B + đề nghị chi cho phòng ban/mua sắm (người nhận là nhà cung cấp) và quản lý phòng ban xem hồ sơ của nhân viên mình quản lý |

### 3. Ưu, nhược, rủi ro
| | Ưu | Nhược | Rủi ro |
|---|---|---|---|
| A | Không rủi ro bảo mật mới | Giữ nhập tay trùng, kế toán nhập hộ; nhân viên không tự tra cứu | Sai sót chuyển tiếp thông tin |
| B | Giảm việc nhập hộ; phạm vi nhỏ, dễ kiểm soát (người nhận = người đề nghị) | Chưa phủ mua sắm | Lộ dữ liệu nếu kiểm tra sở hữu sai ⇒ phải test IDOR kỹ |
| C | Phủ nhiều tình huống | Cần định nghĩa quyền quản lý, hạn mức, người nhận bên ngoài; phức tạp | Mở rộng quyền ngoài ý muốn |

### 4. Khuyến nghị
- **Đề xuất chốt** (suy ra từ N2, N7, “nhân viên chỉ xem khi được công bố”): nhân viên **chỉ** thấy và thao tác trên hồ sơ **do chính mình lập** (`requesterId = mình`); **không** truy cập module Kế toán, sao kê, danh mục đối tác, hồ sơ của người khác; không có quyền duyệt/ghi nhận.
- **Cần Product Owner phê duyệt:** (1) loại hồ sơ — khuyến nghị **B**; (2) **kênh giao diện**: ứng dụng di động (nhân viên đã dùng, có camera chụp chứng từ) hay “Cổng nhân viên” web — khuyến nghị API dùng chung trước, giao diện đầu tiên trên **di động**; (3) có **hạn mức/ điều kiện** cho tạm ứng mới khi ứng cũ chưa quyết toán hay không (hệ thống **không** tự đặt quy tắc này, N7).

### 5. Tác động
| Lớp | Thay đổi |
|---|---|
| Backend | Router mới `/api/v1/me/finance/requests` (GET danh sách/chi tiết của mình, POST tạo, PUT sửa bản nháp, POST gửi/hủy/**rút lại**), **tách** khỏi `/accounting`; mọi truy vấn lọc `requesterId = actor.id` **và** `organizationId`; `kind` do server ép ∈ {ADVANCE, EXPENSE} (bỏ qua giá trị client); danh sách trường bị khóa (người nhận = người đề nghị); chứng từ tải lên qua route riêng kiểm tra sở hữu. Dùng lại `workflow.create/edit/transition` với `createdBy = requesterId`. Rate limit theo người dùng |
| Database | `AccountingEntry.requesterId` nullable, khóa ngoại `User`, chỉ mục `(organizationId, requesterId)` (migration **thêm cột**; hồ sơ cũ = rỗng ⇒ không hiện cho nhân viên) |
| Frontend | Danh sách “Đề nghị của tôi”; wizard 3 bước (nội dung+số tiền · chứng từ · gửi); chuỗi trạng thái 4 mốc “Đã gửi → Kế toán đã kiểm tra → Đã duyệt → Đã chi”; lý do khi bị trả lại; nút Hủy/Rút lại; hướng dẫn lần đầu bằng tiếng Việt ngay trong màn |
| Phân quyền | Vai trò EMPLOYEE/USER được vào `/me/finance` (chỉ dữ liệu của mình); ACCOUNTANT/SUPER_ADMIN **không** dùng cổng này để duyệt; IT không có đường vào; web-admin vẫn từ chối đăng nhập EMPLOYEE (CÓ) |

### 6. Ngoại lệ phải xử lý
1. **Nghỉ việc/khóa tài khoản khi còn ứng chưa quyết toán**: không được xóa hồ sơ; chuyển thành công nợ phải thu từ nhân viên — **cách xử lý cần PO (liên quan D-12)**, tạm thời chỉ cảnh báo cho kế toán.
2. **Rút lại** hồ sơ đã gửi nhưng chưa kiểm tra: hiện chỉ DRAFT/REJECTED mới hủy được (CÓ) ⇒ cần hành động mới `WITHDRAW` (SUBMITTED → DRAFT, chỉ khi chưa `CHECKED`) — **cần PO xác nhận**.
3. Nhân viên đồng thời là ACCOUNTANT: dùng module Kế toán, không qua cổng nhân viên; hồ sơ do họ lập theo quy tắc kế toán.
4. Lập trùng (cùng số tiền, cùng ngày): cảnh báo, không chặn.
5. Sửa thông tin sau khi bị trả lại: được sửa và gửi lại (CÓ).
6. Chứng từ chụp từ điện thoại: giới hạn dung lượng/định dạng và kiểm tra chữ ký tệp như hiện có.
7. Người nhận ≠ người đề nghị (nhờ người khác nhận tiền): **không hỗ trợ** ở phương án B.
8. Dữ liệu cũ: hồ sơ trước migration không gắn `requesterId` ⇒ nhân viên không thấy (không suy đoán ngược từ chuỗi `party`).

### 7. Phụ thuộc
Phụ thuộc **D-03** (hồ sơ nhân viên **bắt buộc** qua kiểm tra), **D-12** (quyết toán/hoàn ứng của nhân viên), **D-16** (người nhận là tài khoản người dùng chứ không phải chuỗi). Chặn cổng nhân viên (Pha 3).

---

## 8. Quan hệ giữa bốn quyết định và thứ tự chốt

```
D-02 (ai duyệt) ──► D-03 (kiểm tra trước duyệt) ──► D-04 (hồ sơ nhân viên, buộc qua kiểm tra)
        └────────► D-01 (người duyệt ≠ người chi)
```

Đề nghị chốt theo thứ tự **D-02 → D-04 → D-03 → D-01** (D-01 chốt cuối vì phụ thuộc vào ai là người duyệt). Cả bốn đều triển khai bằng **cờ cấu hình theo tổ chức** (`AccountingSettings`) với giá trị mặc định = hiện trạng, nên chốt quyết định **không** buộc đổi quy trình của tổ chức hiện có ngay lập tức.

## 9. Phiếu trả lời (điền rồi gửi lại)

| Mã | Chọn | Ghi chú / số liệu cần PO cung cấp |
|---|---|---|
| D-02.a (Đề xuất chốt) SUPER_ADMIN duyệt mọi loại trừ hồ sơ mình lập; IT không duyệt | ☐ Đồng ý ☐ Sửa: ___ | |
| D-02.b Quyền duyệt của ACCOUNTANT | ☐ A giữ nguyên ☐ B chỉ SUPER_ADMIN ☐ **C hạn mức (khuyến nghị)** | Nếu C: ngưỡng theo loại (VND): ___ |
| D-02.c Hồ sơ lương/ứng/hoàn/điều chỉnh sổ luôn do SUPER_ADMIN | ☐ Đồng ý ☐ Khác: ___ | |
| D-04.a (Đề xuất chốt) nhân viên chỉ thấy hồ sơ của chính mình, không vào module Kế toán | ☐ Đồng ý ☐ Sửa: ___ | |
| D-04.b Loại hồ sơ nhân viên lập | ☐ A ☐ **B tạm ứng + hoàn chi phí (khuyến nghị)** ☐ C | |
| D-04.c Kênh giao diện đầu tiên | ☐ **Di động (khuyến nghị)** ☐ Web | |
| D-04.d Rút lại hồ sơ đã gửi (chưa kiểm tra) | ☐ Cho phép ☐ Không | |
| D-04.e Điều kiện tạm ứng mới khi ứng cũ chưa quyết toán | ☐ Không ràng buộc ☐ Chặn ☐ Cảnh báo | |
| D-03.a (Đề xuất chốt) luồng chi có bước kiểm tra; hồ sơ nhân viên bắt buộc qua kiểm tra | ☐ Đồng ý ☐ Sửa: ___ | |
| D-03.b Hồ sơ do kế toán lập | ☐ A không kiểm tra ☐ B luôn cần người khác ☐ **C tự kiểm có ghi nhận (khuyến nghị)** | |
| D-01.a (Đề xuất chốt) IT không ghi nhận; người lập không tự duyệt | ☐ Đồng ý | |
| D-01.b Người chi ≠ người duyệt (hồ sơ chi) | ☐ A ☐ **B (khuyến nghị)** ☐ C | |

## 10. Những gì **không** nằm trong nhóm này (đừng quyết ở đây)

Quy tắc xử lý điều chỉnh lương đã trả (D-05), công bố cho nhân viên (D-06), ủy quyền duyệt/bảo trì (D-07/D-08), danh mục tài khoản/ngân hàng (D-09), khóa kỳ (D-10), hoàn tiền thương mại (D-11), quyết toán tạm ứng có duyệt riêng (D-12): trình bày ở **nhóm 2** sau khi nhóm 1 được chốt.

## 11. Phạm vi triển khai song song được phép (Pha 1, chỉ đọc)

Không phụ thuộc D-01…D-04 vì không đổi quy tắc ghi/duyệt/thanh toán: endpoint `GET /accounting/tasks` và hộp việc hiển thị **dựa trên quy tắc hiện hành** (nhóm “Chờ duyệt” tính theo quyền duyệt **hiện tại**, được cô lập trong một hàm để D-02 thay thế sau), nhãn trạng thái bốn chiều, và đổi chữ gây hiểu nhầm. Chi tiết và kết quả kiểm chứng ở `18` §2 (cập nhật).

## 12. Định hướng PO (lượt 2) — đề xuất chờ phê duyệt chính thức

PO nêu định hướng dưới đây để **đưa ra phê duyệt**; chưa phải phê duyệt chính thức nên **chưa có thay đổi nào ở quy trình ghi tiền/duyệt/thanh toán** (Pha 1 chỉ hiển thị). So với khuyến nghị ban đầu của tài liệu này:

| Mã | Định hướng PO | So với khuyến nghị §4 | Cần PO xác nhận thêm |
|---|---|---|---|
| D-02 | SUPER_ADMIN là người phê duyệt nghiệp vụ; ACCOUNTANT **kiểm tra** hồ sơ; IT không tham gia; **chưa triển khai hạn mức duyệt tự động** | = phương án **B** (không phải C). Cấu hình `approvalMode=SUPER_ADMIN_ONLY`. Bảng ngưỡng bị loại khỏi phạm vi giai đoạn này (có thể bổ sung sau, không cần đổi dữ liệu) | Thời điểm bật cho tổ chức hiện có (mặc định `LEGACY` đến khi PO bật); xử lý khi tổ chức chỉ có **một** SUPER_ADMIN (không thể duyệt hồ sơ do chính mình lập) |
| D-04 | Nhân viên tạo đề nghị tạm ứng và hoàn chi phí theo quyền; chỉ xem hồ sơ trong phạm vi được phép; giao diện đơn giản, hướng dẫn từng bước | = phương án **B** | Kênh giao diện (di động hay web), rút lại hồ sơ đã gửi, điều kiện tạm ứng mới khi ứng cũ chưa quyết toán |
| D-03 | Hồ sơ nhân viên bắt buộc qua kiểm tra của kế toán; kế toán tự lập có thể tự xác nhận bước kiểm tra (lưu dấu vết); **không đồng nghĩa được tự phê duyệt** | = phương án **C** (`checkMode=EMPLOYEE_ONLY`) | “Tự xác nhận kiểm tra” hiển thị thế nào trong lịch sử (đề xuất: ghi rõ `selfChecked=true`); người duyệt sau đó vẫn phải là SUPER_ADMIN khác người lập |
| D-01 | Tách hành động duyệt với thanh toán; **ưu tiên** tách người duyệt và người chi; phương án an toàn cho tổ chức ít nhân sự | = phương án **B** với cấu hình `PAYEE_NOT_APPROVER` | Xem §12.1 |

### 12.1 D-01 cho tổ chức ít nhân sự — phương án an toàn đề xuất

Tách người duyệt khỏi người chi cần **ít nhất hai người đủ điều kiện** có vai trò khác nhau (một SUPER_ADMIN duyệt, một ACCOUNTANT ghi nhận). Với tổ chức không đủ hai người:

| Tình huống | Hành vi đề xuất | Lý do |
|---|---|---|
| Có ≥ 1 SUPER_ADMIN và ≥ 1 ACCOUNTANT | Cho phép bật `PAYEE_NOT_APPROVER`; kế toán lập/kiểm/ghi nhận, SUPER_ADMIN duyệt | Phân tách thật, không cần người thứ ba |
| Chỉ có **một người** đủ quyền (SUPER_ADMIN kiêm kế toán) | **Không cho bật** tách; giữ `OFF` và hiển thị cảnh báo thường trực “Kiểm soát nội bộ yếu: một người vừa duyệt vừa chi”; hồ sơ do người đó duyệt và chi được **đánh dấu** trong lịch sử/báo cáo | Không tạo ngoại lệ ngầm; minh bạch thay vì chặn làm tê liệt công việc |
| Kế toán duy nhất vắng | Khoản đã duyệt chờ ghi nhận (không tự chuyển cho người duyệt ghi nhận). Ủy quyền tạm thời là **D-07**, chưa cho phép | Tránh phá tách nhiệm khi gấp |
| Muốn kiểm soát chặt hơn | `STRICT` (người lập ≠ duyệt ≠ ghi nhận) chỉ bật được khi tổ chức có ≥ 3 người đủ điều kiện | Không ép tổ chức nhỏ |

Không có “nút khẩn cấp” bỏ qua tách nhiệm. Đây là **đề xuất**: PO chốt hành vi cho tổ chức một người (cảnh báo/đánh dấu hay không).

### 12.2 Thứ tự triển khai sau khi PO phê duyệt chính thức
1. `AccountingSettings` (cấu hình theo tổ chức, mặc định = hiện trạng) + màn cấu hình cho SUPER_ADMIN, có audit.
2. D-02: `canApprove()` dùng chung (hộp việc, danh sách, `transition`) — hiện hộp việc đã tách sẵn hàm `canApproveNow` để thay.
3. D-03: hành động `CHECK`, cột `checkedBy/At/requiresCheck`.
4. D-01: kiểm tra ở `pay` (và “ghi nhận từ sao kê” khi D-15 được duyệt).
5. D-04: router `/me/finance/requests` và giao diện nhân viên.
Mỗi bước có test PostgreSQL thật + HTTP và bật bằng cờ theo tổ chức.


## 13. Chặn còn lại sau Pha 2 (cần PO xác nhận chính thức)
1. D-01..D-04: xác nhận bằng văn bản trước khi bật `paymentSeparation/approvalMode/checkMode` (mặc định giữ hành vi hiện tại, không làm tổ chức nhỏ bị kẹt).
2. D-16: (a) gộp đối tượng trùng đã tạo trước đây; (b) loại nào bắt buộc có đối tượng (hiện: mọi loại trừ Thu/Chi); (c) ai được ngừng/bật lại đối tượng (hiện: Kế toán và SUPER_ADMIN).
3. Staging Supabase vẫn chưa có — migration `20261102120000_accounting_parties` mới kiểm trên Postgres cục bộ.

Chi tiết phương án, thiết kế không kẹt tổ chức nhỏ và luồng Pha 3: xem `21-PHASE2-ACCEPTANCE-AND-PHASE3-SPEC.md` (Phần B–C). Bổ sung D-16: đối tượng chỉ khác dấu **không bị chặn** mà được hỏi lại; cùng mã số thuế hoặc cùng tên (không phân biệt hoa/thường, dấu câu) thì chặn.
