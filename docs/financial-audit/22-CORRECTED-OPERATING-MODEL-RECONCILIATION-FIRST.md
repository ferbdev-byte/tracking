# 22 — Mô hình vận hành tài chính CHÍNH THỨC: đối soát là trung tâm

Ngày: 2026-11-02. **Thay thế** các phần phê duyệt nhiều cấp trong tài liệu 13–15, 18–21 (xem mục 2). Đã được PO xác nhận chính thức qua ba lần làm rõ (2026-11-02). **Trạng thái code:** M0 (danh mục tài khoản vật lý + màn hình cấu hình) đã làm, độc lập, **không đổi logic tiền**; M1–M5 chỉ làm khi đủ dữ liệu cấu hình tương ứng (mục 8).

## 1. Mô hình vận hành chính thức (PO xác nhận 2026-11-02)

### 1.0 Dữ kiện PO đã xác nhận chính thức
1. **Tài khoản ACB cá nhân của co-founder và tài khoản ACB doanh nghiệp là HAI tài khoản khác nhau.**
2. Co-founder dùng tài khoản ACB cá nhân **chuyển tiền cho kế toán** để thực hiện hoạt động công ty (“tiền co-founder cấp”).
3. Kế toán tiếp quản thu/chi kinh doanh, mua hàng, vận hành trước đây do giám đốc cũ phụ trách; vẫn làm lương, tạm ứng, nghiệp vụ kế toán.
4. ACB doanh nghiệp là tài khoản riêng, chủ yếu cho **VAT, bảo hiểm, đấu giá, giao dịch với Nhà nước**.
5. Công ty **còn dùng các tài khoản cá nhân khác** trong kinh doanh. **Số lượng, chủ sở hữu, quyền truy cập: chưa biết — không được suy đoán.** Mỗi tài khoản chỉ vào hệ thống khi PO/kế toán tự khai báo.
6. Kinh doanh / mua hàng / lương / vận hành là **nhóm mục đích**, không phải tài khoản ngân hàng.
7. Không cần SUPER_ADMIN duyệt từng khoản thông thường. SUPER_ADMIN giám sát toàn bộ; ACCOUNTANT trực tiếp vận hành; IT không tham gia nghiệp vụ tài chính. Duyệt Payroll và quy trình điều chỉnh nhạy cảm giữ nguyên.

**Hệ quả cho việc ghi nhận tiền (không được suy ra ngoài những điều trên):**
- “Tiền co-founder cấp” = tiền đi vào nơi giữ tiền do kế toán quản lý **từ** một tài khoản cá nhân. Nó **không phải doanh thu và không phải chi phí**. Bản chất kế toán của nó (góp vốn, cho vay, tạm ứng cho công ty…) **chưa được PO/kế toán thuế quyết định**, nên hệ thống ghi nhận là *tiền cấp* (nhãn trung tính) và **không gán bản chất nào** cho tới khi có quyết định.
- Giao dịch của một tài khoản cá nhân **không** mặc nhiên là thu/chi công ty. Mỗi tài khoản có thuộc tính “cách tính vào sổ công ty”, mặc định **chưa quyết định**; chỉ SUPER_ADMIN đổi. Giá trị `FUNDING_SOURCE` nghĩa là: chỉ khoản chuyển sang nơi giữ tiền của kế toán được coi là *tiền cấp*, mọi giao dịch cá nhân khác của tài khoản đó **ngoài** thu/chi công ty.
- Hệ thống không biết và không kiểm tra ai đứng tên hay ai được chuyển tiền; chỉ ghi lại điều kế toán đã làm và điều người có thẩm quyền đã khai báo.

### 1.1 Chuyển giao trách nhiệm
| | Trước đây | Hiện tại (mô hình dùng để thiết kế) |
|---|---|---|
| Thu từ kinh doanh, chi mua hàng | Giám đốc | **Kế toán tiếp quản toàn bộ** |
| Chi vặt trong công ty | Kế toán, được cấp ~10 triệu | Kế toán, theo phạm vi được giao; **10 triệu thuộc cách vận hành cũ, không phải giới hạn mới** |
| Chi vận hành, lương, tạm ứng, nghiệp vụ kế toán | Kế toán | Kế toán |
| Phê duyệt từng khoản | Không có chuỗi duyệt cho khoản thông thường | **Không cần** xin SUPER_ADMIN duyệt khoản thông thường |
| SUPER_ADMIN | — | Toàn quyền giám sát, quản trị, xem lịch sử; xử lý ngoại lệ; vẫn duyệt Payroll |

Hệ quả thiết kế:
1. **Quản lý theo tài khoản thực tế, không theo người.** Không có logic nào rẽ nhánh theo “giám đốc cũ”. Giao dịch do người đã nghỉ lập vẫn giữ nguyên người lập trong lịch sử; tài khoản người dùng đó chỉ bị vô hiệu hóa (không xóa), để audit còn nguyên.
2. **Không có hạn mức mặc định.** Hệ thống **không** đặt sẵn 10 triệu hay bất kỳ số nào. Ngưỡng cảnh báo giao dịch lớn là tùy chọn, **để trống = không cảnh báo**, do SUPER_ADMIN đặt khi muốn.
3. **Không suy đoán quyền sở hữu tài khoản ngân hàng hoặc quyền chuyển tiền.** Hệ thống chỉ *ghi nhận* giao dịch kế toán đã thực hiện ngoài hệ thống; nó không xác định, không kiểm tra và không dựa vào việc ai đứng tên tài khoản hay ai có quyền chuyển tiền ở ngân hàng. Thông tin đứng tên (nếu có) chỉ là ghi chú mô tả do người nhập điền, mặc định “chưa xác định”, **không tham gia phân quyền hay tính toán**.

