# 02 — Quy trình nghiệp vụ đang được code triển khai

Ngày 02/11/2026. Phân tích tĩnh theo snapshot mô tả trong [01](01-SYSTEM-AUDIT.md). Không xác nhận đã chạy production.

## Quy ước chung

**Nhóm A hiện tại** = ACCOUNTANT, SUPER_ADMIN, IT trong cùng tổ chức. Đây là quyền thực tế, không phải đề xuất giữ nguyên. EMPLOYEE/USER không vào module Accounting.

Các API dưới tiền tố **C = `/api/v1/accounting`**; **P = `/api/v1/admin/payroll`**, có alias `/api/v1/payroll/admin`. Bảng `AccountingEntry` giữ trạng thái hồ sơ; trạng thái thanh toán là giá trị suy ra, không phải state `PAID` lưu riêng.

```mermaid
stateDiagram-v2
    [*] --> DRAFT: lập hồ sơ
    DRAFT --> SUBMITTED: người lập gửi
    REJECTED --> DRAFT: người lập sửa
    REJECTED --> SUBMITTED: người lập gửi lại
    SUBMITTED --> APPROVED: người khác duyệt
    SUBMITTED --> REJECTED: người khác trả lại có lý do
    DRAFT --> CANCELLED: người lập hủy có lý do
    REJECTED --> CANCELLED: người lập hủy có lý do
    CANCELLED --> DRAFT: người lập khôi phục có lý do
    APPROVED --> APPROVED: ghi tiền / quyết toán / đối chiếu / điều chỉnh
```

Ngoại lệ có chủ đích: hồ sơ PAYROLL chưa còn tiền đã trả (`paid=0`) có thể `REFRESH_PAYROLL` từ DRAFT/REJECTED/SUBMITTED/APPROVED về DRAFT, lấy lại tiền nguồn, có lý do và lịch sử. `paid=0` là số ròng, có thể do đã đảo toàn bộ khoản trước đó; không đồng nghĩa chưa từng có giao dịch.

## 1. Thu tiền

1. **Bắt đầu:** kế toán lập hồ sơ INCOME; nếu thu công nợ đã có, dùng RECEIVABLE hiện hữu.
2. **Người thực hiện:** nhóm A lập/ghi nhận; người duyệt thuộc A và khác người lập.
3. **Các bước:** nhập ngày, nội dung, đối tượng, nhóm, tiền → lưu nháp → gửi → người khác duyệt → nhận tiền ngoài hệ thống → nhập từng lần thực thu, ngày, CASH/BANK, mã giao dịch → đối chiếu.
4. **Trạng thái:** Entry DRAFT → SUBMITTED → APPROVED; Movement PAYMENT/IN. Thanh toán suy ra chưa thu, thu một phần, thu đủ.
5. **Điều kiện chuyển:** sửa/gửi chỉ người lập; duyệt chỉ SUBMITTED và không tự duyệt; ghi tiền phải APPROVED, phiên bản hiện hành, tiền dương không vượt `amount-paid`, ngày không tương lai, reference bắt buộc.
6. **API/bảng:** C `/entries`, `/entries/:id/transition`, `/payments`, `/reconcile`; Entry, Movement, History, Document. `workflow.ts:101,147,255,360`.
7. **Kết thúc:** còn phải thu bằng 0; đối chiếu phiên bản hiện hành nếu yêu cầu vận hành. Source không tự đóng hồ sơ hoặc bắt buộc ghép ngân hàng trước khi coi đã thu đủ.
8. **Ngoại lệ:** sai phiên bản → xung đột; retry cùng UUID/nội dung không tăng tiền; reference trùng → chặn; sai dòng tiền → adjustment/đảo.
9. **Thiếu/chưa hợp lý:** có thể ghi cùng tiền thực bằng hai hồ sơ, hai reference khác nhau; chưa có liên kết INCOME với RECEIVABLE để ngăn thu kép; chưa có người nhận tiền/thu ngân được giao riêng. F01, F12.

## 2. Chi tiền

