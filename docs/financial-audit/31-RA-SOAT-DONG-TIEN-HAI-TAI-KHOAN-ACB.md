# 31 — Rà soát quy trình dòng tiền: hai tài khoản ACB cá nhân

Ngày 05/11/2026. Chỉ phân tích: không sửa code, không migration, không đổi quyền, không tạo dữ liệu, không đụng SePay.

Ký hiệu cho từng kết luận:
- **[MÃ]**: đã xác minh từ source code / schema trên `main` (commit `018babe0`).
- **[NV]**: chủ doanh nghiệp đã xác nhận về nghiệp vụ (tin nhắn ngày 05/11).
- **[ĐX]**: suy luận hoặc đề xuất, **chưa triển khai**.
- **[?]**: chưa đủ thông tin để kết luận.

Giới hạn của bản rà soát: **không đọc dữ liệu production**. Mọi điều về dữ liệu thật (tài khoản nào đã khai báo, sổ quỹ đang đặt tên gì, đã nhập sao kê của ai) đều là [?] cho tới khi được phép chạy một truy vấn **chỉ đọc**.

---

## 1. Quy trình thực tế đã xác minh [NV]

```
ACB cá nhân NGƯỜI CẤP TIỀN ──chuyển khoản──▶ ACB cá nhân KẾ TOÁN ──chi──▶ chi phí hoạt động công ty
```

- **Hai tài khoản, hai vai trò:** cả hai đều là tài khoản ACB cá nhân, nhưng vai trò khác nhau.
- **Kế toán chi:** kế toán dùng tiền được cấp để trả mua hàng, vận hành, lương, tạm ứng và các khoản hợp lệ khác. Không cần duyệt từng giao dịch.
- **Chủ kiểm soát:** chủ kiểm soát bằng theo dõi, đối chiếu và xử lý ngoại lệ.
- **Lương:** duyệt kỳ lương và duyệt điều chỉnh lương vẫn tách riêng.
- **Không thêm gì khác:** không có tài khoản, tầng trung gian hay bước duyệt chi nào khác.

---

## 2. Quy trình đang được code triển khai [MÃ]

Hệ thống hiện có **hai cơ chế song song**, ra đời ở hai giai đoạn khác nhau. Đây là gốc của sự nhầm lẫn.

### 2.1 Cơ chế A: "Sổ quỹ ACB" (bản 02/11), **một sổ duy nhất cho cả tổ chức**

| Điểm | Bằng chứng |
|---|---|
| Bảng `AccountingCashbook` có khóa chính là `organizationId`, nên mỗi tổ chức chỉ có **một** sổ. Cột `account` chỉ là **chữ tự do** (tối đa 80 ký tự), **không** trỏ tới danh mục tài khoản. | `prisma/migrations/20261102100000_accounting_cashbook/migration.sql` |
| Ô "Tài khoản" trên web **điền sẵn** chữ `"ACB LÊ THANH DUY"`. | `apps/web-admin/src/components/accounting/Cashbook.tsx:44` |
| Số dư = số dư đầu kỳ + tổng **mọi** khoản tiền ngân hàng (`method='BANK'`) của tổ chức từ ngày đầu kỳ. **Không lọc theo tài khoản.** | `services/accounting/cashbook.ts` hàm `currentBalance` (khoảng dòng 167–174) và truy vấn sổ (khoảng dòng 103–106) |
| Chỉ SUPER_ADMIN đặt số dư đầu kỳ; có lưu lịch sử thay đổi. | `cashbook.ts` hàm `saveSettings`, bảng `AccountingCashbookHistory` |
| Màn **Kế toán nhanh** trên điện thoại hiện đúng con số này (`GET /accounting/cashbook/balance`). | `apps/mobile/src/api/finance.ts` hàm `getCashBalance`; `routes/accounting.ts` route `/cashbook/balance` |

### 2.2 Cơ chế B: danh mục tài khoản, sao kê, tiền cấp, đối soát (M0–M2, 03–04/11), **theo từng tài khoản**