### 1.2 Hai lớp khác nhau — không được lẫn
| Lớp | Là gì | Số lượng | Dùng để |
|---|---|---|---|
| **Tài khoản thực tế** (`AccountingAccount`) | Một tài khoản ngân hàng cụ thể hoặc một quỹ tiền mặt có thật | Đúng bằng số tài khoản thật mà PO liệt kê (hiện chưa biết) | Số dư, sao kê, đối soát |
| **Nhóm mục đích** (`purpose`) | Nhãn nói tiền dùng *vào việc gì*: thu/chi kinh doanh, mua hàng, vận hành, lương, tạm ứng, nghĩa vụ nhà nước… | Danh sách ngắn, tổ chức tự chọn | Báo cáo, phân loại; **không** tạo thêm tài khoản |

Các mô tả trước đây (“tài khoản vận hành”, “tài khoản kế toán nội bộ”, “tài khoản doanh nghiệp chỉ giao dịch nhà nước”…) là **nhóm mục đích**, chưa phải danh sách tài khoản vật lý. Một tài khoản vật lý có thể phục vụ nhiều nhóm mục đích, và một nhóm có thể đi qua nhiều tài khoản. Bản trước của tài liệu này đã coi mỗi nhóm là một tài khoản riêng — **đó là sai và đã bỏ**.

### 1.3 Bốn loại dòng tiền (phân biệt bằng nhãn trên giao dịch, không bằng tài khoản)
| Loại | Ví dụ | Ghi nhận | Ảnh hưởng |
|---|---|---|---|
| Thu/chi kinh doanh | Nhận tiền khách, mua hàng | Hồ sơ INCOME/EXPENSE/RECEIVABLE/PAYABLE + khoản thu/chi | Vào báo cáo thu/chi |
| Chi vận hành | Chi phí văn phòng, vận hành | Hồ sơ EXPENSE (nhóm vận hành) | Vào báo cáo chi phí |
| Tiền được cấp | Chuyển tiền vào quỹ làm việc / quỹ lặt vặt (cách cũ: ~10 triệu) | **Chuyển nội bộ** loại `GRANT`, chỉ khi thật sự có chuyển giữa hai nơi giữ tiền mà PO khai báo | Không là thu, không là chi phí |
| Chuyển nội bộ | Chuyển giữa hai tài khoản/quỹ của công ty | `AccountingTransfer` hai chân | Không vào thu/chi; số dư từng nơi đổi, tổng không đổi (trừ phí) |

Lương và tạm ứng giữ nguyên quy tắc hiện có (tạm ứng không là chi phí đến khi quyết toán; lương theo phiếu lương và duyệt Payroll).

Quy trình chuẩn (không đổi): `Kế toán thu/chi → giao dịch ở ngân hàng → nhập sao kê → tìm khoản tương ứng → kế toán xác nhận khớp / xử lý chênh lệch → trạng thái đối soát → báo cáo`.

## 2. Đối chiếu với tài liệu 13–21 và code thực tế

### 2.1 Quyết định bị thay thế
| Mã | Trạng thái cũ | Trạng thái mới |
|---|---|---|
| D-01 tách người duyệt / người chi | Đề xuất | **Hủy cho thu/chi thường.** Không còn người duyệt. Giữ nguyên cho **Payroll** (duyệt lương vẫn bắt buộc) |
| D-02 SUPER_ADMIN duyệt, Kế toán chỉ kiểm tra | Đề xuất | **Hủy cho thu/chi thường.** SUPER_ADMIN giám sát, xử lý ngoại lệ, không duyệt từng khoản. Payroll giữ nguyên |
| D-03 Kế toán tự kiểm tra, không tự duyệt | Đề xuất | **Hủy.** Thay bằng “xác nhận khớp” ở đối soát và “thiếu chứng từ” (mục 5) |
| D-04 Nhân viên đề nghị tạm ứng/hoàn chi | Đề xuất | **Chưa xác nhận lại.** Nếu giữ: đề nghị chỉ là thông báo cho kế toán; kế toán tự thực hiện, không có chuỗi duyệt (hỏi ở mục 9) |
| D-16 Danh mục đối tượng | Đã làm | Giữ nguyên |
| Tài liệu 21 Phần C (kiểm tra → duyệt → người chi → báo chi → ghi nhận) | Đề xuất | **Thay thế toàn bộ** bằng mục 4–6 bên dưới. Không tạo `AccountingSettings.approvalMode/checkMode/paymentSeparation`, `payerId`, `AccountingPaymentReport` |

Tài liệu 20 mục 12–13 và 21 được gắn ghi chú “đã thay thế bởi 22”.

