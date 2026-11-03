# 15 — Máy trạng thái tài chính

Ngày 02/11/2026. Đặc tả. **(CÓ)** = đã có trong source và được đọc/kiểm chứng; **(MỚI)** = đề xuất, cần PO duyệt (mã D-xx, xem `13` §9). Tên bảng/cột/endpoint dùng đúng như trong mã (`schema.prisma`, `services/accounting/workflow.ts`, `routes/accounting.ts`, `PayrollService.ts`). Số liệu tiền là **VND nguyên, BIGINT**; tối đa 999.999.999.999 (CÓ, `rules.amount`).

## 1. Bốn trạng thái độc lập

Một hồ sơ luôn được mô tả bằng **bốn** trường tách biệt; không được gộp thành một nhãn.

| Chiều | Câu hỏi trả lời | Lưu ở đâu | Giá trị |
|---|---|---|---|
| **A. Hồ sơ** | Đã được duyệt cho phép chưa? | `AccountingEntry.status` (CÓ) | DRAFT, SUBMITTED, (CHECKED MỚI), APPROVED, REJECTED, CANCELLED |
| **B. Thanh toán** | Đã thu/chi thực tế bao nhiêu? | **Suy ra** từ `AccountingMovement` (CÓ): `paid = Σ PAYMENT − Σ đảo`, `remaining = amount − paid` | UNPAID, PARTIAL, PAID (MỚI: lưu ở view, không thêm cột) |
| **C. Ghi sổ** | Bản ghi tiền còn hiệu lực hay đã đảo? | `AccountingMovement.kind/status`, `AccountingAdjustment` (CÓ) | RECORDED, REVERSED (đã đảo), ADJUSTMENT_PENDING |
| **D. Đối soát** | Có khớp sao kê/đối chiếu số dư chưa? | `AccountingBankTransaction.movementId` + `AccountingEntry.reconciledVersion` (CÓ, hai cơ chế) | UNMATCHED, MATCHED, DISCREPANCY (MỚI) |

Hiển thị: bốn chip cạnh nhau (xem `17` §2.2). Quy tắc cứng: **A=APPROVED không suy ra B≠UNPAID**; **B=PAID không suy ra D=MATCHED**.

Công thức suy ra (CÓ, `workflow.totals`): với ADVANCE còn `settled`, `returned`; `remaining = amount − paid`; ứng còn giải trình `= paid − expensed − returned`. Quá hạn (nợ) `= dueDate < hôm nay (Asia/Ho_Chi_Minh) ∧ remaining > 0` (CÓ). **Không thay công thức.**

## 2. Chiều A — Hồ sơ (`AccountingEntry.status`)

### 2.1 Bảng chuyển (CÓ, `workflow.transition`)

| # | Từ → Đến | Hành động | Ai | Điều kiện (guard) | Hiệu ứng | Lỗi (HTTP) |
|---|---|---|---|---|---|---|
| A1 | DRAFT/REJECTED → SUBMITTED | `SUBMIT` | **Chỉ người lập** | EXPENSE/PAYABLE phải có ≥ 1 chứng từ hoặc `missingDocumentReason`; PAYROLL: phiếu nguồn còn `PUBLISHED` và số tiền không đổi | `version+1`, history | “Chỉ người lập gửi bản nháp/bản trả lại để duyệt.” (403); “Bổ sung chứng từ hoặc ghi lý do chưa có trước khi gửi duyệt.” (409/400) |
| A2 | SUBMITTED → APPROVED | `APPROVE` | Người **khác** người lập (`requireOtherActor`) | PAYROLL: nguồn còn PUBLISHED, tiền không đổi | `approvedBy/At` | “Phiếu lương nguồn đã đổi số tiền…” |
| A3 | SUBMITTED → REJECTED | `REJECT` | Người khác người lập | **Cần lý do** | `approvedBy=null` | “Cần lý do trả lại.” (400) |
| A4 | DRAFT/REJECTED → CANCELLED | `CANCEL` | Chỉ người lập | Cần lý do | — | “Cần lý do hủy.” |
| A5 | CANCELLED → DRAFT | `RESTORE` | Chỉ người lập | Cần lý do | — | “Cần lý do khôi phục.” |
| A6 | DRAFT/REJECTED/SUBMITTED/APPROVED → DRAFT | `REFRESH_PAYROLL` (chỉ kind PAYROLL) | Chỉ người lập | `paid = 0` (số ròng) + lý do | đọc lại số tiền từ phiếu nguồn | “Hồ sơ đã ghi tiền. Phải kiểm tra và xử lý điều chỉnh trước, không tự đổi số lương.” |