| Điểm | Bằng chứng |
|---|---|
| **Danh mục tài khoản thật** `AccountingAccount`: mỗi dòng có `holderType` (UNSPECIFIED/COMPANY/PERSONAL), `bookTreatment` (UNDECIDED/COMPANY/FUNDING_SOURCE/OUTSIDE_BOOKS), `openingBalance`/`openingDate` riêng và 4 số cuối. **Tách chủ sở hữu pháp lý khỏi cách tính vào sổ.** Chỉ SUPER_ADMIN đổi `bookTreatment`. | `prisma/schema.prisma` model `AccountingAccount`; `services/accounting/accounts.ts` (`HOLDER_TYPES`, `BOOK_TREATMENTS`, `requireAdminForTreatment`) |
| **Sao kê theo tài khoản:** mỗi lần nhập bắt buộc chọn một tài khoản. Mỗi dòng lưu `accountId` và `balanceAfter`. Chống trùng bằng chỉ mục duy nhất (tổ chức, tài khoản, mã tham chiếu) và mã hash của file. | `services/accounting/bankStatements.ts` (`loadAccount`, `withReference`); migration `20261104090000_accounting_bank_m1` |
| **Phân loại từng dòng sao kê:** UNCLASSIFIED, FUNDING (chỉ cho tiền vào), REVENUE, EXPENSE, PURCHASE, ADVANCE, INTERNAL_TRANSFER. | migration `20261107090000_accounting_m2_posting`; `bankStatements.ts` hàm `classify` |
| **Tiền cấp** `AccountingFundingTransfer`: ghép **một dòng tiền ra ở tài khoản A** với **một dòng tiền vào ở tài khoản B**. Chỉ người làm mới ghép được, phải có bằng chứng; trùng số tiền là điều kiện bắt buộc nhưng chưa đủ. Hai chân bắt buộc thuộc hai tài khoản khác nhau. Mỗi dòng sao kê chỉ được dùng một lần. **Không tạo bút toán thu/chi.** | `services/bank/funding.ts` (`evidenceFor`, `confirm`); migration `20261105090000_bank_provider_integration` (dòng 131–148) |
| **Ghi sổ từ dòng sao kê:** chỉ các loại REVENUE/EXPENSE/PURCHASE/ADVANCE mới tạo hồ sơ. FUNDING và INTERNAL_TRANSFER bị từ chối. Tài khoản phải được SUPER_ADMIN đặt `bookTreatment='COMPANY'`. Ba lớp chống ghi trùng. Không cần người duyệt riêng. | `services/accounting/bankPosting.ts` (`POSTABLE`, `createEntryFromLine`) |
| **Số dư theo sổ của từng tài khoản** (chỉ tài khoản `COMPANY`): **không đưa ra con số** nếu còn khoản tiền không gắn tài khoản, còn dòng chưa ghi sổ hoặc thiếu số dư đầu kỳ. Có ghi rõ "không phải số dư thực tế tại ngân hàng". | `services/bank/cofounder.ts` hàm `bookBalances` |
| **Báo cáo cho chủ:** đã cấp, đã chi, còn lại, chưa quyết toán, tạm ứng chưa quyết toán. Ở cơ chế này "đã cấp" là các dòng FUNDING tiền vào trên tài khoản `COMPANY`. | `cofounder.ts` hàm `cofounderSummary`; web `/accounting/cofounder` (`CofounderDashboard.tsx`) |
| **Kiểm tra sót giao dịch:** số dư ngân hàng mỗi dòng phải bằng dòng trước cộng hoặc trừ số tiền. | `funding.ts` hàm `flowSummary` (`gapsP`) |

### 2.3 Hồ sơ thu/chi nhập tay ("Hồ sơ") [MÃ]

- **Ghi trực tiếp:** kế toán có hành động **POST** để ghi trực tiếp, không cần người duyệt. Lương bị chặn ở cả code và ràng buộc DB. Bằng chứng: `services/accounting/workflow.ts` hàm `transition`; migration `20261108090000_accounting_direct_post_check`.
- **Luồng duyệt cũ vẫn còn:** SUBMIT, rồi người khác APPROVE. Hiện **ai trong nhóm kế toán cũng duyệt được hồ sơ của người khác**. Bằng chứng: `routes/accounting.ts:188` `canApproveNow = () => true`.
- **Thanh toán nhập tay không gắn tài khoản:** khi ghi thanh toán (`pay`) hoặc quyết toán (`settle`), dòng `AccountingMovement` được tạo **không có `accountId`**. Chỉ khoản tạo từ dòng sao kê mới có `accountId`. Bằng chứng: `workflow.ts` hàm `pay` (khoảng dòng 355) so với `bankPosting.ts` (khoảng dòng 75).

