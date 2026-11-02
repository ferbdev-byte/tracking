# Kế toán nội bộ — quy trình có kiểm soát

## Phạm vi và thứ tự
1. Hồ sơ thu/chi và quy trình lập–gửi duyệt–duyệt.
2. Dòng tiền: thanh toán một phần, chống ghi trùng, chứng từ và lịch sử.
3. Tạm ứng: chi tiền sau duyệt, quyết toán bằng chi phí hoặc hoàn tiền.
4. Công nợ phải thu/phải trả: hạn, thanh toán từng phần, đối chiếu.
5. Lương: dùng Công & Lương hiện có; chỉ nhập phiếu lương đã phát hành vào luồng thanh toán, không tính lại lương.
6. Tổng quan theo kỳ từ dòng tiền thực tế, công việc chờ xử lý và các nghĩa vụ còn mở.

## Quyền
- Chỉ ACCOUNTANT, SUPER_ADMIN, IT được mở giao diện và gọi API. ADMIN/MANAGER/USER không được phép.
- Mọi dữ liệu, tệp và lịch sử bị giới hạn organizationId do server lấy từ phiên đăng nhập.
- Người lập sửa bản nháp hoặc bản bị trả lại; người lập gửi duyệt.
- Người duyệt phải khác người lập, áp dụng cả SUPER_ADMIN và IT; không có nút tự vượt quyền.
- Người có quyền kế toán ghi nhận thanh toán sau duyệt; mọi lần ghi tiền cần xác nhận rõ đối tượng, số tiền, ngày, phương thức, số chứng từ/mã giao dịch.

## Trạng thái và bất biến
- Hồ sơ: DRAFT → SUBMITTED → APPROVED hoặc REJECTED. REJECTED được sửa và gửi lại. DRAFT/REJECTED được hủy.
- Trạng thái thanh toán và số còn lại được tính từ dòng tiền, không phải trường khách gửi lên.
- SUBMITTED/APPROVED không được sửa âm thầm. Đã ghi tiền không xóa hồ sơ hoặc dòng tiền.
- Mỗi lần ghi có request UUID và phiên bản hồ sơ. Khóa hàng trong transaction; hai request đồng thời không được vượt số được duyệt hoặc số ứng còn lại.
- Số tiền là VND nguyên, dùng BigInt; không dùng float. Số tiền phải dương và không quá 999.999.999.999 VND mỗi hồ sơ.
- Một mã giao dịch/số chứng từ không được ghi dòng tiền hai lần trong cùng tổ chức và phương thức.
- Nhật ký nghiệp vụ lưu trong cùng transaction với thay đổi, bao gồm người, thời gian, hành động và nội dung.
- Chuyển tiền thực hiện ngoài hệ thống. Nút ghi nhận không gọi ngân hàng.

## Thu/chi
- Nhập nội dung, đối tượng, nhóm, địa điểm, số tiền, ngày. Thu/chi không cần công nợ nếu thanh toán ngay.
- Kiểm tra trước khi gửi duyệt. Khoản chi cần chứng từ hoặc lý do chưa có chứng từ; không giả định tài liệu đầy đủ chỉ vì có một tệp.
- Khi duyệt, người duyệt kiểm tra thông tin và chứng từ, nhập lý do nếu trả lại.
- Sau duyệt, nhập lần thu/chi; có thể thanh toán một phần.

## Tạm ứng
- Đề nghị → duyệt → chi thực tế → quyết toán.
- Chỉ quyết toán trong phạm vi số đã thực chi trừ các khoản đã quyết toán.
- Quyết toán chi phí cần nội dung và chứng từ hoặc lý do thiếu; hoàn tiền cần phương thức và mã giao dịch/số phiếu.
- Chi phí đã quyết toán từ ứng không tạo thêm một dòng chi tiền; hoàn ứng tạo một dòng thu duy nhất.
- Chưa tự trừ vào lương. Khoản ứng có thể thuộc kỳ trước: danh sách còn mở không giới hạn vào tháng đang xem.

## Công nợ
- RECEIVABLE: phải thu; PAYABLE: phải trả. Cần đối tượng và ngày đến hạn.
- Ghi từng lần thanh toán, tự tính còn lại/quá hạn. Hoàn tất khi số còn lại bằng 0.
- Đối chiếu xác nhận số đã trả/còn nợ tại phiên bản hiện tại; ghi lịch sử và người đối chiếu. Nếu phát sinh tiền mới, phải đối chiếu lại.

