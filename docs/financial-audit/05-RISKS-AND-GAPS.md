# 05 — Rủi ro, khoảng trống và UX

Ngày 02/11/2026. **Phân tích tĩnh, chưa tái hiện runtime/production.** P0 là rủi ro tiền/dữ liệu/bảo mật; P1 là thiếu/sai quy trình; P2 là trải nghiệm; P3 là tối ưu sau này. Mức ưu tiên không chứng minh sự cố đã xảy ra. Các đường dẫn bắt đầu từ gốc repository; số dòng theo working tree tại thời điểm đọc.

## P0 — Cần xử lý trước khi mở rộng sử dụng

### F01. IT được ghi tiền, duyệt nghiệp vụ và tác động tài khoản người duyệt

- **Bằng chứng:** `apps/api-server/src/services/accounting/rules.ts:1` ACCOUNTING_ROLES; `routes/accounting.ts:18` requireAccounting; `routes/payroll.ts` requirePayrollOrAccountant; `services/AuthorizationService.ts` hasPermission; `utils/accountAuthority.ts:3`; `controllers/admin/accounts.controller.ts:296` resetPassword.
- **Tình huống:** một IT khác người lập gọi APPROVE, PAYMENT hoặc quyết định điều chỉnh; guard cho qua như ACCOUNTANT. IT cũng có thể reset/khóa tài khoản SUPER_ADMIN cùng org theo các kiểm tra hiện có.
- **Hậu quả:** quyền kỹ thuật trở thành quyền tài chính thường trực, không cần ủy quyền bảo trì, trái định hướng sản phẩm. Không kết luận mọi IT đã lạm dụng quyền.
- **Đề nghị:** tách quyền xem và quyền ghi/duyệt; bỏ quyền nghiệp vụ thường trực của IT theo chính sách được duyệt; kiểm soát đặc biệt reset/khóa tài khoản có quyền cao; thiết kế ủy quyền bảo trì có phạm vi, thời hạn, nhật ký và phục hồi. Giữ kiểm soát không tự duyệt.
- **Độ chắc chắn:** cao từ source; cần PO chốt ma trận đích và ngoại lệ vận hành.

### F02. Gán file lương thiếu kiểm tra tenant, kỳ và nguồn file

- **Bằng chứng:** `services/PayrollService.ts:2586` assignSalaryFile; `controllers/payroll.ts:569` assignAdminSalaryFile; POST `/api/v1/admin/payroll/periods/:id/assign-salary-file` và alias.
- **Tình huống:** tài khoản nhóm kế toán org A gửi `slipId` thuộc org B. Nhánh có slipId bỏ qua lookup theo org/period và `payrollSlip.update({where:{id:slipId}})` cập nhật file đích. Nhánh userId cũng chưa xác minh nhân viên/kỳ cùng org trước tìm/tạo. `fileKey` do client gửi chưa được xác minh quyền sở hữu/prefix.
- **Hậu quả:** có đường sửa chứng từ xuyên tổ chức; fileKey tùy ý còn có thể được ký URL từ phiếu thuộc org mình nếu biết key hợp lệ của file khác và storage cho phép helper ký. Khả năng đọc file phụ thuộc cấu hình thực tế; lỗi update thiếu scope đã rõ trong source.
- **Đề nghị:** xác minh target slip, period, employee và file cùng org, đúng kỳ, đúng trạng thái; không dùng client key trực tiếp làm chứng cứ quyền truy cập. Kiểm tra chéo các alias.
- **Độ chắc chắn:** cao cho thiếu backend scope; chưa khai thác hoặc gọi API thật.

### F03. Có đường sửa phiếu đã phát hành và thay nguồn thanh toán sau khi đã trả