Tất cả chạy trong một transaction, khóa dòng (`SELECT … FOR UPDATE`), kiểm tra `version` **nếu client gửi** (CÓ; xem A-MỚI-1), và ghi `AccountingHistory`.

### 2.2 Thay đổi đề xuất (MỚI)

| ID | Thay đổi | Lý do | Quyết định |
|---|---|---|---|
| A-MỚI-1 | **`version` bắt buộc** cho SUBMIT/APPROVE/REJECT/EDIT/RECONCILE/ADJUSTMENT: thiếu ⇒ 400 `VERSION_REQUIRED`; lệch ⇒ 409 `STALE_VERSION` | Hiện tùy chọn, bỏ version ⇒ quyết định trên bản mới hơn bản đã xem (F11) | — |
| A-MỚI-2 | Thêm trạng thái **CHECKED** (Kế toán đã kiểm tra) giữa SUBMITTED và APPROVED: `SUBMITTED →CHECK→ CHECKED`, `CHECKED →APPROVE→ APPROVED`, `CHECKED/SUBMITTED →REJECT→ REJECTED`. `status` là cột String nên **không cần migration enum**; cần thêm cột `checkedBy`, `checkedAt` (migration thêm cột, nullable) | Phản ánh “đề nghị → kiểm tra → duyệt” | D-03 |
| A-MỚI-3 | Người `CHECK` ≠ người lập; người `APPROVE` ≠ người lập và (D-01/D-02) ≠ người `CHECK` nếu PO yêu cầu 3 người | Phân tách nhiệm vụ | D-01, D-02 |
| A-MỚI-4 | `APPROVE` kiểm tra hạn mức theo vai trò/loại nếu D-02 có ngưỡng: `amount > limit(role)` ⇒ 403 `OVER_APPROVAL_LIMIT` | Hạn mức | D-02 |
| A-MỚI-5 | Hồ sơ do EMPLOYEE lập có `requesterId`; EMPLOYEE chỉ thấy hồ sơ `requesterId = mình` (chỉ đọc), không có hành động ghi ngoài SUBMIT/CANCEL của chính mình | Ownership (F12) | D-04 |
| A-MỚI-6 | Điều chỉnh **nghĩa vụ đã duyệt** (đổi số tiền/hạn) bằng yêu cầu `AccountingAdjustment` mở rộng `targetType='ENTRY'`, người khác duyệt, giữ bản gốc; **không** sửa trực tiếp | F11 | D-12 |

Sơ đồ (CÓ + CHECKED MỚI):

```mermaid
stateDiagram-v2
    [*] --> DRAFT: lập
    DRAFT --> SUBMITTED: SUBMIT (người lập)
    REJECTED --> SUBMITTED: SUBMIT
    SUBMITTED --> CHECKED: CHECK (MỚI, kế toán khác)
    CHECKED --> APPROVED: APPROVE (SUPER_ADMIN, khác người lập)
    SUBMITTED --> APPROVED: APPROVE (nếu không bắt buộc CHECK)
    SUBMITTED --> REJECTED: REJECT + lý do
    CHECKED --> REJECTED: REJECT + lý do
    DRAFT --> CANCELLED: CANCEL + lý do
    REJECTED --> CANCELLED: CANCEL + lý do
    CANCELLED --> DRAFT: RESTORE + lý do
    APPROVED --> APPROVED: ghi tiền / quyết toán / đối soát / điều chỉnh
```

## 3. Chiều B — Thanh toán và Chiều C — Ghi sổ (`AccountingMovement`)

### 3.1 Ghi nhận tiền (CÓ, `workflow.pay`, `POST /accounting/entries/:id/payments`)