1. **Bắt đầu:** EXPENSE cho khoản chi trực tiếp, PAYABLE nếu trả một nghĩa vụ nợ, ADVANCE/PAYROLL dùng luồng riêng.
2. **Người thực hiện:** nhóm A; người lập khác người duyệt, người ghi tiền có thể chính là người lập hoặc người duyệt.
3. **Các bước:** lập → bổ sung chứng từ hoặc lý do thiếu → gửi duyệt → duyệt/trả lại → thực chi ngoài hệ thống → ghi từng lần → đối chiếu, ghép sao kê nếu BANK.
4. **Trạng thái:** Entry APPROVED không đồng nghĩa đã chi; PAYMENT/OUT chỉ phát sinh khi gọi `pay`.
5. **Điều kiện:** EXPENSE/PAYABLE có ít nhất một Document hoặc missingDocumentReason trước SUBMIT; không đánh giá chất lượng/chứng từ bắt buộc theo loại; điều kiện `pay` như thu tiền.
6. **API/bảng:** C `/entries`, PUT `/entries/:id`, POST `/transition`, `/documents`, `/payments`; Entry, Document, Movement, History; `workflow.transition`, `workflow.pay`.
7. **Kết thúc:** `amount-paid=0`; điều kiện hồ sơ/chứng từ/đối soát hoàn chỉnh không phải một state đóng riêng.
8. **Ngoại lệ:** thiếu chứng từ/lý do chặn gửi; thiếu tiền thực không được xác minh tự động; sai khoản ghi dùng yêu cầu điều chỉnh.
9. **Thiếu/chưa hợp lý:** không có tài khoản chi/quỹ nguồn, số dư khả dụng, người được giao chi, hạn mức theo vai trò; người dùng phải tự xác nhận tiền đã thực chi. Không có bằng chứng kết nối chuyển tiền. F01, F08, F12.

## 3. Phê duyệt hồ sơ

1. **Bắt đầu:** người lập gửi bản DRAFT hoặc REJECTED.
2. **Người thực hiện:** mọi người thuộc A khác người lập, không có cấp duyệt/hạn mức riêng.
3. **Các bước:** SUBMIT → xem thông tin/chứng từ → APPROVE hoặc REJECT kèm lý do → lưu approver/time/history.
4. **Trạng thái:** SUBMITTED → APPROVED/REJECTED; không có Movement tự động.
5. **Điều kiện:** khóa Entry và kiểm tra version nếu client cung cấp; state đúng; người khác; PAYROLL phải còn nguồn PUBLISHED và tiền không đổi.
6. **API/bảng:** POST C `/entries/:id/transition`; Entry/History; PayrollSlip khi PAYROLL; `workflow.transition`, `rules.requireOtherActor`.
7. **Kết thúc:** hồ sơ được phép ghi tiền hoặc trả về người lập để bổ sung.
8. **Ngoại lệ:** tự duyệt bị 403 cả SUPER_ADMIN/IT; REJECT thiếu lý do bị 400; nguồn lương đổi bị chặn; người lập duy nhất không thể tự hoàn tất luồng.
9. **Thiếu/chưa hợp lý:** IT đang được duyệt; không có hàng đợi theo người chịu trách nhiệm; không có quyền approve riêng; backend edit/transition/reconcile/adjustment có thể bỏ qua optimistic version khi không truyền version do helper dùng tham số tùy chọn. Khóa DB vẫn tồn tại, không kết luận mất mọi kiểm soát đồng thời. F01, F11, F17.

## 4. Thực hiện thanh toán