- **Bằng chứng:** `PayrollService.saveSalarySlip:2165` không state guard; `overridePayrollItem:1907`/reset chỉ xét `slip.status`; `importTimesheet:1153` chủ yếu xét `period.status`; `replaceSalarySlipFile:2637` không kiểm tra trạng thái phát hành. API save/batch/override/import/file đều đã mount.
- **Tình huống:** salaryStatus=PUBLISHED nhưng status bảng công vẫn DRAFT. Người dùng sửa khoản/import công hoặc gọi save salary, số tiền nguồn thay đổi mà salaryStatus không về nháp. Thậm chí saveSalarySlip không chặn kỳ đã phát hành bảng công. File đã công bố cũng thay được không có vòng duyệt điều chỉnh riêng.
- **Hậu quả:** nhân viên thấy phiếu thay đổi sau công bố; Accounting đã trả theo số cũ nhưng nguồn mang số mới. Kiểm tra nguồn trong `workflow.pay` chỉ chặn lần ghi tiền tiếp theo, không bảo vệ nguồn đã trả trước đó.
- **Đề nghị:** thống nhất bất biến phát hành/đã trả ở mọi đường ghi; thay đổi sau phát hành qua phiên bản điều chỉnh có duyệt và liên kết nghĩa vụ đã trả. Không tự sửa lịch sử tiền cũ.
- **Độ chắc chắn:** cao; quy tắc thu hồi/chỉnh lương cần kế toán xác nhận.

### F04. Sửa khoản lương và tổng tiền không nguyên tử, dễ sai khi đồng thời

- **Bằng chứng:** `PayrollService.overridePayrollItem:1907`, `resetPayrollItemOverride:1960`: đọc toàn bộ items → update một item → tính tổng từ snapshot trước → update Slip, không chung transaction/khóa.
- **Tình huống:** hai người sửa hai item từ cùng snapshot; cả hai item được lưu nhưng tổng cuối có thể chỉ chứa một thay đổi. Hoặc update item thành công, update Slip lỗi.
- **Hậu quả:** tổng thực lãnh không bằng khoản mục, ảnh hưởng số nguồn để lập hồ sơ chi lương.
- **Đề nghị:** cập nhật và tính lại tổng từ dữ liệu được bảo vệ trong cùng transaction; mọi writer tuân thủ cùng quy tắc khóa/version. Kiểm thử hai kết nối DB độc lập, không chỉ mock tuần tự.
- **Độ chắc chắn:** cao theo cấu trúc thao tác; chưa chạy thử cạnh tranh.

### F05. API lương chấp nhận tổng thực lãnh lệch khoản mục

- **Bằng chứng:** `PayrollService.ts:2231` tạo warnings; `:2248`–`:2254` ưu tiên total/netSalary client gửi; `publishSalaryPeriod:2035` kiểm tra sẵn sàng theo file/profile/items, chưa kiểm tra tổng tiền khớp.
- **Tình huống:** items có tổng 5 triệu nhưng client gửi netSalary 50 triệu; service cảnh báo rồi lưu số client. Phiếu đủ điều kiện phát hành có thể thành nguồn Accounting 50 triệu nếu được phát hành.
- **Hậu quả:** nguồn chi lương không nhất quán với bảng kê khoản mục; warnings không bảo vệ bất biến tiền.
- **Đề nghị:** kế toán chốt nguồn chuẩn; tính tổng trên server hoặc biểu diễn chênh lệch bằng khoản điều chỉnh được duyệt. Chặn phát hành khi vi phạm quy tắc đã thống nhất; giới hạn số an toàn trước chuyển Number/BigInt.
- **Độ chắc chắn:** cao. Chưa kết luận số nào đúng về nghiệp vụ khi tệp và khoản mục khác nhau; cần xác nhận.

### F06. Audit Payroll không bảo đảm cùng giao dịch; SUPER_ADMIN bị thiếu tầm nhìn

- **Bằng chứng:** `utils/auditLogger.ts:88` logAuditEvent fire-and-forget, bắt lỗi; controller save/override/file gọi sau ghi dữ liệu. `controllers/audit.ts:243` whitelist cho SUPER_ADMIN không gồm PAYROLL_* và loại actor IT. AccountingHistory trong workflow là cơ chế riêng, có transaction.
- **Tình huống:** save salary commit, tiến trình dừng trước ghi AuditLog; hoặc audit insert lỗi chỉ log console. Chủ doanh nghiệp vào Nhật ký cũng không thấy Payroll/IT dù bản ghi tồn tại.
- **Hậu quả:** thay đổi dữ liệu lương không có dấu vết bền vững đầy đủ hoặc không được người kiểm soát nhìn thấy; metadata hiện không đủ before/after để phục hồi mọi thay đổi.
- **Đề nghị:** audit nghiệp vụ quan trọng cùng transaction hoặc cơ chế bền vững tương đương; quyền đọc tài chính đầy đủ cho SUPER_ADMIN theo org; lưu trước/sau và liên kết yêu cầu điều chỉnh. Xác minh grants/retention/khả năng phục hồi riêng.
- **Độ chắc chắn:** cao; không khẳng định đã mất log trong DB thật.