| Mục | Quy tắc |
|---|---|
| Điều kiện | Entry **APPROVED**; client gửi `id` (UUID) + `version`; `amount ≤ remaining`; `date` không tương lai; `method ∈ {CASH, BANK}`; `reference` bắt buộc (BANK: mã giao dịch) và duy nhất theo (org, method, reference) |
| Idempotency | `requestHash` của nội dung; cùng `id` + cùng hash ⇒ trả kết quả cũ (không cộng thêm); cùng `id` khác nội dung ⇒ 409 “Mã yêu cầu đã dùng cho nội dung khác.” |
| Kết quả | `AccountingMovement(kind=PAYMENT, direction=IN|OUT)`, `AccountingHistory`; PAYROLL: nguồn phải còn PUBLISHED, không đổi tiền |
| Không làm | Không chuyển tiền; không tạo giao dịch ngân hàng; không đổi `status` hồ sơ |

Thanh toán (chiều B) suy ra: `UNPAID` (paid=0), `PARTIAL` (0<paid<amount), `PAID` (paid=amount). Không có `paid>amount` (đã chặn).

### 3.2 Đảo/điều chỉnh bản ghi tiền (CÓ, `adjustment`, `decideAdjustment`)

| # | Từ → Đến | Hành động | Ai | Guard | Hiệu ứng |
|---|---|---|---|---|---|
| C1 | — → SUBMITTED | `POST …/adjustments` (đối tượng MOVEMENT hoặc SETTLEMENT + lý do) | Nhóm kế toán | Entry APPROVED; đối tượng thuộc cùng hồ sơ/org, chưa đảo/void; **tối đa một yêu cầu chờ trên mỗi đối tượng** | `AccountingAdjustment` |
| C2 | SUBMITTED → APPROVED | `POST …/adjustment-decision` (approve) | Người **khác** người yêu cầu | Cần ghi chú; cần `actualDate`; đảo chi ứng bị chặn nếu đã quyết toán vượt phần còn lại | Tạo Movement `REVERSAL` (chiều ngược) hoặc đặt Settlement `VOIDED`; gốc giữ nguyên |
| C3 | SUBMITTED → REJECTED | (reject) | Người khác | Cần ghi chú | — |

Ghi sổ (chiều C): `RECORDED` (Movement gốc chưa bị đảo), `REVERSED` (có Movement REVERSAL trỏ `originalMovementId`, unique ⇒ không đảo hai lần), `ADJUSTMENT_PENDING` (có yêu cầu SUBMITTED).

### 3.3 Hoàn tiền thương mại và thất bại (MỚI — chờ D-11)

Không tự tạo quy tắc. Đề xuất để PO chọn:

| Tình huống | Lựa chọn P1 | Lựa chọn P2 |
|---|---|---|
| Đã ghi nhận chi nhưng giao dịch thất bại | Điều chỉnh đảo với `reasonCode=FAILED_TRANSFER` (dùng cơ chế C1–C2, chỉ thêm mã lý do) | Thêm `PaymentAttempt`/trạng thái PENDING→SUCCEEDED/FAILED (chỉ nếu cần quản lý thực thi) |
| Khách/nhà cung cấp hoàn tiền thương mại | Hồ sơ **mới** loại REFUND liên kết `relatedEntryId` (thu ngược chiều), không dùng REVERSAL | Giống P1 + duyệt riêng |

Không được dùng `REVERSAL` để biểu diễn hoàn tiền thương mại khi D-11 chốt “khác nhau”.

### 3.4 Quyết toán tạm ứng (CÓ, `settle`, `POST …/settlements`)

| Mục | Quy tắc |
|---|---|
| Điều kiện | Chỉ kind ADVANCE, APPROVED; `kind ∈ {EXPENSE, CASH_RETURN}`; EXPENSE: có chứng từ **của hồ sơ** hoặc `missingDocumentReason`; CASH_RETURN: `method` + `reference`; `amount ≤ paid − settled − returned` |
| Hiệu ứng | `AccountingSettlement(status=RECORDED)`; CASH_RETURN ⇒ Movement `ADVANCE_RETURN/IN` gắn `settlementId` |
| MỚI (D-12) | Quyết toán EXPENSE chờ duyệt: `RECORDED` chỉ sau khi người khác duyệt (trạng thái `PENDING_APPROVAL` → `RECORDED`/`REJECTED`); chứng từ gắn từng quyết toán (`AccountingDocument.targetType/targetId`) |

