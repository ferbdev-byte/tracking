# Bảng công → chuẩn bị phiếu lương hàng loạt

## Quy tắc được người dùng xác nhận
- 8 giờ = 1 công quy đổi; công chuẩn của luồng mới cố định 28, kể cả tháng 31 ngày.
- Tiền lương tháng = (lương cơ bản + thưởng công việc + trách nhiệm) × min(công quy đổi, 28) / 28.
- Tăng ca tính riêng. Tiền tăng ca, thưởng đủ ngày, hỗ trợ và khấu trừ do kế toán nhập/duyệt từng kỳ.
- Không suy thưởng đủ ngày từ tổng giờ/8: làm 16 giờ một ngày không chứng minh đã làm hai ngày.
- Không tự động chuyển tiền hoặc đánh dấu đã trả lương.

## Sử dụng
1. Chọn kỳ nháp, mở **Nhập Excel chấm công**. Xem mã nhân viên, công và giờ tăng ca trước khi xác nhận. Hai màn nhập của bảng công truyền chính sách 28; nếu file ghi 29, bản xem trước cảnh báo rõ. Các caller cũ không truyền chính sách vẫn giữ giá trị theo file.
2. Thiết lập mức lương theo nhân viên bằng **Hồ sơ lương** hiện có.
3. Mở **Chuẩn bị phiếu lương**. Server tính lương theo công. Kế toán nhập tiền tăng ca, thưởng đủ ngày, hỗ trợ khác, khấu trừ kỳ này trên cùng bảng. Bấm tên để xem phiếu theo mẫu. Mức lương tháng và công tính lương được phân biệt với công quy đổi trong Excel.
4. Bấm **Cập nhật xem trước** sau khi sửa tiền. Xác nhận đã đối chiếu rồi mới **Lưu phiếu nháp**. Dữ liệu thay đổi sau lúc xem trước sẽ bị từ chối để kiểm tra lại.
5. Kiểm tra phiếu, sau đó dùng các thao tác phát hành bảng công / phát hành phiếu lương hiện có. Nhân viên chỉ xem phiếu lương của mình qua API mobile hiện hữu sau khi phát hành. Không cần tự tạo ảnh và đính kèm cho luồng phiếu có dữ liệu; chức năng đính kèm cũ vẫn được giữ.

## API và an toàn
POST /api/v1/admin/payroll/periods/:id/prepare-salary
- preview: {mode:"preview",adjustments:[{slipId,overtime,attendanceBonus,support,deduction}]}
- save: cùng danh sách adjustment + {mode:"save",revision:<sha256 từ preview>,confirm:true}
- Chỉ qua middleware payroll hiện có. Controller kiểm tra auth/role, truy vấn kỳ và hồ sơ lương theo organizationId; adjustment khác kỳ hoặc trùng bị từ chối.
- Không ghi trong preview. Khi lưu, khóa kỳ bằng query tham số hóa và transaction Serializable; so revision của kỳ, phiếu, khoản mục, hồ sơ lương và adjustment. Mọi dòng phải hợp lệ; tất cả ghi trong một transaction cùng audit log.
- Kỳ/phiếu đã phát hành hoặc thu hồi không được tính lại. Bản nháp công chuẩn khác 28 cần nhập/đối soát Excel lại trước, không âm thầm đổi kỳ cũ.
- Các khoản tự nhập không nằm trong nhóm được quản lý được giữ nguyên; thu nhập đã chỉnh tay được giữ và cảnh báo. Các khoản tăng ca/thưởng/hỗ trợ/khấu trừ do kế toán nhập được đánh dấu chỉnh tay. Giữ nguyên ID khoản đã có, ghi chú, remainingAdvance, file đính kèm, trạng thái và lịch sử phát hành.
- Có file lương cũ thì cảnh báo đối chiếu file trước phát hành; không tự xóa hoặc thay file.
- Không sửa công thức toàn cục cho lịch sử, không chạy migration, không thay GPS, không thay các bản sửa quyền IT/tài khoản đang dở trong worktree.

## Kiểm chứng và giới hạn
Unit API: công chuẩn 28, 39 công không tự sinh tiền OT/thưởng, làm tròn VND chính xác bằng BigInt, giữ chỉnh tay, không trùng khi chạy lại, dữ liệu sai, auth/org scope, preview không ghi, stale revision, khóa phiếu đã phát hành, thiếu profile, confirmation bắt buộc.
Unit web: parser dùng XLSX tổng hợp thật cho tháng 30/31 ngày, cảnh báo 29→28, giữ giờ/tăng ca; component chỉ preview khi mở, sửa tiền phải xem trước lại, xác nhận mặc định bỏ chọn.
Chưa có file Excel gốc của công ty; hình ảnh tham chiếu không chứa công thức Excel. Cần đối soát file thật và một kỳ thử trước khi phát hành lương thật. Không tự thực hiện lưu/phát hành lên dữ liệu công ty để kiểm thử.


## Hướng dẫn bằng hình ảnh trong Bảng công
- Khi vào `/payroll`, hướng dẫn 5 bước tự mở. Dấu × hoặc Escape chỉ đóng lần xem hiện tại; không dùng localStorage/cookie để ẩn lâu dài. Click lại liên kết Bảng công, kể cả đang ở cùng route, mở lại từ bước 1.
- Có nút xem lại và file HTML tải về chứa đủ ảnh để xem offline/in PDF. Nội dung dùng chung từ `payrollGuideContent.ts`; chạy `node scripts/generate-payroll-guide.cjs` sau khi cập nhật nội dung hoặc ảnh.
- Ảnh trong `public/payroll-guide` chụp các component thật với dữ liệu tổng hợp, không chứa hồ sơ/công/lương nhân viên thật. Chỉ tải ảnh bước hiện tại; không thêm thư viện hoặc polling.