1. **Bắt đầu:** nghĩa vụ APPROVED và còn phải trả/thu.
2. **Người thực hiện:** người chuyển/nhận tiền ngoài hệ thống chưa được mô hình hóa; người ghi nhận thuộc A.
3. **Các bước:** người dùng giao dịch tiền mặt/ngân hàng bên ngoài → lấy bằng chứng/reference → ghi nhận trong Accounting.
4. **Trạng thái:** không có payment order, attempt, PROCESSING/SUCCEEDED/FAILED; chỉ có bản ghi PAYMENT sau xác nhận thủ công.
5. **Điều kiện:** không có bước gọi API ngân hàng hoặc chờ callback; app không biết giao dịch thực có thành công hay không.
6. **API/bảng:** chỉ POST C `/entries/:id/payments`; Movement/Entry/History; `workflow.pay`, `AccountingWorkspace.executeAction`.
7. **Kết thúc:** người dùng xác nhận thực tế, API ghi sổ thành công; không phải settlement ngân hàng được chứng thực.
8. **Ngoại lệ:** mất mạng sau commit phải kiểm tra lại hoặc retry đúng UUID; ngân hàng báo thất bại sau khi đã ghi nhận cần quy trình sửa/đảo thủ công.
9. **Thiếu/chưa hợp lý:** chưa có lifecycle thất bại/hoàn tiền thương mại, thanh toán hàng loạt/phân bổ nhiều nghĩa vụ; cần PO quyết định có xây luồng lệnh thanh toán hay chỉ quản lý ghi nhận. F10, F13.

## 5. Ghi nhận giao dịch và điều chỉnh

1. **Bắt đầu:** xác nhận tiền đã phát sinh hoặc phát hiện dòng ghi sai.
2. **Người thực hiện:** A ghi tiền/yêu cầu điều chỉnh; A khác người yêu cầu phê duyệt điều chỉnh.
3. **Các bước:** PAYMENT → history; khi sai: yêu cầu MOVEMENT/SETTLEMENT + lý do → người khác quyết định → Movement REVERSAL hoặc Settlement VOIDED → tổng tính lại.
4. **Trạng thái:** Adjustment SUBMITTED → APPROVED/REJECTED; Movement gốc giữ nguyên; đảo có chiều ngược nhưng tổng thu/chi trình bày bằng cách trừ khỏi chiều gốc.
5. **Điều kiện:** Entry APPROVED khi tạo yêu cầu; target thuộc cùng Entry/org và chưa đảo/void; một yêu cầu chờ cho mỗi target; quyết định cần note; đảo cần actualDate; không đảo chi ứng nếu làm tổng đã quyết toán/hoàn vượt tiền còn chi.
6. **API/bảng:** POST C `/payments`, `/adjustments`, `/adjustment-decision`; Entry, Movement, Settlement, Adjustment, History; `workflow.ts:255,374,402` và migration unique `originalMovementId`.
7. **Kết thúc:** số sai được đảo/void có dấu vết; nếu cần ghi lại tiền đúng phải có thao tác tiếp theo, không tự tạo khoản thay thế.
8. **Ngoại lệ:** đã đảo thì unique chặn đảo lần hai; chưa có tiền thật hoàn lại nhưng dùng REVERSAL dễ bị hiểu sai; mã reference cũ vẫn giữ, không được dùng lại để ghi tiền sửa.
9. **Thiếu/chưa hợp lý:** chưa phân biệt sửa sai sổ và hoàn tiền kinh tế; không sửa trực tiếp nội dung/số nghĩa vụ APPROVED ngoài refresh nguồn lương; ngày đảo chỉ chặn tương lai, có thể trước ngày khoản gốc. F10, F11.

## 6. Sổ tiền gửi ngân hàng ACB

1. **Bắt đầu:** người dùng lấy sao kê ngoài hệ thống, đổi sang mẫu Excel năm cột.
2. **Người thực hiện:** A; số tài khoản nhập chuỗi tự do, chưa xác nhận chủ tài khoản/công ty hay cá nhân.
3. **Các bước:** tải mẫu → điền `date/reference/direction/amount/description` → nhập account → chọn file → xem trước → xác nhận nhập → tra cứu/xuất.
4. **Trạng thái:** BankTransaction chưa ghép (`movementId=null`) hoặc đã ghép; REVERSED là trạng thái truy vấn suy ra từ Movement bị đảo, không phải bank status lưu riêng.
5. **Điều kiện:** client `.xlsx` 2MB/100 dòng, header chính xác, chặn cell công thức/link; backend 1–100 dòng, ngày thực, tiền dương, IN/OUT, description/reference bắt buộc. Import cùng account/reference/nội dung bỏ qua, khác nội dung rollback batch.
6. **API/bảng:** GET C `/bank`; POST `/bank/import`; BankTransaction/BankHistory; `bank.importStatement`, `BankReconciliation.file`.
7. **Kết thúc:** dữ liệu sao kê do người dùng cung cấp được lưu; chưa xác minh đầy đủ với ngân hàng.
8. **Ngoại lệ:** một dòng lỗi rollback toàn lần nhập; hai import đồng thời của mã mới được unique bảo vệ nhưng request thua có thể nhận 409 thay vì số duplicate; account gõ khác tạo namespace khác.
9. **Thiếu/chưa hợp lý:** chưa có số dư đầu/cuối, running balance, snapshot sao kê có checksum/chủ tài khoản, danh mục tài khoản hoặc API ACB. Không gọi đây là sổ tiền gửi hoàn chỉnh. F08, F09, F15.