## P1 — Khoảng trống quy trình

### F07. Hai vòng đời bảng công và phiếu lương chưa được đồng bộ rõ

- **Bằng chứng:** PayrollPeriod/Slip có status và salaryStatus; `revokePeriod:913`, `reopenPeriod:976` chỉ đổi status; Accounting `sourceSlip` chỉ xét Slip.salaryStatus; mobile xét cả Slip và Period.salaryStatus.
- **Tình huống:** thu hồi bảng công, phiếu lương vẫn PUBLISHED và còn làm nguồn thanh toán. Xóa kỳ khi status=DRAFT cũng chưa chặn riêng salaryStatus=PUBLISHED; FK Accounting có thể chặn nếu đã có hồ sơ nhưng không thay thế kiểm soát phát hành.
- **Đề nghị:** chốt ý nghĩa thu hồi mỗi loại và ảnh hưởng đến nguồn đã trả; có state machine rõ cho hai loại, lý do lịch sử phân biệt. Không tự coi hai trạng thái phải gộp thành một.
- **Tác động:** người dùng hiểu sai phạm vi thu hồi; nguồn đã công bố có thể bị xóa nếu chưa có liên kết cản trở. Cao từ source, chính sách cần xác nhận.

### F08. Chưa có khóa kỳ kế toán hoặc số dư quỹ/tài khoản có căn cứ

- **Bằng chứng:** `workflow.pay/settle/decideAdjustment`, `rules.actualDate` chỉ chặn ngày tương lai; schema không có AccountingPeriod/BankAccount/CashFund/opening balance; GET `/accounting/summary` là tổng dòng tiền.
- **Tình huống:** người dùng đã xuất báo cáo tháng trước, sau đó ghi lùi ngày vào tháng đó; báo cáo đổi. Không thể lấy tổng thu trừ chi trong tháng làm số dư ACB khi chưa có đầu kỳ và dữ liệu đầy đủ.
- **Đề nghị:** chốt yêu cầu chốt/mở kỳ, điều chỉnh kỳ cũ và số dư đầu/cuối theo từng tài khoản. Đây là thiếu quy trình, chưa phải bằng chứng hệ thống đang tính sai một số dư ngân hàng đã triển khai.
- **Độ chắc chắn:** cao trong phạm vi module đã đọc; cần xác nhận công cụ ngoài repo.

### F09. Ghép sao kê chưa kiểm tra được tài khoản và thiếu sửa ghép sai

- **Bằng chứng:** `bank.matchMovement:21`; Movement không có accountId; unique movementId chỉ cho ghép 1–1; không có unmatch route. `BankReconciliation.tsx` chỉ cho thao tác khi movementId rỗng.
- **Tình huống:** hai tài khoản có khoản OUT cùng tiền, chọn nhầm vẫn qua kiểm tra backend nếu cùng org và đủ điều kiện; account/ngày/người nhận do người dùng xác nhận bằng tay. Sau ghép sai hoặc đảo khoản gốc chỉ còn cảnh báo, chưa có quy trình phục hồi liên kết.
- **Đề nghị:** mô hình hóa tài khoản và căn cứ ghép, thiết kế bỏ ghép/ghép lại có lý do và lịch sử; chốt phân bổ một–nhiều cho chuyển khoản hàng loạt/phí gộp. Không tự ghép chỉ theo tiền.
- **Độ chắc chắn:** cao; không khẳng định mọi manual match đều sai.

### F10. Thất bại, hoàn tiền và quyết toán ứng còn thiếu vòng đời riêng

- **Bằng chứng:** chỉ có PAYMENT/ADVANCE_RETURN/REVERSAL và Settlement EXPENSE/CASH_RETURN; `settle:300` ghi thẳng RECORDED; `decideAdjustment:402` đảo lỗi, không có refund order.
- **Tình huống:** ngân hàng thất bại sau ghi nhận, khách được hoàn tiền thương mại, hoặc quyết toán chi phí cần người duyệt riêng: chưa có state/endpoint chuyên biệt. Dùng đảo sổ để biểu diễn hoàn tiền dễ lẫn với sửa sai. Chi vượt ứng không có luồng bù chi liên kết.
- **Đề nghị:** chốt module chỉ ghi nhận thủ công hay quản lý payment attempts; phân biệt sửa sai/hoàn tiền; thiết kế duyệt quyết toán nếu cần. **Thanh toán một phần đã có**, không liệt kê là thiếu.
- **Độ chắc chắn:** cao về phạm vi hiện tại; yêu cầu bổ sung cần kế toán/PO xác nhận.