## 4. Chiều D — Đối soát

### 4.1 Ghép sao kê (CÓ, `bank.matchMovement`, `POST /accounting/bank/:id/match`)

| Mục | Quy tắc |
|---|---|
| Điều kiện | Dòng sao kê cùng org, `movementId IS NULL`; Movement `method=BANK`, không phải REVERSAL, chưa bị đảo; Entry APPROVED; `amount` và chiều (IN/OUT) khớp; `confirm=true` + `note`; `movementId` unique ⇒ 1–1 |
| Hiệu ứng | `matchedBy/At`, `AccountingBankHistory`, `AccountingHistory`; **không** tạo tiền mới, **không** đổi `reconciledVersion` |

### 4.2 Đối chiếu số dư hồ sơ (CÓ, `workflow.reconcile`, `POST …/reconcile`)

Điều kiện: APPROVED; số nhập phải **bằng** số `remaining` server tính (“Số đối chiếu không khớp số còn lại hiện tại.”); ghi `reconciledVersion = version`.

### 4.3 Đề xuất (MỚI)

| ID | Thay đổi | Quyết định |
|---|---|---|
| D-MỚI-1 | `GET /accounting/bank/:id/candidates` trả ứng viên (cùng tổ chức, cùng tiền & chiều, movement BANK chưa khớp, lệch ngày ≤ N) kèm `score` | — |
| D-MỚI-2 | `POST /accounting/bank/:id/unmatch` (ghi `reason`, người, giờ; chỉ khi chưa bị đóng kỳ): `movementId := NULL`, giữ lịch sử | D-14 |
| D-MỚI-3 | `POST /accounting/bank/:id/record` (**ghi nhận từ sao kê**): một transaction `pay` + `match` với dữ liệu điền sẵn từ dòng sao kê; áp dụng **mọi guard của `pay`** (hồ sơ APPROVED, còn phải chi/thu ≥ số tiền, mã giao dịch = mã sao kê); idempotent theo `bankTransactionId` | D-15 |
| D-MỚI-4 | Trạng thái đối soát hiển thị `UNMATCHED | MATCHED | DISCREPANCY`: DISCREPANCY khi movement BANK đã bị đảo sau khi ghép, hoặc dòng sao kê ghép nhưng `amount` Entry đổi | D-14 |
| D-MỚI-5 | Danh mục tài khoản `AccountingBankAccount` (tên, số, chủ tài khoản, loại CASH/BANK, `openingBalance` tùy chọn) và cột `accountId` trên Movement/BankTransaction; kiểm tra tài khoản khi ghép | D-09 |

## 5. Công nợ và tạm ứng — trạng thái hiển thị (suy ra, không thêm cột)

| Nhãn | Điều kiện (CÓ công thức) |
|---|---|
| Nợ: Chưa đến hạn / Sắp đến hạn (≤ 7 ngày, MỚI) / Quá hạn / Đã tất toán | `remaining>0 ∧ dueDate ≥ hôm nay` / `… ≤ hôm nay+7` / `dueDate < hôm nay` / `remaining=0` |
| Ứng: Chưa chi / Đang giải trình / Đã giải trình | `paid=0` / `paid>0 ∧ (paid−expensed−returned)>0` / `…=0` |
| Ứng: Quá hạn quyết toán (MỚI, D-12) | `ngày chi cuối + N ngày < hôm nay ∧ còn giải trình` |

## 6. Payroll

### 6.1 Bốn trạng thái của một dòng lương

| Chiều | Lưu ở | Giá trị |
|---|---|---|
| Bảng công | `PayrollPeriod.status`, `PayrollSlip.status` (CÓ) | DRAFT, PUBLISHED, REVOKED |
| Phiếu lương | `PayrollPeriod.salaryStatus`, `PayrollSlip.salaryStatus` (CÓ) | DRAFT, PUBLISHED, REVOKED |
| Điều chỉnh | `PayrollAdjustment.status` (CÓ, P0) | PENDING, APPROVED, REJECTED, CANCELLED; MỚI: `PUBLISHED_TO_EMPLOYEE` (D-06) |
| Thanh toán | hồ sơ `AccountingEntry(kind=PAYROLL, payrollSlipId)` → chiều A–D ở trên (CÓ) | |