## Lương
- Phiếu lương và thông báo dùng hệ thống hiện có; gửi phiếu không phải trả tiền.
- Hồ sơ thanh toán lương lấy số tiền từ PayrollSlip đã phát hành, cùng tổ chức. Một phiếu lương chỉ tạo một hồ sơ thanh toán.
- Khi ghi tiền, kiểm tra phiếu nguồn vẫn phát hành và số thực lãnh chưa đổi. Nếu đổi thì chặn và yêu cầu kiểm tra lại, không tự ghi đè khoản đã duyệt.

## Chứng từ và điều chỉnh
- JPG/PNG/PDF, tối đa 2 MB/tệp, 5 tệp/hồ sơ; kiểm tra chữ ký tệp, tải qua API có quyền, không public URL.
- Không đưa số dư tiền mặt, thuế, lợi nhuận hoặc báo cáo pháp định khi chưa có dữ liệu/công thức được xác nhận. Số dư ngân hàng chỉ hiển thị trong Sổ quỹ ACB theo công thức ở mục dưới (chủ doanh nghiệp xác nhận 02/11/2026).
- Sai sót sau ghi tiền: lập yêu cầu điều chỉnh có lý do, người khác duyệt; giữ dòng tiền gốc và tạo bút toán đối ứng, không cập nhật/xóa dòng gốc.
- Không tự điều chỉnh phiếu lương nguồn, chấm công hoặc GPS.

## Nghiệm thu
- Role bị cấm nhận 403 cho toàn bộ API, kể cả download và history.
- Kiểm thử cách ly tổ chức, không tự duyệt, sửa sai trạng thái, số tiền sai, thanh toán/hoàn ứng vượt hạn, ghi trùng và phiên bản cũ.
- Kiểm thử nhiều lần thanh toán, quyết toán ứng không cộng trùng chi phí, lương nguồn thay đổi.
- Giao diện mẫu phải ghi rõ dữ liệu minh họa. Chưa chạy migration hoặc tài chính thật trong khi xem trước.
- Migration cũ chưa chạy; thay bằng schema đầy đủ rồi xin phép chạy đúng file trước production.

## Giới hạn bản đầu và vận hành
- Mỗi dòng tiền có một mã giao dịch/số phiếu duy nhất. Chưa phân bổ một giao dịch ngân hàng hàng loạt cho nhiều hồ sơ; không tự thêm hậu tố để né kiểm tra trùng.
- Số thu/chi trong kỳ lấy từ dòng tiền đã ghi và điều chỉnh hợp lệ. Nợ/tạm ứng còn mở lấy từ mọi kỳ; không cắt mất tháng trước.
- Lịch sử có phân trang để tra cứu quá 200 sự kiện. Danh sách tiền/quyết toán ở chi tiết hiển thị 200 dòng mới nhất; tổng vẫn tính toàn bộ và các sự kiện cũ truy được trong lịch sử.
- Chuẩn bị lương (nhập Excel/lập phiếu/đính kèm) cho ACCOUNTANT, SUPER_ADMIN, IT. Xóa, thu hồi, mở lại kỳ và tạo kỳ thủ công vẫn SUPER_ADMIN-only theo chính sách hiện có.
- Luồng thanh toán trong mục Lương là duyệt thanh toán trên phiếu nguồn đã phát hành. Không thay công thức lương hay tự chuyển tiền; cơ chế phát phiếu hiện có vẫn ở Công & Lương.
- Mã chứng từ cũ vẫn giữ sau điều chỉnh; phiếu điều chỉnh dùng số riêng và ghi rõ liên hệ với khoản gốc.
- Chưa có hạch toán tài khoản, kê khai thuế, kết nối ngân hàng hoặc tự khấu trừ ứng vào lương. Cần kế toán công ty chạy thử một kỳ trước khi dùng rộng.

## Kiểm thử lặp lại
Dùng @electric-sql/pglite 0.5.13 trong thư mục tooling riêng (không có dependency production). Đặt ACCOUNTING_TEST_PGLITE thành đường dẫn module, rồi chạy:
- node apps/api-server/tests/accounting-workflow.test.cjs
- node apps/api-server/tests/accounting.test.cjs
- node apps/api-server/tests/accounting-payroll-authority.test.cjs
Kiểm thử chạy trên PostgreSQL nhúng và HTTP localhost với dữ liệu mẫu. Không dùng URL hoặc token production. Không coi đây là kiểm thử tải đa instance hay nghiệm thu tài chính production.