### 2.4 Phân quyền [MÃ]

| Câu hỏi | Kết quả | Bằng chứng |
|---|---|---|
| Kế toán tự ghi nhận và thực hiện nghiệp vụ thường? | Có: POST trực tiếp, ghi sổ từ sao kê, phân loại, ghép tiền cấp. | `workflow.ts transition`; `bankPosting.ts`; `routes/bankIntegration.ts:14,81` |
| SUPER_ADMIN giám sát, xử lý ngoại lệ? | Có: số dư đầu kỳ, cách tính vào sổ, kết nối ngân hàng, xem toàn bộ. | `cashbook.ts saveSettings`; `accounts.ts`; `bankIntegration.ts:26` |
| IT bị loại khỏi tài chính? | Có: chỉ ACCOUNTANT và SUPER_ADMIN vào được `/accounting` và `/bank-integration`. | `rules.ts:1-2` `ACCOUNTING_ROLES`; `routes/accounting.ts:26-38`; `bankIntegration.ts:19-21` |
| Duyệt lương giữ nguyên? | Có: kỳ lương và điều chỉnh lương chỉ SUPER_ADMIN, không tự duyệt yêu cầu mình lập. | `routes/payroll.ts:53-61` `requirePayrollAdmin`; `PayrollService.decideAdjustment` |

---

## 3. Những điểm chưa khớp giữa quy trình thực tế và code

| # | Điểm lệch | Loại |
|---|---|---|
| L1 | Quy trình thực tế có **hai** tài khoản, nhưng **Sổ quỹ ACB** (cơ chế A) chỉ có **một sổ**, đặt tên bằng chữ tự do và mặc định là "ACB LÊ THANH DUY". Sổ này cộng **mọi** khoản tiền ngân hàng không phân biệt tài khoản. Nếu số dư đầu kỳ lấy theo tài khoản người cấp tiền, trong khi các khoản chi được ghi là chi từ tài khoản kế toán, thì số dư sổ quỹ đang **trộn hai tài khoản**. | [MÃ] cơ chế; [?] dữ liệu đang nhập là của tài khoản nào |
| L2 | **Màn Kế toán nhanh** (do tôi làm ngày 04/11) hiện con số của cơ chế A với nhãn "Số dư Sổ quỹ ACB". Đây là **số dư theo sổ của một sổ không gắn tài khoản**, không phải số dư ngân hàng và không rõ của ai. Nhãn hiện tại dễ làm người xem hiểu sai. | [MÃ] `apps/mobile/src/screens/FinanceScreen.tsx` |
| L3 | Khoản chi nhập tay không gắn tài khoản. Vì vậy số dư theo sổ của tài khoản kế toán (cơ chế B) **luôn bị chặn** (lỗi `MOVEMENTS_WITHOUT_ACCOUNT`) chừng nào còn khoản chi nhập tay. Trong khi đó cơ chế A vẫn cộng các khoản này. | [MÃ] `cofounder.ts bookBalances`; `workflow.ts pay` |
| L4 | **Hai cách định nghĩa "tiền đã cấp".** `flowSummary` (màn Dòng tiền) tính theo các khoản ghép **đã xác nhận** trong `AccountingFundingTransfer`. `cofounderSummary` (màn Báo cáo chủ) tính theo **dòng tiền vào được gắn nhãn FUNDING** trên tài khoản `COMPANY`. Hai màn có thể ra hai con số khác nhau cho cùng một khoảng thời gian. | [MÃ] `funding.ts` (`fundingP`); `cofounder.ts` (`fundedP`) |
| L5 | "Đã chi" ở `flowSummary` chỉ tính dòng EXPENSE hoặc dòng đã đối soát. PURCHASE/ADVANCE chưa ghi sổ thì không tính. `cofounderSummary` lại tính cả EXPENSE, PURCHASE và ADVANCE. Hai định nghĩa khác nhau. | [MÃ] `funding.ts spentP`; `cofounder.ts spentRowsP` |
| L6 | `TRANSFER_OUT`/`TRANSFER_IN` là **hai hồ sơ độc lập**, không có liên kết cặp. Cơ chế A cộng cả hai vào cùng một sổ. Nếu là chuyển giữa hai tài khoản của công ty thì hai bút toán triệt tiêu nhau trong sổ chung, che mất chuyện tiền đã chuyển sang tài khoản kia. | [MÃ] `rules.ts` `TRANSFER_KINDS`; migration `20261109090000` |
| L7 | Quy trình thực tế "không duyệt từng giao dịch", nhưng luồng SUBMIT → APPROVE vẫn còn song song với POST. Nếu kế toán dùng nhầm luồng gửi duyệt, hồ sơ sẽ nằm chờ ở "Chờ duyệt". | [MÃ] `workflow.ts transition` |