### F11. Điều chỉnh nghĩa vụ, phiên bản và ngày hiệu lực chưa đầy đủ

- **Bằng chứng:** `workflow.entry:30` chỉ so version khi expected khác undefined; nhiều handler truyền input.version không kiểm tra bắt buộc; `edit` chỉ DRAFT/REJECTED; adjustment chỉ nhắm movement/settlement; actualDate không so ngày gốc.
- **Tình huống:** client bỏ version khi approve vẫn có thể quyết định trên bản mới nhất thay vì bản đã xem; muốn sửa số nghĩa vụ APPROVED không có quy trình sửa Entry tương ứng; ngày đảo trước ngày giao dịch gốc vẫn hợp lệ về kiểm tra ngày.
- **Đề nghị:** bắt version cho quyết định dựa trên snapshot; chốt quy trình sửa nghĩa vụ đã duyệt và ngày hiệu lực. Giữ khóa dòng hiện có. Không mô tả đây là “mọi thao tác đều thiếu kiểm soát đồng thời”.
- **Độ chắc chắn:** cao từ helper; quy tắc ngày cần kế toán xác nhận.

### F12. Ownership và liên kết nguồn chưa đủ cho nhân viên và chống trùng nghiệp vụ

- **Bằng chứng:** `AccountingEntry.party/category/workplace` là text; role guard loại EMPLOYEE; unique reference chỉ org+method+reference; không có liên kết invoice/claim hay liên kết thu trực tiếp với nghĩa vụ đã có.
- **Tình huống:** cùng hóa đơn được lập một EXPENSE và một PAYABLE, ghi hai mã khác nhau: UUID/reference protection không nhận ra cùng nghiệp vụ. Nhân viên không có hồ sơ ứng của chính mình để theo dõi vì party không phải owner ID.
- **Đề nghị:** xác định loại hồ sơ nhân viên được lập; quan hệ requester/party/source có ID, kiểm tra trùng theo nguồn nghiệp vụ. Giữ UUID/reference để bảo vệ retry, không coi chúng là chống trùng kinh tế tuyệt đối.
- **Độ chắc chắn:** cao về giới hạn model; chưa chứng minh production có bản trùng.

### F13. Gán/thay file có thể commit rồi trả lỗi; retry chưa thống nhất

- **Bằng chứng:** `assignSalaryFile:2586`/`replaceSalarySlipFile:2637` trả raw PayrollSlip có BigInt; controller `assignAdminSalaryFile:569`/`replaceAdminSalarySlipFile:604` gọi res.json trực tiếp. Không tìm thấy BigInt JSON replacer/toJSON trong runtime source đã tìm.
- **Tình huống:** Prisma trả trường BigInt mặc định; update file hoàn tất rồi JSON.stringify của Express lỗi, catch trả 400. Người dùng nhận thất bại dù dữ liệu đổi. Tái nhập/gửi lại có thể sinh file thừa. Batch salary save có kết quả thành công một phần theo dòng, không rollback cả batch.
- **Đề nghị:** chuẩn hóa serialize và phản hồi sau commit; hiển thị rõ kết quả từng dòng; chiến lược retry/idempotency cho tệp và batch. Với pay/settle, UI giữ UUID trong dialog nhưng mở dialog mới tạo UUID mới, nên vẫn cần tra cứu sau timeout.
- **Độ chắc chắn:** cao theo mặc định Prisma/Express và source, chưa chạy tái hiện. Không gọi đây là “thành công giả”: đây là lỗi phản hồi sau ghi dữ liệu.

### F14. Mock storage có thể chạy production với cảnh báo thay vì chặn

- **Bằng chứng:** `src/index.ts:129`, `utils/storage.ts:144`, GET `/files/local/:bucket/*` mount trước auth trong `routes/index.ts`, `controllers/checkins.ts` serveLocalFile chỉ kiểm tra mock flag/path.
- **Tình huống có điều kiện:** production bật TEST_MODE_MOCK_STORAGE=true: tệp lương ghi local disk, helper trả URL không ký/hết hạn, route đọc không yêu cầu auth. Restart môi trường ephemeral có thể mất tệp.
- **Đề nghị:** fail startup cho tổ hợp production+mock, kiểm tra cấu hình triển khai/bucket/backup bằng truy cập chỉ đọc được xác định môi trường. Seed payroll-dev có guard môi trường riêng; fixture test dùng DB nhúng, chưa tìm thấy tự seed tài chính trong entrypoint/Render build đã đọc.
- **Độ chắc chắn:** cao cho đường code, **chưa biết flag production**. Không có bằng chứng dữ liệu thử đã lọt production.

