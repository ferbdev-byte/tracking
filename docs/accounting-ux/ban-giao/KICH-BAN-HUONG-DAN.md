# Kịch bản bàn giao và hướng dẫn Kế toán trên Bảo Long Scrap Hub

Soạn tối 15/11/2026 cho buổi bàn giao ngày 16/11/2026. Dành cho người hướng dẫn (chủ dự án); kế toán không cần đọc file này.

Nguồn: code trên `main` (3b41b1be), báo cáo rà soát vai kế toán ngày 11/11 (`docs/accounting-ux/ra-soat-vai-ke-toan/`), và số đếm đọc từ database production khoảng 22 giờ ngày 15/11 (chỉ đọc, không sửa gì).

**Đã rà trên trang thật** tối 15/11, sau khi chủ đăng nhập (tài khoản chủ công ty, chỉ mở xem, không bấm nút ghi nào): Hôm nay, Thu chi, Ứng tiền, Giấy tờ, Biến động ACB, Thiết lập, Hướng dẫn. Cả bảy màn mở được, không có lỗi trên trình duyệt. Điều thấy được:

- **Dữ liệu thử đã xóa** lúc 22:40 ngày 15/11 theo yêu cầu của chủ: khoản chi "Hàng" 3.500.000 đ (lập 09/11) cùng 2 dòng lịch sử và 1 thông báo, và bảng công nháp Tháng 9/2026 (1 phiếu lương nháp, 3 dòng chi tiết). Bản chụp nội dung nằm trong nhật ký hệ thống (AuditLog, hành động TEST_DATA_PURGED). Sau khi xóa, Hôm nay không còn việc chờ và Thu chi ghi "Chưa có hồ sơ nào trong tháng 11/2026".
- **Tài khoản vai Kế toán** đang có tên hiển thị "Kế Toán", mã NV123123: trông như tài khoản tạm, nên đổi tên theo người thật trước buổi mai.
- **Thiết lập:** "Chưa có tài khoản nào". Thẻ Biến động ACB vì vậy chỉ hiện lời nhắc khai tài khoản.
- **Lưu trữ chứng từ:** chưa nối Google Drive, tệp lưu trong database, tối đa 5 MB mỗi tệp.
- **Chưa xem được màn hình của vai Kế toán** (5 thẻ thay vì 7), vì tôi chỉ có phiên đăng nhập của chủ công ty.

## 1. Việc phải làm TRƯỚC buổi hướng dẫn (khoảng 15 phút, tài khoản chủ công ty)

Trên production hiện có: 0 tài khoản tiền, 0 đối tượng, 0 hồ sơ (trang trắng), 1 người dùng vai Kế toán.

1. **Khai tài khoản tiền** ở Kế toán › Thiết lập. Chưa khai thì kế toán chỉ ghi được tiền mặt, không ghi được chuyển khoản. Kế toán › Hướng dẫn có sẵn 5 video cho đúng việc này (thêm tài khoản ACB của kế toán 0:53, thêm tài khoản người cấp tiền, giao người giữ, khai số dư đầu, đối chiếu tuần).
   - Khai quỹ tiền mặt công ty và số tiền mặt đầu kỳ ("Khai tiền mặt đầu kỳ").
   - Khai tài khoản ACB đang dùng cho việc công ty. Tài khoản đứng tên cá nhân nhưng chi việc công ty thì vẫn khai là tiền công ty.
2. **Kiểm tra người dùng vai Kế toán** đang có là của ai. Nếu là kế toán cũ thì tạo tài khoản cho người mới và khóa tài khoản cũ.
3. **Mở sẵn Kế toán › Hướng dẫn** để chắc video và ảnh hướng dẫn mở được trên máy sẽ dùng.
4. Chuẩn bị 2 đến 3 khoản thật của tuần này (một khoản tiền mặt, một khoản chuyển khoản, một khoản có hóa đơn) để làm mẫu. Không ghi khoản giả: hồ sơ đã ghi không xóa được.

## 2. Trình tự buổi hướng dẫn (khoảng 45 phút)

Kế toán thấy 5 thẻ: Hôm nay · Biến động ACB · Thu chi · Ứng và công nợ · Giấy tờ.