## 7. Đối soát ngân hàng và đối chiếu hồ sơ

1. **Bắt đầu:** bank row chưa ghép và đã có Movement BANK tương ứng; hoặc mở Entry APPROVED để đối chiếu nghĩa vụ.
2. **Người thực hiện:** A, không tách người ghi tiền/người đối soát.
3. **Các bước ngân hàng:** chọn row → chọn movement cùng tiền/chiều → kiểm tra người nhận/ngày/account bằng tay → note + confirm → ghép. **Đối chiếu hồ sơ:** nhập số dư nghĩa vụ hiện tại + note → ghi reconciledVersion.
4. **Trạng thái:** bank movementId/matchedBy/matchedAt; Entry có reconciledVersion riêng. Hai trạng thái không tự đồng bộ.
5. **Điều kiện:** ngân hàng cùng org, chưa ghép; movement BANK, không REVERSAL, chưa bị đảo, Entry APPROVED, tiền/chiều khớp; unique movementId ngăn ghép lặp. Hồ sơ chỉ yêu cầu balance bằng số server tính, kể cả khác 0.
6. **API/bảng:** POST C `/bank/:id/match` → BankTransaction/BankHistory/History; POST `/entries/:id/reconcile` → Entry/History. `bank.matchMovement:21`, `workflow.reconcile:360`.
7. **Kết thúc:** bank được liên kết 1–1; hồ sơ đánh dấu đã đối chiếu tại version. Không tạo Movement mới, không cộng/trừ tiền lần nữa.
8. **Ngoại lệ:** sai tiền/chiều/org bị chặn; sau đảo bank hiện cần kiểm tra; chưa có unmatch; không thể ghép một sao kê cho nhiều dòng hoặc ngược lại.
9. **Thiếu/chưa hợp lý:** Movement không có accountId nên backend không thể kiểm tra đúng tài khoản. Ngày/người nhận/reference chỉ do người dùng xác nhận; đối chiếu hồ sơ có thể hoàn tất dù chưa ghép bank. Sau BANK_MATCH không touch Entry, nên không làm đổi reconciledVersion. Cần PO xác nhận hai loại đối chiếu có độc lập hay không. F09, F18.

## 8. Tạm ứng

1. **Bắt đầu:** tạo Entry ADVANCE cho người nhận ứng.
2. **Người thực hiện:** A tạo/chi/quyết toán/nhận hoàn; EMPLOYEE chưa tự lập và theo dõi hồ sơ.
3. **Các bước:** đề nghị → duyệt → PAYMENT/OUT một hoặc nhiều lần → EXPENSE settlement hoặc CASH_RETURN → đối chiếu.
4. **Trạng thái:** Entry vẫn APPROVED; Settlement RECORDED/VOIDED; hoàn tiền tạo ADVANCE_RETURN/IN gắn settlementId.
5. **Điều kiện:** chi không vượt `amount-paid`; quyết toán/hoàn không vượt `paid-returned-expensed`; EXPENSE cần có Document của Entry hoặc lý do thiếu. CASH_RETURN cần method/reference.
6. **API/bảng:** C `/entries`, `/transition`, `/payments`, `/settlements`, `/reconcile`; Entry, Settlement, Movement, Document, History.
7. **Kết thúc:** số ứng cần giải trình = 0. Điều này vẫn có thể xảy ra khi chưa chi hết số đề nghị; source không có nút kết thúc/giảm phần được duyệt chưa dùng.
8. **Ngoại lệ:** chi ứng 3 triệu, quyết toán 2 triệu và hoàn 1 triệu → không tạo chi thêm; đảo chi ứng bị chặn nếu đã quyết toán vượt tiền sau đảo; void chi phí đi qua adjustment.
9. **Thiếu/chưa hợp lý:** chứng từ dùng chung Entry, chưa gắn từng settlement; thiếu vòng duyệt quyết toán riêng, quá hạn ứng và liên kết trừ lương; chưa cho quyết toán vượt tiền ứng với bù chi có kiểm soát. F10, F11, F16.