### 2.2 Code hiện tại — những gì **đang cản** mô hình mới (đo trên code)
1. `workflow.pay` bắt buộc `requireState(e, ["APPROVED"])`; muốn ghi chi phải qua `SUBMIT → APPROVE` do người khác (`requireOtherActor`, kể cả SUPER_ADMIN).
2. `bank.matchMovement` chỉ khớp khoản có `status = 'APPROVED'`, 1 dòng sao kê ↔ 1 khoản, số tiền bằng nhau; **không có đường “tạo khoản từ dòng sao kê”**.
3. Tài khoản ngân hàng chỉ là **chuỗi** `AccountingBankTransaction.account` (ví dụ “ACB …”); **không có danh mục tài khoản, số dư đầu kỳ, hay số dư**. `AccountingMovement` không biết tiền đi qua tài khoản nào.
4. Ràng buộc duy nhất của khoản chi là `(organizationId, method, reference)` — **không có tài khoản**. Một lần chuyển nội bộ thường mang cùng mã ở hai tài khoản (chân ra và chân vào) ⇒ chân thứ hai sẽ đụng ràng buộc. Vì vậy chuyển nội bộ **không** được mô hình hóa bằng hai movement thông thường.
5. Giao diện: nút “Gửi duyệt”, hàng đợi “Chờ duyệt”, `nextStep` cho SUBMITTED, `FourStatusBar` nói “Chờ duyệt”, nội dung Hướng dẫn nói “bạn không tự duyệt được hồ sơ do mình lập”. Các chuỗi này phải đổi theo mô hình mới nhưng **chỉ cho loại không phải lương**.
6. **Những phần phải giữ nguyên:** chống trùng (id+requestHash, unique tham chiếu, unique `AccountingBankTransaction(org,account,reference)`, `movementId UNIQUE`), khóa hàng + version, audit/history, tách tenant, RLS, thanh toán từng phần, đảo (REVERSAL), điều chỉnh có duyệt (`AccountingAdjustment`), quyết toán tạm ứng, **toàn bộ duyệt Payroll** (`sourceSlip`, kiểm số tiền phiếu lương khi duyệt/chi).

## 3. Mô hình dữ liệu đề xuất (additive; `AccountingAccount` đã làm ở M0, phần còn lại theo mục 8)

```
AccountingAccount(id, organizationId, name, type: BANK|CASH,            -- tài khoản THỰC TẾ, không phải nhóm mục đích
                  bankName NULL, accountNumberLast4 NULL, statementAccountKey,  -- khóa khớp với sao kê nhập tay
                  holderNote NULL,                                     -- ghi chú mô tả, mặc định “chưa xác định”; KHÔNG dùng để phân quyền
                  openingBalance BIGINT, openingDate DATE, isActive, createdBy, createdAt)
AccountingEntry + purpose NULL  (nhóm mục đích: danh sách ngắn do tổ chức chọn; không tạo tài khoản mới)
AccountingMovement      + accountId NULL            -- NULL = dữ liệu cũ, gán dần qua màn hình chuẩn hóa
AccountingBankTransaction + accountId NULL          -- giữ cột `account` (chuỗi) để không mất lịch sử; map khi chuẩn hóa
AccountingTransfer(id, organizationId, fromAccountId, toAccountId, amount, date, purpose: GRANT|INTERNAL|RETURN_FUND /* chỉ khi PO xác nhận có chuyển giữa hai nơi giữ tiền */,
                  note, createdBy, outBankTxId NULL UNIQUE, inBankTxId NULL UNIQUE, requestHash, status)
AccountingEntry + postedWithoutApproval BOOL / flag   -- loại không phải lương: xem 4.1
AccountingSettings(organizationId, largeAmountThreshold NULL /* NULL = không cảnh báo, không có giá trị mặc định */, unreconciledDays DEFAULT 3, ...)
AccountingBankTransaction + reviewStatus: UNMATCHED|MATCHED|NEEDS_REVIEW|IGNORED(reason)
```
- `AccountingMovement` unique đổi dần thành `(organizationId, accountId, method, reference)` **chỉ khi** `accountId` bắt buộc cho dữ liệu mới; dữ liệu cũ giữ ràng buộc cũ (partial index) để migration không gãy.
- `statementAccountKey` thay cho việc gõ tay chuỗi “ACB…” mỗi lần nhập: chọn tài khoản từ danh sách ⇒ **giảm nhập liệu** và chặn sai tên tài khoản.
- Số dư tài khoản = `openingBalance + Σ vào − Σ ra` (movement có `accountId`, trừ REVERSAL đúng dấu) `± chuyển nội bộ`. Số dư sao kê (nếu người dùng nhập) chỉ để **so sánh**, không ghi đè.

## 4. Luồng nghiệp vụ mới (đối soát là trung tâm)

### 4.1 Ghi nhận thu/chi (loại không phải lương)
- Kế toán lập hồ sơ (wizard Pha 2 giữ nguyên) và **bấm “Ghi nhận chi/thu”** ngay: hồ sơ chuyển **DRAFT → APPROVED** trong một transaction với lịch sử `POST_DIRECT` (người thực hiện = kế toán; **không** `requireOtherActor`; cờ `autoApproved`). Trạng thái APPROVED được giữ để **không phá** `pay/settle/adjust/match` và mọi truy vấn hiện có. Đây là thay đổi nhỏ nhất đạt mục tiêu “không chờ duyệt”.
- Tiếp theo (cùng màn hình): nhập số tiền thực chi/thu, **chọn tài khoản**, hình thức, mã tham chiếu → `pay` (idempotent). Không có bản ghi tiền nào được tạo khi chỉ lưu nháp (giữ nguyên).
- **Payroll**: không đổi — vẫn `SUBMIT → APPROVE` bởi người khác, vẫn kiểm `sourceSlip`.
- Cảnh báo (không chặn, **chỉ khi SUPER_ADMIN đã đặt ngưỡng**; không có ngưỡng mặc định): số tiền ≥ ngưỡng → gắn cờ `LARGE_AMOUNT` + vào báo cáo giám sát; số dư tài khoản sẽ âm → cảnh báo hiển thị, **vẫn không tự chặn** (PO chọn chỉ cảnh báo) nhưng ghi cờ.