| Phút | Làm gì | Nói gì |
|---|---|---|
| 0–5 | Đăng nhập `admin.baolongscrap.vn`, vào Kế toán | Hub là nơi ghi sổ nội bộ hằng ngày: thu chi, ứng tiền, công nợ, chứng từ, trả lương |
| 5–10 | Thẻ **Hôm nay** | Đây là danh sách việc cần làm trong ngày; khoản thiếu chứng từ sẽ hiện ở đây |
| 10–25 | Thẻ **Thu chi**: ghi một khoản chi tiền mặt thật, rồi một khoản chuyển khoản thật | Một màn hình, ngày mặc định hôm nay, mã phiếu tự sinh. Khoản mua bán hàng thì thêm dòng hàng: số cân × đơn giá |
| 25–30 | **Ghi nhanh**: gõ một câu như "chi 350k mua dầu máy cắt tiền mặt" | Hệ thống điền sẵn, kế toán xem lại rồi mới lưu. Trùng tên đối tượng thì nó hỏi chọn ai |
| 30–35 | Thẻ **Ứng và công nợ**: Ứng tiền, Công nợ, Trả lương | Ứng lương được trừ một lần vào kỳ lương. Lương do chủ công ty duyệt, kế toán chỉ chuẩn bị và ghi việc đã trả |
| 35–40 | Thẻ **Giấy tờ**: gắn ảnh hóa đơn cho khoản vừa ghi | Danh sách "chưa có chứng từ" nằm trên cùng; bấm "Gắn chứng từ" là mở đúng hồ sơ. Chụp bằng điện thoại cũng được |
| 40–45 | Tìm lại một khoản: gõ không dấu, số phiếu, hoặc đúng số tiền | Mỗi mục có địa chỉ riêng, F5 và nút Back không làm mất chỗ đang làm |

Cuối buổi chỉ chỗ **Kế toán › Hướng dẫn**: 11 video từng bước và bộ ảnh, để kế toán tự xem lại.

## 3. Ba điều phải nói thẳng, đừng để kế toán tự phát hiện

1. **Hồ sơ đã ghi không sửa và không hủy được.** Ghi sai thì bấm "Báo sai sót" để lập yêu cầu điều chỉnh, và phải có người khác duyệt. Vì vậy xem kỹ số tiền trước khi bấm lưu.
2. **Chưa có sổ quỹ có số dư lũy kế, chưa in được phiếu thu chi.** Muốn đưa ra ngoài thì xuất Excel ở thẻ Giấy tờ.
3. **Kế toán không thấy số dư ngân hàng, đối chiếu tuần và báo cáo.** Các phần đó chỉ chủ công ty xem (quyết định ngày 06/11).

## 4. Câu kế toán có kinh nghiệm hay hỏi

- *"Sổ sách thuế, hóa đơn điện tử, báo cáo tài chính làm ở đâu?"* Hub chưa làm các việc này. Hub là sổ nội bộ; nếu cần phần mềm kế toán riêng thì xuất Excel từ hub sang.
- *"Khoản từ 5 triệu chi bằng tài khoản nào?"* Câu này anh nên có câu trả lời sẵn: hiện tiền công ty đi qua tài khoản ACB đứng tên cá nhân.
- *"Ghi nhầm thì sao?"* Xem mục 3, điều 1.
- *"Dùng trên điện thoại được không?"* Được, app BLS HUB có Kế toán: ghi khoản, Ghi nhanh, chụp chứng từ, nộp và rút tiền mặt.

## 5. Còn chờ quyết sau buổi bàn giao

- Nhóm 4.2 và 4.4 trong `DANH-GIA-VAI-KE-TOAN.md`: cho sửa hoặc hủy hồ sơ đã ghi theo cách nào, có làm sổ quỹ và in phiếu không. Nên hỏi ý kế toán mới ngay trong buổi mai.
- Tờ "Gửi kế toán mới" trên Claude Docs vẫn viết theo hướng dùng phần mềm ngoài; cần sửa theo hướng làm hết trên hub trước khi gửi.
- Nối SePay để biến động ACB tự về: vẫn hoãn tới khi có đủ tài khoản.