## 9. Công nợ

1. **Bắt đầu:** Entry RECEIVABLE/PAYABLE, party và dueDate bắt buộc.
2. **Người thực hiện:** A quản lý; chưa có đối tác có ID hoặc người phụ trách thu hồi nợ.
3. **Các bước:** tạo nghĩa vụ → gửi/duyệt → ghi từng lần thu/chi → theo dõi còn lại/quá hạn → đối chiếu.
4. **Trạng thái:** hồ sơ APPROVED, thanh toán suy ra; quá hạn = dueDate trước ngày Việt Nam, còn tiền phải thu/trả.
5. **Điều kiện:** dueDate hợp lệ nhưng không bắt buộc sau ngày hồ sơ; thanh toán giới hạn theo số còn lại; filter mở lấy cả kỳ trước.
6. **API/bảng:** C `/entries?module=debts`, `/summary`, `/payments`, `/reconcile`; Entry/Movement/History; `routes/accounting.ts:95,114,159`.
7. **Kết thúc:** amount-paid = 0; không có xác nhận công nợ của đối tác hay state đóng vĩnh viễn.
8. **Ngoại lệ:** trả từng phần được hỗ trợ; thu/chi vượt bị chặn; đảo thanh toán làm nợ mở lại; sửa giá trị nghĩa vụ đã duyệt chưa có quy trình chuyên biệt.
9. **Thiếu/chưa hợp lý:** chưa có invoice/hợp đồng/party ID, phân bổ nhiều hóa đơn, bù trừ nợ, xóa nợ và báo cáo tuổi nợ chi tiết. Không được tự suy diễn đây là yêu cầu pháp định của sản phẩm; PO/kế toán chốt phạm vi. F11, F12, F16.

## 10. Bảng lương

1. **Bắt đầu:** nhập mức lương theo nhân viên và Excel công cho tháng/năm; hoặc tạo kỳ thủ công bởi SUPER_ADMIN.
2. **Người thực hiện:** A nhập công/hồ sơ lương, chỉnh khoản, lưu/gán tệp và phát hành salary; SUPER_ADMIN riêng cho tạo kỳ thủ công/xóa/thu hồi/mở lại/phát hành bảng công; nhân viên chỉ xem phiếu mình được phát hành.
3. **Các bước đang nối:** import công → tìm/tạo kỳ → khớp nhân viên active trong org → tính các khoản từ profile nếu có, giữ manual override → kiểm tra khoản/file → phát hành phiếu → nhân viên xem → tạo hồ sơ PAYROLL ở Accounting → duyệt/ghi thực chi. Controller/component chuẩn bị lương mới chưa nối, không đưa vào luồng hoạt động.
4. **Trạng thái:** `status` của bảng công và `salaryStatus` của lương độc lập ở Period/Slip. Cùng enum DRAFT/PUBLISHED/REVOKED nhưng API revoke/reopen hiện chỉ đổi `status`. Source kế toán kiểm tra Slip.salaryStatus=PUBLISHED, không kiểm tra Period.salaryStatus.
5. **Điều kiện:** import chỉ kiểm tra Period.status=DRAFT; override chỉ kiểm tra Slip.status=DRAFT; phát hành salary cần có tệp hoặc profile/items, chưa kiểm tra tổng khớp hoặc quy trình hai người. Accounting lấy netSalary dương từ nguồn và unique payrollSlipId.
6. **API/bảng:** P `/import-timesheet`, `/salary-profiles/*`, `/periods/:id/salary-slips`, `/publish-salary`, `/slips/:id/items/:itemId/override`; PayrollPeriod/Slip/Item, EmployeeSalaryProfile, PayrollStatusHistory, Notification/AuditLog, Storage; `PayrollService.ts:1153,1907,2035,2165,2586`.
7. **Kết thúc:** phát hành chỉ công bố phiếu, không thanh toán. Kết thúc trả lương theo Accounting khi paid=amount; chưa có một trạng thái tổng hợp xuyên cả hai module.
8. **Ngoại lệ:** nhân viên thiếu mã/profile được báo theo dòng; batch save có thể thành công một phần; nguồn lương đổi chặn thanh toán tiếp nhưng không điều chỉnh khoản đã trả; tệp và dữ liệu tính toán có thể khác nhau.
9. **Thiếu/chưa hợp lý:** F02–F07, F13: gán tệp có lỗ hổng org; sửa phiếu sau phát hành; tổng tiền không nguyên tử; tổng do client gửi được ưu tiên dù lệch; nhật ký không nguyên tử; hai state và thu hồi thiếu nhất quán. Thông báo “Lương đã về” không chứng minh tiền đã về.