---

## 4. Các nhận định trước đây của tôi chưa đủ căn cứ

1. **Câu "ACB Lê Thanh Duy là tài khoản chính, mọi doanh thu đổ vào đó".** Căn cứ duy nhất là ghi chú trong trí nhớ của tôi (lời chủ ngày 04/11) và chữ điền sẵn trong `Cashbook.tsx:44`. Mã nguồn **không có** dữ liệu nào chứng minh điều này. Câu này **chưa được xác minh**.
2. **Câu "Sổ quỹ ACB đang theo dõi đúng tài khoản này".** Thực tế sổ quỹ là chữ tự do, không gắn tài khoản nào, và cộng mọi khoản tiền ngân hàng (L1). **Sai về cơ chế.**
3. **Câu "Số dư trên Kế toán nhanh là số dư tài khoản chính".** Đó là số dư theo sổ của cơ chế A, không phải số dư ngân hàng, và không rõ thuộc tài khoản nào (L2). **Sai.**
4. **Câu "Khoản chuyển xuống kế toán là tiền cấp vốn".** Code chỉ gọi đó là "tiền cấp" (FUNDING) và cố ý **không** xếp vào thu, chi hay vốn góp. Còn bản chất pháp lý (vốn góp, cho mượn hay tiền cá nhân giao quản lý) **chưa được quyết định**. Tôi dùng chữ "cấp vốn" là **thêm ý không có căn cứ**.
5. **Phần "bốn tài khoản còn lại" trong bản tóm tắt trước.** Phần đó là mô hình đã thảo luận, **không phải** quy trình đang chạy, và không thuộc phạm vi lần này.

---

## 5. Rủi ro kế toán, đối soát và kiểm soát nội bộ

| Rủi ro | Mức | Vì sao |
|---|---|---|
| R1 Số dư sổ quỹ (và Kế toán nhanh) bị hiểu là số dư ngân hàng của một người cụ thể | Cao | L1, L2. Chủ có thể kết luận sai về số tiền kế toán đang giữ. |
| R2 Không tách được tiền cấp chưa dùng của tài khoản kế toán | Cao | L3. Khoản chi nhập tay không có tài khoản nên số dư theo sổ của tài khoản kế toán không bao giờ tính được. |
| R3 Hai màn hình ra hai số "đã cấp" hoặc "đã chi" khác nhau | Trung bình | L4, L5. Mất niềm tin vào báo cáo. |
| R4 Ghi nhận hai lần cùng một khoản chi | Thấp | Một khoản chi nhập tay (không tài khoản) và cùng khoản đó từ dòng sao kê là **hai hồ sơ khác nhau**, trừ khi kế toán chủ động ghép dòng sao kê với hồ sơ có sẵn. Ở chiều ngược lại, `worklist` có nhóm "hồ sơ không thấy trên sao kê" (`recordsMissingOnBank`) để phát hiện. |
| R5 Tiền cá nhân bị tính thành thu chi công ty | Thấp (có chặn) | Chỉ ghi sổ được trên tài khoản mà SUPER_ADMIN đặt là `COMPANY` (`bankPosting.ts`). |
| R6 Bản chất khoản tiền cấp chưa có quyết định | Trung bình | Ảnh hưởng báo cáo tài chính và thuế sau này. Cần kế toán hoặc tư vấn chốt. |
| R7 Giao dịch chưa khớp có bị tính vào số đã xác minh? | Không (cơ chế B) / Có thể (cơ chế A) | Cơ chế B chỉ dùng dòng VERIFIED/MANUAL, dùng chung và không phải dữ liệu thử, và chặn số dư khi còn dòng chưa ghi sổ. Cơ chế A **không** kiểm tra khớp: nó cộng mọi khoản tiền đã ghi. |

---

## 6. Đề xuất mô hình dữ liệu chuẩn cho hai tài khoản ACB [ĐX, chưa triển khai]