## P2 — Trải nghiệm

### F15. Nhập sao kê cần chuyển đổi tay, dễ nhập sai tài khoản và khó tìm ứng viên

`BankReconciliation.file/template` yêu cầu header tiếng Anh chính xác, nguyên VND, tối đa 100 dòng; account nhập tự do. Danh sách candidates lấy toàn org 50 dòng/trang rồi client mới lọc tiền/chiều của giao dịch đã chọn. Khoản phù hợp có thể nằm nhiều trang sau và người mới tưởng không có. Đề nghị chuẩn hóa lựa chọn tài khoản, preview lỗi theo dòng và tìm ứng viên trên server theo giao dịch; chưa hứa parser tương thích mọi mẫu ACB trước khi có mẫu thật.

### F16. Nhập text lặp lại và giới hạn tra cứu chi tiết

`AccountingWorkspace` dùng party/category/workplace tự nhập; `routes/accounting.ts:198`/`:201`/`:210` giới hạn 200 movements/settlements/adjustments, chưa có paging riêng; payroll-sources LIMIT 500 không paging. Với hồ sơ dài, tổng tính toàn bộ nhưng dòng cũ khó tra và khó chọn để điều chỉnh. Đề nghị danh mục chọn theo nhu cầu, tìm kiếm/paging và thông báo dữ liệu bị giới hạn; lịch sử có paging là điểm tốt cần giữ. Chứng từ chung Entry chưa chỉ rõ chứng từ nào phục vụ settlement nào.

### F17. Quy trình nhiều bước nhưng chưa rõ người chịu trách nhiệm tiếp theo

`AccountingWorkspace.startForm/saveDraft/startAction/executeAction` yêu cầu form → review → lưu → vào chứng từ → gửi → chờ người khác → ghi tiền; mọi action có hai checkbox kiểm tra. Entry hiện creator và trạng thái, chưa có assignee/hạn xử lý; người duyệt không có tên hiển thị riêng trong phần thông tin chính. Người mới biết trạng thái nhưng chưa chắc biết cần nhờ ai. Đề nghị hàng đợi theo trách nhiệm và checklist theo loại thao tác; đo tác vụ trước khi cắt bước kiểm soát.

### F18. Thuật ngữ và thông báo có thể khiến người dùng nhầm đã trả/đã khóa/đã đối soát

`workflow.reconcile` xác nhận số nghĩa vụ, `bank.matchMovement` ghép sao kê, `/reconciliation` lại là kiểm tra công. `PayrollService.publishSalaryPeriod:2035` gửi thông báo “Lương đã về” ngay khi phát hành, chưa có Movement thanh toán. `PayrollWorkflow.tsx` có chữ khóa bản nháp nhưng không phải khóa kỳ kế toán và component này chưa nối. Đề nghị tên riêng cho từng kết quả, “Phiếu lương đã phát hành”, trạng thái tiền độc lập; không coi copy của component chưa mount là lỗi đã hiện cho người dùng hiện tại.

### F19. Luồng chuẩn bị lương mới có code nhưng chưa có đường sử dụng

`PayrollPreparation.tsx` gọi `payrollRunApi.requestSalaryRun` đến `/admin/payroll/periods/:id/prepare-salary`; tìm runtime source không thấy router đăng ký `payrollRun` và không thấy trang import PayrollPreparation/PayrollWorkflow. Người dùng vẫn đi luồng import/modal hiện tại; test gọi controller không chứng minh routing hoạt động. Đề nghị PO xác nhận luồng đích, kiểm tra routing và entry point trước khi dùng ảnh/test controller để công bố tính năng. Đây là tính năng chưa nối, không phải nút đang báo thành công giả.

## P3 — Hoàn thiện kỹ thuật sau kiểm soát cốt lõi

### F20. Thiếu bằng chứng triển khai, kiểm thử xuyên lớp và quan sát vận hành tài chính