### 4.2 Nhập sao kê (nhập tay — chưa có tích hợp ngân hàng thật)
- Chọn **tài khoản** từ danh mục; dán/nhập các dòng (tối đa 100/lần như hiện nay); hệ thống chống trùng theo `(org, account, reference)` và từ chối “cùng mã khác nội dung” (đã có).
- Không có chức năng “đồng bộ ngân hàng”, “kết nối ACB”, hay tự động kéo giao dịch; giao diện **không** hiển thị gì gợi ý điều đó.

### 4.3 Đối soát một dòng sao kê — bốn kết quả
| Tình huống | Hệ thống gợi ý | Kế toán làm | Kết quả / không được làm |
|---|---|---|---|
| **Khớp một khoản có sẵn** | Ứng viên: cùng tài khoản, cùng chiều, **số tiền bằng nhau**, ngày ±N, mã/nội dung giống | “Xác nhận khớp” + ghi căn cứ (đã có) | Chỉ gắn liên kết (`movementId`); **không tạo tiền mới** |
| **Chưa có khoản tương ứng** | Điền sẵn từ dòng sao kê: chiều, số tiền, ngày, mã | “Tạo khoản chi/thu từ dòng này” → chọn đối tượng, nhóm, chứng từ | Tạo hồ sơ + movement + liên kết **trong một transaction**; unique `(org,account,reference)` và `movementId UNIQUE` chặn tạo hai lần; nếu hồ sơ thiếu chứng từ → vào danh sách “Thiếu chứng từ” |
| **Chuyển nội bộ** | Hai dòng ở hai tài khoản, đối ngược chiều, cùng số tiền, cùng ngày ±N | “Ghi nhận là chuyển nội bộ” → chọn loại GRANT/INTERNAL | Tạo `AccountingTransfer` gắn hai dòng; **không** vào thu/chi/chi phí |
| **Lệch / bất thường** | Số tiền khác, phí ngân hàng, dòng trùng, khoản có mà sao kê không có | Chọn loại xử lý (bảng 4.4) | Giữ `NEEDS_REVIEW` có lý do; không sửa số liệu âm thầm |

### 4.4 Xử lý chênh lệch (giao dịch chưa khớp)
| Loại | Cách xử lý đề xuất |
|---|---|
| Có sao kê, chưa có khoản | Tạo từ dòng sao kê (4.3) |
| Có khoản, chưa thấy sao kê quá N ngày (cấu hình, mặc định 3) | Hiện trong “Chưa lên sao kê”; không tự hủy |
| Khác số tiền | Nếu là phí/lãi: tạo khoản phí (chi) / lãi (thu) riêng, rồi khớp; nếu khoản sai: điều chỉnh theo quy trình điều chỉnh hiện có |
| Một khoản – nhiều dòng (trả từng phần) | Mỗi dòng khớp một movement (thanh toán từng phần đã có) — **cần mở rộng**: hiện khớp bắt buộc bằng số tiền movement |
| Dòng sao kê trùng | Đã chặn khi nhập; nếu khác mã nhưng trông giống → cảnh báo “có thể trùng” (cùng tài khoản, số tiền, ngày, nội dung) |
| Dòng bỏ qua có lý do | `IGNORED` bắt buộc ghi lý do, hiện trong báo cáo giám sát |

### 4.5 Phân quyền (thay đổi so với hiện tại)
| Vai trò | Quyền |
|---|---|
| SUPER_ADMIN | Xem mọi giao dịch/báo cáo/nhật ký; đặt ngưỡng cảnh báo; xử lý ngoại lệ; **không** phải duyệt thu/chi; vẫn duyệt Payroll |
| ACCOUNTANT | Ghi nhận thu/chi, nhập sao kê, đối soát, tạo từ sao kê, chuyển nội bộ, quản chứng từ/danh mục đối tượng trong tổ chức (không giới hạn theo tài khoản — PO chọn chỉ cảnh báo) |
| IT | Không truy cập nghiệp vụ tài chính (giữ nguyên 403) |
| EMPLOYEE | Chỉ phần được cấp (chưa có đề nghị cho tới khi xác nhận D-04) |

Điều chỉnh sau khi đã ghi nhận/đối soát (sửa số tiền, đảo): **giữ quy trình điều chỉnh có duyệt hiện có** vì đây là kiểm soát thay đổi lịch sử, không phải duyệt từng giao dịch — **mục 9 cần PO xác nhận** có giữ hay để kế toán tự điều chỉnh có audit.

## 5. Trạng thái (vẫn tách bạch)
- **Hồ sơ**: DRAFT → APPROVED (kế toán ghi nhận trực tiếp) / CANCELLED. Payroll giữ DRAFT→SUBMITTED→APPROVED.
- **Thanh toán**: Chưa chi / Chi một phần / Đã chi đủ (từ movement).
- **Ghi sổ**: movement đã tồn tại + gắn tài khoản.
- **Đối soát**: dòng sao kê `UNMATCHED / MATCHED / NEEDS_REVIEW / IGNORED`; hồ sơ: chưa khớp / đã khớp / lệch.
- “Thiếu chứng từ” là **cờ phụ**, không phải trạng thái.