## Phát hành
Migration 20261030090000_internal_accounting đang chưa áp dụng, đã thay nội dung ba bảng nháp bằng sáu bảng workflow. Trước khi chạy phải kiểm tra _prisma_migrations và sự tồn tại của Accounting*; nếu bản cũ đã được chạy thủ công thì dừng, không ghi đè checksum hoặc xóa dữ liệu.
Thứ tự sau khi được phép: backup ngoài Git → chạy đúng một migration → deploy API → kiểm tra role/tenant → deploy web → kiểm tra luồng bằng dữ liệu được đánh dấu thử nghiệm. Không phát hành lương hoặc ghi nhận tiền thật khi chỉ kiểm tra triển khai.

## Ngân hàng & Đối soát ACB — bản nhập sao kê
- Chưa nối API ACB. Số dư trong Sổ quỹ là số tính từ dòng tiền đã ghi, so với số dư do kế toán nhập theo tin nhắn biến động; không phải số dư ngân hàng đã xác minh.
- Nhập Excel theo mẫu 5 cột date/reference/direction/amount/description; tối đa 100 dòng, 2MB. Mã giao dịch gốc bắt buộc; bản nhập là thông tin do kế toán cung cấp.
- Sao kê nhập lại cùng tài khoản/mã và nội dung giống nhau được bỏ qua; nội dung khác trả xung đột và rollback toàn lần nhập.
- Chỉ ghép với một dòng tiền BANK đã ghi nhận trên hồ sơ APPROVED, đúng tiền/chiều, chưa đảo/chưa ghép. Người dùng xác nhận người nhận, ngày và nội dung; không ghép tự động chỉ theo số tiền.
- Ghép không tạo dòng tiền; lưu lịch sử sao kê và lịch sử hồ sơ trong một transaction. Nếu dòng tiền bị đảo sau đó, màn hình cảnh báo cần kiểm tra. Bản đầu chưa hỗ trợ bỏ ghép hoặc phân bổ một giao dịch cho nhiều dòng tiền.
- Migration bổ sung 20261031090000_accounting_bank tạo hai bảng RLS; quyền API dùng cùng guard kế toán.

## Sổ quỹ ACB — số dư theo tin nhắn biến động
- Một tài khoản theo dõi mỗi tổ chức (hiện là ACB Co-founder). Chỉ SUPER_ADMIN đặt tên tài khoản, số dư đầu kỳ và ngày đầu kỳ; mỗi lần đổi lưu lịch sử kèm lý do (AccountingCashbookHistory).
- Số dư hệ thống = số dư đầu kỳ + dòng tiền chuyển khoản (BANK) từ ngày đầu kỳ, sắp theo ngày, thời điểm ghi, id. Khoản đã đảo và bút toán đảo cùng bị loại khỏi số dư, vì ngân hàng không ghi khoản nhập sai. Tiền mặt không vào sổ.
- Khi ghi thu/chi hoặc hoàn ứng bằng chuyển khoản, kế toán có thể nhập "Số dư ACB sau giao dịch" theo tin nhắn biến động. Mỗi dòng báo Khớp / Lệch (ngân hàng − hệ thống) / Chưa nhập. Không bắt buộc nhập, không tự sửa số liệu khi lệch.
- Luồng duyệt giữ nguyên: lập → gửi duyệt → người khác duyệt → ghi tiền.
- Thông báo ngay cho mọi SUPER_ADMIN (trừ người thao tác), lưu vào Notification và gửi push + socket `accounting_activity`: hồ sơ gửi duyệt, yêu cầu điều chỉnh, và mỗi lần ghi tiền (kèm số dư còn lại và mức lệch nếu có). Gửi sau khi transaction commit; lỗi gửi không làm hỏng thao tác.
- Xuất Excel đối chiếu theo khoảng ngày (mặc định tuần thứ 2–chủ nhật): sheet chi tiết và sheet tổng hợp (đầu kỳ, thu, chi, cuối kỳ, lệch gần nhất, tổng theo nhóm).
- Migration 20261102100000_accounting_cashbook: thêm cột AccountingMovement.bankBalanceAfter (có thể rỗng), bảng AccountingCashbook và AccountingCashbookHistory (RLS). Chỉ thêm, không đổi dữ liệu cũ.
- Kiểm thử: node apps/api-server/tests/accounting-cashbook.test.cjs (cùng cách đặt ACCOUNTING_TEST_PGLITE).