Hai “PUBLISHED” khác nghĩa — giao diện gọi “**Đã chốt công**” (bảng công) và “**Đã phát hành phiếu lương**” (phiếu), tuyệt đối không dùng chung chữ “Đã phát hành” (F07, F18).

### 6.2 Phiếu lương (CÓ, P0)

| # | Chuyển | Ai | Guard |
|---|---|---|---|
| P1 | DRAFT → (sửa) | ACCOUNTANT/SUPER_ADMIN | `salaryStatus ≠ PUBLISHED`; mọi ghi trong transaction, khóa `PayrollSlip FOR UPDATE`, tổng tính lại từ khoản mục bằng BigInt, audit cùng transaction |
| P2 | DRAFT → PUBLISHED (`POST /admin/payroll/periods/:id/publish-salary`) | ACCOUNTANT/SUPER_ADMIN (**MỚI D-02: SUPER_ADMIN duyệt kỳ trước khi phát hành**) | Có file hoặc khoản tính; **tổng lưu = tổng khoản mục** (từ chối phiếu lệch); idempotent; thông báo đẩy sau commit |
| P3 | PUBLISHED → (mọi ghi trực tiếp) | — | **Bị chặn** 409 `PAYROLL_PUBLISHED_LOCKED` ở override/reset/save/assign/replace/upsert/delete/import |

### 6.3 Điều chỉnh sau phát hành (CÓ, P0 — `PayrollAdjustment`)

| # | Chuyển | Endpoint | Ai | Guard |
|---|---|---|---|---|
| J1 | — → PENDING | `POST /admin/payroll/slips/:slipId/adjustments` | ACCOUNTANT, SUPER_ADMIN | Phiếu `PUBLISHED`; lý do 5–500 ký tự; ≥ 1 dòng thay đổi; giá trị “trước” **lấy từ DB**; `deltaNetSalary` tính server; tối đa 1 yêu cầu PENDING/phiếu (khóa dòng phiếu) |
| J2 | PENDING → APPROVED | `POST /admin/payroll/adjustments/:id/approve` | **Chỉ SUPER_ADMIN**, ≠ người lập | Khóa dòng yêu cầu; `slip.netSalary` còn = `originalNetSalary` (không lỗi thời) |
| J3 | PENDING → REJECTED | `…/reject` | SUPER_ADMIN, ≠ người lập | Ghi chú ≥ 5 ký tự |
| J4 | PENDING → CANCELLED | `…/cancel` | Chỉ người lập | — |

Đảm bảo (đã kiểm chứng): phiếu gốc **không đổi một byte**; **không** tạo `AccountingEntry`/`AccountingMovement`; hai quyết định đồng thời ⇒ đúng một thắng (mã 200/400); nhân viên **không** nhận dữ liệu điều chỉnh qua API của mình.

### 6.4 Đầu ra của điều chỉnh đã duyệt (MỚI — **BLOCKED bởi D-05, D-06**)

Chưa tự tạo quy tắc. Khi PO chốt, thêm đúng các chuyển sau (không đổi công thức lương):

| Trường hợp | Đề xuất | Cần chốt |
|---|---|---|
| `delta > 0`, phiếu **chưa** thanh toán | Phiếu gốc vẫn bất biến; hồ sơ PAYROLL mới “bổ sung” = `delta` liên kết `adjustmentId` (kind PAYROLL, `payrollAdjustmentId` — MỚI) | D-05 |
| `delta > 0`, phiếu **đã** thanh toán | Như trên: hồ sơ **chi bổ sung** riêng, có duyệt/ghi nhận/đối soát; **không** sửa khoản đã trả | D-05 |
| `delta < 0`, chưa thanh toán | Giảm số phải chi bằng cách **không** sửa hồ sơ PAYROLL đã duyệt mà tạo điều chỉnh nghĩa vụ (A-MỚI-6) liên kết | D-05 |
| `delta < 0`, đã thanh toán | Thu hồi: công nợ phải thu từ nhân viên (`RECEIVABLE`) hoặc khấu trừ kỳ sau — **PO chọn** | D-05 |
| Công bố cho nhân viên | Cờ `publishedToEmployeeAt/By` do SUPER_ADMIN đặt; chỉ khi đó API nhân viên trả bản tóm tắt (lý do rút gọn, chênh lệch) | D-06 |