## 6. Màn hình (ưu tiên theo PO)
1. **Tổng quan dòng tiền**: số dư từng tài khoản, vào/ra trong kỳ, số dòng chưa khớp, số khoản thiếu chứng từ, ngoại lệ lớn. (Thay các thẻ KPI đã bỏ ở Pha 1 bằng đúng các con số hành động.)
2. **Danh sách giao dịch thu chi**: lọc theo tài khoản/đối tượng/trạng thái đối soát; mỗi dòng có chứng từ và lịch sử.
3. **Nhập sao kê**: chọn tài khoản → dán dòng → xem trước (mới/trùng/lỗi) → xác nhận.
4. **Đối soát**: hai cột (dòng sao kê ↔ ứng viên) với nút “Khớp”, “Tạo từ dòng này”, “Chuyển nội bộ”, “Bỏ qua (lý do)”.
5. **Giao dịch chưa khớp**: một danh sách làm việc theo loại chênh lệch (4.4).
6. **Sổ tiền gửi ngân hàng**: từng tài khoản: số dư đầu, từng dòng, số dư lũy kế; so với số dư sao kê nếu có.
7. **Báo cáo**: dòng tiền theo tài khoản, chi theo nhóm/đối tượng, đối soát tồn đọng, thiếu chứng từ, chi lớn, chuyển nội bộ/cấp tiền.
- Hướng dẫn trong giao diện cho kế toán mới (khung `components/guide` có sẵn): mỗi màn có “Bạn đang làm gì / làm gì tiếp / sai thì sửa thế nào”.
- Không hiển thị bất cứ chức năng ngân hàng tự động; ghi rõ “Sao kê do bạn nhập”.

## 7. Bảo toàn bắt buộc (không được phá)
Idempotency, unique tham chiếu, khóa phiên bản, giao dịch DB, audit/history, tenant + RLS, đảo bằng REVERSAL, điều chỉnh, quyết toán tạm ứng, Payroll nguyên vẹn, không xóa dữ liệu lịch sử, không chuyển tiền thật, không tự tạo tích hợp ngân hàng, không đổi công thức lương/kế toán.

## 8. Kế hoạch triển khai M0–M5 (đối chiếu code)

Nguyên tắc: mỗi pha thêm cấu trúc trước, **bật hành vi mới chỉ khi dữ liệu cấu hình cần thiết đã có**; migration additive; test PostgreSQL thật; không đụng Payroll; không số dư/tài khoản giả.

### M0 — Danh mục tài khoản vật lý + cấu hình (ĐÃ LÀM, không đổi logic tiền)
- Code: `prisma/schema.prisma` (`AccountingAccount`), migration `20261103090000_accounting_accounts` (additive; CHECK + RLS), `services/accounting/accounts.ts`, route `GET/POST /accounting/accounts`, `PUT /accounting/accounts/:id`, audit `ACCOUNTING_ACCOUNT_CREATE/UPDATE`; web: `AccountCatalog.tsx`, `accountCatalogLogic.ts`, trang `/accounting/accounts`, nút “Tài khoản & quỹ” ở Không gian Kế toán.
- Thiết kế: `type` BANK|CASH; tên, ngân hàng, **chỉ 4 số cuối**, mã trên sao kê; `holderType` UNSPECIFIED|COMPANY|PERSONAL (chỉ mô tả, **không phân quyền**); `bookTreatment` UNDECIDED|COMPANY|FUNDING_SOURCE|OUTSIDE_BOOKS (**chỉ SUPER_ADMIN đổi**); `openingBalance`+`openingDate` **cùng có hoặc cùng trống** (ràng buộc CSDL), âm được, **không bao giờ có giá trị mặc định**; khóa phiên bản; vô hiệu hóa không xóa; **chặn** trùng tên hoặc mã sao kê (do chính người dùng khai báo). **Sửa lỗi thiết kế (M1):** ngân hàng + 4 số cuối **không phải định danh** (hai tài khoản khác nhau có thể trùng), nên chỉ **cảnh báo** `ACCOUNT_POSSIBLE_DUPLICATE` và để người dùng xác nhận “đây là tài khoản khác”; khi sửa tài khoản chỉ hỏi lại nếu đổi ngân hàng/4 số cuối.
- Kiểm: 14 test HTTP thật (không seed gì, 401/403, mặc định “chưa xác định”, validate, trùng + đồng thời, số dư, quyền SUPER_ADMIN, version + 15 vòng đua, tách tenant, **không đổi bút toán/movement/settlement/sao kê**, RLS); 8 test web; migration sandbox cho `migrate diff` rỗng; thử trên giao diện thật.
- **Không** có dữ liệu tài khoản nào trong code, migration hay seed. PO/kế toán tự nhập qua màn hình.