Mô hình này dùng lại đúng các bảng của cơ chế B. **Không thêm tài khoản, không thêm bảng:**

1. **Hai dòng trong `AccountingAccount`**, do SUPER_ADMIN khai báo (không suy từ tên):

   | Tài khoản | `holderType` | `bookTreatment` | Ghi chú |
   |---|---|---|---|
   | ACB người cấp tiền | `PERSONAL` | `FUNDING_SOURCE` | Chỉ là nguồn cấp, không tính thu chi công ty |
   | ACB kế toán | `PERSONAL` | `COMPANY` | Tiền công ty giao kế toán quản lý; mọi khoản chi tính ở đây |

   Mỗi tài khoản có số dư đầu kỳ và ngày bắt đầu riêng, lấy từ sao kê thật.
2. **Một lần cấp tiền** = một `AccountingFundingTransfer`, gồm chân ra trên tài khoản người cấp và chân vào trên tài khoản kế toán, được ghép dựa trên bằng chứng.
3. **Mọi khoản chi** = hồ sơ có `AccountingMovement.accountId` = tài khoản kế toán, kể cả khoản nhập tay (sửa L3).
4. **Sổ quỹ** = sổ của **tài khoản kế toán**, tính từ cơ chế B. Cơ chế A chỉ còn để xem lịch sử, hoặc được nối vào tài khoản kế toán.
5. **Bản chất khoản cấp**: thêm một trường hoặc một quyết định ở cấp tài khoản người cấp, do kế toán hoặc tư vấn chốt (xem câu hỏi Q4). Cho tới lúc đó vẫn để là "tiền cấp".

---

## 7. Đề xuất quản lý tiền cấp, tiền chi và tiền chưa sử dụng [ĐX]

Mỗi kỳ, trên **tài khoản kế toán**:

```
Số dư đầu kỳ (sao kê)
+ Tiền cấp đã xác nhận (funding transfer CONFIRMED, chân vào)
+ Tiền vào khác (nếu có, phải phân loại)
− Chi phí / mua hàng (hồ sơ EXPENSE)
− Tạm ứng đã chi (ADVANCE) ; + tạm ứng hoàn lại
= Số dư theo sổ  ⟷  so với  Số dư ngân hàng (balanceAfter dòng sao kê cuối)
```

- **Tiền cấp chưa sử dụng** = số dư theo sổ của tài khoản kế toán. Chỉ hiện khi **không có trở ngại nào** (đúng cách `bookBalances` đang làm).
- **Tiền chưa quyết toán** = đã cấp − đã chi có chứng từ. Tạm ứng chưa quyết toán tách riêng.
- **Chênh lệch** giữa số dư theo sổ và số dư ngân hàng phải được giải thích, chưa giải thích thì hiện cảnh báo.
- **Một định nghĩa duy nhất** cho "đã cấp" và "đã chi", dùng chung cho mọi màn (sửa L4, L5).

---

## 8. Đề xuất giao diện [ĐX]

- **Kế toán, ba việc:**
  1. Nhập sao kê **tài khoản kế toán** (và sao kê tài khoản người cấp, nếu chủ muốn ghép tiền cấp tự động).
  2. Phân loại từng dòng: tiền cấp, chi phí, mua hàng, tạm ứng hoặc hoàn tạm ứng, đính kèm chứng từ.
  3. Xem "Việc còn lại" (dòng chưa phân loại, hồ sơ chưa có trên sao kê).

  Không có nút "gửi duyệt" cho khoản thường.
- **Chủ, một màn:**
  - Đã cấp kỳ này; đã chi theo nhóm; tạm ứng đang treo.
  - **Số dư theo sổ và số dư ngân hàng của tài khoản kế toán**, kèm chênh lệch.
  - Danh sách ngoại lệ: khoản không chứng từ, khoản lớn bất thường (chỉ cảnh báo), giao dịch chưa phân loại quá 3 ngày.
- **Mobile Kế toán nhanh:**
  - Đổi nhãn số dư thành "Số dư theo sổ (chưa đối chiếu ngân hàng)".
  - Ghi rõ tài khoản nào.
  - Khi cơ chế B chưa tính được thì hiện lý do thay cho con số.

  Cần sửa ngay cả trước khi đổi mô hình (L2).

---

## 9. Danh sách chức năng