## 11. Báo cáo và khóa kỳ

1. **Bắt đầu:** chọn tháng Accounting hoặc khoảng ngày ngân hàng; muốn chốt kỳ cần kiểm tra nghĩa vụ và sai lệch thủ công.
2. **Người thực hiện:** A xem tổng hợp/xuất sao kê; chưa có vai trò hoặc bước khóa kỳ riêng.
3. **Các bước hiện có:** xem thu/chi tháng → việc đang mở mọi kỳ → hồ sơ chờ duyệt/ứng/nợ → sao kê chưa ghép → xuất bank Excel. `/reports` tổng hợp công/hoạt động, không lấy Accounting để lập báo cáo tài chính.
4. **Trạng thái:** không có AccountingPeriod OPEN/CLOSING/CLOSED; month là bộ lọc. RECONCILE chỉ đánh dấu một hồ sơ tại version.
5. **Điều kiện:** tổng hợp từ Movement theo ngày; nghĩa vụ từ tất cả kỳ; không kiểm tra kỳ đóng trước ghi tiền/đảo/nhập sao kê. Ngày thực chỉ chặn tương lai.
6. **API/bảng:** GET C `/summary`, `/entries`, `/bank?export=1`; Entry/Movement/Settlement/BankTransaction; GET `/api/v1/admin/reports/summary` thuộc báo cáo hoạt động.
7. **Kết thúc:** chưa có kết thúc kỳ được hệ thống cưỡng chế; trạng thái PUBLISHED của Payroll không khóa sổ kế toán.
8. **Ngoại lệ:** ghi lùi ngày/đảo vào tháng cũ thay đổi báo cáo đã xem/xuất; nhiều GET tổng quan không chung snapshot nên có thể chênh tạm khi đang ghi dữ liệu.
9. **Thiếu/chưa hợp lý:** khóa/mở kỳ có duyệt, snapshot báo cáo, số dư đầu/cuối theo quỹ/account, sổ cái/báo cáo kế toán chưa tồn tại. Cần chốt module nội bộ hay có yêu cầu kế toán đầy đủ trước thiết kế. F08, F20.

## Những việc cần Product Owner/kế toán xác nhận

Ai được duyệt từng loại/hạn mức; có cấm người duyệt đồng thời ghi tiền không; quyết toán ứng có cần duyệt riêng; định nghĩa hoàn tiền so với đảo lỗi; công chuẩn và làm tròn lương; việc thu hồi bảng công có thu hồi lương không; tệp hay số tính toán là nguồn chuẩn; tài khoản ACB thuộc ai; xử lý lệnh chi hàng loạt; thời điểm đóng sổ và quy tắc điều chỉnh kỳ cũ; EMPLOYEE được lập loại hồ sơ nào. Chưa áp đặt câu trả lời vào báo cáo hiện trạng.