### M1 — Nhập và quản lý sao kê theo tài khoản (ĐÃ LÀM)
**Tái dùng, không viết lại:** `bank.importStatement`, `bank.matchMovement`, `GET /bank`, `BankReconciliation.tsx` và ràng buộc `AccountingBankTransaction(org,account,reference)` giữ nguyên; chỉ mở rộng.
- **Dữ liệu** (migration `20261104090000_accounting_bank_m1`, additive): bảng sao kê thêm `accountId`, `balanceAfter`, `referenceSource` (STATEMENT|GENERATED), `classification` (UNCLASSIFIED|FUNDING|REVENUE|EXPENSE|INTERNAL_TRANSFER, mặc định UNCLASSIFIED), `classifiedBy/At`, `importId`; unique một phần `(org,accountId,reference)`; bảng `AccountingBankImport` (nhật ký mỗi lần nhập: tệp, mã băm, số dòng, mới/trùng, người nhập). Dòng cũ giữ nguyên (`accountId` trống).
- **API** (`services/accounting/bankStatements.ts`): `POST /bank/import/preview` (chạy thử, không ghi), `POST /bank/import` (theo `accountId`; toàn bộ hoặc không: một dòng lỗi hoặc xung đột → không lưu dòng nào), `POST /bank/classify` (hàng loạt ≤100), `GET /bank/imports`, `GET /bank` thêm lọc `accountId`, `direction`, `classification` và trả `accountName`, `balanceAfter`, số chưa phân loại. Khi tổ chức đã khai báo tài khoản mà không gửi `accountId` → 400 `ACCOUNT_REQUIRED`; khi chưa khai báo tài khoản nào, đường nhập cũ vẫn chạy (tương thích).
- **Chống trùng:** theo `(tài khoản, mã tham chiếu)`; cùng mã khác số tiền/ngày/nội dung → `CONFLICT` (từ chối); nhập lại cùng tệp (kể cả người khác, kể cả đồng thời — khóa theo tài khoản) → bỏ qua dòng đã có; sao kê chồng nhau chỉ thêm dòng mới; cùng mã ở hai tài khoản khác nhau là hai dòng. **Dòng không có mã:** mã sinh từ nội dung dòng + số thứ tự trong số các dòng giống hệt, đánh dấu `GENERATED` (hiển thị “tự sinh”). Rủi ro đã biết: hai lần xuất sao kê chồng nhau có dòng giống hệt có thể lệch số thứ tự — vì vậy khi có số dư sau giao dịch nó nằm trong khóa nội dung.
- **Không tự ghi sổ:** nhập sao kê và phân loại **không** tạo hồ sơ, khoản chi/thu, quyết toán, không đổi số dư sổ cái, không đánh dấu đã đối soát (test đếm bảng trước/sau). Dòng đã đối soát với hồ sơ thì không đổi loại ở đây (nghĩa lấy từ hồ sơ).
- **Phân loại, không đoán:** mặc định “Chưa phân loại”; con người chọn “Tiền co-founder cấp” (chỉ tiền vào), “Doanh thu kinh doanh” (chỉ tiền vào), “Chi phí kinh doanh” (chỉ tiền ra), “Chuyển nội bộ” (cả hai chiều). Mỗi đổi loại có lịch sử trước/sau và audit; **chỉ là nhãn**, không tạo bút toán.
- **Định dạng sao kê (trung thực):** **chưa có mẫu ACB thật được xác minh**, nên hệ thống **không tuyên bố** hỗ trợ “định dạng ACB”. Giao diện đọc `.xlsx`/`.csv`, tự nhận cột theo tên tiêu đề chung (`statementImport.ts` → `SYNONYMS`), bỏ qua dòng tổng/số dư đầu-cuối kỳ, cho kế toán sửa ánh xạ cột (nhớ theo tài khoản, theo **tên tiêu đề**), hiện từng dòng lỗi theo số dòng trong tệp, cảnh báo khi số dư sau giao dịch không liền mạch (thiếu dòng/đảo thứ tự). **Việc cần làm khi có tệp ACB thật:** thêm tên cột thật vào `SYNONYMS` và một tệp mẫu (ẩn danh) vào test.
- **Giao diện:** nhập (chọn tài khoản → tệp → kiểm tra cột → xem trước + kiểm tra với hệ thống → xác nhận), bảng có ngày, nội dung, tiền vào, tiền ra, mã tham chiếu, số dư sau GD, phân loại, trạng thái đối soát; lọc theo ngày, tài khoản, chiều, loại, trạng thái; chọn nhiều dòng để phân loại; lịch sử các lần nhập. Không có chức năng “kết nối/đồng bộ ngân hàng”.
- **Kiểm:** 18 test HTTP thật trên PostgreSQL (`accounting-bank-m1-http`), 12 test logic nhập (`statement-import`), bộ đối soát cũ (PGlite) vẫn đạt, luồng khớp cũ chạy trên dòng đã nhập; thử trên giao diện thật (chọn tài khoản, tệp lỗi bị chặn, tệp đúng nhập được, nhập lại không trùng, phân loại). Thử UI phát hiện lỗi đoán dấu phân cách CSV khi có dòng tiêu đề trước hàng cột — đã sửa và có test.
- **Chưa làm (cố ý):** sổ tiền gửi có số dư lũy kế (cần số dư đầu kỳ do PO nhập); gán dòng sao kê cũ vào tài khoản; so số dư sau giao dịch của sao kê với số dư hệ thống tính.

### M2 — Ghi nhận thu/chi trực tiếp (không còn duyệt từng khoản; Payroll giữ nguyên)
> **Trạng thái (2026-11-03): ĐÃ LÀM.** Ghi nhận trực tiếp (`POST`), tạo hồ sơ từ giao dịch ngân hàng, gợi ý đối soát, số dư theo sổ và dashboard co-founder: xem `27-M2-BANK-POSTING-RECONCILIATION-AND-COFOUNDER-DASHBOARD.md`. Phần "cờ tổ chức" và "ngưỡng cảnh báo" bên dưới chưa làm (PO đã chốt không cần duyệt từng khoản thường).
- Code hiện tại cản: `workflow.pay` `requireState(["APPROVED"])`, `transition` SUBMIT/APPROVE + `requireOtherActor`; UI “Gửi duyệt/Chờ duyệt”, `nextStep.ts`, `FourStatusBar.tsx`, `guideContent.ts`.
- Thay đổi: hành động **“Ghi nhận”** cho loại ≠ PAYROLL: DRAFT→APPROVED trong một transaction, lịch sử `POST_DIRECT`, không `requireOtherActor` (giữ APPROVED để `pay/settle/adjust/match` hiện có không đổi); ghi chọn **tài khoản** (cột `accountId` NULL trên `AccountingMovement`) khi đã có danh mục; ngưỡng cảnh báo tùy chọn (trống = tắt) → cờ cho SUPER_ADMIN, không chặn.
- Cổng: bật bằng cờ tổ chức; Payroll bị loại khỏi nhánh mới và có test hồi quy riêng (duyệt, kiểm `sourceSlip`).
- Test: kế toán tự ghi nhận, SUPER_ADMIN không bị yêu cầu duyệt, Payroll vẫn cần người khác duyệt, idempotency, đồng thời.