Migration/Prisma chưa biểu diễn đồng nhất ngân hàng và SQL-only constraints; `safe` kế toán gom lỗi không biết thành 503 với thông báo chung nhưng không có correlation ID/log lỗi trong wrapper. Tổng quan dùng nhiều snapshot; truy vấn tổng hợp tính lại trên nhiều bảng cần đo với dữ liệu thực. Test Accounting dùng PGlite/auth fixture, payroll-run mock controller; CI đã đọc chỉ có guard performance web, chưa thấy pipeline tài chính bắt buộc. Đề nghị inventory schema thực, kiểm thử HTTP auth/session → DB, cạnh tranh nhiều kết nối, lỗi audit/timeout, logging có request ID và benchmark theo số liệu thực. Những điểm có thể trực tiếp làm sai tiền đã được nâng lên F01–F06; không trì hoãn chúng vì mục này P3.

## Đánh giá từng màn hình từ source

Chưa chạy browser hoặc usability test. Bảng đánh giá không khẳng định kích thước hiển thị, hiệu năng thực tế hay đạt WCAG.

| Màn hình | Hiểu việc cần làm / điểm tốt | Thao tác, nhập lặp, thuật ngữ | Trạng thái, trách nhiệm và lỗi dễ mắc |
|---|---|---|---|
| Tổng quan Accounting | Thẻ chờ duyệt/chờ tiền/ứng/nợ có link lọc; nêu nghĩa vụ mọi kỳ | Kỳ tra cứu và số liệu mọi kỳ cần giải thích nhất quán | Không có assignee; tổng thu/chi không phải số dư xác minh |
| Thu & Chi | Quy trình và form review; API thật | Party/category/workplace gõ lại, form rồi upload rồi gửi | Người lập không tự duyệt; chưa hướng dẫn giao việc cụ thể; nhầm EXPENSE với trả PAYABLE có thể trùng |
| Form tạo/sửa | Có preview tiền, validate VND, bản nháp rõ | Không nhập dấu phân cách, nhiều trường text; đóng form chưa có guard lưu nháp cho nội dung đang nhập | Chỉ sửa nháp/bị trả lại; sai loại sau tạo không đổi được, cần chỉ dẫn xử lý |
| Chi tiết/chứng từ | Tab rõ, file có auth, có lịch sử | Phải chuyển tab cho chứng từ/tiền/điều chỉnh | Có thể bổ sung file sau duyệt ở mọi người nhóm A, có history nhưng chưa phân biệt phiên bản bộ chứng từ được duyệt |
| Ghi tiền từng lần | Nêu rõ thực tế đã diễn ra, hỗ trợ trả một phần, hai xác nhận | UUID/reference và phiên bản là chi tiết cần giải thích bằng hướng dẫn nghiệp vụ | Không chứng minh giao dịch ngân hàng thành công; sau timeout cần kiểm tra trước retry |
| Tạm ứng | Tách tiền đề nghị/đã chi/đã quyết toán/hoàn | Chứng từ chung Entry, thiếu duyệt settlement riêng | Balance ứng bằng 0 không có nghĩa đã chi hết đề nghị; chưa có đóng phần chưa sử dụng |
| Công nợ | Hạn và filter quá hạn, giữ nghĩa vụ từ kỳ trước | Không có đối tác ID, khó tổng hợp cùng khách gõ tên khác | Không có người thu hồi nợ hoặc sửa giá trị nghĩa vụ sau duyệt |
| Thanh toán lương Accounting | Nguồn lấy server, không gõ lại tiền, một hồ sơ/phiếu | Chuyển qua lại Công & Lương và Accounting | Đã phát phiếu khác đã trả; nguồn có thể bị sửa qua API Payroll cũ |
| Bank danh sách/import | Ưu tiên hôm nay/chưa khớp, template/preview/export mọi trang, ghi rõ thủ công | 5 cột tiếng Anh, account text, 100 dòng/lần; default hôm nay dễ bỏ sót ngày cũ nếu không đổi lọc | Chưa có lịch sử import/match riêng trên UI; dữ liệu sao kê tự nhập chưa chứng minh số dư |
| Ghép bank | Checkbox người nhận/ngày/account, note; không phát sinh thêm tiền | Chọn candidates theo trang chưa phù hợp người mới | Cùng tiền/chiều chưa đủ; không unmatch; cần kiểm tra sau đảo |
| Điều chỉnh/lịch sử | Có người khác duyệt, giữ gốc, paging history | Một số event hiện mã kỹ thuật vì HistoryTrail chỉ có nhãn cho tập trường giới hạn | Khó hiểu đảo sổ so với hoàn tiền; thiếu luồng sửa Entry đã duyệt |
| Công & Lương / timesheets | Phân khu công hệ thống và lương Excel; giải thích GPS không đồng nghĩa công | Nhiều nguồn công và màn chuyển hướng cần chỉ rõ nguồn chuẩn | Không có duyệt công thực trong các màn xem bằng chứng; cần tránh coi xem là chốt |
| Kỳ lương / khoản mục / tệp | Có quyền riêng cho destructive action, modal xem/sửa và ghép file | Nhiều modal, hai loại trạng thái, ghép tên file theo employeeCode dạng contains dễ nhầm file có nhiều mã | Salary có thể phát độc lập; sửa/đính kèm cần guard server; auto-match file cần người kiểm tra trước phát |
| Reports / reconciliation | Báo cáo hoạt động có API, xuất và hướng dẫn | Tên báo cáo/đối soát dễ hiểu lầm là tài chính | Không có báo cáo khóa kỳ hoặc sổ ngân hàng trong hai route này |
| Guide | Hướng dẫn 10 mục, ảnh mẫu có nhãn, nêu không chuyển tiền | Dài nhưng có mục lục; cần cập nhật khi quyền thay đổi | Guide hiện cho IT thao tác, trái định hướng mới; không dùng ảnh mẫu làm chứng cứ runtime |