| Chức năng | Trạng thái | Bằng chứng |
|---|---|---|
| Danh mục nhiều tài khoản, tách chủ sở hữu và cách tính vào sổ | **Có** | `AccountingAccount`, `accounts.ts` |
| Số dư đầu kỳ riêng từng tài khoản | **Có** (trong danh mục) | `AccountingAccount.openingBalance/openingDate` |
| Nhập sao kê theo tài khoản, chống trùng | **Có** | `bankStatements.ts`; unique index m1 |
| Phân loại dòng sao kê | **Có** | `classify` |
| Ghép tiền cấp giữa hai tài khoản, có bằng chứng, chống ghép trùng | **Có** | `funding.ts confirm`; `UNIQUE outTxId/inTxId` |
| Ghi thu/chi từ dòng sao kê, không cần duyệt, chống trùng | **Có** | `bankPosting.ts` |
| Ghi hồ sơ nhập tay trực tiếp (POST) | **Có** | `workflow.ts` |
| Số dư theo sổ từng tài khoản, không bịa số | **Có nhưng thường bị chặn** | `bookBalances` + L3 |
| Báo cáo đã cấp / đã chi / chưa quyết toán | **Có, hai định nghĩa khác nhau** | L4, L5 |
| Phát hiện sót giao dịch qua số dư | **Có** | `flowSummary gapsP` |
| Khoản chi nhập tay gắn tài khoản | **Thiếu** | `workflow.ts pay` không có `accountId` |
| Sổ quỹ gắn với một tài khoản cụ thể | **Chưa đúng** | `AccountingCashbook` một sổ, chữ tự do |
| Kế toán nhanh (mobile) phản ánh đúng tài khoản và đúng loại số dư | **Chưa đúng** | L2 |
| Liên kết cặp chuyển nội bộ | **Thiếu** | L6 |
| Ghi nhận bản chất pháp lý của khoản cấp | **Thiếu (chờ quyết định)** | Q4 |
| Đồng bộ ACB tự động (SePay) | **Code có, chưa bật** | ngoài phạm vi |

---

## 10. Câu hỏi nghiệp vụ chưa thể kết luận từ code

- **Q1.** Tài khoản người cấp tiền là của ai, 4 số cuối là gì? Có phải tài khoản này nhận **toàn bộ** doanh thu kinh doanh không? (Code không trả lời được; ghi chú cũ chưa đủ làm căn cứ.)
- **Q2.** Tài khoản kế toán là tài khoản nào (4 số cuối)? Từ ngày nào bắt đầu theo dõi, số dư đầu kỳ bao nhiêu (theo sao kê)?
- **Q3.** Số dư đầu kỳ và các dòng đang có trong "Sổ quỹ ACB" (cơ chế A) trên production là của tài khoản nào? → Cần chạy **một truy vấn chỉ đọc** trên production để biết. Truy vấn cần đọc `AccountingCashbook`, `AccountingAccount`, số lượng `AccountingBankTransaction` theo `accountId`, số `AccountingMovement` BANK không có `accountId`, và `AccountingFundingTransfer`. Tôi chưa chạy vì chưa được phép.
- **Q4.** Về bản chất, khoản cấp là gì: góp vốn, cho công ty mượn, hay tiền của chủ giao kế toán quản lý (chưa thuộc công ty)? Câu này cần chủ và kế toán (hoặc tư vấn thuế) quyết định, code không được tự gán.
- **Q5.** Kế toán có chi **tiền mặt** không? Nếu có, cần một quỹ tiền mặt riêng, nếu không thì sổ sẽ lệch với ngân hàng.
- **Q6.** Có khi nào tài khoản kế toán nhận tiền từ nguồn khác (khách trả tiền, hoàn tiền) không? Nếu có, các khoản này phải được phân loại riêng, không phải tiền cấp.
- **Q7.** Có giữ luồng "gửi duyệt" cho hồ sơ thường không, hay ẩn đi để kế toán chỉ dùng "Ghi nhận"?

---

**Bước tiếp theo được đề xuất, chờ chủ quyết định:**
1. Cho phép chạy truy vấn **chỉ đọc** ở Q3.
2. Trả lời Q1, Q2, Q4.
3. Sau đó mới thiết kế sửa L1–L6.

Riêng nhãn số dư trên Kế toán nhanh (L2) có thể sửa sớm vì chỉ đổi chữ, không đổi logic.