### 6.5 Thanh toán lương (CÓ)

Phiếu `PUBLISHED` ⇒ ACCOUNTANT tạo `AccountingEntry(kind=PAYROLL, payrollSlipId)` (số tiền **lấy từ phiếu**, `unique(payrollSlipId)`); sau đó chạy chiều A–D như mọi hồ sơ chi. Nếu phiếu nguồn không còn PUBLISHED hoặc đổi tiền: SUBMIT/APPROVE/pay bị chặn (CÓ).

## 7. Nhật ký, mã lỗi, chống trùng

| Khía cạnh | Quy ước |
|---|---|
| Lịch sử | `AccountingHistory` (Accounting, cùng transaction, CÓ); `AuditLog` (Payroll, cùng transaction, CÓ P0) với `metadata = {role, result, reason, before, after}` |
| Mã lỗi (MỚI, thêm vào phản hồi, không đổi trường `error` cũ) | `VERSION_REQUIRED`, `STALE_VERSION`, `ILLEGAL_TRANSITION`, `NOT_ALLOWED_ROLE`, `SELF_APPROVAL`, `OVER_REMAINING`, `DUPLICATE_REFERENCE`, `PAYROLL_PUBLISHED_LOCKED` (CÓ), `PAYROLL_FORBIDDEN` (CÓ), `OVER_APPROVAL_LIMIT`, `STALE_SOURCE` |
| Chống trùng | `id` UUID do client sinh một lần cho mỗi thao tác (giữ khi mở lại), `requestHash`, unique `(org, method, reference)`, unique `originalMovementId`, unique `payrollSlipId`, unique `movementId` (sao kê) — tất cả CÓ. MỚI: cảnh báo trùng nghiệp vụ (cùng đối tượng + số tiền + ±3 ngày) không chặn |
| Đồng thời | Khóa dòng + `version` bắt buộc (A-MỚI-1); Payroll khóa dòng phiếu/yêu cầu (CÓ, đã kiểm chứng PostgreSQL thật) |
| Thời gian | Ngày nghiệp vụ theo Asia/Ho_Chi_Minh (CÓ); ngày ghi nhận không tương lai (CÓ); **MỚI**: không trước ngày hồ sơ gốc (F11) |
| Khóa kỳ | **BLOCKED** bởi D-10; khi có: `AccountingPeriod(status OPEN/CLOSED)`, ghi/đảo/nhập sao kê vào kỳ CLOSED ⇒ 409 `PERIOD_CLOSED` trừ qua điều chỉnh có duyệt |

## 8. Ma trận quyền theo hành động (rút gọn; bản đầy đủ ở `14` §3)

| Hành động | EMPLOYEE | ACCOUNTANT | SUPER_ADMIN | IT |
|---|---|---|---|---|
| Lập/gửi/hủy hồ sơ của mình | Loại được phép (D-04) | ✔ | ✔ | ✘ |
| CHECK (MỚI) | ✘ | ✔ (≠ người lập) | ✔ | ✘ |
| APPROVE/REJECT | ✘ | ✘ (hoặc theo hạn mức D-02) | ✔ (≠ người lập) | ✘ |
| Ghi tiền / quyết toán | ✘ | ✔ | ✔ | ✘ |
| Yêu cầu điều chỉnh sổ | ✘ | ✔ | ✔ | ✘ |
| Duyệt điều chỉnh sổ | ✘ | ✔ (≠ người yêu cầu — CÓ) | ✔ | ✘ |
| Nhập sao kê / ghép | ✘ | ✔ | ✔ | ✘ |
| Lập điều chỉnh lương | ✘ | ✔ | ✔ | ✘ |
| Duyệt điều chỉnh lương | ✘ | ✘ | ✔ (≠ người lập) | ✘ |
| Xem audit tài chính | ✘ | ✘ | ✔ | ✘ |

(Hiện trạng ACCOUNTANT duyệt hồ sơ khác người lập là CÓ; thu hẹp theo D-02 là đề xuất, không tự áp dụng.)