#### Chuẩn bị M2 — tạo hồ sơ thu/chi từ dòng sao kê và đối soát không ghi trùng tiền (thiết kế đối chiếu code M1)
Điểm xuất phát (đã có từ M1): mỗi dòng sao kê có `classification`, `accountId`, `direction`, `amount`, `date`, `reference`, `movementId` (UNIQUE) và chưa gắn gì với sổ.
1. **Ai được tạo:** chỉ dòng **đã phân loại** và **chưa đối soát** (`movementId IS NULL`). `UNCLASSIFIED` không tạo được (không đoán). `REVENUE`+IN → hồ sơ `INCOME`; `EXPENSE`+OUT → hồ sơ `EXPENSE`. `FUNDING` và `INTERNAL_TRANSFER` **không** tạo hồ sơ thu/chi (thuộc M4: tiền cấp/chuyển nội bộ). Dòng đã đối soát hoặc đã đảo bị từ chối.
2. **Một transaction, khóa dòng sao kê `FOR UPDATE`:** (a) kiểm lại điều kiện; (b) tạo `AccountingEntry` (số tiền, ngày, nội dung, đối tượng/nhóm do kế toán chọn; trạng thái ghi nhận trực tiếp theo M2, không `requireOtherActor`; Payroll bị loại); (c) tạo **một** `AccountingMovement` PAYMENT với `method='BANK'`, `reference` = mã dòng sao kê, `amount/date/direction` đúng dòng sao kê; (d) đặt `AccountingBankTransaction.movementId`; (e) lịch sử `CREATE_FROM_BANK` + `BANK_MATCH` + audit. Lỗi ở bất kỳ bước nào → rollback toàn bộ.
3. **Không ghi trùng tiền (lớp bảo vệ):** `movementId UNIQUE` (một dòng một khoản); khóa dòng `FOR UPDATE` + kiểm `movementId` rỗng (hai người bấm cùng lúc → một thắng, một nhận thông báo rõ); `requestHash`/id yêu cầu của movement (retry không tạo thêm); **cần sửa ràng buộc `(organizationId, method, reference)` của movement thành có `accountId`** vì cùng một mã sao kê có thể xuất hiện ở hai tài khoản (và hai chân chuyển nội bộ) — thêm `AccountingMovement.accountId` (NULL cho dữ liệu cũ; unique một phần cho dữ liệu mới); `AUTO-…` cũng đi qua cùng đường.
4. **Đối soát khớp với khoản có sẵn** giữ nguyên `matchMovement` (không tạo tiền); chỉ mở rộng: bỏ điều kiện `status='APPROVED'` cho hồ sơ ghi nhận trực tiếp khi M2 bật; thêm kiểm `accountId` của movement phải cùng tài khoản của dòng sao kê khi cả hai đã có.
5. **Gợi ý ứng viên** (không tự khớp): cùng tài khoản, cùng chiều, cùng số tiền, ngày ±N, mã/nội dung giống; hiển thị lý do gợi ý.
6. **Giao diện:** trên mỗi dòng đã phân loại: “Khớp với khoản có sẵn” hoặc “Tạo khoản từ dòng này” (điền sẵn, kế toán chỉ chọn đối tượng, nhóm, chứng từ); hàng loạt chỉ cho phân loại, **không** tạo hàng loạt hồ sơ.
7. **Test cần có:** tạo từ dòng → đúng một hồ sơ + một movement + một liên kết; 6 người bấm đồng thời → một thắng; retry cùng id; dòng `FUNDING/INTERNAL_TRANSFER/UNCLASSIFIED` bị từ chối; dòng đã khớp bị từ chối; hồ sơ thiếu chứng từ vào danh sách thiếu chứng từ; cùng mã ở hai tài khoản khác nhau; không đổi số dư dòng khác; Payroll hồi quy.
8. **Cổng:** cờ tổ chức; cần ít nhất một tài khoản đã khai báo và dòng sao kê đã gán tài khoản. Không bật nếu PO chưa xác nhận câu hỏi 5 (điều chỉnh sau ghi nhận) ở mục 9.

### M3 — Đối soát làm trung tâm (chờ M1 + ít nhất một tài khoản có sao kê)
- Code: `bank.matchMovement` (1–1, bằng số tiền, `status='APPROVED'`, `confirm` + ghi căn cứ), `GET /bank` (ứng viên theo số tiền/chiều).
- Thay đổi: **gợi ý ứng viên** cùng tài khoản/chiều/số tiền/ngày ±N; **tạo khoản từ dòng sao kê** (hồ sơ + movement + liên kết trong một transaction; `movementId UNIQUE` + `(org,account,reference)` chống tạo đôi); danh sách “chưa khớp” theo loại chênh lệch (thiếu bản ghi, thiếu sao kê quá N ngày, lệch số tiền, nghi trùng, bỏ qua có lý do); khóa unique movement bổ sung `accountId` cho dữ liệu mới (partial index, không phá dữ liệu cũ).
- Giữ: xác nhận khớp **không tạo thêm tiền**.