## Đối chiếu các nguy cơ được yêu cầu

| Nguy cơ | Kết quả |
|---|---|
| Ghi tiền lặp | Có UUID/hash, unique reference và khóa; còn trùng nguồn kinh tế khi dùng hồ sơ/mã mới (F12) |
| Duyệt tự thanh toán | Không trong Accounting.transition; phát hành phiếu cũng không chuyển tiền |
| Sai số dư | Accounting tính từ movement/đảo; chưa có số dư quỹ/ACB đủ căn cứ (F08); Payroll totals có lỗi F04/F05 |
| Đồng thời/transaction | Accounting đã có; một số writer Payroll chưa đủ F03/F04/F11 |
| Idempotency | Pay/settle có; import bank exact duplicate có; tệp/batch chưa thống nhất F13 |
| Backend authorization | Guard/auth/session tồn tại; quyền IT quá rộng F01, gán tệp thiếu scope F02 |
| Nút thành công giả | Chưa tìm thấy trong các flow đã nối được đọc; F13 là ghi xong báo lỗi, F19 chưa nối |
| Dữ liệu test production | Chưa có chứng cứ; rủi ro mock flag F14, fixture nhúng và seed-dev có guard |
| Sửa chứng từ đã duyệt | Accounting edit chặn, bổ sung chứng từ có history; Payroll nguồn/file chưa được bảo vệ F03 |
| Thiếu audit | Accounting có atomic history; Payroll async và quyền xem thiếu F06 |
| Match trùng/sai tiền | Unique và amount/direction guard có; account/ngày/người nhận xác minh tay, thiếu unmatch F09 |
| Thất bại/hoàn tiền/trả một phần | Trả một phần có; hoàn ứng có; failure/refund thương mại chưa có lifecycle F10 |

## Câu hỏi cần xác nhận trước thiết kế

1. PO: ma trận hành động, hạn mức và phân tách người lập/duyệt/chi/đối soát; ai ủy quyền bảo trì IT?
2. Kế toán: nguồn chuẩn lương là khoản mục, file hay tổng nhập; công chuẩn/làm tròn; thu hồi loại nào ảnh hưởng thanh toán ra sao?
3. Kế toán: hoàn tiền kinh tế khác đảo lỗi thế nào; quyết toán ứng có duyệt và chi vượt ứng không?
4. PO/kế toán: EMPLOYEE tự lập loại hồ sơ nào; danh mục đối tác/chứng từ nguồn và chống trùng cần đến mức nào?
5. Chủ tài khoản: ACB ONE hay ONE Biz, chủ tài khoản và các tài khoản/quỹ; chưa suy đoán điều kiện tích hợp ngân hàng.
6. Kế toán: báo cáo nội bộ hay sổ kế toán đầy đủ; ngày khóa sổ, mở lại, điều chỉnh kỳ cũ, số dư đầu kỳ và đối soát gộp?
7. Vận hành: deployment commit, migration/RLS/bucket/mock flag, dữ liệu thử và backup/restore thực tế?