### M4 — Tiền co-founder cấp và chuyển nội bộ (chờ PO quyết định bản chất kế toán của tiền cấp, và có ≥2 nơi giữ tiền)
- Code hiện tại: chưa có khái niệm; ràng buộc `(org,method,reference)` khiến một giao dịch hai chân đụng nhau ⇒ **không** mô hình hóa bằng hai movement.
- Thay đổi: `AccountingTransfer(from,to,amount,date,purpose GRANT|INTERNAL, outBankTxId, inBankTxId)`; chân nguồn có thể **nằm ngoài hệ thống** (tài khoản cá nhân chưa khai báo ⇒ chỉ có chân vào, loại `GRANT`, không gán bản chất kế toán). Không vào thu/chi/chi phí; số dư từng nơi đổi, tổng công ty chỉ đổi khi tiền cấp từ ngoài vào.
- Test: không vào báo cáo thu/chi, không tạo trùng, ghép hai dòng sao kê đối ngược.

### M5 — Báo cáo và giám sát SUPER_ADMIN (chỉ đọc)
- Dòng tiền theo **tài khoản thực tế**; chi theo nhóm mục đích/đối tượng; đối soát tồn đọng; thiếu chứng từ; chi lớn (nếu có ngưỡng); tiền cấp; ghi nhận trực tiếp theo người; bỏ qua có lý do.
- Mọi số dư/dòng cộng chỉ tính tài khoản có `bookTreatment` quyết định; tài khoản `UNDECIDED` hiển thị tách riêng “chưa tính”.

### Cổng dữ liệu theo pha
| Pha | Cần dữ liệu cấu hình | Nếu chưa có |
|---|---|---|
| M0 | Không | Làm được ngay (đã làm) |
| M1 | ≥1 tài khoản đã khai báo | Giữ nhập sao kê kiểu cũ |
| M2 | Cờ tổ chức; tài khoản (tùy chọn) | Giữ luồng duyệt hiện tại |
| M3 | Sao kê đã gán tài khoản | Giữ đối soát 1–1 hiện tại |
| M4 | Quyết định bản chất tiền cấp; ≥2 nơi giữ tiền hoặc chân ngoài | Chưa làm |
| M5 | Tài khoản + `bookTreatment` | Hiện “chưa tính” |

## 9. Dữ kiện còn thiếu — PO/kế toán nhập hoặc quyết định (tôi không suy đoán)

Các mục A–B nay **nhập thẳng vào màn hình “Tài khoản & quỹ”** (mỗi tài khoản một lần); không cần gửi cho tôi.
A. Với mỗi nơi giữ tiền thật: tên gọi, loại (ngân hàng/tiền mặt), ngân hàng + 4 số cuối, mã tài khoản trên sao kê; chủ tài khoản/ghi chú (tùy chọn, “chưa xác định” nếu không biết).
B. Số dư đầu kỳ + ngày bắt đầu theo dõi (để trống nếu chưa biết).
C. Quyết định (SUPER_ADMIN/PO): `bookTreatment` của từng tài khoản (đặc biệt tài khoản ACB cá nhân co-founder: `FUNDING_SOURCE`?).

Câu hỏi còn lại:
1. **Bản chất kế toán của tiền co-founder cấp** (góp vốn / cho vay / tạm ứng cho công ty / khác) — quyết định của PO và kế toán thuế; ảnh hưởng báo cáo ở M4–M5.
2. Có đưa **sao kê của tài khoản ACB cá nhân co-founder** vào hệ thống không (để đối soát chân tiền cấp), hay chỉ ghi chân vào ở nơi kế toán giữ?
3. Các **tài khoản cá nhân khác** dùng trong kinh doanh: bao nhiêu, cái nào đưa vào hệ thống — PO tự khai báo; hệ thống không đoán.
4. Quỹ tiền mặt có theo dõi không.
5. Điều chỉnh sau khi đã ghi nhận/đối soát: giữ duyệt điều chỉnh bởi người thứ hai (kiểm soát thay đổi) hay kế toán tự điều chỉnh có audit?
6. Ngưỡng cảnh báo giao dịch lớn (để trống = tắt); số dư âm chỉ cảnh báo hay chặn.
7. D-04 (nhân viên đề nghị tạm ứng/hoàn chi): còn dùng không; nếu có chỉ là thông báo cho kế toán.
8. Tài khoản ACB doanh nghiệp: chỉ cho nhóm VAT/bảo hiểm/đấu giá/Nhà nước (kiểm theo nhóm mục đích) hay chỉ gắn nhãn.

## 10. Việc an toàn có thể làm ngay
- **Đã xong:** M0 (cấu trúc + giao diện cấu hình), test hồi quy, migration sandbox.
- Tiếp theo không cần dữ liệu: thiết kế màn nhập sao kê chọn tài khoản (M1) bằng dữ liệu giả cục bộ; test hồi quy bảo vệ Payroll trước M2; thiết kế chi tiết màn đối soát hai cột (M3).
- **Không làm** cho tới khi có dữ liệu cấu hình: gán sao kê vào tài khoản, bất kỳ phép tính số dư, tiền cấp/chuyển nội bộ, đổi luồng ghi nhận.


> **Cập nhật 2026-11-03:** kết luận "ghi nhận trực tiếp đã chứng minh trên DB thật" trong tài liệu này chỉ đúng với DB dựng bằng `db push`. Trên schema dựng từ migration, ràng buộc `AccountingEntry_check` (`approvedBy<>createdBy`) **chặn** ghi nhận trực tiếp. Xem `30-M2-SELF-APPROVE-CHECK-BLOCKER.md`. Chưa sửa.
